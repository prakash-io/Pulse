import { Hono, type Context } from 'hono'
import { and, asc, desc, eq, gt, isNull, like, ne } from 'drizzle-orm'
import { z } from 'zod'
import { createAuth, resolveBaseURL } from '../auth'
import type { PulseDb } from '../db'
import {
  account,
  activityFeed,
  auditLogs,
  challengeParticipants,
  challenges,
  communities,
  communityMembers,
  cookieConsents,
  emailOtps,
  focusSessions,
  friendships,
  habitCompletions,
  habits,
  rateLimit,
  session as sessionTable,
  user as userTable,
  userAchievements,
  verification,
} from '../db/schema'
import { maskIp, recordAuditEvent } from '../lib/audit'
import {
  EmailConfigurationError,
  EmailDeliveryError,
  sendOtpVerificationEmail,
} from '../lib/email'
import {
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  cleanupExpiredOtps,
  enforceRateLimit,
  generateSixDigitOtp,
  hashOtp,
  verifyOtpHash,
} from '../lib/otp'
import {
  clearHttpOnlyCookie,
  createOAuthReauthChallenge,
  DELETE_REAUTH_PROOF_COOKIE,
  EMAIL_REAUTH_PROOF_COOKIE,
  formatHttpOnlyCookie,
  generateOidcNonce,
  generatePkceVerifier,
  OAUTH_REAUTH_STATE_COOKIE,
  parseCookieHeader,
  verifyStepUpReauthProof,
  type StepUpReauthPurpose,
} from '../lib/oauth-reauth'
import { parseHabitInterests, parseVisibility, serializeUser } from '../lib/user-serializer'
import { requireAuth, type AppContextEnv } from '../middleware/auth'

export const OTP_PURPOSE_EMAIL_CHANGE = 'email-change'
const DELETION_GRACE_DAYS = 14
const EXPORT_TOKEN_TTL_MS = 60_000

const reauthPurposeSchema = z.enum(['email_change', 'account_delete'])

const startReauthSchema = z.object({
  provider: z.enum(['google', 'github']).optional(),
  purpose: reauthPurposeSchema.optional(),
})

const requestEmailChangeSchema = z.object({
  newEmail: z.string().trim().email('Please enter a valid new email address').max(254),
  currentPassword: z.string().min(1).max(128).optional(),
})

const confirmEmailChangeSchema = z.object({
  newEmail: z.string().trim().email('Please enter a valid email address').max(254),
  otp: z.string().trim().regex(/^\d{6}$/, 'Verification code must be 6 digits'),
})

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required').max(128),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(128, 'New password must be at most 128 characters'),
    confirmNewPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((d) => d.newPassword === d.confirmNewPassword, {
    message: 'New passwords do not match',
    path: ['confirmNewPassword'],
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: 'New password must differ from your current password',
    path: ['newPassword'],
  })

const deleteAccountSchema = z.object({
  confirmPhrase: z.literal('DELETE MY ACCOUNT'),
  password: z.string().max(128).optional(),
  confirmEmail: z.string().trim().email().optional(),
  mode: z.enum(['grace_period', 'immediate']).default('grace_period'),
})

