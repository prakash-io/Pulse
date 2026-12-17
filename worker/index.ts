import { Hono } from 'hono'
import { and, eq } from 'drizzle-orm'
import { createEmailVerificationToken } from 'better-auth/api'
import { verifyProviderIdToken } from 'better-auth'
import { createAuth, resolveBaseURL } from './auth'
import { createDb } from './db'
import { account as accountTable, user as userTable } from './db/schema'
import { enforceRateLimit } from './lib/otp'
import {
  clearHttpOnlyCookie,
  consumeOAuthReauthChallenge,
  formatHttpOnlyCookie,
  issueStepUpReauthProof,
  OAUTH_REAUTH_STATE_COOKIE,
  OAUTH_REAUTH_STATE_PREFIX,
  parseCookieHeader,
} from './lib/oauth-reauth'
import { seedUserWorkspaceInD1 } from './lib/seed'
import { csrfOriginGuard, getAllowedOrigins, type AppContextEnv } from './middleware/auth'
import { recordAuditEvent } from './lib/audit'
import { accountRoutes } from './routes/account'
import { challengeRoutes } from './routes/challenges'
import { communityRoutes } from './routes/communities'
import { completionRoutes } from './routes/completions'
import { consentRoutes } from './routes/consent'
import { focusRoutes } from './routes/focus'
import { habitRoutes } from './routes/habits'
import { onboardingRoutes } from './routes/onboarding'
import { otpRoutes } from './routes/otp'
import { profileRoutes } from './routes/profile'
import { socialRoutes } from './routes/social'
import { workspaceRoutes } from './routes/workspace'

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com https://github.com",
  "object-src 'none'",
].join('; ')

function applySecurityHeaders(
  headers: Headers,
  opts: { isHttps: boolean; isApi: boolean; noStore?: boolean }
) {
  headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY)
  if (opts.isHttps) {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  }
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set('X-Frame-Options', 'DENY')
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()')
  if (opts.isApi && opts.noStore !== false && !headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'no-store')
  }
}

const app = new Hono<AppContextEnv>()

// Strict CORS allowlist & HTTP security response headers on all API responses
app.use('/api/*', async (c, next) => {
  const origin = c.req.header('origin')
  const allowedOrigins = getAllowedOrigins(c.env, c.req.url)
  const originAllowed = Boolean(origin && allowedOrigins.has(origin))
  const isHttps =
    resolveBaseURL(c.env, c.req.url).startsWith('https://') || c.req.url.startsWith('https://')

  if (c.req.method.toUpperCase() === 'OPTIONS') {
    const preflightHeaders = new Headers()
    applySecurityHeaders(preflightHeaders, { isHttps, isApi: true })
    if (!originAllowed || !origin) {
      return new Response(JSON.stringify({ error: 'CORS origin not allowed' }), {
        status: 403,
        headers: preflightHeaders,
      })
    }
    preflightHeaders.set('Access-Control-Allow-Origin', origin)
    preflightHeaders.set('Access-Control-Allow-Credentials', 'true')
    preflightHeaders.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
    preflightHeaders.set('Access-Control-Allow-Headers', 'Content-Type')
    preflightHeaders.set('Vary', 'Origin')
    return new Response(null, { status: 204, headers: preflightHeaders })
  }

  await next()

  if (origin && originAllowed) {
    c.header('Access-Control-Allow-Origin', origin)
    c.header('Access-Control-Allow-Credentials', 'true')
    c.header('Vary', 'Origin')
  }
  applySecurityHeaders(c.res.headers, {
    isHttps,
    isApi: true,
    noStore: c.req.path !== '/api/auth/providers',
  })

  if (c.res.status === 429) {
    console.warn(
      JSON.stringify({
        monitoring: 'rate_limited',
        method: c.req.method,
        path: c.req.path,
        at: new Date().toISOString(),
      })
    )
  }
})

// Structured JSON error logging for Workers Logs & Traces
app.onError((err, c) => {
  console.error(
    JSON.stringify({
      monitoring: 'worker_error',
      message: 'unhandled worker error',
      method: c.req.method,
      path: new URL(c.req.url).pathname,
      error: err instanceof Error ? err.message : String(err),
      at: new Date().toISOString(),
    })
  )
  return c.json({ error: 'Internal server error' }, 500)
})

