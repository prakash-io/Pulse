// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPlatformProxy } from 'wrangler'
import { getAuthTables } from '@better-auth/core/db'
import { getTableColumns } from 'drizzle-orm'
import fs from 'node:fs'
import path from 'node:path'
import app from '../index'
import { createAuth } from '../auth'
import { schema } from '../db/schema'
import type { WorkerEnv } from '../env'

interface CapturedEmail {
  to: string[]
  from: string
  subject: string
  html: string
  text: string
  authorization: string
  idempotencyKey: string
  otp: string | null
}

function extractCookieHeader(setCookies: string[]): string {
  return setCookies
    .map((raw) => raw.split(';')[0]?.trim())
    .filter(Boolean)
    .join('; ')
}

function getSetCookies(res: Response): string[] {
  const headers = res.headers as Headers & { getSetCookie?: () => string[] }
  if (typeof headers.getSetCookie === 'function') {
    return headers.getSetCookie()
  }
  const single = res.headers.get('set-cookie')
  return single ? [single] : []
}

describe('Pulse Worker + Cloudflare D1 + Better Auth Integration', () => {
  let disposeProxy: () => Promise<void>
  let env: WorkerEnv
  let tmpPersistDir: string
  const originalFetch = globalThis.fetch
  const capturedEmails: CapturedEmail[] = []
  let emailFailureQueue: Array<{ status: number; body: unknown }> = []
  let mockGithubProfile = {
    id: 771001,
    login: 'gh_oauth_user',
    name: 'GitHub OAuth User',
    email: 'gh_oauth@pulse.test',
    avatar_url: 'https://avatars.githubusercontent.com/u/771001',
  }
  let mockGoogleProfile: Record<string, unknown> = {
    sub: 'google-sub-882002',
    name: 'Google OAuth User',
    email: 'google_oauth@pulse.test',
    picture: 'https://lh3.googleusercontent.com/a/test-avatar',
    email_verified: true,
  }
  let mockGoogleNonce: string | undefined
  let googleKeyPair: CryptoKeyPair | null = null
  let googlePublicJwk: (JsonWebKey & { kid?: string; alg?: string; use?: string }) | null = null

  function mergeCookies(existingCookie: string, setCookies: string[]): string {
    const jar = new Map<string, string>()
    for (const part of existingCookie.split(';')) {
      const idx = part.indexOf('=')
      if (idx > 0) jar.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim())
    }
    for (const raw of setCookies) {
      const pair = raw.split(';')[0]?.trim() || ''
      const idx = pair.indexOf('=')
      if (idx <= 0) continue
      const name = pair.slice(0, idx).trim()
      const val = pair.slice(idx + 1).trim()
      if (!val || raw.includes('Max-Age=0')) {
        jar.delete(name)
      } else {
        jar.set(name, val)
      }
    }
    return Array.from(jar.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ')
  }

  async function signTestGoogleIdToken(claims: Record<string, unknown>): Promise<string> {
    if (!googleKeyPair) {
      throw new Error('Test Google RSA keypair not initialized')
    }
    const header = Buffer.from(
      JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'test-google-key-1' })
    ).toString('base64url')
    const nowSec = Math.floor(Date.now() / 1000)
    const payload = Buffer.from(
      JSON.stringify({
        iss: 'https://accounts.google.com',
        aud: 'test-google-client-id',
        iat: nowSec,
        exp: nowSec + 300,
        ...claims,
      })
    ).toString('base64url')
    const signingInput = `${header}.${payload}`
    const sigBuf = await crypto.subtle.sign(
      { name: 'RSASSA-PKCS1-v1_5' },
      googleKeyPair.privateKey,
      new TextEncoder().encode(signingInput)
    )
    return `${signingInput}.${Buffer.from(sigBuf).toString('base64url')}`
  }

  beforeAll(async () => {
    tmpPersistDir = fs.mkdtempSync('/tmp/pulse-d1-test-')
    const proxy = await getPlatformProxy<{ DB: D1Database }>({
      configPath: path.resolve(process.cwd(), 'wrangler.jsonc'),
      persist: { path: tmpPersistDir },
    })
    disposeProxy = proxy.dispose

    env = {
      DB: proxy.env.DB,
      ASSETS: {
        fetch: async () => new Response('<html><body>SPA</body></html>', { status: 200 }),
      } as unknown as Fetcher,
      BETTER_AUTH_SECRET: 'test-secret-with-at-least-32-characters-0001',
      BETTER_AUTH_URL: 'http://localhost:5173',
      TRUSTED_ORIGINS: 'http://localhost:5173',
      GOOGLE_CLIENT_ID: 'test-google-client-id',
      GOOGLE_CLIENT_SECRET: 'test-google-client-secret',
      GITHUB_CLIENT_ID: 'test-github-client-id',
      GITHUB_CLIENT_SECRET: 'test-github-client-secret',
      RESEND_API_KEY: 're_test_1234567890',
      EMAIL_FROM: 'Pulse Habit <verify@pulse.test>',
      ALLOW_DEMO_AUTH: 'true',
    }

    const generatedPair = (await crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify']
    )) as CryptoKeyPair
    googleKeyPair = generatedPair
    const exportedPublicJwk = (await crypto.subtle.exportKey(
      'jwk',
      generatedPair.publicKey
    )) as JsonWebKey
    googlePublicJwk = {
      ...exportedPublicJwk,
      kid: 'test-google-key-1',
      alg: 'RS256',
      use: 'sig',
    }

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url === 'https://api.resend.com/emails') {
        if (emailFailureQueue.length > 0) {
          const fail = emailFailureQueue.shift()!
          return new Response(JSON.stringify(fail.body), {
            status: fail.status,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        const headers = new Headers(init?.headers)
        const payload = JSON.parse(String(init?.body || '{}')) as {
          from?: string
          to?: string[]
          subject?: string
          html?: string
          text?: string
        }
        const match = payload.text?.match(/verification code is:\s*(\d{6})/i)
        capturedEmails.push({
          to: payload.to ?? [],
          from: payload.from ?? '',
          subject: payload.subject ?? '',
          html: payload.html ?? '',
          text: payload.text ?? '',
          authorization: headers.get('Authorization') || '',
          idempotencyKey: headers.get('Idempotency-Key') || '',
          otp: match?.[1] ?? null,
        })
        return new Response(JSON.stringify({ id: `email_${crypto.randomUUID()}` }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }

      if (url === 'https://github.com/login/oauth/access_token') {
        return new Response(
          JSON.stringify({
            access_token: 'gho_mock_access_token',
            token_type: 'bearer',
            scope: 'read:user,user:email',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }

      if (url === 'https://api.github.com/user') {
        return new Response(JSON.stringify(mockGithubProfile), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }

      if (url === 'https://api.github.com/user/emails') {
        return new Response(
          JSON.stringify([{ email: mockGithubProfile.email, primary: true, verified: true }]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }

      if (url === 'https://oauth2.googleapis.com/token') {
        const claims: Record<string, unknown> = {
          ...mockGoogleProfile,
          ...(mockGoogleNonce ? { nonce: mockGoogleNonce } : {}),
        }
        const idToken = await signTestGoogleIdToken(claims)
        return new Response(
          JSON.stringify({
            access_token: 'ya29_mock_access_token',
            token_type: 'Bearer',
            expires_in: 3600,
            id_token: idToken,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      }

      if (url === 'https://www.googleapis.com/oauth2/v3/certs') {
        return new Response(JSON.stringify({ keys: [googlePublicJwk] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }

      return originalFetch(input, init)
    }) as typeof fetch

    // Apply all D1 migration SQL files in order against local Miniflare D1
    const migrationsDir = path.resolve(process.cwd(), 'drizzle/migrations')
    const migrationFiles = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort()

    for (const file of migrationFiles) {
      const migrationSql = fs.readFileSync(path.join(migrationsDir, file), 'utf8')
      const statements = migrationSql
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter(Boolean)

      for (const stmt of statements) {
        await env.DB.prepare(stmt).run()
      }
    }
  })

  afterAll(async () => {
    globalThis.fetch = originalFetch
    if (disposeProxy) await disposeProxy()
    if (tmpPersistDir && fs.existsSync(tmpPersistDir)) {
      fs.rmSync(tmpPersistDir, { recursive: true, force: true })
    }
  })

  beforeEach(() => {
    emailFailureQueue = []
    mockGoogleNonce = undefined
  })

  async function registerAndVerifyUser(params: {
    name: string
    email: string
    password: string
    username?: string
    ip?: string
  }): Promise<{ verifyRes: Response; cookie: string }> {
    const startIdx = capturedEmails.length
    const regRes = await callApi('/api/auth/otp/register', {
      method: 'POST',
      ip: params.ip,
      body: {
        name: params.name,
        email: params.email,
        password: params.password,
        confirmPassword: params.password,
        ...(params.username ? { username: params.username } : {}),
      },
    })
    expect(regRes.status).toBe(201)
    const sent = capturedEmails.slice(startIdx).find((m) => m.to.includes(params.email.toLowerCase()))
    expect(sent?.otp).toMatch(/^\d{6}$/)

    const verifyRes = await callApi('/api/auth/otp/verify', {
      method: 'POST',
      ip: params.ip,
      body: { email: params.email, otp: sent!.otp },
    })
    expect(verifyRes.status).toBe(200)
    const rawCookies = getSetCookies(verifyRes)
    expect(rawCookies.some((c) => c.toLowerCase().includes('httponly'))).toBe(true)
    return { verifyRes, cookie: extractCookieHeader(rawCookies) }
  }

  async function callApi(
    pathname: string,
    options: {
      method?: string
      body?: unknown
      cookie?: string
      origin?: string
      ip?: string
    } = {}
  ): Promise<Response> {
    const headers = new Headers()
    if (options.body !== undefined) {
      headers.set('Content-Type', 'application/json')
    }
    if (options.cookie) {
      headers.set('Cookie', options.cookie)
    }
    if (options.ip) {
      headers.set('cf-connecting-ip', options.ip)
    }
    if (options.origin !== undefined) {
      if (options.origin !== '') headers.set('Origin', options.origin)
    } else if ((options.method ?? 'GET') !== 'GET') {
      headers.set('Origin', 'http://localhost:5173')
    }

    const req = new Request(`http://localhost:5173${pathname}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })

    return app.fetch(req, env)
  }

  it('matches Better Auth core, username, and rateLimit schema definitions', async () => {
    const auth = createAuth(env, 'http://localhost:5173')
    const tables = getAuthTables(auth.options)
    for (const [modelKey, tableDef] of Object.entries(tables)) {
      const drizzleTable = (schema as Record<string, any>)[modelKey]
      expect(drizzleTable, `Missing schema table for ${modelKey}`).toBeDefined()
      const columns = Object.keys(getTableColumns(drizzleTable))
      for (const fieldKey of Object.keys(tableDef.fields)) {
        expect(columns, `Missing column ${modelKey}.${fieldKey}`).toContain(fieldKey)
      }
    }
  })

  it('rejects unauthenticated access and untrusted mutation origins', async () => {
    const health = await callApi('/api/health')
    expect(health.status).toBe(200)
    expect(await health.json()).toMatchObject({ ok: true, database: 'd1' })

    const unauthHabits = await callApi('/api/habits')
    expect(unauthHabits.status).toBe(401)

    const unauthProfile = await callApi('/api/profile')
    expect(unauthProfile.status).toBe(401)

    const csrfBlocked = await callApi('/api/habits', {
      method: 'POST',
      origin: 'https://malicious.example.com',
      body: { name: 'Hack' },
    })
    expect(csrfBlocked.status).toBe(403)

    const crossSiteReq = new Request('http://localhost:5173/api/habits', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Sec-Fetch-Site': 'cross-site',
      },
      body: JSON.stringify({ name: 'Hack' }),
    })
    expect((await app.fetch(crossSiteReq, env)).status).toBe(403)
  })

  it('exposes configured OAuth capability flags without leaking secrets and builds Google/GitHub OAuth redirects', async () => {
    const providersRes = await callApi('/api/auth/providers')
    expect(providersRes.status).toBe(200)
    const providersBody = (await providersRes.json()) as Record<string, unknown>
    expect(providersBody).toEqual({
      google: true,
      github: true,
      demoEnabled: true,
    })
    expect(JSON.stringify(providersBody)).not.toContain('test-google-client-secret')
    expect(JSON.stringify(providersBody)).not.toContain('test-github-client-secret')

    const googleRes = await callApi('/api/auth/sign-in/social', {
      method: 'POST',
      body: { provider: 'google', callbackURL: '/app' },
    })
    expect(googleRes.status).toBe(200)
    const googleData = (await googleRes.json()) as { url?: string; redirect?: boolean }
    expect(googleData.url).toContain('accounts.google.com')
    expect(googleData.url).toContain('client_id=test-google-client-id')

    const githubRes = await callApi('/api/auth/sign-in/social', {
      method: 'POST',
      body: { provider: 'github', callbackURL: '/app' },
    })
    expect(githubRes.status).toBe(200)
    const githubData = (await githubRes.json()) as { url?: string; redirect?: boolean }
    expect(githubData.url).toContain('github.com/login/oauth/authorize')
    expect(githubData.url).toContain('client_id=test-github-client-id')
  })

  it('supports sign up, HttpOnly cookies, logout, login, habits/completions CRUD, focus, settings, and strict user isolation', async () => {
    // 1. User A Sign Up + Email OTP Verification
    const { cookie: initialCookieA } = await registerAndVerifyUser({
      email: 'alice@pulse.test',
      password: 'password123',
      name: 'Alice',
      username: 'alice_dev',
      ip: '198.51.100.1',
    })
    let cookieA = initialCookieA

    // Verify User A profile
    const profileA1 = await callApi('/api/profile', { cookie: cookieA })
    expect(profileA1.status).toBe(200)
    const pA = (await profileA1.json()) as { user: { id: string; username: string } }
    expect(pA.user.username).toBe('alice_dev')

    // 2. Create Habit (ignoring any spoofed userId in payload)
    const createHabitRes = await callApi('/api/habits', {
      method: 'POST',
      cookie: cookieA,
      body: {
        userId: 'spoofed-id',
        name: 'Morning Run',
        category: 'fitness',
        icon: '🏃',
        accentColor: '#C7F36B',
        type: 'boolean',
        targetValue: 1,
        unit: 'session',
        frequency: 'daily',
        selectedDays: [0, 1, 2, 3, 4, 5, 6],
        timezone: 'UTC',
        startDate: '2026-11-01',
        restDays: [],
        privacy: 'friends',
        tags: ['fitness'],
      },
    })
    expect(createHabitRes.status).toBe(201)
    const createdHabit = ((await createHabitRes.json()) as { habit: { id: string; userId: string } }).habit
    expect(createdHabit.userId).toBe(pA.user.id)

    // 3. Log Completion & Toggle Off
    const todayStr = new Date().toISOString().split('T')[0]
    const compRes = await callApi('/api/completions', {
      method: 'POST',
      cookie: cookieA,
      body: { habitId: createdHabit.id, date: todayStr, value: 1 },
    })
    expect(compRes.status).toBe(201)

    const compsList1 = (await (await callApi('/api/completions', { cookie: cookieA })).json()) as {
      completions: unknown[]
    }
    expect(compsList1.completions).toHaveLength(1)

    // Toggle boolean off with value: 0 clears completion
    const clearRes = await callApi('/api/completions', {
      method: 'POST',
      cookie: cookieA,
      body: { habitId: createdHabit.id, date: todayStr, value: 0 },
    })
    expect(clearRes.status).toBe(200)
    const compsList2 = (await (await callApi('/api/completions', { cookie: cookieA })).json()) as {
      completions: unknown[]
    }
    expect(compsList2.completions).toHaveLength(0)

    // Log again to verify persistence across logout/login
    await callApi('/api/completions', {
      method: 'POST',
      cookie: cookieA,
      body: { habitId: createdHabit.id, date: todayStr, value: 1 },
    })

    // 4. Focus Session -> Complete 60m -> Unlocks Deep Focus achievement
    const focusCreate = await callApi('/api/focus', {
      method: 'POST',
      cookie: cookieA,
      body: { title: 'Deep Code', duration: 3600, habitId: createdHabit.id },
    })
    expect(focusCreate.status).toBe(201)
    const focusId = ((await focusCreate.json()) as { session: { id: string } }).session.id

    const focusComplete = await callApi(`/api/focus/${focusId}`, {
      method: 'PATCH',
      cookie: cookieA,
      body: { status: 'completed', elapsed: 3600, completedAt: new Date().toISOString() },
    })
    expect(focusComplete.status).toBe(200)

    const achRes = (await (await callApi('/api/achievements', { cookie: cookieA })).json()) as {
      achievements: Array<{ id: string; earnedAt?: string }>
    }
    expect(achRes.achievements.find((a) => a.id === 'first-habit')?.earnedAt).toBeTruthy()
    expect(achRes.achievements.find((a) => a.id === 'first-checkin')?.earnedAt).toBeTruthy()
    expect(achRes.achievements.find((a) => a.id === 'focus-hour')?.earnedAt).toBeTruthy()

    // 5. Update Profile Settings (timezone & ghostMode)
    const patchProfile = await callApi('/api/profile', {
      method: 'PATCH',
      cookie: cookieA,
      body: { displayName: 'Alice M', timezone: 'Asia/Kolkata', ghostMode: true },
    })
    expect(patchProfile.status).toBe(200)

    // 6. Logout and Verify Session Revoked
    const logoutA = await callApi('/api/auth/sign-out', {
      method: 'POST',
      cookie: cookieA,
      body: {},
    })
    expect(logoutA.status).toBe(200)

    const profileAfterLogout = await callApi('/api/profile', { cookie: cookieA })
    expect(profileAfterLogout.status).toBe(401)

    // 7. Reject wrong password & Login again with valid password -> Data survives!
    const badLogin = await callApi('/api/auth/sign-in/email', {
      method: 'POST',
      body: { email: 'alice@pulse.test', password: 'wrong-password' },
    })
    expect(badLogin.ok).toBe(false)

    const loginA = await callApi('/api/auth/sign-in/email', {
      method: 'POST',
      body: { email: 'alice@pulse.test', password: 'password123' },
    })
    expect(loginA.status).toBe(200)
    cookieA = extractCookieHeader(getSetCookies(loginA))

    const profileRelogin = (await (await callApi('/api/profile', { cookie: cookieA })).json()) as {
      user: { displayName: string; timezone: string; ghostMode: boolean }
    }
    expect(profileRelogin.user.displayName).toBe('Alice M')
    expect(profileRelogin.user.timezone).toBe('Asia/Kolkata')
    expect(profileRelogin.user.ghostMode).toBe(true)

    const habitsRelogin = (await (await callApi('/api/habits', { cookie: cookieA })).json()) as {
      habits: unknown[]
    }
    expect(habitsRelogin.habits).toHaveLength(1)

    // 8. User B Isolation + Friendships + Challenges + Communities
    const { cookie: cookieB } = await registerAndVerifyUser({
      email: 'bob@pulse.test',
      password: 'password123',
      name: 'Bob',
      username: 'bob_fit',
      ip: '198.51.100.2',
    })

    // User B cannot see or mutate User A's habits
    const bobHabits = (await (await callApi('/api/habits', { cookie: cookieB })).json()) as {
      habits: unknown[]
    }
    expect(bobHabits.habits).toHaveLength(0)

    const bobDeleteAliceHabit = await callApi(`/api/habits/${createdHabit.id}`, {
      method: 'DELETE',
      cookie: cookieB,
    })
    expect(bobDeleteAliceHabit.status).toBe(404)

    // Friend request flow: Bob sends to Alice -> Alice sees pending_received -> Alice accepts
    const addFriendRes = await callApi('/api/friends', {
      method: 'POST',
      cookie: cookieB,
      body: { username: 'alice_dev' },
    })
    expect(addFriendRes.status).toBe(201)
    const friendshipId = ((await addFriendRes.json()) as { friend: { id: string } }).friend.id

    const aliceFriends1 = (await (await callApi('/api/friends', { cookie: cookieA })).json()) as {
      friends: Array<{ id: string; status: string }>
    }
    expect(aliceFriends1.friends[0]?.status).toBe('pending_received')

    // Bob cannot accept his own request (only addressee Alice can)
    const bobAcceptSelf = await callApi(`/api/friends/${friendshipId}`, {
      method: 'PATCH',
      cookie: cookieB,
      body: { status: 'accepted' },
    })
    expect(bobAcceptSelf.status).toBe(403)

    const aliceAccept = await callApi(`/api/friends/${friendshipId}`, {
      method: 'PATCH',
      cookie: cookieA,
      body: { status: 'accepted' },
    })
    expect(aliceAccept.status).toBe(200)

    // Alice has ghostMode=true so Bob's feed must NOT show Alice's private/ghost-mode activity
    const bobFeed = (await (await callApi('/api/feed', { cookie: cookieB })).json()) as {
      feed: Array<{ userId: string }>
    }
    expect(bobFeed.feed.some((item) => item.userId === pA.user.id)).toBe(false)

    // Challenge & Community persistence
    const chalRes = await callApi('/api/challenges', {
      method: 'POST',
      cookie: cookieA,
      body: {
        title: '7-Day Sprint',
        description: 'Run daily',
        habitType: 'boolean',
        targetPerDay: 1,
        unit: 'session',
        durationDays: 7,
        startDate: todayStr,
        endDate: todayStr,
        privacy: 'public',
      },
    })
    expect(chalRes.status).toBe(201)
    const challengeId = ((await chalRes.json()) as { challenge: { id: string } }).challenge.id

    const bobLogChal = await callApi(`/api/challenges/${challengeId}/log`, {
      method: 'POST',
      cookie: cookieB,
    })
    expect(bobLogChal.status).toBe(200)
    expect(((await bobLogChal.json()) as { daysCompleted: number }).daysCompleted).toBe(1)

    const commRes = await callApi('/api/communities', {
      method: 'POST',
      cookie: cookieA,
      body: { name: 'Builders', description: 'Daily shipping pod', privacy: 'open' },
    })
    expect(commRes.status).toBe(201)
    const commId = ((await commRes.json()) as { community: { id: string } }).community.id

    const bobJoinComm = await callApi(`/api/communities/${commId}/toggle`, {
      method: 'POST',
      cookie: cookieB,
    })
    expect(bobJoinComm.status).toBe(200)
    expect(await bobJoinComm.json()).toEqual({ communityId: commId, joined: true, memberCount: 2 })
  })

  it('creates an isolated demo session when enabled and blocks demo auth when disabled in production', async () => {
    const demoRes = await callApi('/api/auth/demo', { method: 'POST' })
    expect(demoRes.status).toBe(200)
    const demoCookie = extractCookieHeader(getSetCookies(demoRes))
    expect(demoCookie).toContain('better-auth')

    const demoHabits = (await (await callApi('/api/habits', { cookie: demoCookie })).json()) as {
      habits: unknown[]
    }
    expect(demoHabits.habits).toHaveLength(6)

    // Verify production mode (ALLOW_DEMO_AUTH = 'false' + https BETTER_AUTH_URL)
    const prodEnv: WorkerEnv = {
      ...env,
      ALLOW_DEMO_AUTH: 'false',
      BETTER_AUTH_URL: 'https://pulse-habit.in',
      TRUSTED_ORIGINS: undefined,
    }

    const prodProviders = await app.fetch(
      new Request('https://pulse-habit.in/api/auth/providers'),
      prodEnv
    )
    expect(prodProviders.status).toBe(200)
    expect(await prodProviders.json()).toEqual({
      google: true,
      github: true,
      demoEnabled: false,
    })

    const prodDemo = await app.fetch(
      new Request('https://pulse-habit.in/api/auth/demo', {
        method: 'POST',
        headers: { Origin: 'https://pulse-habit.in' },
      }),
      prodEnv
    )
    expect(prodDemo.status).toBe(403)

    const prodOauth = await app.fetch(
      new Request('https://pulse-habit.in/api/auth/sign-in/social', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://pulse-habit.in',
          'cf-connecting-ip': '198.51.100.77',
        },
        body: JSON.stringify({ provider: 'google', callbackURL: '/app' }),
      }),
      prodEnv
    )
    expect(prodOauth.status).toBe(200)
    const prodGoogleBody = (await prodOauth.json()) as { url?: string }
    const prodGoogleUrl = new URL(prodGoogleBody.url!)
    expect(prodGoogleUrl.searchParams.get('redirect_uri')).toBe(
      'https://pulse-habit.in/api/auth/callback/google'
    )
    const setCookies = getSetCookies(prodOauth)
    expect(setCookies.some((c) => c.includes('HttpOnly') && c.includes('Secure') && c.includes('SameSite=Lax'))).toBe(
      true
    )

    const prodGithubOauth = await app.fetch(
      new Request('https://pulse-habit.in/api/auth/sign-in/social', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://pulse-habit.in',
          'cf-connecting-ip': '198.51.100.78',
        },
        body: JSON.stringify({ provider: 'github', callbackURL: '/app' }),
      }),
      prodEnv
    )
    expect(prodGithubOauth.status).toBe(200)
    const prodGithubBody = (await prodGithubOauth.json()) as { url?: string }
    const prodGithubUrl = new URL(prodGithubBody.url!)
    expect(prodGithubUrl.searchParams.get('redirect_uri')).toBe(
      'https://pulse-habit.in/api/auth/callback/github'
    )
  })

  it('loads and clears ONLY demo data while preserving all real user records and isolating users', async () => {
    // Reject unauthenticated demo workspace operations
    expect((await callApi('/api/workspace/demo-status')).status).toBe(401)
    expect((await callApi('/api/workspace/seed', { method: 'POST' })).status).toBe(401)
    expect((await callApi('/api/workspace/demo', { method: 'DELETE' })).status).toBe(401)

    // Register User C (real account with real data)
    const { cookie: cookieC } = await registerAndVerifyUser({
      email: 'carol@pulse.test',
      password: 'password123',
      name: 'Carol',
      username: 'carol_real',
      ip: '203.0.113.10',
    })

    // Initial demo status is false and never auto-loaded
    const initialStatus = (await (
      await callApi('/api/workspace/demo-status', { cookie: cookieC })
    ).json()) as { hasDemoData: boolean }
    expect(initialStatus.hasDemoData).toBe(false)

    // Create real user records across domain tables
    const todayStr = new Date().toISOString().split('T')[0]
    const realHabitRes = await callApi('/api/habits', {
      method: 'POST',
      cookie: cookieC,
      body: {
        name: 'Real Morning Walk',
        category: 'fitness',
        type: 'boolean',
        targetValue: 1,
        unit: 'walk',
        frequency: 'daily',
        selectedDays: [0, 1, 2, 3, 4, 5, 6],
        startDate: '2025-01-01',
      },
    })
    expect(realHabitRes.status).toBe(201)
    const realHabit = ((await realHabitRes.json()) as { habit: { id: string; isDemo: boolean } }).habit
    expect(realHabit.isDemo).toBe(false)

    await callApi('/api/completions', {
      method: 'POST',
      cookie: cookieC,
      body: { habitId: realHabit.id, date: todayStr, value: 1 },
    })

    const realFocusCreate = await callApi('/api/focus', {
      method: 'POST',
      cookie: cookieC,
      body: { title: 'Real Planning Sprint', duration: 3600, habitId: realHabit.id },
    })
    const realFocusId = ((await realFocusCreate.json()) as { session: { id: string } }).session.id
    await callApi(`/api/focus/${realFocusId}`, {
      method: 'PATCH',
      cookie: cookieC,
      body: { status: 'completed', elapsed: 3600, completedAt: new Date().toISOString() },
    })

    const realChallengeRes = await callApi('/api/challenges', {
      method: 'POST',
      cookie: cookieC,
      body: {
        title: 'Real 7-Day Walk',
        description: 'Real challenge owned by Carol',
        habitType: 'boolean',
        targetPerDay: 1,
        unit: 'walk',
        durationDays: 7,
        startDate: todayStr,
        endDate: todayStr,
        privacy: 'private',
      },
    })
    expect(realChallengeRes.status).toBe(201)
    const realChallengeId = ((await realChallengeRes.json()) as { challenge: { id: string } }).challenge.id

    const realCommRes = await callApi('/api/communities', {
      method: 'POST',
      cookie: cookieC,
      body: { name: 'Real Walkers', description: 'Private real pod', privacy: 'invite_only' },
    })
    expect(realCommRes.status).toBe(201)
    const realCommId = ((await realCommRes.json()) as { community: { id: string } }).community.id

    // Trigger real achievement sync (first-habit, first-checkin, focus-hour)
    await callApi('/api/achievements', { cookie: cookieC })

    // Load Demo Data alongside Carol's existing real data
    const seedRes = await callApi('/api/workspace/seed', { method: 'POST', cookie: cookieC })
    expect(seedRes.status).toBe(200)
    const seedJson = (await seedRes.json()) as {
      seeded: boolean
      demoStatus: { hasDemoData: boolean; counts: { habits: number } }
    }
    expect(seedJson.seeded).toBe(true)
    expect(seedJson.demoStatus.hasDemoData).toBe(true)
    expect(seedJson.demoStatus.counts.habits).toBe(6)

    // Second seed is idempotent while demo data is already loaded
    const seedAgainJson = (await (
      await callApi('/api/workspace/seed', { method: 'POST', cookie: cookieC })
    ).json()) as { seeded: boolean; alreadyLoaded?: boolean }
    expect(seedAgainJson.seeded).toBe(false)
    expect(seedAgainJson.alreadyLoaded).toBe(true)

    // Verify real + demo records coexist and are distinguishable via isDemo
    const mixedHabits = (await (await callApi('/api/habits', { cookie: cookieC })).json()) as {
      habits: Array<{ id: string; isDemo: boolean }>
    }
    expect(mixedHabits.habits).toHaveLength(7)
    expect(mixedHabits.habits.filter((h) => !h.isDemo).map((h) => h.id)).toEqual([realHabit.id])
    expect(mixedHabits.habits.filter((h) => h.isDemo)).toHaveLength(6)

    // Register User D and confirm User D cannot clear Carol's demo data
    const { cookie: cookieD } = await registerAndVerifyUser({
      email: 'dave@pulse.test',
      password: 'password123',
      name: 'Dave',
      username: 'dave_iso',
      ip: '203.0.113.20',
    })
    const daveClearRes = await callApi('/api/workspace/demo', { method: 'DELETE', cookie: cookieD })
    const daveClear = (await daveClearRes.json()) as { cleared: boolean; clearedCount: number }
    expect(daveClearRes.status).toBe(200)
    expect(daveClear.cleared).toBe(false)
    expect(daveClear.clearedCount).toBe(0)

    // Carol's demo data is still present
    const carolBeforeClear = (await (
      await callApi('/api/workspace/demo-status', { cookie: cookieC })
    ).json()) as { hasDemoData: boolean }
    expect(carolBeforeClear.hasDemoData).toBe(true)

    // Clear ONLY Carol's demo data
    const clearRes = await callApi('/api/workspace/demo', { method: 'DELETE', cookie: cookieC })
    expect(clearRes.status).toBe(200)
    const clearJson = (await clearRes.json()) as {
      cleared: boolean
      clearedCount: number
      demoStatus: { hasDemoData: boolean }
    }
    expect(clearJson.cleared).toBe(true)
    expect(clearJson.clearedCount).toBeGreaterThan(0)
    expect(clearJson.demoStatus.hasDemoData).toBe(false)

    // Verify ALL real records survived and demo records are gone
    const [afterHabits, afterComps, afterFocus, afterChallenges, afterCommunities, afterAchievements] =
      (await Promise.all([
        (await callApi('/api/habits', { cookie: cookieC })).json(),
        (await callApi('/api/completions', { cookie: cookieC })).json(),
        (await callApi('/api/focus', { cookie: cookieC })).json(),
        (await callApi('/api/challenges', { cookie: cookieC })).json(),
        (await callApi('/api/communities', { cookie: cookieC })).json(),
        (await callApi('/api/achievements', { cookie: cookieC })).json(),
      ])) as [
        { habits: Array<{ id: string; isDemo: boolean }> },
        { completions: Array<{ habitId: string; isDemo: boolean }> },
        { sessions: Array<{ id: string; isDemo: boolean }> },
        { challenges: Array<{ id: string; isDemo: boolean }> },
        { communities: Array<{ id: string; isDemo: boolean }> },
        { achievements: Array<{ id: string; earnedAt?: string }> },
      ]

    expect(afterHabits.habits).toHaveLength(1)
    expect(afterHabits.habits[0]?.id).toBe(realHabit.id)
    expect(afterComps.completions).toHaveLength(1)
    expect(afterComps.completions[0]?.habitId).toBe(realHabit.id)
    expect(afterFocus.sessions).toHaveLength(1)
    expect(afterFocus.sessions[0]?.id).toBe(realFocusId)
    expect(afterChallenges.challenges.map((c) => c.id)).toContain(realChallengeId)
    expect(afterChallenges.challenges.every((c) => !c.isDemo)).toBe(true)
    expect(afterCommunities.communities.map((c) => c.id)).toContain(realCommId)
    expect(afterCommunities.communities.every((c) => !c.isDemo)).toBe(true)
    expect(afterAchievements.achievements.find((a) => a.id === 'first-habit')?.earnedAt).toBeTruthy()
    expect(afterAchievements.achievements.find((a) => a.id === 'first-checkin')?.earnedAt).toBeTruthy()
    expect(afterAchievements.achievements.find((a) => a.id === 'focus-hour')?.earnedAt).toBeTruthy()
    expect(afterAchievements.achievements.find((a) => a.id === 'streak-7')?.earnedAt).toBeUndefined()
  })

  it('validates registration inputs, enforces email delivery failure atomicity, and prevents OTP leakage', async () => {
    const logSpy = vi.spyOn(console, 'log')
    const errSpy = vi.spyOn(console, 'error')

    // Invalid email
    const badEmail = await callApi('/api/auth/otp/register', {
      method: 'POST',
      ip: '198.51.100.30',
      body: { name: 'Eve', email: 'not-an-email', password: 'password123', confirmPassword: 'password123' },
    })
    expect(badEmail.status).toBe(400)

    // Weak password (< 8 chars)
    const weakPw = await callApi('/api/auth/otp/register', {
      method: 'POST',
      ip: '198.51.100.30',
      body: { name: 'Eve', email: 'eve@pulse.test', password: 'short', confirmPassword: 'short' },
    })
    expect(weakPw.status).toBe(400)

    // Password mismatch
    const mismatchPw = await callApi('/api/auth/otp/register', {
      method: 'POST',
      ip: '198.51.100.30',
      body: { name: 'Eve', email: 'eve@pulse.test', password: 'password123', confirmPassword: 'password999' },
    })
    expect(mismatchPw.status).toBe(400)

    // Missing email provider configuration returns 503 and rolls back unverified account
    const unconfiguredEnv: WorkerEnv = { ...env, RESEND_API_KEY: undefined, EMAIL_FROM: undefined }
    const noConfigRes = await app.fetch(
      new Request('http://localhost:5173/api/auth/otp/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          'cf-connecting-ip': '198.51.100.31',
        },
        body: JSON.stringify({
          name: 'Eve Missing Config',
          email: 'eve_noconfig@pulse.test',
          password: 'password123',
          confirmPassword: 'password123',
        }),
      }),
      unconfiguredEnv
    )
    expect(noConfigRes.status).toBe(503)

    // Provider non-retryable 422 failure immediately returns 502 and never claims OTP was sent
    emailFailureQueue = [{ status: 422, body: { message: 'Invalid sender' } }]
    const failDeliveryRes = await callApi('/api/auth/otp/register', {
      method: 'POST',
      ip: '198.51.100.32',
      body: {
        name: 'Eve Retry',
        email: 'eve_retry@pulse.test',
        password: 'password123',
        confirmPassword: 'password123',
      },
    })
    expect(failDeliveryRes.status).toBe(502)

    // Transient 500 followed by 200 succeeds via retry using same Idempotency-Key
    emailFailureQueue = [{ status: 500, body: { message: 'Resend transient error' } }]
    const beforeCount = capturedEmails.length
    const okReg = await callApi('/api/auth/otp/register', {
      method: 'POST',
      ip: '198.51.100.32',
      body: {
        name: 'Eve Retry',
        email: 'eve_retry@pulse.test',
        password: 'password123',
        confirmPassword: 'password123',
      },
    })
    expect(okReg.status).toBe(201)
    expect(getSetCookies(okReg)).toHaveLength(0) // Never issue session before OTP verification
    const regJson = (await okReg.json()) as Record<string, unknown>
    expect(regJson.pendingVerification).toBe(true)

    const delivered = capturedEmails[beforeCount]
    expect(delivered?.to).toEqual(['eve_retry@pulse.test'])
    expect(delivered?.from).toBe('Pulse Habit <verify@pulse.test>')
    expect(delivered?.authorization).toBe('Bearer re_test_1234567890')
    expect(delivered?.idempotencyKey).toMatch(/^otp-verification\//)
    expect(delivered?.html).toContain('PULSE HABIT')
    expect(delivered?.html).toContain('5 minutes')
    expect(delivered?.html).toContain('Never share this code')
    expect(delivered?.otp).toMatch(/^\d{6}$/)

    // OTP never appears in HTTP response or server logs or plaintext in D1
    expect(JSON.stringify(regJson)).not.toContain(delivered!.otp!)
    const dbOtpRow = await env.DB.prepare('SELECT otp_hash FROM email_otps WHERE email = ?')
      .bind('eve_retry@pulse.test')
      .first<{ otp_hash: string }>()
    expect(dbOtpRow?.otp_hash).toBeTruthy()
    expect(dbOtpRow?.otp_hash).not.toContain(delivered!.otp!)
    expect(dbOtpRow?.otp_hash).toMatch(/^[0-9a-f]{32}:[0-9a-f]{64}$/)

    // Unverified user cannot log in via email OR username and cannot access protected endpoints
    const unverifiedEmailLogin = await callApi('/api/auth/sign-in/email', {
      method: 'POST',
      ip: '198.51.100.32',
      body: { email: 'eve_retry@pulse.test', password: 'password123' },
    })
    expect(unverifiedEmailLogin.status).toBe(403)

    // Raw /api/auth/sign-up/email is blocked so manual signups cannot bypass Resend OTP verification
    const rawSignup = await callApi('/api/auth/sign-up/email', {
      method: 'POST',
      ip: '198.51.100.33',
      body: {
        email: 'raw_bypass@pulse.test',
        password: 'password123',
        name: 'Raw User',
        username: 'raw_bypass_user',
        displayUsername: 'raw_bypass_user',
      },
    })
    expect(rawSignup.status).toBe(403)
    expect(getSetCookies(rawSignup)).toHaveLength(0)
    const rawLogin = await callApi('/api/auth/sign-in/email', {
      method: 'POST',
      ip: '198.51.100.33',
      body: { email: 'raw_bypass@pulse.test', password: 'password123' },
    })
    expect([401, 403]).toContain(rawLogin.status)
    const rawUsernameLogin = await callApi('/api/auth/sign-in/username', {
      method: 'POST',
      ip: '198.51.100.33',
      body: { username: 'raw_bypass_user', password: 'password123' },
    })
    expect([401, 403]).toContain(rawUsernameLogin.status)
    // Verify OTP for eve_retry continues cleanly below...

    // Verify Eve with OTP -> creates session -> allows login and rejects duplicate registration
    const verifyOk = await callApi('/api/auth/otp/verify', {
      method: 'POST',
      ip: '198.51.100.32',
      body: { email: 'eve_retry@pulse.test', otp: delivered!.otp },
    })
    expect(verifyOk.status).toBe(200)
    const eveCookie = extractCookieHeader(getSetCookies(verifyOk))
    expect((await callApi('/api/habits', { cookie: eveCookie })).status).toBe(200)

    // Duplicate email against already-verified account is rejected 409
    const duplicateReg = await callApi('/api/auth/otp/register', {
      method: 'POST',
      ip: '198.51.100.32',
      body: {
        name: 'Duplicate',
        email: 'eve_retry@pulse.test',
        password: 'password123',
        confirmPassword: 'password123',
      },
    })
    expect(duplicateReg.status).toBe(409)

    // Reused OTP is rejected
    const reuseRes = await callApi('/api/auth/otp/verify', {
      method: 'POST',
      ip: '198.51.100.32',
      body: { email: 'eve_retry@pulse.test', otp: delivered!.otp },
    })
    expect(reuseRes.status).toBe(400)

    // Verified login succeeds after logout
    await callApi('/api/auth/sign-out', { method: 'POST', cookie: eveCookie, body: {} })
    const verifiedLogin = await callApi('/api/auth/sign-in/email', {
      method: 'POST',
      ip: '198.51.100.32',
      body: { email: 'eve_retry@pulse.test', password: 'password123' },
    })
    expect(verifiedLogin.status).toBe(200)

    // Confirm OTP never leaked into console logs
    const allLogs = [
      ...logSpy.mock.calls.flat().map(String),
      ...errSpy.mock.calls.flat().map(String),
    ].join('\n')
    expect(allLogs).not.toContain(delivered!.otp!)
    logSpy.mockRestore()
    errSpy.mockRestore()
  })

  it('enforces 5-attempt lockout, 5-min expiry, 60s resend cooldown, invalidation, concurrency, and anti-enumeration', async () => {
    // 1. Register Frank
    const idx1 = capturedEmails.length
    const regFrank = await callApi('/api/auth/otp/register', {
      method: 'POST',
      ip: '198.51.100.40',
      body: { name: 'Frank Sec', email: 'frank@pulse.test', password: 'password123', confirmPassword: 'password123' },
    })
    expect(regFrank.status).toBe(201)
    const otp1 = capturedEmails[idx1]!.otp!
    const wrongOtp = otp1 === '000000' ? '111111' : '000000'

    // 2. 5 wrong attempts lock out otp1 (4 incorrect -> 5th hits lockout)
    for (let i = 1; i <= 4; i++) {
      const attempt = await callApi('/api/auth/otp/verify', {
        method: 'POST',
        ip: '198.51.100.40',
        body: { email: 'frank@pulse.test', otp: wrongOtp },
      })
      expect(attempt.status).toBe(400)
    }
    const fifthAttempt = await callApi('/api/auth/otp/verify', {
      method: 'POST',
      ip: '198.51.100.40',
      body: { email: 'frank@pulse.test', otp: wrongOtp },
    })
    expect(fifthAttempt.status).toBe(429)

    // Even submitting correct otp1 after 5 attempts fails
    const postLockout = await callApi('/api/auth/otp/verify', {
      method: 'POST',
      ip: '198.51.100.40',
      body: { email: 'frank@pulse.test', otp: otp1 },
    })
    expect(postLockout.status).toBe(400)

    // 3. Immediate resend within 60s blocked with 429
    const earlyResend = await callApi('/api/auth/otp/resend', {
      method: 'POST',
      ip: '198.51.100.40',
      body: { email: 'frank@pulse.test' },
    })
    expect(earlyResend.status).toBe(429)

    // Simulate >60s elapsed on last_sent_at in D1 -> resend succeeds and invalidates any old code
    await env.DB.prepare('UPDATE email_otps SET last_sent_at = ? WHERE email = ?')
      .bind(Date.now() - 65_000, 'frank@pulse.test')
      .run()

    const idx2 = capturedEmails.length
    const validResend = await callApi('/api/auth/otp/resend', {
      method: 'POST',
      ip: '198.51.100.40',
      body: { email: 'frank@pulse.test' },
    })
    expect(validResend.status).toBe(200)
    const otp2 = capturedEmails[idx2]!.otp!
    expect(otp2).toMatch(/^\d{6}$/)

    // Old otp1 cannot verify even after resend
    const oldOtpAttempt = await callApi('/api/auth/otp/verify', {
      method: 'POST',
      ip: '198.51.100.40',
      body: { email: 'frank@pulse.test', otp: otp1 },
    })
    expect(oldOtpAttempt.status).toBe(400)

    // 4. Test expiration (force otp2 expires_at into the past)
    await env.DB.prepare('UPDATE email_otps SET expires_at = ? WHERE email = ? AND consumed_at IS NULL')
      .bind(Date.now() - 5_000, 'frank@pulse.test')
      .run()
    const expiredRes = await callApi('/api/auth/otp/verify', {
      method: 'POST',
      ip: '198.51.100.40',
      body: { email: 'frank@pulse.test', otp: otp2 },
    })
    expect(expiredRes.status).toBe(400)
    expect(((await expiredRes.json()) as { error: string }).error.toLowerCase()).toContain('expired')

    // Backdate cooldown and issue otp3, then test concurrent verification race condition
    await env.DB.prepare('UPDATE email_otps SET last_sent_at = ? WHERE email = ?')
      .bind(Date.now() - 65_000, 'frank@pulse.test')
      .run()
    const idx3 = capturedEmails.length
    const resend3 = await callApi('/api/auth/otp/resend', {
      method: 'POST',
      ip: '198.51.100.41',
      body: { email: 'frank@pulse.test' },
    })
    expect(resend3.status).toBe(200)
    const otp3 = capturedEmails[idx3]!.otp!

    const [race1, race2] = await Promise.all([
      callApi('/api/auth/otp/verify', {
        method: 'POST',
        ip: '198.51.100.41',
        body: { email: 'frank@pulse.test', otp: otp3 },
      }),
      callApi('/api/auth/otp/verify', {
        method: 'POST',
        ip: '198.51.100.42',
        body: { email: 'frank@pulse.test', otp: otp3 },
      }),
    ])
    const raceStatuses = [race1.status, race2.status].sort((a, b) => a - b)
    expect(raceStatuses).toEqual([200, 400])

    // 5. Anti-enumeration: resend on nonexistent email returns generic 200 without sending email
    const emailsBeforeNonexistent = capturedEmails.length
    const enumRes = await callApi('/api/auth/otp/resend', {
      method: 'POST',
      ip: '198.51.100.43',
      body: { email: 'nobody_unknown@pulse.test' },
    })
    expect(enumRes.status).toBe(200)
    expect(capturedEmails.length).toBe(emailsBeforeNonexistent)
  })

  it('persists, resumes, validates, and completes multi-step user onboarding while preventing premature bypasses', async () => {
    const { cookie } = await registerAndVerifyUser({
      name: 'Grace Onboarding',
      email: 'grace_onboard@pulse.test',
      password: 'Password123!',
      username: 'grace_onboard',
      ip: '198.51.100.55',
    })

    // 1. New verified user starts un-onboarded at step 0
    const initialRes = await callApi('/api/onboarding', { cookie })
    expect(initialRes.status).toBe(200)
    const initialJson = (await initialRes.json()) as {
      user: { onboarded: boolean; onboardingStep: number; username: string }
    }
    expect(initialJson.user.onboarded).toBe(false)
    expect(initialJson.user.onboardingStep).toBe(0)

    // 2. Direct profile PATCH cannot flip onboarded=true
    const profileBypass = await callApi('/api/profile', {
      method: 'PATCH',
      cookie,
      body: { onboarded: true },
    })
    expect(profileBypass.status).toBe(400)

    // 3. Direct Better Auth update-user cannot flip onboarded=true (input: false)
    await callApi('/api/auth/update-user', {
      method: 'POST',
      cookie,
      body: { onboarded: true },
    })
    const stillPendingRes = await callApi('/api/onboarding', { cookie })
    const stillPending = (await stillPendingRes.json()) as { user: { onboarded: boolean } }
    expect(stillPending.user.onboarded).toBe(false)

    // 4. Premature completion at step 0 is rejected
    const earlyComplete = await callApi('/api/onboarding/complete', {
      method: 'POST',
      cookie,
      body: {},
    })
    expect(earlyComplete.status).toBe(400)

    // 5. Reject unsafe javascript: avatar URL and invalid timezone
    const badAvatar = await callApi('/api/onboarding/progress', {
      method: 'PATCH',
      cookie,
      body: { step: 2, avatarUrl: 'javascript:alert(1)' },
    })
    expect(badAvatar.status).toBe(400)

    const badTz = await callApi('/api/onboarding/progress', {
      method: 'PATCH',
      cookie,
      body: { step: 3, timezone: 'Mars/Olympus_Mons' },
    })
    expect(badTz.status).toBe(400)

    // 6. Username availability check detects both taken and free handles & blocks duplicate claims
    const takenCheck = await callApi('/api/onboarding/username-available?username=alice_dev', { cookie })
    expect(takenCheck.status).toBe(200)
    expect(((await takenCheck.json()) as { available: boolean }).available).toBe(false)

    const duplicateClaim = await callApi('/api/onboarding/progress', {
      method: 'PATCH',
      cookie,
      body: { step: 2, username: 'alice_dev' },
    })
    expect(duplicateClaim.status).toBe(409)

    const freeCheck = await callApi('/api/onboarding/username-available?username=grace_flow', { cookie })
    expect(freeCheck.status).toBe(200)
    expect(((await freeCheck.json()) as { available: boolean }).available).toBe(true)

    // 7. Save interrupted onboarding progress (step 1 -> 2 -> 3) & confirm resume state persists
    const step2Save = await callApi('/api/onboarding/progress', {
      method: 'PATCH',
      cookie,
      body: {
        step: 3,
        displayName: 'Grace Flow',
        username: 'grace_flow',
        avatarUrl: 'preset:lime-orbit',
        timezone: 'Asia/Kolkata',
        dailyHabitGoal: 4,
        dailyReminders: true,
        reminderTime: '20:30',
        habitInterests: ['health', 'learning'],
      },
    })
    expect(step2Save.status).toBe(200)

    const resumedRes = await callApi('/api/onboarding', { cookie })
    const resumed = (await resumedRes.json()) as {
      user: {
        onboarded: boolean
        onboardingStep: number
        timezone: string
        dailyHabitGoal: number
        habitInterests: string[]
        avatarUrl?: string
      }
    }
    expect(resumed.user.onboarded).toBe(false)
    expect(resumed.user.onboardingStep).toBe(3)
    expect(resumed.user.timezone).toBe('Asia/Kolkata')
    expect(resumed.user.dailyHabitGoal).toBe(4)
    expect(resumed.user.habitInterests).toEqual(['health', 'learning'])
    expect(resumed.user.avatarUrl).toBe('preset:lime-orbit')

    // 8. Complete onboarding with starter habits (must be real non-demo habits)
    const completeRes = await callApi('/api/onboarding/complete', {
      method: 'POST',
      cookie,
      body: {
        step: 5,
        notificationsEnabled: false,
        ghostMode: true,
        profileVisibility: 'private',
        activityVisibility: 'private',
        createStarterHabits: true,
      },
    })
    expect(completeRes.status).toBe(200)
    const completed = (await completeRes.json()) as {
      user: { onboarded: boolean; onboardingStep: number; ghostMode: boolean; profileVisibility: string }
      starterHabitsCreated: number
    }
    expect(completed.user.onboarded).toBe(true)
    expect(completed.user.onboardingStep).toBe(5)
    expect(completed.user.ghostMode).toBe(true)
    expect(completed.user.profileVisibility).toBe('private')
    expect(completed.starterHabitsCreated).toBe(2)

    const habitsRes = await callApi('/api/habits', { cookie })
    const habitsData = (await habitsRes.json()) as { habits: Array<{ isDemo: boolean; privacy: string }> }
    expect(habitsData.habits.length).toBe(2)
    expect(habitsData.habits.every((h) => h.isDemo === false && h.privacy === 'private')).toBe(true)
  })

  it('persists, updates, withdraws, and versions cookie consent cleanly without blocking authentication', async () => {
    // 1. Fresh visitor has no stored consent
    const initialRes = await callApi('/api/consent')
    expect(initialRes.status).toBe(200)
    const initialJson = (await initialRes.json()) as {
      currentPolicyVersion: string
      consent: unknown
    }
    expect(initialJson.currentPolicyVersion).toBe('2026-12-04.1')
    expect(initialJson.consent).toBeNull()

    // 2. Reject optional persists necessary=true + optional=false and sets consent cookies
    const rejectRes = await callApi('/api/consent', {
      method: 'POST',
      ip: '198.51.100.60',
      body: { functional: false, analytics: false, marketing: false, source: 'banner' },
    })
    expect(rejectRes.status).toBe(200)
    const rejectCookies = getSetCookies(rejectRes)
    expect(rejectCookies.some((c) => c.startsWith('pulse_consent_subject=') && c.includes('HttpOnly'))).toBe(true)
    expect(rejectCookies.some((c) => c.startsWith('pulse_cookie_consent='))).toBe(true)
    const anonCookie = extractCookieHeader(rejectCookies)

    const fetchedAnon = await callApi('/api/consent', { cookie: anonCookie })
    const fetchedAnonJson = (await fetchedAnon.json()) as {
      consent: { necessary: boolean; functional: boolean; analytics: boolean; marketing: boolean; needsRenewal: boolean }
    }
    expect(fetchedAnonJson.consent.necessary).toBe(true)
    expect(fetchedAnonJson.consent.functional).toBe(false)
    expect(fetchedAnonJson.consent.analytics).toBe(false)
    expect(fetchedAnonJson.consent.marketing).toBe(false)
    expect(fetchedAnonJson.consent.needsRenewal).toBe(false)

    // 3. Stale policy version triggers needsRenewal=true
    const staleCookie = `pulse_cookie_consent=${encodeURIComponent(
      JSON.stringify({ policyVersion: '2025-01-01', functional: true, analytics: false, marketing: false })
    )}`
    const staleRes = await callApi('/api/consent', { cookie: staleCookie })
    const staleJson = (await staleRes.json()) as { consent: { needsRenewal: boolean } }
    expect(staleJson.consent.needsRenewal).toBe(true)

    // 4. Authenticated user can grant and later withdraw optional consent without interfering with auth or other users
    const { cookie: userCookie } = await registerAndVerifyUser({
      name: 'Henry Consent',
      email: 'henry_consent@pulse.test',
      password: 'Password123!',
      username: 'henry_consent',
      ip: '198.51.100.61',
    })

    const grantRes = await callApi('/api/consent', {
      method: 'POST',
      cookie: userCookie,
      ip: '198.51.100.61',
      body: { functional: true, analytics: true, marketing: false, necessary: false, source: 'modal' },
    })
    expect(grantRes.status).toBe(200)
    const grantJson = (await grantRes.json()) as {
      consent: { necessary: boolean; functional: boolean; analytics: boolean; policyVersion: string }
    }
    expect(grantJson.consent.necessary).toBe(true)
    expect(grantJson.consent.functional).toBe(true)
    expect(grantJson.consent.analytics).toBe(true)

    const withdrawRes = await callApi('/api/consent', {
      method: 'POST',
      cookie: userCookie,
      ip: '198.51.100.61',
      body: { functional: false, analytics: false, marketing: false, source: 'settings' },
    })
    expect(withdrawRes.status).toBe(200)
    const afterWithdraw = (await (await callApi('/api/consent', { cookie: userCookie })).json()) as {
      consent: { necessary: boolean; functional: boolean; analytics: boolean; marketing: boolean; source: string }
    }
    expect(afterWithdraw.consent.necessary).toBe(true)
    expect(afterWithdraw.consent.functional).toBe(false)
    expect(afterWithdraw.consent.analytics).toBe(false)
    expect(afterWithdraw.consent.source).toBe('settings')
  })

  it('enforces strict cross-user data isolation and rejects all unauthorized IDOR/bypass vectors', async () => {
    const todayStr = new Date().toISOString().split('T')[0]

    // Provision Victim (Irene), Attacker (Mallory), and Friend (Liam)
    const { cookie: victimCookie } = await registerAndVerifyUser({
      name: 'Irene Victim',
      email: 'irene_victim@pulse.test',
      password: 'Password123!',
      username: 'irene_victim',
      ip: '198.51.100.71',
    })
    const { cookie: attackerCookie } = await registerAndVerifyUser({
      name: 'Mallory Attacker',
      email: 'mallory_attacker@pulse.test',
      password: 'Password123!',
      username: 'mallory_attacker',
      ip: '198.51.100.72',
    })
    const { cookie: friendCookie } = await registerAndVerifyUser({
      name: 'Liam Friend',
      email: 'liam_friend@pulse.test',
      password: 'Password123!',
      username: 'liam_friend',
      ip: '198.51.100.73',
    })

    const victimProfile = (await (await callApi('/api/profile', { cookie: victimCookie })).json()) as {
      user: { id: string; displayName: string }
    }
    const victimId = victimProfile.user.id

    // Connect Liam <-> Irene as accepted friends, and set Irene activityVisibility='private' & profileVisibility='private'
    const friendReq = await callApi('/api/friends', {
      method: 'POST',
      cookie: friendCookie,
      ip: '198.51.100.73',
      body: { username: 'irene_victim' },
    })
    const friendReqId = ((await friendReq.json()) as { friend: { id: string } }).friend.id
    await callApi(`/api/friends/${friendReqId}`, {
      method: 'PATCH',
      cookie: victimCookie,
      body: { status: 'accepted' },
    })

    await callApi('/api/profile', {
      method: 'PATCH',
      cookie: victimCookie,
      body: {
        profileVisibility: 'private',
        activityVisibility: 'private',
        ghostMode: false,
      },
    })

    // Victim creates habit, completion, focus session, private challenge, public challenge, invite-only community
    const vHabitRes = await callApi('/api/habits', {
      method: 'POST',
      cookie: victimCookie,
      body: {
        name: 'Irene Secret Journal',
        category: 'mindfulness',
        type: 'boolean',
        targetValue: 1,
        unit: 'entry',
        frequency: 'daily',
        startDate: todayStr,
        privacy: 'friends',
      },
    })
    const vHabitId = ((await vHabitRes.json()) as { habit: { id: string } }).habit.id

    const vCompRes = await callApi('/api/completions', {
      method: 'POST',
      cookie: victimCookie,
      body: { habitId: vHabitId, date: todayStr, value: 1, notes: 'Private note' },
    })
    const vCompId = ((await vCompRes.json()) as { completion: { id: string } }).completion.id

    const vFocusRes = await callApi('/api/focus', {
      method: 'POST',
      cookie: victimCookie,
      body: { title: 'Irene Focus Block', duration: 1800, habitId: vHabitId },
    })
    const vFocusId = ((await vFocusRes.json()) as { session: { id: string } }).session.id

    const vPrivateChalRes = await callApi('/api/challenges', {
      method: 'POST',
      cookie: victimCookie,
      body: {
        title: 'Irene Private Challenge',
        description: 'Invite none',
        habitType: 'boolean',
        targetPerDay: 1,
        unit: 'day',
        durationDays: 7,
        startDate: todayStr,
        endDate: todayStr,
        privacy: 'private',
      },
    })
    const vPrivateChalId = ((await vPrivateChalRes.json()) as { challenge: { id: string } }).challenge.id

    const vPublicChalRes = await callApi('/api/challenges', {
      method: 'POST',
      cookie: victimCookie,
      body: {
        title: 'Irene Public Masked Challenge',
        description: 'Creator has private profileVisibility',
        habitType: 'boolean',
        targetPerDay: 1,
        unit: 'day',
        durationDays: 7,
        startDate: todayStr,
        endDate: todayStr,
        privacy: 'public',
      },
    })
    const vPublicChalId = ((await vPublicChalRes.json()) as { challenge: { id: string } }).challenge.id

    const vPrivateCommRes = await callApi('/api/communities', {
      method: 'POST',
      cookie: victimCookie,
      body: { name: 'Irene Private Guild', description: 'Private', privacy: 'invite_only' },
    })
    const vPrivateCommId = ((await vPrivateCommRes.json()) as { community: { id: string } }).community.id

    // 1. Reading another user's habits returns empty
    const attackerHabits = (await (await callApi('/api/habits', { cookie: attackerCookie })).json()) as {
      habits: unknown[]
    }
    expect(attackerHabits.habits).toHaveLength(0)

    // 2. Updating another user's habit is rejected (404) & intact
    const attackerPatchHabit = await callApi(`/api/habits/${vHabitId}`, {
      method: 'PATCH',
      cookie: attackerCookie,
      body: { name: 'Hacked Name' },
    })
    expect(attackerPatchHabit.status).toBe(404)

    // 3. Deleting another user's habit is rejected (404)
    const attackerDelHabit = await callApi(`/api/habits/${vHabitId}`, {
      method: 'DELETE',
      cookie: attackerCookie,
    })
    expect(attackerDelHabit.status).toBe(404)

    // 4. Reading / mutating / deleting another user's completion history fails cleanly
    const attackerComps = (await (
      await callApi(`/api/completions?habitId=${encodeURIComponent(vHabitId)}`, { cookie: attackerCookie })
    ).json()) as { completions: unknown[] }
    expect(attackerComps.completions).toHaveLength(0)

    const attackerLogOnVictimHabit = await callApi('/api/completions', {
      method: 'POST',
      cookie: attackerCookie,
      body: { habitId: vHabitId, date: todayStr, value: 1 },
    })
    expect(attackerLogOnVictimHabit.status).toBe(404)

    const attackerDelComp = await callApi(`/api/completions/${vCompId}`, {
      method: 'DELETE',
      cookie: attackerCookie,
    })
    expect(attackerDelComp.status).toBe(404)

    // 5. Accessing / linking / mutating / deleting another user's focus sessions fails cleanly
    const attackerFocusList = (await (await callApi('/api/focus', { cookie: attackerCookie })).json()) as {
      sessions: unknown[]
    }
    expect(attackerFocusList.sessions).toHaveLength(0)

    const attackerLinkFocus = await callApi('/api/focus', {
      method: 'POST',
      cookie: attackerCookie,
      body: { title: 'Spoofed Focus', duration: 600, habitId: vHabitId },
    })
    expect(attackerLinkFocus.status).toBe(404)

    const attackerPatchFocus = await callApi(`/api/focus/${vFocusId}`, {
      method: 'PATCH',
      cookie: attackerCookie,
      body: { status: 'completed', elapsed: 600 },
    })
    expect(attackerPatchFocus.status).toBe(404)

    const attackerDelFocus = await callApi(`/api/focus/${vFocusId}`, {
      method: 'DELETE',
      cookie: attackerCookie,
    })
    expect(attackerDelFocus.status).toBe(404)

    // 6. Modifying another user's profile via forged userId in body/query cannot touch Victim
    await callApi(`/api/profile?userId=${encodeURIComponent(victimId)}`, {
      method: 'PATCH',
      cookie: attackerCookie,
      body: { userId: victimId, id: victimId, displayName: 'Tampered Name' },
    })
    const victimAfterTamper = (await (await callApi('/api/profile', { cookie: victimCookie })).json()) as {
      user: { displayName: string }
    }
    expect(victimAfterTamper.user.displayName).toBe('Irene Victim')

    // 7. Accessing private activity (activityVisibility='private') hides activity from Friend's feed
    const liamFeed = (await (await callApi('/api/feed', { cookie: friendCookie })).json()) as {
      feed: Array<{ userId: string }>
    }
    expect(liamFeed.feed.some((item) => item.userId === victimId)).toBe(false)

    // Also public challenge masks Victim's participant identity when profileVisibility='private'
    const attackerChals = (await (await callApi('/api/challenges', { cookie: attackerCookie })).json()) as {
      challenges: Array<{
        id: string
        participants: Array<{ userId: string; username: string; displayName: string }>
      }>
    }
    expect(attackerChals.challenges.some((ch) => ch.id === vPrivateChalId)).toBe(false)
    const maskedPubChal = attackerChals.challenges.find((ch) => ch.id === vPublicChalId)
    expect(maskedPubChal).toBeDefined()
    expect(maskedPubChal!.participants.some((p) => p.userId === victimId || p.username === 'irene_victim')).toBe(
      false
    )
    expect(maskedPubChal!.participants[0]?.displayName).toBe('Private Member')

    // 8. Reading / joining / deleting private (invite_only) communities is blocked
    const attackerComms = (await (await callApi('/api/communities', { cookie: attackerCookie })).json()) as {
      communities: Array<{ id: string }>
    }
    expect(attackerComms.communities.some((c) => c.id === vPrivateCommId)).toBe(false)

    const attackerJoinPrivComm = await callApi(`/api/communities/${vPrivateCommId}/toggle`, {
      method: 'POST',
      cookie: attackerCookie,
    })
    expect(attackerJoinPrivComm.status).toBe(403)

    const attackerDelPrivComm = await callApi(`/api/communities/${vPrivateCommId}`, {
      method: 'DELETE',
      cookie: attackerCookie,
    })
    expect(attackerDelPrivComm.status).toBe(404)

    // 9. Joining / logging / deleting private challenge or blocked user's challenge fails
    expect(
      (await callApi(`/api/challenges/${vPrivateChalId}/join`, { method: 'POST', cookie: attackerCookie })).status
    ).toBe(403)
    expect(
      (await callApi(`/api/challenges/${vPrivateChalId}/log`, { method: 'POST', cookie: attackerCookie })).status
    ).toBe(403)
    expect(
      (await callApi(`/api/challenges/${vPublicChalId}`, { method: 'DELETE', cookie: attackerCookie })).status
    ).toBe(404)

    // 10. Revoking another user's session fails and preserves Victim session
    const victimTokenRow = await env.DB.prepare('SELECT token FROM session WHERE user_id = ? LIMIT 1')
      .bind(victimId)
      .first<{ token: string }>()
    expect(victimTokenRow?.token).toBeTruthy()
    await callApi('/api/auth/revoke-session', {
      method: 'POST',
      cookie: attackerCookie,
      body: { token: victimTokenRow!.token },
    })
    const victimSessionStillAlive = await callApi('/api/profile', { cookie: victimCookie })
    expect(victimSessionStillAlive.status).toBe(200)

    // 11. Accessing / verifying another user's pending OTP fails without knowing OTP
    await callApi('/api/auth/otp/register', {
      method: 'POST',
      ip: '198.51.100.79',
      body: {
        name: 'Pending Target',
        email: 'pending_target@pulse.test',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      },
    })
    const attackerOtpGuess = await callApi('/api/auth/otp/verify', {
      method: 'POST',
      cookie: attackerCookie,
      ip: '198.51.100.72',
      body: { email: 'pending_target@pulse.test', otp: '123456' },
    })
    expect([400, 429]).toContain(attackerOtpGuess.status)

    // 12. Direct unauthenticated API calls & forged userId headers are rejected (401)
    expect(
      (
        await app.fetch(
          new Request('http://localhost:5173/api/habits', {
            headers: { 'X-User-Id': victimId },
          }),
          env
        )
      ).status
    ).toBe(401)
    expect(
      (
        await callApi('/api/workspace/demo', {
          method: 'DELETE',
        })
      ).status
    ).toBe(401)

    // 13. Private/Ghost profile cannot be enumerated or requested by username via POST /api/friends
    const enumPrivateFriend = await callApi('/api/friends', {
      method: 'POST',
      cookie: attackerCookie,
      ip: '198.51.100.72',
      body: { username: 'irene_victim' },
    })
    expect(enumPrivateFriend.status).toBe(404)

    // 14. OAuth pre-hijacking prevention: linking OAuth onto an unverified account wipes unverified password credentials
    const regPreHijack = await callApi('/api/auth/otp/register', {
      method: 'POST',
      ip: '198.51.100.78',
      body: {
        name: 'PreHijack Target',
        email: 'prehijack@pulse.test',
        password: 'AttackerPassword1!',
        confirmPassword: 'AttackerPassword1!',
      },
    })
    expect(regPreHijack.status).toBe(201)
    const pendingPreUser = await env.DB.prepare('SELECT id FROM user WHERE email = ?')
      .bind('prehijack@pulse.test')
      .first<{ id: string }>()
    expect(pendingPreUser?.id).toBeTruthy()
    const authInstance = createAuth(env, 'http://localhost:5173')
    const authCtx = await authInstance.$context
    await authCtx.internalAdapter.linkAccount({
      userId: pendingPreUser!.id,
      providerId: 'google',
      accountId: 'google-oauth-sub-12345',
    })
    await env.DB.prepare('UPDATE user SET email_verified = 1 WHERE id = ?')
      .bind(pendingPreUser!.id)
      .run()
    const credRowsAfterOAuth = await env.DB.prepare(
      "SELECT id FROM account WHERE user_id = ? AND provider_id = 'credential'"
    )
      .bind(pendingPreUser!.id)
      .all()
    expect(credRowsAfterOAuth.results).toHaveLength(0)
    const attackerPreLogin = await callApi('/api/auth/sign-in/email', {
      method: 'POST',
      ip: '198.51.100.72',
      body: { email: 'prehijack@pulse.test', password: 'AttackerPassword1!' },
    })
    expect([400, 401, 403]).toContain(attackerPreLogin.status)

    // Confirm Victim's habit and completion remain 100% intact after all attacks
    const finalVictimHabits = (await (await callApi('/api/habits', { cookie: victimCookie })).json()) as {
      habits: Array<{ id: string; name: string }>
    }
    expect(finalVictimHabits.habits).toHaveLength(1)
    expect(finalVictimHabits.habits[0]?.name).toBe('Irene Secret Journal')
  })

  it('supports verified email change, password update, session revocation, scoped data export, and safe account deletion', async () => {
    const todayStr = new Date().toISOString().split('T')[0]

    // Create primary account Nora and co-participant Owen
    const { cookie: noraCookie1 } = await registerAndVerifyUser({
      name: 'Nora Account',
      email: 'nora_acct@pulse.test',
      password: 'Password123!',
      username: 'nora_acct',
      ip: '198.51.100.81',
    })
    const { cookie: owenCookie } = await registerAndVerifyUser({
      name: 'Owen CoMember',
      email: 'owen_member@pulse.test',
      password: 'Password123!',
      username: 'owen_member',
      ip: '198.51.100.82',
    })

    // Second login session for Nora
    const secondLogin = await callApi('/api/auth/sign-in/email', {
      method: 'POST',
      ip: '198.51.100.81',
      body: { email: 'nora_acct@pulse.test', password: 'Password123!' },
    })
    expect(secondLogin.status).toBe(200)
    const noraCookie2 = extractCookieHeader(getSetCookies(secondLogin))

    // Create habit + shared public challenge & community joined by Owen
    const nHabitRes = await callApi('/api/habits', {
      method: 'POST',
      cookie: noraCookie2,
      body: {
        name: 'Nora Personal Habit',
        category: 'fitness',
        type: 'boolean',
        targetValue: 1,
        unit: 'session',
        frequency: 'daily',
        startDate: todayStr,
      },
    })
    expect(nHabitRes.status).toBe(201)

    const sharedChalRes = await callApi('/api/challenges', {
      method: 'POST',
      cookie: noraCookie2,
      body: {
        title: 'Shared Endurance Sprint',
        description: 'Must survive creator deletion',
        habitType: 'boolean',
        targetPerDay: 1,
        unit: 'day',
        durationDays: 10,
        startDate: todayStr,
        endDate: todayStr,
        privacy: 'public',
      },
    })
    const sharedChalId = ((await sharedChalRes.json()) as { challenge: { id: string } }).challenge.id
    expect(
      (await callApi(`/api/challenges/${sharedChalId}/join`, { method: 'POST', cookie: owenCookie })).status
    ).toBe(200)

    const sharedCommRes = await callApi('/api/communities', {
      method: 'POST',
      cookie: noraCookie2,
      body: { name: 'Shared Pulse Guild', description: 'Must survive creator deletion', privacy: 'open' },
    })
    const sharedCommId = ((await sharedCommRes.json()) as { community: { id: string } }).community.id
    expect(
      (await callApi(`/api/communities/${sharedCommId}/toggle`, { method: 'POST', cookie: owenCookie })).status
    ).toBe(200)

    // 1. Active sessions list shows 2 sessions for Nora; Owen cannot revoke Nora's session
    const sessListRes = await callApi('/api/account/sessions', { cookie: noraCookie2 })
    expect(sessListRes.status).toBe(200)
    const sessList = (await sessListRes.json()) as {
      sessions: Array<{ id: string; isCurrent: boolean }>
    }
    expect(sessList.sessions.length).toBeGreaterThanOrEqual(2)
    const otherSession = sessList.sessions.find((s) => !s.isCurrent)!
    expect(otherSession).toBeDefined()

    const owenRevokeNora = await callApi(`/api/account/sessions/${otherSession.id}`, {
      method: 'DELETE',
      cookie: owenCookie,
    })
    expect(owenRevokeNora.status).toBe(404)

    // Revoking other sessions invalidates noraCookie1 while keeping noraCookie2 active
    const revokeOthers = await callApi('/api/account/sessions/revoke-others', {
      method: 'POST',
      cookie: noraCookie2,
    })
    expect(revokeOthers.status).toBe(200)
    expect((await callApi('/api/profile', { cookie: noraCookie1 })).status).toBe(401)
    expect((await callApi('/api/profile', { cookie: noraCookie2 })).status).toBe(200)

    // 2. Verified Email Change via OTP (wrong password rejected -> valid request sends OTP -> verify updates email)
    const badPwEmailChange = await callApi('/api/account/email/request-change', {
      method: 'POST',
      cookie: noraCookie2,
      body: { newEmail: 'nora_new@pulse.test', currentPassword: 'WrongPassword1!' },
    })
    expect(badPwEmailChange.status).toBe(403)

    const emailIdx = capturedEmails.length
    const okEmailReq = await callApi('/api/account/email/request-change', {
      method: 'POST',
      cookie: noraCookie2,
      body: { newEmail: 'nora_new@pulse.test', currentPassword: 'Password123!' },
    })
    expect(okEmailReq.status).toBe(200)
    const changeOtp = capturedEmails[emailIdx]!.otp!

    const confirmEmailRes = await callApi('/api/account/email/confirm-change', {
      method: 'POST',
      cookie: noraCookie2,
      body: { newEmail: 'nora_new@pulse.test', otp: changeOtp },
    })
    expect(confirmEmailRes.status).toBe(200)
    const updatedUserJson = (await confirmEmailRes.json()) as { user: { email: string } }
    expect(updatedUserJson.user.email).toBe('nora_new@pulse.test')

    // 3. Password change updates credentials cleanly
    const pwRes = await callApi('/api/account/password', {
      method: 'POST',
      cookie: noraCookie2,
      body: {
        currentPassword: 'Password123!',
        newPassword: 'NewStrongPassword9!',
        confirmNewPassword: 'NewStrongPassword9!',
      },
    })
    expect(pwRes.status).toBe(200)

    // 4. Scoped Data Export (requires auth, rejects invalid token, includes Nora data, excludes secrets & Owen)
    expect((await callApi('/api/account/export')).status).toBe(401)
    expect((await callApi('/api/account/export?token=invalid.token', { cookie: noraCookie2 })).status).toBe(
      403
    )

    const tokenRes = await callApi('/api/account/export-token', {
      method: 'POST',
      cookie: noraCookie2,
    })
    expect(tokenRes.status).toBe(200)
    const { downloadUrl } = (await tokenRes.json()) as { downloadUrl: string }
    const exportRes = await callApi(downloadUrl, { cookie: noraCookie2 })
    expect(exportRes.status).toBe(200)
    const exportText = await exportRes.text()
    const exportJson = JSON.parse(exportText) as {
      account: { email: string }
      habits: Array<{ name: string }>
    }
    expect(exportJson.account.email).toBe('nora_new@pulse.test')
    expect(exportJson.habits.some((h) => h.name === 'Nora Personal Habit')).toBe(true)
    expect(exportText).not.toContain('owen_member')
    expect(exportText).not.toContain('NewStrongPassword9!')

    // Security events reflect Nora's actions
    const secEventsRes = await callApi('/api/account/security-events', { cookie: noraCookie2 })
    const secEvents = (await secEventsRes.json()) as { events: Array<{ eventType: string }> }
    expect(secEvents.events.some((e) => e.eventType === 'email_changed')).toBe(true)
    expect(secEvents.events.some((e) => e.eventType === 'password_changed')).toBe(true)
    expect(secEvents.events.some((e) => e.eventType === 'data_exported')).toBe(true)

    // 5. Account deletion grace-period scheduling + cancellation
    const badDel = await callApi('/api/account/delete', {
      method: 'POST',
      cookie: noraCookie2,
      body: { confirmPhrase: 'DELETE MY ACCOUNT', password: 'WrongPassword!', mode: 'grace_period' },
    })
    expect(badDel.status).toBe(403)

    const schedDel = await callApi('/api/account/delete', {
      method: 'POST',
      cookie: noraCookie2,
      body: {
        confirmPhrase: 'DELETE MY ACCOUNT',
        password: 'NewStrongPassword9!',
        mode: 'grace_period',
      },
    })
    expect(schedDel.status).toBe(200)
    expect((await callApi('/api/profile', { cookie: noraCookie2 })).status).toBe(401)

    // Log back in within grace period and cancel deletion
    const reloginDuringGrace = await callApi('/api/auth/sign-in/email', {
      method: 'POST',
      ip: '198.51.100.81',
      body: { email: 'nora_new@pulse.test', password: 'NewStrongPassword9!' },
    })
    expect(reloginDuringGrace.status).toBe(200)
    const noraGraceCookie = extractCookieHeader(getSetCookies(reloginDuringGrace))
    const cancelRes = await callApi('/api/account/delete/cancel', {
      method: 'POST',
      cookie: noraGraceCookie,
    })
    expect(cancelRes.status).toBe(200)

    // 6. Immediate permanent deletion purges Nora while preserving shared challenge & community for Owen
    const immediateDel = await callApi('/api/account/delete', {
      method: 'POST',
      cookie: noraGraceCookie,
      body: {
        confirmPhrase: 'DELETE MY ACCOUNT',
        password: 'NewStrongPassword9!',
        mode: 'immediate',
      },
    })
    expect(immediateDel.status).toBe(200)
    expect((await callApi('/api/profile', { cookie: noraGraceCookie })).status).toBe(401)

    // Shared challenge and community still exist for Owen!
    const owenChals = (await (await callApi('/api/challenges', { cookie: owenCookie })).json()) as {
      challenges: Array<{ id: string }>
    }
    expect(owenChals.challenges.some((c) => c.id === sharedChalId)).toBe(true)

    const owenComms = (await (await callApi('/api/communities', { cookie: owenCookie })).json()) as {
      communities: Array<{ id: string }>
    }
    expect(owenComms.communities.some((c) => c.id === sharedCommId)).toBe(true)
  })

  it('enforces CSP, HSTS, security headers, strict CORS allowlist, CSRF referer/content-type checks, rate limits, and health readiness', async () => {
    const prodEnv: WorkerEnv = {
      ...env,
      ALLOW_DEMO_AUTH: 'false',
      BETTER_AUTH_URL: 'https://pulse-habit.in',
      TRUSTED_ORIGINS: undefined,
    }

    // 1. Security headers applied on both HTML assets and API responses in HTTPS production
    const htmlRes = await app.fetch(
      new Request('https://pulse-habit.in/'),
      prodEnv
    )
    expect(htmlRes.status).toBe(200)
    expect(htmlRes.headers.get('content-security-policy')).toContain("default-src 'self'")
    expect(htmlRes.headers.get('strict-transport-security')).toContain('max-age=31536000')
    expect(htmlRes.headers.get('x-content-type-options')).toBe('nosniff')
    expect(htmlRes.headers.get('x-frame-options')).toBe('DENY')
    expect(htmlRes.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin')
    expect(htmlRes.headers.get('permissions-policy')).toContain('camera=()')

    const healthRes = await app.fetch(
      new Request('https://pulse-habit.in/api/health'),
      prodEnv
    )
    expect(healthRes.status).toBe(200)
    expect(healthRes.headers.get('cache-control')).toBe('no-store')
    expect(healthRes.headers.get('strict-transport-security')).toContain('max-age=31536000')
    const healthJson = (await healthRes.json()) as {
      ok: boolean
      database: string
      authConfigured: boolean
      emailConfigured: boolean
    }
    expect(healthJson.ok).toBe(true)
    expect(healthJson.database).toBe('d1')
    expect(healthJson.authConfigured).toBe(true)
    expect(healthJson.emailConfigured).toBe(true)

    // 2. Strict CORS allowlist rejects untrusted origins and allows trusted origins without wildcard
    const badPreflight = await app.fetch(
      new Request('https://pulse-habit.in/api/habits', {
        method: 'OPTIONS',
        headers: { Origin: 'https://evil.example' },
      }),
      prodEnv
    )
    expect(badPreflight.status).toBe(403)
    expect(badPreflight.headers.get('access-control-allow-origin')).toBeNull()

    const goodPreflight = await app.fetch(
      new Request('https://pulse-habit.in/api/habits', {
        method: 'OPTIONS',
        headers: { Origin: 'https://pulse-habit.in' },
      }),
      prodEnv
    )
    expect(goodPreflight.status).toBe(204)
    expect(goodPreflight.headers.get('access-control-allow-origin')).toBe(
      'https://pulse-habit.in'
    )
    expect(goodPreflight.headers.get('access-control-allow-credentials')).toBe('true')

    // 3. CSRF Referer fallback and HTML form Content-Type rejection
    const { cookie } = await registerAndVerifyUser({
      name: 'Paul Headers',
      email: 'paul_headers@pulse.test',
      password: 'Password123!',
      username: 'paul_headers',
      ip: '198.51.100.91',
    })

    const badRefererRes = await app.fetch(
      new Request('http://localhost:5173/api/habits', {
        method: 'POST',
        headers: {
          Cookie: cookie,
          Referer: 'https://evil.example/attack.html',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ name: 'Injected' }),
      }),
      env
    )
    expect(badRefererRes.status).toBe(403)

    const formPostRes = await app.fetch(
      new Request('http://localhost:5173/api/habits', {
        method: 'POST',
        headers: {
          Cookie: cookie,
          Origin: 'http://localhost:5173',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'name=Injected',
      }),
      env
    )
    expect(formPostRes.status).toBe(415)

    // 4. Atomic rate limiting rejects excess bursts with 429
    const seedStatuses: number[] = []
    for (let i = 0; i < 6; i++) {
      const r = await callApi('/api/workspace/seed', { method: 'POST', cookie })
      seedStatuses.push(r.status)
    }
    expect(seedStatuses.slice(0, 5).every((s) => s === 200)).toBe(true)
    expect(seedStatuses[5]).toBe(429)
  })

  it('validates EMAIL_FROM configuration, queues Resend delivery safely, and enforces OAuth step-up reauthentication for OAuth-only email changes', async () => {
    // 1. Malformed EMAIL_FROM (missing domain) returns 503 EmailConfigurationError safely
    const malformedEmailEnv: WorkerEnv = { ...env, EMAIL_FROM: 'InvalidSenderWithoutDomain' }
    const badSenderRes = await app.fetch(
      new Request('http://localhost:5173/api/auth/otp/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
          'cf-connecting-ip': '198.51.100.110',
        },
        body: JSON.stringify({
          name: 'Sender Test',
          email: 'sender_check@pulse.test',
          password: 'Password123!',
          confirmPassword: 'Password123!',
        }),
      }),
      malformedEmailEnv
    )
    expect(badSenderRes.status).toBe(503)

    // Valid OTP registration reports deliveryStatus='queued' and forwards EMAIL_FROM verbatim without any key prefix
    const regQueuedRes = await callApi('/api/auth/otp/register', {
      method: 'POST',
      ip: '198.51.100.111',
      body: {
        name: 'Queued Check',
        email: 'queued_check@pulse.test',
        password: 'Password123!',
        confirmPassword: 'Password123!',
      },
    })
    expect(regQueuedRes.status).toBe(201)
    expect(((await regQueuedRes.json()) as { deliveryStatus: string }).deliveryStatus).toBe('queued')
    expect(capturedEmails[capturedEmails.length - 1]?.from).toBe('Pulse Habit <verify@pulse.test>')

    const exactSenderEnv: WorkerEnv = {
      ...env,
      EMAIL_FROM: 'Pulse Habit <no-reply@pulse-habit.in>',
    }
    const exactSenderRes = await app.fetch(
      new Request('https://pulse-habit.in/api/auth/otp/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://pulse-habit.in',
          'cf-connecting-ip': '198.51.100.112',
        },
        body: JSON.stringify({
          name: 'Sender Format Check',
          email: 'sender_exact@pulse.test',
          password: 'Password123!',
          confirmPassword: 'Password123!',
        }),
      }),
      { ...exactSenderEnv, BETTER_AUTH_URL: 'https://pulse-habit.in' }
    )
    expect(exactSenderRes.status).toBe(201)
    expect(capturedEmails[capturedEmails.length - 1]?.from).toBe(
      'Pulse Habit <no-reply@pulse-habit.in>'
    )
    expect(capturedEmails[capturedEmails.length - 1]?.from).not.toContain('EMAIL_FROM=')

    // 2. Normal OAuth sign-in via GitHub & Google still functions identically for OAuth-only users
    const startGithubLogin = await callApi('/api/auth/sign-in/social', {
      method: 'POST',
      ip: '198.51.100.120',
      body: { provider: 'github', callbackURL: '/app' },
    })
    expect(startGithubLogin.status).toBe(200)
    const ghLoginUrl = new URL(((await startGithubLogin.json()) as { url: string }).url)
    const ghLoginState = ghLoginUrl.searchParams.get('state')!
    const ghLoginStateCookie = extractCookieHeader(getSetCookies(startGithubLogin))
    expect(ghLoginState).not.toMatch(/^reauth_/)

    const ghCallbackRes = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/github?code=mock-gh-code-1&state=${encodeURIComponent(ghLoginState)}`,
        { headers: { Cookie: ghLoginStateCookie, 'cf-connecting-ip': '198.51.100.120' } }
      ),
      env
    )
    expect(ghCallbackRes.status).toBe(302)
    let ghCookie = extractCookieHeader(getSetCookies(ghCallbackRes))
    expect(ghCookie).toContain('better-auth.session_token=')

    // Create a second active session for GitHub user so we verify session revocation after email change
    const startGithubLogin2 = await callApi('/api/auth/sign-in/social', {
      method: 'POST',
      ip: '198.51.100.121',
      body: { provider: 'github', callbackURL: '/app' },
    })
    const ghLoginState2 = new URL(((await startGithubLogin2.json()) as { url: string }).url).searchParams.get('state')!
    const ghCallbackRes2 = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/github?code=mock-gh-code-2&state=${encodeURIComponent(ghLoginState2)}`,
        { headers: { Cookie: extractCookieHeader(getSetCookies(startGithubLogin2)), 'cf-connecting-ip': '198.51.100.121' } }
      ),
      env
    )
    const ghOtherSessionCookie = extractCookieHeader(getSetCookies(ghCallbackRes2))
    expect((await callApi('/api/profile', { cookie: ghOtherSessionCookie })).status).toBe(200)

    // Provision Google OAuth-only user through real callback & JWKS RS256 validation
    const startGoogleLogin = await callApi('/api/auth/sign-in/social', {
      method: 'POST',
      ip: '198.51.100.122',
      body: { provider: 'google', callbackURL: '/app' },
    })
    expect(startGoogleLogin.status).toBe(200)
    const gLoginUrl = new URL(((await startGoogleLogin.json()) as { url: string }).url)
    const gLoginState = gLoginUrl.searchParams.get('state')!
    const gCallbackRes = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/google?code=mock-g-code-1&state=${encodeURIComponent(gLoginState)}`,
        { headers: { Cookie: extractCookieHeader(getSetCookies(startGoogleLogin)), 'cf-connecting-ip': '198.51.100.122' } }
      ),
      env
    )
    expect(gCallbackRes.status).toBe(302)
    let googleCookie = extractCookieHeader(getSetCookies(gCallbackRes))
    expect(googleCookie).toContain('better-auth.session_token=')

    // 3. OAuth-only email change MUST reject without fresh step-up reauth proof (ignoring any client-forged timestamp/userId)
    const unverifiedReqChange = await callApi('/api/account/email/request-change', {
      method: 'POST',
      cookie: ghCookie,
      body: {
        newEmail: 'gh_updated@pulse.test',
        authenticatedAt: Date.now(),
        userId: 'forged-id',
      },
    })
    expect(unverifiedReqChange.status).toBe(403)
    expect(((await unverifiedReqChange.json()) as { reauthRequired?: boolean }).reauthRequired).toBe(true)

    // Unlinked provider request is rejected (403)
    const wrongProvStart = await callApi('/api/account/email/reauth/start', {
      method: 'POST',
      cookie: ghCookie,
      body: { provider: 'google' },
    })
    expect(wrongProvStart.status).toBe(403)

    // 4. Start valid GitHub step-up reauth, then test invalid state, provider denial, and wrong-identity rejection
    const reauthStart1 = await callApi('/api/account/email/reauth/start', {
      method: 'POST',
      cookie: ghCookie,
      body: { provider: 'github' },
    })
    expect(reauthStart1.status).toBe(200)
    const reauthStart1Json = (await reauthStart1.json()) as { url: string; provider: string }
    const reauthAuthUrl1 = new URL(reauthStart1Json.url)
    const reauthState1 = reauthAuthUrl1.searchParams.get('state')!
    expect(reauthState1).toMatch(/^reauth_/)
    expect(reauthAuthUrl1.searchParams.get('redirect_uri')).toBe('http://localhost:5173/api/auth/callback/github')
    ghCookie = mergeCookies(ghCookie, getSetCookies(reauthStart1))

    // Tampered OAuth state rejected cleanly without setting proof cookie
    const tamperedCb = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/github?code=abc&state=${encodeURIComponent('reauth_' + '0'.repeat(48))}`,
        { headers: { Cookie: ghCookie } }
      ),
      env
    )
    expect(tamperedCb.status).toBe(302)
    expect(tamperedCb.headers.get('location')).toContain('reauth=error&reason=invalid_state')
    expect(getSetCookies(tamperedCb).some((c) => c.startsWith('pulse_email_reauth=') && !c.includes('Max-Age=0'))).toBe(false)

    // Provider error denial consumes state1 cleanly
    const deniedCb = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/github?error=access_denied&state=${encodeURIComponent(reauthState1)}`,
        { headers: { Cookie: ghCookie } }
      ),
      env
    )
    expect(deniedCb.status).toBe(302)
    expect(deniedCb.headers.get('location')).toContain('reauth=error&purpose=email_change&reason=provider_denied')
    ghCookie = mergeCookies(ghCookie, getSetCookies(deniedCb))

    // Wrong provider identity (different GitHub account ID = 999999) is rejected (`identity_mismatch`), preserving original session
    const reauthStartWrongId = await callApi('/api/account/email/reauth/start', {
      method: 'POST',
      cookie: ghCookie,
      body: { provider: 'github' },
    })
    const stateWrongId = new URL(((await reauthStartWrongId.json()) as { url: string }).url).searchParams.get('state')!
    ghCookie = mergeCookies(ghCookie, getSetCookies(reauthStartWrongId))
    const savedGithubProfile = { ...mockGithubProfile }
    mockGithubProfile = { ...mockGithubProfile, id: 999999, email: 'attacker_other@pulse.test' }
    const wrongIdentityCb = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/github?code=mock-wrong-id&state=${encodeURIComponent(stateWrongId)}`,
        { headers: { Cookie: ghCookie } }
      ),
      env
    )
    mockGithubProfile = savedGithubProfile
    expect(wrongIdentityCb.status).toBe(302)
    expect(wrongIdentityCb.headers.get('location')).toContain('reauth=error&purpose=email_change&reason=identity_mismatch')
    ghCookie = mergeCookies(ghCookie, getSetCookies(wrongIdentityCb))
    expect((await callApi('/api/account/email/request-change', {
      method: 'POST',
      cookie: ghCookie,
      body: { newEmail: 'gh_updated@pulse.test' },
    })).status).toBe(403)

    // 5. Expired reauthentication proof (>5 min) is rejected on both request-change and confirm-change
    const reauthStartExp = await callApi('/api/account/email/reauth/start', {
      method: 'POST',
      cookie: ghCookie,
      body: { provider: 'github' },
    })
    const stateExp = new URL(((await reauthStartExp.json()) as { url: string }).url).searchParams.get('state')!
    ghCookie = mergeCookies(ghCookie, getSetCookies(reauthStartExp))
    const okCbExp = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/github?code=mock-ok-exp&state=${encodeURIComponent(stateExp)}`,
        { headers: { Cookie: ghCookie } }
      ),
      env
    )
    expect(okCbExp.headers.get('location')).toContain('reauth=verified')
    ghCookie = mergeCookies(ghCookie, getSetCookies(okCbExp))

    // Cross-user / cross-session proof takeover attempt: Google user cannot use GitHub user's reauth proof cookie
    const stolenProofCookie = `${googleCookie}; ${ghCookie
      .split(';')
      .map((s) => s.trim())
      .find((s) => s.startsWith('pulse_email_reauth=')) || ''}`
    const crossUserReq = await callApi('/api/account/email/request-change', {
      method: 'POST',
      cookie: stolenProofCookie,
      body: { newEmail: 'hijacked_google@pulse.test' },
    })
    expect(crossUserReq.status).toBe(403)

    // Expire proof row in D1 -> rejected 403
    await env.DB.prepare("UPDATE verification SET expires_at = ? WHERE identifier LIKE 'email-reauth-proof:%'")
      .bind(Date.now() - 10_000)
      .run()
    const expiredProofReq = await callApi('/api/account/email/request-change', {
      method: 'POST',
      cookie: ghCookie,
      body: { newEmail: 'gh_updated@pulse.test' },
    })
    expect(expiredProofReq.status).toBe(403)

    // 6. Full valid GitHub OAuth-only email change end-to-end + invalid OTP + OTP reuse + session revocation + audit log
    const reauthStartOk = await callApi('/api/account/email/reauth/start', {
      method: 'POST',
      cookie: ghCookie,
      body: { provider: 'github' },
    })
    const stateOk = new URL(((await reauthStartOk.json()) as { url: string }).url).searchParams.get('state')!
    ghCookie = mergeCookies(ghCookie, getSetCookies(reauthStartOk))
    const cbOk = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/github?code=mock-ok-final&state=${encodeURIComponent(stateOk)}`,
        { headers: { Cookie: ghCookie } }
      ),
      env
    )
    expect(cbOk.headers.get('location')).toContain('reauth=verified&purpose=email_change&provider=github')
    ghCookie = mergeCookies(ghCookie, getSetCookies(cbOk))

    const statusOk = (await (await callApi('/api/account/email/reauth/status', { cookie: ghCookie })).json()) as {
      verified: boolean
      providerId: string
    }
    expect(statusOk.verified).toBe(true)
    expect(statusOk.providerId).toBe('github')

    const emailIdxGh = capturedEmails.length
    const reqChangeOk = await callApi('/api/account/email/request-change', {
      method: 'POST',
      cookie: ghCookie,
      body: { newEmail: 'gh_updated@pulse.test' },
    })
    expect(reqChangeOk.status).toBe(200)
    const reqChangeJson = (await reqChangeOk.json()) as { deliveryStatus: string; newEmail: string }
    expect(reqChangeJson.deliveryStatus).toBe('queued')
    const ghOtp = capturedEmails[emailIdxGh]!.otp!

    // Invalid OTP rejected
    const badOtpConfirm = await callApi('/api/account/email/confirm-change', {
      method: 'POST',
      cookie: ghCookie,
      body: { newEmail: 'gh_updated@pulse.test', otp: ghOtp === '000000' ? '111111' : '000000' },
    })
    expect(badOtpConfirm.status).toBe(400)

    // Correct OTP confirms update atomically, clears reauth proof cookie, revokes other sessions
    const okConfirm = await callApi('/api/account/email/confirm-change', {
      method: 'POST',
      cookie: ghCookie,
      body: { newEmail: 'gh_updated@pulse.test', otp: ghOtp },
    })
    expect(okConfirm.status).toBe(200)
    const confirmedJson = (await okConfirm.json()) as { updated: boolean; user: { email: string } }
    expect(confirmedJson.updated).toBe(true)
    expect(confirmedJson.user.email).toBe('gh_updated@pulse.test')
    const postConfirmCookie = mergeCookies(ghCookie, getSetCookies(okConfirm))

    // Other session is revoked; current session remains active
    expect((await callApi('/api/profile', { cookie: ghOtherSessionCookie })).status).toBe(401)
    expect((await callApi('/api/profile', { cookie: postConfirmCookie })).status).toBe(200)

    // Consumed OTP and proof cannot be reused
    const reuseOtpConfirm = await callApi('/api/account/email/confirm-change', {
      method: 'POST',
      cookie: ghCookie,
      body: { newEmail: 'gh_updated@pulse.test', otp: ghOtp },
    })
    expect([400, 403]).toContain(reuseOtpConfirm.status)

    // 7. Google OAuth-only step-up reauthentication (with prompt=login, OIDC nonce binding, and RS256 ID token + wrong sub/nonce rejection -> valid change)
    const gReauthStartWrong = await callApi('/api/account/email/reauth/start', {
      method: 'POST',
      cookie: googleCookie,
      body: { provider: 'google' },
    })
    const gStartUrlWrong = new URL(((await gReauthStartWrong.json()) as { url: string }).url)
    expect(gStartUrlWrong.searchParams.get('prompt')).toBe('login')
    expect(gStartUrlWrong.searchParams.get('nonce')).toMatch(/^[0-9a-f]{32}$/)
    googleCookie = mergeCookies(googleCookie, getSetCookies(gReauthStartWrong))
    const savedGoogleSub = mockGoogleProfile.sub
    mockGoogleProfile = { ...mockGoogleProfile, sub: 'wrong-google-sub' }
    mockGoogleNonce = gStartUrlWrong.searchParams.get('nonce')!
    const gWrongCb = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/google?code=mock-g-wrong&state=${encodeURIComponent(gStartUrlWrong.searchParams.get('state')!)}`,
        { headers: { Cookie: googleCookie } }
      ),
      env
    )
    mockGoogleProfile = { ...mockGoogleProfile, sub: savedGoogleSub }
    mockGoogleNonce = undefined
    expect(gWrongCb.headers.get('location')).toContain('reauth=error&purpose=email_change&reason=identity_mismatch')
    googleCookie = mergeCookies(googleCookie, getSetCookies(gWrongCb))

    // Wrong OIDC id_token nonce is rejected cleanly with invalid_token
    const gReauthStartBadNonce = await callApi('/api/account/reauth/start', {
      method: 'POST',
      cookie: googleCookie,
      body: { provider: 'google', purpose: 'email_change' },
    })
    const gUrlBadNonce = new URL(((await gReauthStartBadNonce.json()) as { url: string }).url)
    googleCookie = mergeCookies(googleCookie, getSetCookies(gReauthStartBadNonce))
    mockGoogleNonce = 'tampered-oidc-nonce'
    const gBadNonceCb = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/google?code=mock-g-badnonce&state=${encodeURIComponent(gUrlBadNonce.searchParams.get('state')!)}`,
        { headers: { Cookie: googleCookie } }
      ),
      env
    )
    mockGoogleNonce = undefined
    expect(gBadNonceCb.headers.get('location')).toContain('reauth=error&purpose=email_change&reason=invalid_token')
    googleCookie = mergeCookies(googleCookie, getSetCookies(gBadNonceCb))

    const gReauthStartOk = await callApi('/api/account/email/reauth/start', {
      method: 'POST',
      cookie: googleCookie,
      body: { provider: 'google' },
    })
    const gUrlOk = new URL(((await gReauthStartOk.json()) as { url: string }).url)
    const gStateOk = gUrlOk.searchParams.get('state')!
    mockGoogleNonce = gUrlOk.searchParams.get('nonce')!
    googleCookie = mergeCookies(googleCookie, getSetCookies(gReauthStartOk))
    const gOkCb = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/google?code=mock-g-ok&state=${encodeURIComponent(gStateOk)}`,
        { headers: { Cookie: googleCookie } }
      ),
      env
    )
    mockGoogleNonce = undefined
    expect(gOkCb.headers.get('location')).toContain('reauth=verified&purpose=email_change&provider=google')
    googleCookie = mergeCookies(googleCookie, getSetCookies(gOkCb))

    // Cross-purpose replay protection: an email_change proof cookie CANNOT be used to delete an OAuth-only account
    const crossPurposeDelete = await callApi('/api/account/delete', {
      method: 'POST',
      cookie: googleCookie,
      body: { confirmPhrase: 'DELETE MY ACCOUNT', mode: 'grace_period' },
    })
    expect(crossPurposeDelete.status).toBe(403)
    expect(((await crossPurposeDelete.json()) as { reauthRequired?: boolean }).reauthRequired).toBe(true)

    // Backdate resend cooldown and test full Google OAuth-only email change completion
    const gEmailIdx = capturedEmails.length
    const gReqRes = await callApi('/api/account/email/request-change', {
      method: 'POST',
      cookie: googleCookie,
      body: { newEmail: 'google_updated@pulse.test' },
    })
    expect(gReqRes.status).toBe(200)
    const gOtp = capturedEmails[gEmailIdx]!.otp!
    const gConfRes = await callApi('/api/account/email/confirm-change', {
      method: 'POST',
      cookie: googleCookie,
      body: { newEmail: 'google_updated@pulse.test', otp: gOtp },
    })
    expect(gConfRes.status).toBe(200)
    expect(((await gConfRes.json()) as { user: { email: string } }).user.email).toBe('google_updated@pulse.test')
    googleCookie = mergeCookies(googleCookie, getSetCookies(gConfRes))

    // Privacy-safe audit log includes email_change_reauth and email_changed without exposing tokens or OTPs
    const gEvents = (await (
      await callApi('/api/account/security-events', { cookie: googleCookie })
    ).json()) as { events: Array<{ eventType: string; outcome: string }> }
    expect(gEvents.events.some((e) => e.eventType === 'email_change_reauth' && e.outcome === 'success')).toBe(true)
    expect(gEvents.events.some((e) => e.eventType === 'email_changed' && e.outcome === 'success')).toBe(true)

    // 8. OAuth-only Account Deletion Step-Up Reauthentication (blocks typed-email-only deletion, tests wrong identity, grace period, cancellation, and immediate purge)
    const delWithoutReauth = await callApi('/api/account/delete', {
      method: 'POST',
      cookie: googleCookie,
      body: {
        confirmPhrase: 'DELETE MY ACCOUNT',
        confirmEmail: 'google_updated@pulse.test',
        mode: 'grace_period',
      },
    })
    expect(delWithoutReauth.status).toBe(403)
    expect(((await delWithoutReauth.json()) as { reauthRequired?: boolean }).reauthRequired).toBe(true)

    // Wrong identity fails account_delete reauthentication cleanly
    const delReauthWrongStart = await callApi('/api/account/reauth/start', {
      method: 'POST',
      cookie: googleCookie,
      body: { provider: 'google', purpose: 'account_delete' },
    })
    const delWrongUrl = new URL(((await delReauthWrongStart.json()) as { url: string }).url)
    googleCookie = mergeCookies(googleCookie, getSetCookies(delReauthWrongStart))
    mockGoogleProfile = { ...mockGoogleProfile, sub: 'attacker-sub-000', email: 'google_updated@pulse.test' }
    mockGoogleNonce = delWrongUrl.searchParams.get('nonce')!
    const delWrongCb = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/google?code=mock-del-wrong&state=${encodeURIComponent(delWrongUrl.searchParams.get('state')!)}`,
        { headers: { Cookie: googleCookie } }
      ),
      env
    )
    mockGoogleProfile = { ...mockGoogleProfile, sub: savedGoogleSub }
    mockGoogleNonce = undefined
    expect(delWrongCb.headers.get('location')).toContain('reauth=error&purpose=account_delete&reason=identity_mismatch')
    googleCookie = mergeCookies(googleCookie, getSetCookies(delWrongCb))

    // Valid account_delete OAuth step-up -> grace period revokes sessions -> sign-in + cancel -> re-verify & immediate permanent purge
    const delReauthOkStart = await callApi('/api/account/reauth/start', {
      method: 'POST',
      cookie: googleCookie,
      body: { provider: 'google', purpose: 'account_delete' },
    })
    const delOkUrl = new URL(((await delReauthOkStart.json()) as { url: string }).url)
    googleCookie = mergeCookies(googleCookie, getSetCookies(delReauthOkStart))
    mockGoogleNonce = delOkUrl.searchParams.get('nonce')!
    const delOkCb = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/google?code=mock-del-ok&state=${encodeURIComponent(delOkUrl.searchParams.get('state')!)}`,
        { headers: { Cookie: googleCookie } }
      ),
      env
    )
    mockGoogleNonce = undefined
    expect(delOkCb.headers.get('location')).toContain('reauth=verified&purpose=account_delete&provider=google')
    googleCookie = mergeCookies(googleCookie, getSetCookies(delOkCb))

    const delGraceRes = await callApi('/api/account/delete', {
      method: 'POST',
      cookie: googleCookie,
      body: { confirmPhrase: 'DELETE MY ACCOUNT', mode: 'grace_period' },
    })
    expect(delGraceRes.status).toBe(200)
    expect((await callApi('/api/profile', { cookie: googleCookie })).status).toBe(401)

    // Sign back in via Google within grace period and cancel deletion cleanly
    const reloginGoogleStart = await callApi('/api/auth/sign-in/social', {
      method: 'POST',
      ip: '198.51.100.123',
      body: { provider: 'google', callbackURL: '/app' },
    })
    const reloginGoogleState = new URL(((await reloginGoogleStart.json()) as { url: string }).url).searchParams.get('state')!
    const reloginGoogleCb = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/google?code=mock-g-relogin&state=${encodeURIComponent(reloginGoogleState)}`,
        { headers: { Cookie: extractCookieHeader(getSetCookies(reloginGoogleStart)), 'cf-connecting-ip': '198.51.100.123' } }
      ),
      env
    )
    let googleGraceCookie = extractCookieHeader(getSetCookies(reloginGoogleCb))
    expect((await callApi('/api/account/delete/cancel', { method: 'POST', cookie: googleGraceCookie })).status).toBe(200)

    // Prior consumed deletion proof cannot be reused on immediate deletion
    expect(
      (await callApi('/api/account/delete', {
        method: 'POST',
        cookie: `${googleGraceCookie}; ${googleCookie.split(';').map((s) => s.trim()).find((s) => s.startsWith('pulse_delete_reauth=')) || ''}`,
        body: { confirmPhrase: 'DELETE MY ACCOUNT', mode: 'immediate' },
      })).status
    ).toBe(403)

    // Re-authenticate fresh with Google for immediate permanent purge
    const delImmediateStart = await callApi('/api/account/reauth/start', {
      method: 'POST',
      cookie: googleGraceCookie,
      body: { provider: 'google', purpose: 'account_delete' },
    })
    const delImmUrl = new URL(((await delImmediateStart.json()) as { url: string }).url)
    googleGraceCookie = mergeCookies(googleGraceCookie, getSetCookies(delImmediateStart))
    mockGoogleNonce = delImmUrl.searchParams.get('nonce')!
    const delImmCb = await app.fetch(
      new Request(
        `http://localhost:5173/api/auth/callback/google?code=mock-del-imm&state=${encodeURIComponent(delImmUrl.searchParams.get('state')!)}`,
        { headers: { Cookie: googleGraceCookie } }
      ),
      env
    )
    mockGoogleNonce = undefined
    googleGraceCookie = mergeCookies(googleGraceCookie, getSetCookies(delImmCb))

    const delImmediateRes = await callApi('/api/account/delete', {
      method: 'POST',
      cookie: googleGraceCookie,
      body: { confirmPhrase: 'DELETE MY ACCOUNT', mode: 'immediate' },
    })
    expect(delImmediateRes.status).toBe(200)
    expect((await callApi('/api/profile', { cookie: googleGraceCookie })).status).toBe(401)
  })

  it('prevents social block bypasses, enforces blocker-only unblocking, and preserves multi-user isolation across private & shared resources', async () => {
    const { cookie: cookieA } = await registerAndVerifyUser({
      email: 'iso_a@pulse.test',
      password: 'Password123!',
      name: 'Iso User A',
      username: 'iso_user_a',
      ip: '198.51.100.140',
    })
    const { cookie: cookieB } = await registerAndVerifyUser({
      email: 'iso_b@pulse.test',
      password: 'Password123!',
      name: 'Iso User B',
      username: 'iso_user_b',
      ip: '198.51.100.141',
    })
    const { cookie: cookieC } = await registerAndVerifyUser({
      email: 'iso_c@pulse.test',
      password: 'Password123!',
      name: 'Iso User C',
      username: 'iso_user_c',
      ip: '198.51.100.142',
    })

    const userA = ((await (await callApi('/api/profile', { cookie: cookieA })).json()) as { user: { id: string } }).user
    const userB = ((await (await callApi('/api/profile', { cookie: cookieB })).json()) as { user: { id: string } }).user

    // 1. User A cannot forge friend request ownership by supplying requesterId/userId/status
    const forgeRes = await callApi('/api/friends', {
      method: 'POST',
      cookie: cookieA,
      body: { username: 'iso_user_b', requesterId: userB.id, userId: userB.id, status: 'accepted' },
    })
    expect(forgeRes.status).toBe(201)
    const forgedFriend = ((await forgeRes.json()) as { friend: { id: string; status: string; peerUserId: string } }).friend
    expect(forgedFriend.status).toBe('pending_sent')
    expect(forgedFriend.peerUserId).toBe(userB.id)

    // 2. Unrelated User C receives 404 on User A/B's friendship row
    expect(
      (await callApi(`/api/friends/${forgedFriend.id}`, {
        method: 'PATCH',
        cookie: cookieC,
        body: { status: 'accepted' },
      })).status
    ).toBe(404)
    expect((await callApi(`/api/friends/${forgedFriend.id}`, { method: 'DELETE', cookie: cookieC })).status).toBe(404)

    // 3. User B blocks User A -> User A cannot see block ID, delete block, accept block, or re-request
    const blockRes = await callApi(`/api/friends/${forgedFriend.id}`, {
      method: 'PATCH',
      cookie: cookieB,
      body: { status: 'blocked' },
    })
    expect(blockRes.status).toBe(200)

    const aFriendsWhileBlocked = (await (await callApi('/api/friends', { cookie: cookieA })).json()) as {
      friends: Array<{ id: string; status: string }>
    }
    expect(aFriendsWhileBlocked.friends.some((f) => f.id === forgedFriend.id)).toBe(false)

    // Blocker User B CAN still see the blocked relationship in GET /api/friends
    const bFriendsWhileBlocked = (await (await callApi('/api/friends', { cookie: cookieB })).json()) as {
      friends: Array<{ id: string; status: string }>
    }
    expect(bFriendsWhileBlocked.friends.some((f) => f.id === forgedFriend.id && f.status === 'blocked')).toBe(true)

    // Blocked User A cannot delete User B's block
    const blockedDeleteRes = await callApi(`/api/friends/${forgedFriend.id}`, {
      method: 'DELETE',
      cookie: cookieA,
    })
    expect(blockedDeleteRes.status).toBe(403)

    // Blocked relationship cannot be accepted directly by either User A (403) or User B (409)
    expect(
      (await callApi(`/api/friends/${forgedFriend.id}`, {
        method: 'PATCH',
        cookie: cookieA,
        body: { status: 'accepted' },
      })).status
    ).toBe(403)
    expect(
      (await callApi(`/api/friends/${forgedFriend.id}`, {
        method: 'PATCH',
        cookie: cookieB,
        body: { status: 'accepted' },
      })).status
    ).toBe(409)

    // Repeated friend requests from blocked User A remain rejected with 403
    expect(
      (await callApi('/api/friends', {
        method: 'POST',
        cookie: cookieA,
        body: { username: 'iso_user_b' },
      })).status
    ).toBe(403)

    // 4. Only blocker User B can remove the block, restoring normal friend workflow
    expect((await callApi(`/api/friends/${forgedFriend.id}`, { method: 'DELETE', cookie: cookieB })).status).toBe(200)
    const reReqRes = await callApi('/api/friends', {
      method: 'POST',
      cookie: cookieA,
      body: { username: 'iso_user_b' },
    })
    expect(reReqRes.status).toBe(201)
    const newReqId = ((await reReqRes.json()) as { friend: { id: string } }).friend.id
    expect(
      (await callApi(`/api/friends/${newReqId}`, {
        method: 'PATCH',
        cookie: cookieB,
        body: { status: 'accepted' },
      })).status
    ).toBe(200)

    // 5. Private profile restriction blocks discovery via friend search
    expect(
      (await callApi('/api/profile', { method: 'PATCH', cookie: cookieC, body: { profileVisibility: 'private' } })).status
    ).toBe(200)
    expect(
      (await callApi('/api/friends', { method: 'POST', cookie: cookieA, body: { username: 'iso_user_c' } })).status
    ).toBe(404)

    // 6. Private resources & shared challenge/community boundaries
    const habitBRes = await callApi('/api/habits', {
      method: 'POST',
      cookie: cookieB,
      body: {
        userId: userA.id,
        name: 'ISOLATION_B_HABIT',
        category: 'productivity',
        icon: '🔒',
        accentColor: '#C7F36B',
        type: 'boolean',
        targetValue: 1,
        unit: 'session',
        frequency: 'daily',
        selectedDays: [0, 1, 2, 3, 4, 5, 6],
        timezone: 'UTC',
        startDate: '2026-12-01',
        restDays: [],
        privacy: 'private',
        tags: [],
      },
    })
    expect(habitBRes.status).toBe(201)
    const habitB = ((await habitBRes.json()) as { habit: { id: string; userId: string } }).habit
    expect(habitB.userId).toBe(userB.id)

    expect((await callApi(`/api/habits/${habitB.id}`, { method: 'PATCH', cookie: cookieA, body: { name: 'HACKED' } })).status).toBe(404)
    expect((await callApi(`/api/habits/${habitB.id}`, { method: 'DELETE', cookie: cookieA })).status).toBe(404)
    expect(((await (await callApi('/api/habits', { cookie: cookieA })).json()) as { habits: unknown[] }).habits).toHaveLength(0)

    const focusBRes = await callApi('/api/focus', {
      method: 'POST',
      cookie: cookieB,
      body: { title: 'Private Focus B', duration: 600, habitId: habitB.id },
    })
    expect(focusBRes.status).toBe(201)
    const focusBId = ((await focusBRes.json()) as { session: { id: string } }).session.id
    expect((await callApi('/api/focus', { cookie: cookieA, body: undefined })).status).toBe(200)
    expect(((await (await callApi('/api/focus', { cookie: cookieA })).json()) as { sessions: unknown[] }).sessions).toHaveLength(0)
    expect((await callApi(`/api/focus/${focusBId}`, { method: 'PATCH', cookie: cookieA, body: { elapsed: 500 } })).status).toBe(404)
    expect((await callApi(`/api/focus/${focusBId}`, { method: 'DELETE', cookie: cookieA })).status).toBe(404)

    // Private challenge vs Public challenge permissions
    const privChal = ((await (await callApi('/api/challenges', {
      method: 'POST',
      cookie: cookieB,
      body: {
        title: 'Private Sprint B',
        description: 'Only B',
        habitType: 'boolean',
        targetPerDay: 1,
        unit: 'done',
        durationDays: 7,
        startDate: '2026-12-01',
        endDate: '2026-12-07',
        privacy: 'private',
      },
    })).json()) as { challenge: { id: string } }).challenge
    const pubChal = ((await (await callApi('/api/challenges', {
      method: 'POST',
      cookie: cookieB,
      body: {
        title: 'Public Sprint B',
        description: 'Shared open',
        habitType: 'boolean',
        targetPerDay: 1,
        unit: 'done',
        durationDays: 7,
        startDate: '2026-12-01',
        endDate: '2026-12-07',
        privacy: 'public',
      },
    })).json()) as { challenge: { id: string } }).challenge

    expect((await callApi(`/api/challenges/${privChal.id}/join`, { method: 'POST', cookie: cookieA })).status).toBe(403)
    expect((await callApi(`/api/challenges/${pubChal.id}/join`, { method: 'POST', cookie: cookieA })).status).toBe(200)
    // Participant A cannot delete B's public challenge
    expect((await callApi(`/api/challenges/${pubChal.id}`, { method: 'DELETE', cookie: cookieA })).status).toBe(404)

    // Invite-only community vs Open community permissions
    const privComm = ((await (await callApi('/api/communities', {
      method: 'POST',
      cookie: cookieB,
      body: { name: 'Private Guild B', description: 'Closed', privacy: 'invite_only' },
    })).json()) as { community: { id: string } }).community
    const openComm = ((await (await callApi('/api/communities', {
      method: 'POST',
      cookie: cookieB,
      body: { name: 'Open Guild B', description: 'Open', privacy: 'open' },
    })).json()) as { community: { id: string } }).community

    expect((await callApi(`/api/communities/${privComm.id}/toggle`, { method: 'POST', cookie: cookieA })).status).toBe(403)
    expect((await callApi(`/api/communities/${openComm.id}/toggle`, { method: 'POST', cookie: cookieA })).status).toBe(200)
    expect((await callApi(`/api/communities/${openComm.id}`, { method: 'DELETE', cookie: cookieA })).status).toBe(404)
  })
})