async function signExportToken(
  userId: string,
  expMs: number,
  secret: string
): Promise<string> {
  const payload = `${userId}:${expMs}`
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))
  )
  const sigHex = Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${expMs}.${sigHex}`
}

async function verifyExportToken(
  token: string,
  userId: string,
  secret: string
): Promise<boolean> {
  const parts = token.split('.')
  if (parts.length !== 2) return false
  const expMs = Number(parts[0])
  if (!Number.isFinite(expMs) || expMs <= Date.now()) return false
  const expected = await signExportToken(userId, expMs, secret)
  if (expected.length !== token.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ token.charCodeAt(i)
  }
  return diff === 0
}

function clearAuthCookies(headers: Headers, isHttps: boolean) {
  const names = isHttps
    ? ['__Secure-better-auth.session_token', 'better-auth.session_token']
    : ['better-auth.session_token']
  for (const name of names) {
    headers.append(
      'Set-Cookie',
      `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${isHttps ? '; Secure' : ''}`
    )
  }
}

/**
 * Safely transfers ownership of shared multi-user challenges & communities, purges non-FK PII rows,
 * anonymizes audit logs, and deletes the user record (cascading all owned records).
 */
export async function purgeUserAccountPermanently(
  db: PulseDb,
  userId: string,
  userEmail: string,
  request?: Request
): Promise<void> {
  const normalizedEmail = userEmail.toLowerCase()

  // 1. Preserve shared challenges that still have other participants
  const ownedChallenges = await db
    .select({ id: challenges.id })
    .from(challenges)
    .where(eq(challenges.creatorId, userId))

  for (const ch of ownedChallenges) {
    const otherParticipants = await db
      .select({ userId: challengeParticipants.userId })
      .from(challengeParticipants)
      .where(and(eq(challengeParticipants.challengeId, ch.id), ne(challengeParticipants.userId, userId)))
      .orderBy(asc(challengeParticipants.joinedAt))
      .limit(1)

    if (otherParticipants.length > 0) {
      await db
        .update(challenges)
        .set({ creatorId: otherParticipants[0].userId })
        .where(eq(challenges.id, ch.id))
    }
  }

  // 2. Preserve shared communities that still have other members
  const ownedCommunities = await db
    .select({ id: communities.id })
    .from(communities)
    .where(eq(communities.creatorId, userId))

  for (const comm of ownedCommunities) {
    const otherMembers = await db
      .select({ userId: communityMembers.userId })
      .from(communityMembers)
      .where(and(eq(communityMembers.communityId, comm.id), ne(communityMembers.userId, userId)))
      .orderBy(asc(communityMembers.joinedAt))
      .limit(1)

    if (otherMembers.length > 0) {
      await db
        .update(communities)
        .set({ creatorId: otherMembers[0].userId })
        .where(eq(communities.id, comm.id))
    }
  }

  // 3. Remove non-FK rows carrying the user's email or userId
  await db.delete(verification).where(eq(verification.identifier, normalizedEmail))
  for (const prefix of ['otp:reg:email:', 'otp:resend:email:', 'otp:verify:email:']) {
    await db.delete(rateLimit).where(eq(rateLimit.key, `${prefix}${normalizedEmail}`))
  }
  await db.delete(rateLimit).where(like(rateLimit.key, `%:${userId}`))

  // 4. Anonymize existing user audit rows and write one de-identified tombstone
  await db
    .update(auditLogs)
    .set({ userId: null, ipMasked: null, userAgent: null })
    .where(eq(auditLogs.userId, userId))

  await recordAuditEvent(db, {
    userId: null,
    eventType: 'account_deleted',
    outcome: 'success',
    request,
    metadata: {
      anonymizedRef: crypto.randomUUID(),
      note: 'User account and personal records purged; infrastructure D1 Time Travel snapshots expire per Cloudflare retention policy.',
    },
  })

  // 5. Delete root user (cascades sessions, accounts, email_otps, cookie_consents, habits, completions, focus, friendships, etc.)
  await db.delete(userTable).where(eq(userTable.id, userId))
}

export const accountRoutes = new Hono<AppContextEnv>()

accountRoutes.use('*', requireAuth)

// ── Verified Email Change & OAuth Step-Up Reauthentication ──────────────

async function handleReauthStatus(c: Context<AppContextEnv>, purpose: StepUpReauthPurpose) {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const accounts = await db
    .select({ providerId: account.providerId })
    .from(account)
    .where(eq(account.userId, authUser.id))

  const hasCredential = accounts.some((a) => a.providerId === 'credential')
  const linkedOAuthProviders = accounts
    .map((a) => a.providerId)
    .filter((p): p is 'google' | 'github' => p === 'google' || p === 'github')

  if (hasCredential) {
    return c.json({
      purpose,
      reauthRequired: false,
      reauthRequiredForEmailChange: false,
      verified: false,
      linkedOAuthProviders,
    })
  }

  const cookies = parseCookieHeader(c.req.header('cookie'))
  const proofCookieName =
    purpose === 'account_delete' ? DELETE_REAUTH_PROOF_COOKIE : EMAIL_REAUTH_PROOF_COOKIE

  const proof = await verifyStepUpReauthProof(db, c.env.BETTER_AUTH_SECRET, {
    purpose,
    rawCookie: cookies[proofCookieName],
    userId: authUser.id,
    sessionId: authUser.sessionId,
    consume: false,
  })

  if (!proof.ok) {
    return c.json({
      purpose,
      reauthRequired: true,
      reauthRequiredForEmailChange: purpose === 'email_change',
      verified: false,
      reason: proof.reason,
      linkedOAuthProviders,
    })
  }

  return c.json({
    purpose,
    reauthRequired: true,
    reauthRequiredForEmailChange: purpose === 'email_change',
    verified: true,
    providerId: proof.providerId,
    expiresAt: proof.expiresAt.toISOString(),
    linkedOAuthProviders,
  })
}

async function handleReauthStart(c: Context<AppContextEnv>, forcedPurpose?: StepUpReauthPurpose) {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `acct:reauth_start:${authUser.id}`, 60_000, 10)
  if (!limit.allowed) {
    return c.json(
      { error: `Too many verification requests. Wait ${limit.retryAfterSeconds}s.`, retryAfterSeconds: limit.retryAfterSeconds },
      429
    )
  }

  const body = await c.req.json().catch(() => ({}))
  const parsed = startReauthSchema.safeParse(body ?? {})
  if (!parsed.success) {
    return c.json({ error: 'Invalid provider or purpose selection.' }, 400)
  }

  const purpose: StepUpReauthPurpose = forcedPurpose ?? parsed.data.purpose ?? 'email_change'

  const accounts = await db
    .select({ providerId: account.providerId, accountId: account.accountId })
    .from(account)
    .where(eq(account.userId, authUser.id))

  const oauthAccounts = accounts.filter(
    (a) => a.providerId === 'google' || a.providerId === 'github'
  )

  if (oauthAccounts.length === 0) {
    return c.json({ error: 'No linked OAuth provider found on this account.' }, 400)
  }

  const selectedAccount = parsed.data.provider
    ? oauthAccounts.find((a) => a.providerId === parsed.data.provider)
    : oauthAccounts.length === 1
    ? oauthAccounts[0]
    : undefined

  if (!selectedAccount) {
    return c.json(
      {
        error: parsed.data.provider
          ? `Your account is not linked with ${parsed.data.provider}.`
          : 'Please choose which linked provider to verify.',
      },
      parsed.data.provider ? 403 : 400
    )
  }

  const auth = createAuth(c.env, c.req.url)
  const authCtx = await auth.$context
  const provider = authCtx.socialProviders.find((p) => p.id === selectedAccount.providerId)
  if (!provider) {
    return c.json({ error: `${selectedAccount.providerId} OAuth is not configured on the server.` }, 503)
  }

  const baseURL = resolveBaseURL(c.env, c.req.url)
  const isHttps = baseURL.startsWith('https://') || c.req.url.startsWith('https://')
  const codeVerifier = generatePkceVerifier(64)
  const idTokenNonce = provider.idToken ? generateOidcNonce() : undefined

  const { prefixedState, cookieValue } = await createOAuthReauthChallenge(db, c.env.BETTER_AUTH_SECRET, {
    purpose,
    userId: authUser.id,
    sessionId: authUser.sessionId,
    providerId: provider.id,
    expectedAccountId: selectedAccount.accountId,
    codeVerifier,
    idTokenNonce,
  })

  const redirectURI = `${baseURL}/api/auth/callback/${provider.id}`
  const authUrl = await provider.createAuthorizationURL({
    state: prefixedState,
    codeVerifier,
    redirectURI,
    loginHint: authUser.email,
    additionalParams: provider.id === 'google' ? { prompt: 'login' } : undefined,
  })

  if (idTokenNonce && !authUrl.searchParams.has('nonce')) {
    authUrl.searchParams.set('nonce', idTokenNonce)
  }

  const headers = new Headers({
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
  })
  headers.append(
    'Set-Cookie',
    formatHttpOnlyCookie(OAUTH_REAUTH_STATE_COOKIE, cookieValue, {
      isHttps,
      maxAgeSeconds: 300,
    })
  )

  return new Response(
    JSON.stringify({
      url: authUrl.toString(),
      provider: provider.id,
      purpose,
    }),
    { status: 200, headers }
  )
}

accountRoutes.get('/reauth/status', async (c) => {
  const rawPurpose = c.req.query('purpose')
  const parsed = reauthPurposeSchema.safeParse(rawPurpose || 'email_change')
  if (!parsed.success) {
    return c.json({ error: 'Invalid reauthentication purpose' }, 400)
  }
  return handleReauthStatus(c, parsed.data)
})

accountRoutes.post('/reauth/start', async (c) => {
  return handleReauthStart(c)
})

accountRoutes.get('/email/reauth/status', async (c) => {
  return handleReauthStatus(c, 'email_change')
})

accountRoutes.post('/email/reauth/start', async (c) => {
  return handleReauthStart(c, 'email_change')
})

accountRoutes.post('/email/request-change', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `acct:email_req:${authUser.id}`, 60_000, 5)
  if (!limit.allowed) {
    return c.json(
      { error: `Too many email change requests. Wait ${limit.retryAfterSeconds}s.`, retryAfterSeconds: limit.retryAfterSeconds },
      429
    )
  }

  const body = await c.req.json().catch(() => null)
  const parsed = requestEmailChangeSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid email change input' }, 400)
  }

  const newEmail = parsed.data.newEmail.toLowerCase()
  if (newEmail === authUser.email.toLowerCase()) {
    return c.json({ error: 'New email address must be different from your current email.' }, 400)
  }

  const userAccounts = await db
    .select({ providerId: account.providerId, password: account.password })
    .from(account)
    .where(eq(account.userId, authUser.id))
  const credHash = userAccounts.find((a) => a.providerId === 'credential')?.password
  const linkedOAuthProviders = userAccounts
    .map((a) => a.providerId)
    .filter((p) => p === 'google' || p === 'github')

  if (credHash) {
    if (!parsed.data.currentPassword) {
      return c.json({ error: 'Current password is required to change your email address.' }, 403)
    }
    const auth = createAuth(c.env, c.req.url)
    const authCtx = await auth.$context
    const validPassword = await authCtx.password.verify({
      hash: credHash,
      password: parsed.data.currentPassword,
    })
    if (!validPassword) {
      await recordAuditEvent(db, {
        userId: authUser.id,
        eventType: 'email_change_requested',
        outcome: 'failure',
        request: c.req.raw,
        metadata: { reason: 'invalid_password' },
      })
      return c.json({ error: 'Current password is incorrect.' }, 403)
    }
  } else {
    const cookies = parseCookieHeader(c.req.header('cookie'))
    const proof = await verifyStepUpReauthProof(db, c.env.BETTER_AUTH_SECRET, {
      purpose: 'email_change',
      rawCookie: cookies[EMAIL_REAUTH_PROOF_COOKIE],
      userId: authUser.id,
      sessionId: authUser.sessionId,
      consume: false,
    })
    if (!proof.ok) {
      await recordAuditEvent(db, {
        userId: authUser.id,
        eventType: 'email_change_requested',
        outcome: 'failure',
        request: c.req.raw,
        metadata: { reason: `oauth_reauth_${proof.reason}` },
      })
      return c.json(
        {
          error:
            proof.reason === 'expired'
              ? 'Provider reauthentication expired. Please verify again with Google or GitHub.'
              : 'Fresh authentication with your linked Google or GitHub account is required before changing your email.',
          reauthRequired: true,
          reason: proof.reason,
          linkedOAuthProviders,
        },
        403
      )
    }
  }

  const taken = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(eq(userTable.email, newEmail))
    .limit(1)
  if (taken.length > 0) {
    return c.json({ error: 'That email address is already associated with another account.' }, 409)
  }

  const nowMs = Date.now()
  const nowDate = new Date(nowMs)
  await cleanupExpiredOtps(db, nowMs)

  const recentOtps = await db
    .select()
    .from(emailOtps)
    .where(and(eq(emailOtps.userId, authUser.id), eq(emailOtps.purpose, OTP_PURPOSE_EMAIL_CHANGE)))
    .orderBy(desc(emailOtps.createdAt))
    .limit(1)

  if (recentOtps.length > 0) {
    const elapsedMs = nowMs - recentOtps[0].lastSentAt.getTime()
    if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000))
      return c.json(
        {
          error: `Please wait ${retryAfterSeconds}s before requesting another code.`,
          retryAfterSeconds,
        },
        429
      )
    }
  }

  const otp = generateSixDigitOtp()
  const otpHash = await hashOtp(otp, newEmail, c.env.BETTER_AUTH_SECRET)
  const otpId = crypto.randomUUID()

  await db.insert(emailOtps).values({
    id: otpId,
    email: newEmail,
    userId: authUser.id,
    purpose: OTP_PURPOSE_EMAIL_CHANGE,
    otpHash,
    attempts: 0,
    expiresAt: new Date(nowMs + OTP_EXPIRY_MS),
    consumedAt: null,
    lastSentAt: nowDate,
    createdAt: nowDate,
  })

  let emailDispatch: { deliveryStatus: 'queued' }
  try {
    emailDispatch = await sendOtpVerificationEmail(c.env, {
      to: newEmail,
      name: authUser.name,
      otp,
      expiresInMinutes: 5,
      purpose: 'email-change',
      idempotencyKey: `email-change/${otpId}`,
    })
  } catch (err) {
    await db.delete(emailOtps).where(eq(emailOtps.id, otpId))
    if (err instanceof EmailConfigurationError || err instanceof EmailDeliveryError) {
      return c.json({ error: err.message }, err.status)
    }
    return c.json({ error: 'Failed to send verification code to new email.' }, 502)
  }

  await db
    .update(emailOtps)
    .set({ consumedAt: nowDate })
    .where(
      and(
        eq(emailOtps.userId, authUser.id),
        eq(emailOtps.purpose, OTP_PURPOSE_EMAIL_CHANGE),
        isNull(emailOtps.consumedAt),
        ne(emailOtps.id, otpId)
      )
    )

  await recordAuditEvent(db, {
    userId: authUser.id,
    eventType: 'email_change_requested',
    outcome: 'success',
    request: c.req.raw,
    metadata: { method: credHash ? 'password' : 'oauth_reauth' },
  })

  return c.json({
    sent: true,
    deliveryStatus: emailDispatch.deliveryStatus,
    newEmail,
    expiresInSeconds: OTP_EXPIRY_MS / 1000,
    cooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
  })
})

accountRoutes.post('/email/confirm-change', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `acct:email_confirm:${authUser.id}`, 60_000, 10)
  if (!limit.allowed) {
    return c.json({ error: `Too many attempts. Wait ${limit.retryAfterSeconds}s.` }, 429)
  }

  const body = await c.req.json().catch(() => null)
  const parsed = confirmEmailChangeSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid verification code' }, 400)
  }

  const userAccounts = await db
    .select({ providerId: account.providerId, password: account.password })
    .from(account)
    .where(eq(account.userId, authUser.id))
  const hasCredential = Boolean(userAccounts.find((a) => a.providerId === 'credential')?.password)
  const cookies = parseCookieHeader(c.req.header('cookie'))

  if (!hasCredential) {
    const preCheckProof = await verifyStepUpReauthProof(db, c.env.BETTER_AUTH_SECRET, {
      purpose: 'email_change',
      rawCookie: cookies[EMAIL_REAUTH_PROOF_COOKIE],
      userId: authUser.id,
      sessionId: authUser.sessionId,
      consume: false,
    })
    if (!preCheckProof.ok) {
      return c.json(
        {
          error:
            preCheckProof.reason === 'expired'
              ? 'Provider reauthentication expired. Please reauthenticate with Google or GitHub.'
              : 'Fresh Google or GitHub reauthentication is required to complete this email change.',
          reauthRequired: true,
          reason: preCheckProof.reason,
        },
        403
      )
    }
  }

  const newEmail = parsed.data.newEmail.toLowerCase()
  const nowMs = Date.now()
  const nowDate = new Date(nowMs)

  const latestOtps = await db
    .select()
    .from(emailOtps)
    .where(
      and(
        eq(emailOtps.userId, authUser.id),
        eq(emailOtps.email, newEmail),
        eq(emailOtps.purpose, OTP_PURPOSE_EMAIL_CHANGE),
        isNull(emailOtps.consumedAt)
      )
    )
    .orderBy(desc(emailOtps.createdAt))
    .limit(1)

  const latest = latestOtps[0]
  if (!latest) {
    return c.json({ error: 'Invalid or expired email verification code.' }, 400)
  }

  if (latest.expiresAt.getTime() <= nowMs) {
    await db
      .update(emailOtps)
      .set({ consumedAt: nowDate })
      .where(and(eq(emailOtps.id, latest.id), isNull(emailOtps.consumedAt)))
    return c.json({ error: 'Verification code expired. Please request a new code.' }, 400)
  }

  const claimedRows = await db
    .update(emailOtps)
    .set({ attempts: latest.attempts + 1 })
    .where(
      and(
        eq(emailOtps.id, latest.id),
        isNull(emailOtps.consumedAt),
        gt(emailOtps.expiresAt, nowDate)
      )
    )
    .returning()

  const claimed = claimedRows[0]
  if (!claimed || claimed.attempts > OTP_MAX_ATTEMPTS) {
    return c.json({ error: 'Maximum verification attempts exceeded. Request a new code.' }, 429)
  }

  const valid = await verifyOtpHash(parsed.data.otp, newEmail, c.env.BETTER_AUTH_SECRET, claimed.otpHash)
  if (!valid) {
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - claimed.attempts)
    if (remaining === 0) {
      await db
        .update(emailOtps)
        .set({ consumedAt: nowDate })
        .where(and(eq(emailOtps.id, claimed.id), isNull(emailOtps.consumedAt)))
      return c.json({ error: 'Maximum verification attempts reached. Request a new code.', remainingAttempts: 0 }, 429)
    }
    return c.json({ error: `Incorrect code. ${remaining} attempt(s) remaining.`, remainingAttempts: remaining }, 400)
  }

  const taken = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(and(eq(userTable.email, newEmail), ne(userTable.id, authUser.id)))
    .limit(1)
  if (taken.length > 0) {
    return c.json({ error: 'That email address is already taken.' }, 409)
  }

  // Consume OAuth reauthentication proof atomically (single-use) for OAuth-only accounts
  let usedOAuthProvider: string | undefined
  if (!hasCredential) {
    const consumedProof = await verifyStepUpReauthProof(db, c.env.BETTER_AUTH_SECRET, {
      purpose: 'email_change',
      rawCookie: cookies[EMAIL_REAUTH_PROOF_COOKIE],
      userId: authUser.id,
      sessionId: authUser.sessionId,
      consume: true,
      nowMs,
    })
    if (!consumedProof.ok) {
      return c.json(
        {
          error: 'Provider authentication expired or already used. Please reauthenticate.',
          reauthRequired: true,
          reason: consumedProof.reason,
        },
        403
      )
    }
    usedOAuthProvider = consumedProof.providerId
  }

  const consumed = await db
    .update(emailOtps)
    .set({ consumedAt: nowDate })
    .where(and(eq(emailOtps.id, claimed.id), isNull(emailOtps.consumedAt)))
    .returning({ id: emailOtps.id })

  if (consumed.length === 0) {
    return c.json({ error: 'Verification code has already been used.' }, 400)
  }

  await db
    .update(userTable)
    .set({ email: newEmail, emailVerified: true, updatedAt: nowDate })
    .where(eq(userTable.id, authUser.id))

  if (authUser.sessionId) {
    await db
      .delete(sessionTable)
      .where(and(eq(sessionTable.userId, authUser.id), ne(sessionTable.id, authUser.sessionId)))
  }

  await recordAuditEvent(db, {
    userId: authUser.id,
    eventType: 'email_changed',
    outcome: 'success',
    request: c.req.raw,
    metadata: {
      method: hasCredential ? 'password' : 'oauth_reauth',
      ...(usedOAuthProvider ? { providerId: usedOAuthProvider } : {}),
    },
  })

  const [updatedRows, accounts] = await Promise.all([
    db.select().from(userTable).where(eq(userTable.id, authUser.id)).limit(1),
    db.select({ providerId: account.providerId }).from(account).where(eq(account.userId, authUser.id)),
  ])

  const baseURL = resolveBaseURL(c.env, c.req.url)
  const isHttps = baseURL.startsWith('https://') || c.req.url.startsWith('https://')
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (!hasCredential) {
    headers.append('Set-Cookie', clearHttpOnlyCookie(EMAIL_REAUTH_PROOF_COOKIE, isHttps))
  }

  return new Response(
    JSON.stringify({
      updated: true,
      user: serializeUser(updatedRows[0], accounts.map((a) => a.providerId)),
    }),
    { status: 200, headers }
  )
})

// ── Password Change ────────────────────────────────────────────────────

accountRoutes.post('/password', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `acct:pw:${authUser.id}`, 60_000, 5)
  if (!limit.allowed) {
    return c.json({ error: `Too many password change attempts. Wait ${limit.retryAfterSeconds}s.` }, 429)
  }

  const body = await c.req.json().catch(() => null)
  const parsed = changePasswordSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid password input' }, 400)
  }

  const credRows = await db
    .select({ id: account.id, password: account.password })
    .from(account)
    .where(and(eq(account.userId, authUser.id), eq(account.providerId, 'credential')))
    .limit(1)

  if (credRows.length === 0 || !credRows[0].password) {
    return c.json(
      { error: 'Your account uses social sign-in (Google/GitHub) without a local password.' },
      400
    )
  }

  const auth = createAuth(c.env, c.req.url)
  const authCtx = await auth.$context
  const validCurrent = await authCtx.password.verify({
    hash: credRows[0].password,
    password: parsed.data.currentPassword,
  })

  if (!validCurrent) {
    await recordAuditEvent(db, {
      userId: authUser.id,
      eventType: 'password_changed',
      outcome: 'failure',
      request: c.req.raw,
      metadata: { reason: 'invalid_current_password' },
    })
    return c.json({ error: 'Current password is incorrect.' }, 403)
  }

  const newHash = await authCtx.password.hash(parsed.data.newPassword)
  const nowDate = new Date()

  await db
    .update(account)
    .set({ password: newHash, updatedAt: nowDate })
    .where(eq(account.id, credRows[0].id))

  if (authUser.sessionId) {
    await db
      .delete(sessionTable)
      .where(and(eq(sessionTable.userId, authUser.id), ne(sessionTable.id, authUser.sessionId)))
  }

  await recordAuditEvent(db, {
    userId: authUser.id,
    eventType: 'password_changed',
    outcome: 'success',
    request: c.req.raw,
  })

  return c.json({ updated: true })
})

// ── Active Sessions & Security Audit Log ───────────────────────────────

accountRoutes.get('/sessions', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const nowDate = new Date()

  const rows = await db
    .select()
    .from(sessionTable)
    .where(and(eq(sessionTable.userId, authUser.id), gt(sessionTable.expiresAt, nowDate)))
    .orderBy(desc(sessionTable.updatedAt))

  return c.json({
    sessions: rows.map((row) => ({
      id: row.id,
      isCurrent: row.id === authUser.sessionId,
      ipMasked: maskIp(row.ipAddress),
      userAgent: row.userAgent || 'Unknown browser',
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    })),
  })
})

accountRoutes.delete('/sessions/:id', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const targetId = c.req.param('id')

  const deleted = await db
    .delete(sessionTable)
    .where(and(eq(sessionTable.id, targetId), eq(sessionTable.userId, authUser.id)))
    .returning({ id: sessionTable.id })

  if (deleted.length === 0) {
    return c.json({ error: 'Session not found' }, 404)
  }

  await recordAuditEvent(db, {
    userId: authUser.id,
    eventType: 'session_revoked',
    outcome: 'success',
    request: c.req.raw,
    metadata: { revokedCurrent: targetId === authUser.sessionId },
  })

  return c.json({ revoked: true, id: targetId })
})

accountRoutes.post('/sessions/revoke-others', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const deleted = authUser.sessionId
    ? await db
        .delete(sessionTable)
        .where(and(eq(sessionTable.userId, authUser.id), ne(sessionTable.id, authUser.sessionId)))
        .returning({ id: sessionTable.id })
    : []

  await recordAuditEvent(db, {
    userId: authUser.id,
    eventType: 'sessions_revoked_others',
    outcome: 'success',
    request: c.req.raw,
    metadata: { count: deleted.length },
  })

  return c.json({ revokedCount: deleted.length })
})

accountRoutes.get('/security-events', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const rows = await db
    .select()
    .from(auditLogs)
    .where(eq(auditLogs.userId, authUser.id))
    .orderBy(desc(auditLogs.createdAt))
    .limit(25)

  return c.json({
    events: rows.map((row) => ({
      id: row.id,
      eventType: row.eventType,
      outcome: row.outcome,
      ipMasked: row.ipMasked || 'local',
      userAgent: row.userAgent || undefined,
      createdAt: row.createdAt.toISOString(),
    })),
  })
})

// ── Personal Data Export ───────────────────────────────────────────────

accountRoutes.post('/export-token', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `acct:export:${authUser.id}`, 60_000, 5)
  if (!limit.allowed) {
    return c.json({ error: `Too many export requests. Wait ${limit.retryAfterSeconds}s.` }, 429)
  }

  const expMs = Date.now() + EXPORT_TOKEN_TTL_MS
  const token = await signExportToken(authUser.id, expMs, c.env.BETTER_AUTH_SECRET)
  return c.json({
    downloadUrl: `/api/account/export?token=${encodeURIComponent(token)}`,
    expiresInSeconds: EXPORT_TOKEN_TTL_MS / 1000,
  })
})

accountRoutes.get('/export', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const providedToken = c.req.query('token')
  if (providedToken) {
    const valid = await verifyExportToken(providedToken, authUser.id, c.env.BETTER_AUTH_SECRET)
    if (!valid) {
      return c.json({ error: 'Export link expired or invalid. Generate a new download link.' }, 403)
    }
  }

  const limit = await enforceRateLimit(db, `acct:export_dl:${authUser.id}`, 60_000, 10)
  if (!limit.allowed) {
    return c.json({ error: `Too many export downloads. Wait ${limit.retryAfterSeconds}s.` }, 429)
  }

  const [
    userRows,
    accountRows,
    habitRows,
    completionRows,
    focusRows,
    achievementRows,
    friendshipRows,
    createdChallengeRows,
    challengePartRows,
    communityMemberRows,
    feedRows,
    consentRows,
    securityRows,
  ] = await Promise.all([
    db.select().from(userTable).where(eq(userTable.id, authUser.id)).limit(1),
    db
      .select({ providerId: account.providerId, createdAt: account.createdAt })
      .from(account)
      .where(eq(account.userId, authUser.id)),
    db.select().from(habits).where(eq(habits.userId, authUser.id)),
    db.select().from(habitCompletions).where(eq(habitCompletions.userId, authUser.id)),
    db.select().from(focusSessions).where(eq(focusSessions.userId, authUser.id)),
    db.select().from(userAchievements).where(eq(userAchievements.userId, authUser.id)),
    db
      .select()
      .from(friendships)
      .where(eq(friendships.requesterId, authUser.id)),
    db.select().from(challenges).where(eq(challenges.creatorId, authUser.id)),
    db.select().from(challengeParticipants).where(eq(challengeParticipants.userId, authUser.id)),
    db
      .select({
        communityId: communityMembers.communityId,
        joinedAt: communityMembers.joinedAt,
        isDemo: communityMembers.isDemo,
        communityName: communities.name,
        privacy: communities.privacy,
      })
      .from(communityMembers)
      .innerJoin(communities, eq(communities.id, communityMembers.communityId))
      .where(eq(communityMembers.userId, authUser.id)),
    db.select().from(activityFeed).where(eq(activityFeed.userId, authUser.id)),
    db.select().from(cookieConsents).where(eq(cookieConsents.userId, authUser.id)),
    db
      .select({
        id: auditLogs.id,
        eventType: auditLogs.eventType,
        outcome: auditLogs.outcome,
        ipMasked: auditLogs.ipMasked,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .where(eq(auditLogs.userId, authUser.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(50),
  ])

  const inboundFriendships = await db
    .select()
    .from(friendships)
    .where(eq(friendships.addresseeId, authUser.id))

  const userRow = userRows[0]
  if (!userRow) {
    return c.json({ error: 'Account not found' }, 404)
  }

  await recordAuditEvent(db, {
    userId: authUser.id,
    eventType: 'data_exported',
    outcome: 'success',
    request: c.req.raw,
  })

  const payload = {
    exportMetadata: {
      exportedAt: new Date().toISOString(),
      schemaVersion: '1.0',
      application: 'PULSE Habit',
      note: 'Contains strictly data authorized for your account. Passwords, OAuth tokens, and OTP hashes are excluded.',
    },
    account: {
      id: userRow.id,
      email: userRow.email,
      emailVerified: userRow.emailVerified,
      providers: accountRows.map((a) => ({
        provider: a.providerId,
        linkedAt: a.createdAt.toISOString(),
      })),
      createdAt: userRow.createdAt.toISOString(),
      updatedAt: userRow.updatedAt.toISOString(),
    },
    profile: {
      displayName: userRow.name,
      username: userRow.username,
      avatarUrl: userRow.image || null,
      timezone: userRow.timezone,
      onboarded: userRow.onboarded,
      dailyHabitGoal: userRow.dailyHabitGoal,
      habitInterests: parseHabitInterests(userRow.habitInterests),
    },
    privacyAndNotificationPreferences: {
      ghostMode: userRow.ghostMode,
      profileVisibility: parseVisibility(userRow.profileVisibility),
      activityVisibility: parseVisibility(userRow.activityVisibility),
      dailyReminders: userRow.dailyReminders,
      reminderTime: userRow.reminderTime,
      notificationsEnabled: userRow.notificationsEnabled,
    },
    habits: habitRows.map((h) => ({
      ...h,
      selectedDays: JSON.parse(h.selectedDays),
      restDays: JSON.parse(h.restDays),
      tags: JSON.parse(h.tags),
    })),
    habitCompletions: completionRows,
    focusSessions: focusRows,
    achievements: achievementRows,
    social: {
      friendships: [...friendshipRows, ...inboundFriendships].map((f) => ({
        id: f.id,
        direction: f.requesterId === authUser.id ? 'sent' : 'received',
        status: f.status,
        isDemo: f.isDemo,
        createdAt: f.createdAt,
      })),
      challengesCreated: createdChallengeRows,
      challengeParticipations: challengePartRows,
      communityMemberships: communityMemberRows,
      activityFeed: feedRows,
    },
    cookieConsents: consentRows.map((cRow) => ({
      policyVersion: cRow.policyVersion,
      necessary: cRow.necessary,
      functional: cRow.functional,
      analytics: cRow.analytics,
      marketing: cRow.marketing,
      source: cRow.source,
      updatedAt: cRow.updatedAt.toISOString(),
    })),
    recentSecurityEvents: securityRows.map((s) => ({
      eventType: s.eventType,
      outcome: s.outcome,
      ipMasked: s.ipMasked,
      createdAt: s.createdAt.toISOString(),
    })),
  }

  const dateTag = new Date().toISOString().split('T')[0]
  return new Response(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="pulse-habit-export-${dateTag}.json"`,
      'Cache-Control': 'no-store',
    },
  })
})