// Origin/CSRF validation for state-changing custom API endpoints
app.use('/api/*', csrfOriginGuard)

// Public health, provider capability & cookie consent persistence (never exposes secrets)
app.get('/api/health', async (c) => {
  try {
    await c.env.DB.prepare('SELECT 1').first()
    return c.json({
      ok: true,
      database: 'd1',
      authConfigured: Boolean(c.env.BETTER_AUTH_SECRET),
      emailConfigured: Boolean(c.env.RESEND_API_KEY && c.env.EMAIL_FROM),
      timestamp: new Date().toISOString(),
    })
  } catch (err) {
    console.error(
      JSON.stringify({
        monitoring: 'database_error',
        path: '/api/health',
        error: err instanceof Error ? err.message : String(err),
        at: new Date().toISOString(),
      })
    )
    return c.json({ ok: false, error: 'Database unavailable' }, 503)
  }
})

app.route('/api/consent', consentRoutes)

app.get('/api/auth/providers', (c) => {
  return c.json({
    google: Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET),
    github: Boolean(c.env.GITHUB_CLIENT_ID && c.env.GITHUB_CLIENT_SECRET),
    demoEnabled: c.env.ALLOW_DEMO_AUTH === 'true',
  })
})

// Isolated one-click demo workspace: enabled only when ALLOW_DEMO_AUTH === 'true' (local dev)
app.post('/api/auth/demo', async (c) => {
  if (c.env.ALLOW_DEMO_AUTH !== 'true') {
    return c.json({ error: 'Demo mode is disabled' }, 403)
  }

  const db = createDb(c.env.DB)
  const ip =
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    'local'
  const limit = await enforceRateLimit(db, `demo:${ip}`, 60_000, 10)
  if (!limit.allowed) {
    return c.json({ error: 'Too many demo workspace requests. Please try again in a minute.' }, 429)
  }

  const auth = createAuth(c.env, c.req.url)
  const suffix = crypto.randomUUID().slice(0, 8)
  const email = `demo_${suffix}@demo.pulse.local`
  const username = `demo_${suffix}`
  const randomPassword = `${crypto.randomUUID()}${crypto.randomUUID()}`

  const signUpResponse = await auth.api.signUpEmail({
    body: {
      email,
      password: randomPassword,
      name: 'Alex Builder (Demo)',
      username,
      displayUsername: username,
    },
    headers: c.req.raw.headers,
    asResponse: true,
  })

  if (!signUpResponse.ok) {
    const errText = await signUpResponse.text()
    return new Response(errText, {
      status: signUpResponse.status,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const payload = (await signUpResponse.clone().json()) as { user?: { id?: string } }
  const createdUserId = payload?.user?.id
  if (!createdUserId) {
    return new Response(JSON.stringify({ error: 'Failed to create demo user' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const authCtx = await auth.$context
  const verifyToken = await createEmailVerificationToken(
    authCtx.secret,
    email,
    undefined,
    60,
    { userId: createdUserId }
  )
  const verifiedRes = await auth.api.verifyEmail({
    query: { token: verifyToken },
    headers: c.req.raw.headers,
    asResponse: true,
  })

  await db
    .update(userTable)
    .set({ onboarded: true, onboardingStep: 5 })
    .where(eq(userTable.id, createdUserId))

  await seedUserWorkspaceInD1(db, createdUserId)

  const responseHeaders = new Headers(verifiedRes.headers)
  responseHeaders.set('Content-Type', 'application/json')
  return new Response(
    JSON.stringify({
      user: { ...payload.user, emailVerified: true, onboarded: true },
    }),
    {
      status: 200,
      headers: responseHeaders,
    }
  )
})

// Block direct Better Auth email sign-up bypass so manual registration always enforces Resend OTP
app.post('/api/auth/sign-up/email', (c) => {
  return c.json({ error: 'Please register using /api/auth/otp/register' }, 403)
})

// Email OTP registration, resend & verification (must be registered before catch-all Better Auth handler)
app.route('/api/auth/otp', otpRoutes)

// Step-up OAuth reauthentication callback on the registered /api/auth/callback/:provider URL
// Intercepts only requests carrying `state=reauth_*`; normal OAuth logins flow straight into Better Auth.
app.get('/api/auth/callback/:provider', async (c, next) => {
  const stateParam = c.req.query('state')
  if (!stateParam || !stateParam.startsWith(OAUTH_REAUTH_STATE_PREFIX)) {
    return next()
  }

  const providerId = c.req.param('provider')
  const baseURL = resolveBaseURL(c.env, c.req.url)
  const isHttps = baseURL.startsWith('https://') || c.req.url.startsWith('https://')
  const db = createDb(c.env.DB)
  const cookies = parseCookieHeader(c.req.header('cookie'))
  const auth = createAuth(c.env, c.req.url)

  const buildSettingsRedirect = (
    params: Record<string, string>,
    extraCookies: string[] = []
  ): Response => {
    const dest = new URL('/app/settings', baseURL)
    for (const [k, v] of Object.entries(params)) {
      dest.searchParams.set(k, v)
    }
    const headers = new Headers({
      Location: dest.toString(),
      'Cache-Control': 'no-store',
    })
    headers.append('Set-Cookie', clearHttpOnlyCookie(OAUTH_REAUTH_STATE_COOKIE, isHttps))
    for (const cookieStr of extraCookies) {
      headers.append('Set-Cookie', cookieStr)
    }
    return new Response(null, { status: 302, headers })
  }

  const session = await auth.api.getSession({ headers: c.req.raw.headers }).catch(() => null)
  const rawUser = session?.user as Record<string, unknown> | undefined
  const rawSession = session?.session as Record<string, unknown> | undefined
  if (!rawUser?.id || !rawUser.emailVerified || !rawSession?.id) {
    await recordAuditEvent(db, {
      eventType: 'auth_blocked',
      outcome: 'blocked',
      request: c.req.raw,
      metadata: { reason: 'reauth_unauthenticated', providerId },
    })
    return buildSettingsRedirect({ reauth: 'error', reason: 'unauthenticated' })
  }

  const userId = String(rawUser.id)
  const sessionId = String(rawSession.id)

  const challenge = await consumeOAuthReauthChallenge(db, c.env.BETTER_AUTH_SECRET, {
    prefixedState: stateParam,
    rawCookie: cookies[OAUTH_REAUTH_STATE_COOKIE],
    currentUserId: userId,
    currentSessionId: sessionId,
    providerId,
  })

  if (!challenge.ok) {
    await recordAuditEvent(db, {
      userId,
      eventType: 'auth_blocked',
      outcome: 'blocked',
      request: c.req.raw,
      metadata: {
        reason: `reauth_${challenge.reason}`,
        providerId,
        ...(challenge.purpose ? { purpose: challenge.purpose } : {}),
      },
    })
    return buildSettingsRedirect({
      reauth: 'error',
      reason: challenge.reason,
      ...(challenge.purpose ? { purpose: challenge.purpose } : {}),
    })
  }

  const purpose = challenge.record.purpose
  const auditFailureEvent = purpose === 'account_delete' ? 'account_deletion_requested' : 'email_change_reauth'

  const oauthError = c.req.query('error')
  if (oauthError) {
    await recordAuditEvent(db, {
      userId,
      eventType: auditFailureEvent,
      outcome: 'failure',
      request: c.req.raw,
      metadata: { providerId, purpose, reason: 'provider_denied' },
    })
    return buildSettingsRedirect({ reauth: 'error', purpose, reason: 'provider_denied' })
  }

  const code = c.req.query('code')
  if (!code) {
    await recordAuditEvent(db, {
      userId,
      eventType: auditFailureEvent,
      outcome: 'failure',
      request: c.req.raw,
      metadata: { providerId, purpose, reason: 'missing_code' },
    })
    return buildSettingsRedirect({ reauth: 'error', purpose, reason: 'missing_code' })
  }

  const authCtx = await auth.$context
  const provider = authCtx.socialProviders.find((p) => p.id === providerId)
  if (!provider) {
    return buildSettingsRedirect({ reauth: 'error', purpose, reason: 'provider_unavailable' })
  }

  const iss = c.req.query('iss')
  if (iss && provider.issuer && iss !== provider.issuer) {
    await recordAuditEvent(db, {
      userId,
      eventType: 'auth_blocked',
      outcome: 'blocked',
      request: c.req.raw,
      metadata: { providerId, purpose, reason: 'issuer_mismatch' },
    })
    return buildSettingsRedirect({ reauth: 'error', purpose, reason: 'issuer_mismatch' })
  }

  const redirectURI = `${baseURL}/api/auth/callback/${provider.id}`
  let tokens: Awaited<ReturnType<typeof provider.validateAuthorizationCode>>
  try {
    tokens = await provider.validateAuthorizationCode({
      code,
      codeVerifier: challenge.record.codeVerifier,
      redirectURI,
    })
  } catch {
    tokens = null
  }

  if (!tokens) {
    await recordAuditEvent(db, {
      userId,
      eventType: auditFailureEvent,
      outcome: 'failure',
      request: c.req.raw,
      metadata: { providerId, purpose, reason: 'code_exchange_failed' },
    })
    return buildSettingsRedirect({ reauth: 'error', purpose, reason: 'exchange_failed' })
  }

  if (provider.idToken) {
    if (!tokens.idToken) {
      await recordAuditEvent(db, {
        userId,
        eventType: 'auth_blocked',
        outcome: 'blocked',
        request: c.req.raw,
        metadata: { providerId, purpose, reason: 'missing_id_token' },
      })
      return buildSettingsRedirect({ reauth: 'error', purpose, reason: 'invalid_token' })
    }
    const idTokenOk = await verifyProviderIdToken(
      provider,
      tokens.idToken,
      challenge.record.idTokenNonce
    ).catch(() => false)
    if (!idTokenOk) {
      await recordAuditEvent(db, {
        userId,
        eventType: 'auth_blocked',
        outcome: 'blocked',
        request: c.req.raw,
        metadata: { providerId, purpose, reason: 'invalid_id_token' },
      })
      return buildSettingsRedirect({ reauth: 'error', purpose, reason: 'invalid_token' })
    }
  }

  const userInfoResult = await provider
    .getUserInfo({
      ...tokens,
      expectedIdTokenNonce: challenge.record.idTokenNonce,
    })
    .catch(() => null)

  if (!userInfoResult?.user || !userInfoResult.data) {
    await recordAuditEvent(db, {
      userId,
      eventType: auditFailureEvent,
      outcome: 'failure',
      request: c.req.raw,
      metadata: { providerId, purpose, reason: 'user_info_failed' },
    })
    return buildSettingsRedirect({ reauth: 'error', purpose, reason: 'userinfo_failed' })
  }

  let verifiedSubjectId: string
  try {
    const rawSub = await provider.accountSubject({
      tokens,
      profile: userInfoResult.data as Record<string, unknown>,
    })
    verifiedSubjectId = String(rawSub ?? '').trim()
  } catch {
    verifiedSubjectId = ''
  }

  if (!verifiedSubjectId || verifiedSubjectId !== String(challenge.record.expectedAccountId)) {
    await recordAuditEvent(db, {
      userId,
      eventType: 'auth_blocked',
      outcome: 'blocked',
      request: c.req.raw,
      metadata: { providerId, purpose, reason: 'reauth_identity_mismatch' },
    })
    return buildSettingsRedirect({ reauth: 'error', purpose, reason: 'identity_mismatch' })
  }

  // Confirm the verified OAuth identity still belongs strictly to the current user in D1
  const linkedRows = await db
    .select({ id: accountTable.id })
    .from(accountTable)
    .where(
      and(
        eq(accountTable.userId, userId),
        eq(accountTable.providerId, providerId),
        eq(accountTable.accountId, verifiedSubjectId)
      )
    )
    .limit(1)

  if (linkedRows.length === 0) {
    await recordAuditEvent(db, {
      userId,
      eventType: 'auth_blocked',
      outcome: 'blocked',
      request: c.req.raw,
      metadata: { providerId, purpose, reason: 'account_not_linked' },
    })
    return buildSettingsRedirect({ reauth: 'error', purpose, reason: 'identity_mismatch' })
  }

  const proof = await issueStepUpReauthProof(db, c.env.BETTER_AUTH_SECRET, {
    purpose,
    userId,
    sessionId,
    providerId,
    accountId: verifiedSubjectId,
  })

  await recordAuditEvent(db, {
    userId,
    eventType: 'email_change_reauth',
    outcome: 'success',
    request: c.req.raw,
    metadata: { providerId, purpose },
  })

  return buildSettingsRedirect({ reauth: 'verified', purpose, provider: providerId }, [
    formatHttpOnlyCookie(proof.cookieName, proof.cookieValue, {
      isHttps,
      maxAgeSeconds: 300,
    }),
  ])
})

// Better Auth endpoints (/api/auth/sign-in/*, /api/auth/sign-up/*, /api/auth/callback/*, /api/auth/get-session, /api/auth/sign-out)
app.all('/api/auth/*', async (c) => {
  const auth = createAuth(c.env, c.req.url)
  const preSession =
    c.req.path === '/api/auth/sign-out'
      ? await auth.api.getSession({ headers: c.req.raw.headers }).catch(() => null)
      : null

  const response = await auth.handler(c.req.raw)
  const db = createDb(c.env.DB)

  if (c.req.path.startsWith('/api/auth/callback/') && response.status >= 300 && response.status < 400) {
    const location = response.headers.get('location')
    if (location && location.includes('error=')) {
      const errorCode = new URL(location, 'http://localhost').searchParams.get('error') || 'unknown'
      await recordAuditEvent(db, {
        eventType: 'login_failure',
        outcome: 'failure',
        request: c.req.raw,
        metadata: { provider: c.req.path.split('/').pop() || 'oauth', errorCode },
      })
    } else {
      await recordAuditEvent(db, {
        eventType: 'login_success',
        outcome: 'success',
        request: c.req.raw,
        metadata: { method: c.req.path.split('/').pop() || 'oauth' },
      })
    }
  } else if (
    c.req.method === 'POST' &&
    (c.req.path === '/api/auth/sign-in/email' || c.req.path === '/api/auth/sign-in/username')
  ) {
    if (response.ok) {
      const data = (await response.clone().json().catch(() => null)) as { user?: { id?: string } } | null
      await recordAuditEvent(db, {
        userId: data?.user?.id ?? null,
        eventType: 'login_success',
        outcome: 'success',
        request: c.req.raw,
        metadata: { method: c.req.path.endsWith('username') ? 'username' : 'email' },
      })
    } else {
      await recordAuditEvent(db, {
        eventType: 'login_failure',
        outcome: response.status === 403 ? 'blocked' : 'failure',
        request: c.req.raw,
        metadata: { status: response.status, method: c.req.path.endsWith('username') ? 'username' : 'email' },
      })
    }
  } else if (c.req.method === 'POST' && c.req.path === '/api/auth/sign-out' && response.ok) {
    await recordAuditEvent(db, {
      userId: (preSession?.user as { id?: string } | undefined)?.id ?? null,
      eventType: 'logout',
      outcome: 'success',
      request: c.req.raw,
    })
  }

  return response
})

// Authenticated domain APIs
app.route('/api/profile', profileRoutes)
app.route('/api/account', accountRoutes)
app.route('/api/onboarding', onboardingRoutes)
app.route('/api/habits', habitRoutes)
app.route('/api/completions', completionRoutes)
app.route('/api/focus', focusRoutes)
app.route('/api', socialRoutes)
app.route('/api/challenges', challengeRoutes)
app.route('/api/communities', communityRoutes)
app.route('/api', workspaceRoutes)

// Explicit JSON 404 for unknown API paths (never fall through to SPA HTML)
app.all('/api/*', (c) => {
  return c.json({ error: 'API route not found' }, 404)
})

// Serve static Vite SPA assets with security headers for all other routes
app.all('*', async (c) => {
  const assetRes = await c.env.ASSETS.fetch(c.req.raw)
  const headers = new Headers(assetRes.headers)
  const isHttps =
    resolveBaseURL(c.env, c.req.url).startsWith('https://') || c.req.url.startsWith('https://')
  applySecurityHeaders(headers, { isHttps, isApi: false, noStore: false })
  return new Response(assetRes.body, {
    status: assetRes.status,
    statusText: assetRes.statusText,
    headers,
  })
})

export default app