// ── Account Deletion & Cancellation ────────────────────────────────────

accountRoutes.post('/delete', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `acct:del:${authUser.id}`, 60_000, 5)
  if (!limit.allowed) {
    return c.json({ error: `Too many deletion requests. Wait ${limit.retryAfterSeconds}s.` }, 429)
  }

  const body = await c.req.json().catch(() => null)
  const parsed = deleteAccountSchema.safeParse(body)
  if (!parsed.success) {
    return c.json(
      { error: 'Please type DELETE MY ACCOUNT exactly to confirm account deletion.' },
      400
    )
  }

  const userAccounts = await db
    .select({ providerId: account.providerId, password: account.password })
    .from(account)
    .where(eq(account.userId, authUser.id))
  const credHash = userAccounts.find((a) => a.providerId === 'credential')?.password
  const linkedOAuthProviders = userAccounts
    .map((a) => a.providerId)
    .filter((p) => p === 'google' || p === 'github')
  const cookies = parseCookieHeader(c.req.header('cookie'))
  let deleteMethod: 'password' | 'oauth_reauth' = 'password'
  let deleteOAuthProvider: string | undefined

  if (credHash) {
    if (!parsed.data.password) {
      return c.json({ error: 'Password verification is required to delete your account.' }, 403)
    }
    const auth = createAuth(c.env, c.req.url)
    const authCtx = await auth.$context
    const validPassword = await authCtx.password.verify({
      hash: credHash,
      password: parsed.data.password,
    })
    if (!validPassword) {
      await recordAuditEvent(db, {
        userId: authUser.id,
        eventType: 'account_deletion_requested',
        outcome: 'failure',
        request: c.req.raw,
        metadata: { reason: 'invalid_password' },
      })
      return c.json({ error: 'Incorrect password.' }, 403)
    }
  } else {
    deleteMethod = 'oauth_reauth'
    const consumedProof = await verifyStepUpReauthProof(db, c.env.BETTER_AUTH_SECRET, {
      purpose: 'account_delete',
      rawCookie: cookies[DELETE_REAUTH_PROOF_COOKIE],
      userId: authUser.id,
      sessionId: authUser.sessionId,
      consume: true,
    })
    if (!consumedProof.ok) {
      await recordAuditEvent(db, {
        userId: authUser.id,
        eventType: 'account_deletion_requested',
        outcome: 'failure',
        request: c.req.raw,
        metadata: { reason: `oauth_reauth_${consumedProof.reason}` },
      })
      return c.json(
        {
          error:
            consumedProof.reason === 'expired'
              ? 'Provider reauthentication expired. Please verify again with Google or GitHub before deleting your account.'
              : 'Fresh authentication with your linked Google or GitHub account is required before deleting your account.',
          reauthRequired: true,
          reason: consumedProof.reason,
          linkedOAuthProviders,
        },
        403
      )
    }
    deleteOAuthProvider = consumedProof.providerId
  }

  const baseURL = resolveBaseURL(c.env, c.req.url)
  const isHttps = baseURL.startsWith('https://') || c.req.url.startsWith('https://')
  const headers = new Headers({ 'Content-Type': 'application/json' })
  const clearStepUpCookies = () => {
    headers.append('Set-Cookie', clearHttpOnlyCookie(OAUTH_REAUTH_STATE_COOKIE, isHttps))
    headers.append('Set-Cookie', clearHttpOnlyCookie(EMAIL_REAUTH_PROOF_COOKIE, isHttps))
    headers.append('Set-Cookie', clearHttpOnlyCookie(DELETE_REAUTH_PROOF_COOKIE, isHttps))
  }

  if (parsed.data.mode === 'immediate') {
    await purgeUserAccountPermanently(db, authUser.id, authUser.email, c.req.raw)
    clearAuthCookies(headers, isHttps)
    clearStepUpCookies()
    return new Response(
      JSON.stringify({
        deleted: true,
        mode: 'immediate',
        message: 'Your account and personal records have been permanently deleted.',
      }),
      { status: 200, headers }
    )
  }

  const nowDate = new Date()
  const purgeDate = new Date(nowDate.getTime() + DELETION_GRACE_DAYS * 86_400_000)

  await db
    .update(userTable)
    .set({
      deletionRequestedAt: nowDate,
      scheduledPurgeAt: purgeDate,
      ghostMode: true,
      profileVisibility: 'private',
      activityVisibility: 'private',
      updatedAt: nowDate,
    })
    .where(eq(userTable.id, authUser.id))

  await db.delete(sessionTable).where(eq(sessionTable.userId, authUser.id))

  await recordAuditEvent(db, {
    userId: authUser.id,
    eventType: 'account_deletion_requested',
    outcome: 'success',
    request: c.req.raw,
    metadata: {
      method: deleteMethod,
      ...(deleteOAuthProvider ? { providerId: deleteOAuthProvider } : {}),
      scheduledPurgeAt: purgeDate.toISOString(),
      graceDays: DELETION_GRACE_DAYS,
    },
  })

  clearAuthCookies(headers, isHttps)
  clearStepUpCookies()

  return new Response(
    JSON.stringify({
      deleted: false,
      scheduled: true,
      mode: 'grace_period',
      graceDays: DELETION_GRACE_DAYS,
      scheduledPurgeAt: purgeDate.toISOString(),
      message: `Account scheduled for permanent deletion on ${purgeDate.toISOString().split('T')[0]}. All active sessions have been revoked. Sign back in before that date to cancel.`,
    }),
    { status: 200, headers }
  )
})

accountRoutes.post('/delete/cancel', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const rows = await db.select().from(userTable).where(eq(userTable.id, authUser.id)).limit(1)
  const current = rows[0]
  if (!current || !current.deletionRequestedAt) {
    return c.json({ error: 'No pending account deletion request found.' }, 400)
  }

  if (current.scheduledPurgeAt && current.scheduledPurgeAt.getTime() <= Date.now()) {
    await purgeUserAccountPermanently(db, authUser.id, authUser.email, c.req.raw)
    return c.json({ error: 'Grace period expired; account has been purged.' }, 410)
  }

  await db
    .update(userTable)
    .set({
      deletionRequestedAt: null,
      scheduledPurgeAt: null,
      updatedAt: new Date(),
    })
    .where(eq(userTable.id, authUser.id))

  await recordAuditEvent(db, {
    userId: authUser.id,
    eventType: 'account_deletion_cancelled',
    outcome: 'success',
    request: c.req.raw,
  })

  const [updatedRows, accounts] = await Promise.all([
    db.select().from(userTable).where(eq(userTable.id, authUser.id)).limit(1),
    db.select({ providerId: account.providerId }).from(account).where(eq(account.userId, authUser.id)),
  ])

  return c.json({
    cancelled: true,
    user: serializeUser(updatedRows[0], accounts.map((a) => a.providerId)),
  })
})
