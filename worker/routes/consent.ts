import { Hono } from 'hono'
import { desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { createAuth, resolveBaseURL } from '../auth'
import { createDb } from '../db'
import { cookieConsents } from '../db/schema'
import { enforceRateLimit } from '../lib/otp'
import type { AppContextEnv } from '../middleware/auth'

export const CONSENT_POLICY_VERSION = '2026-12-04.1'
export const CONSENT_COOKIE_NAME = 'pulse_cookie_consent'
export const CONSENT_SUBJECT_COOKIE_NAME = 'pulse_consent_subject'
const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 180 // 180 days

const saveConsentSchema = z.object({
  functional: z.boolean().default(false),
  analytics: z.boolean().default(false),
  marketing: z.boolean().default(false),
  source: z.enum(['banner', 'modal', 'settings', 'policy_page']).default('banner'),
})

function parseCookies(headerValue: string | undefined): Record<string, string> {
  if (!headerValue) return {}
  const out: Record<string, string> = {}
  for (const part of headerValue.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const key = part.slice(0, idx).trim()
    const val = part.slice(idx + 1).trim()
    out[key] = val
  }
  return out
}

function formatSetCookie(
  name: string,
  value: string,
  opts: { isHttps: boolean; httpOnly: boolean; maxAge: number }
): string {
  const parts = [
    `${name}=${value}`,
    'Path=/',
    `Max-Age=${opts.maxAge}`,
    'SameSite=Lax',
  ]
  if (opts.httpOnly) parts.push('HttpOnly')
  if (opts.isHttps) parts.push('Secure')
  return parts.join('; ')
}

function getClientIp(rawRequest: Request): string {
  return (
    rawRequest.headers.get('cf-connecting-ip')?.trim() ||
    rawRequest.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'local'
  )
}

async function resolveOptionalUserId(c: {
  env: AppContextEnv['Bindings']
  req: { url: string; raw: Request }
}): Promise<string | null> {
  try {
    const auth = createAuth(c.env, c.req.url)
    const session = await auth.api.getSession({ headers: c.req.raw.headers })
    const rawUser = session?.user as Record<string, unknown> | undefined
    if (rawUser?.id && rawUser.emailVerified) {
      return String(rawUser.id)
    }
    return null
  } catch {
    return null
  }
}

export const consentRoutes = new Hono<AppContextEnv>()

consentRoutes.get('/', async (c) => {
  const db = createDb(c.env.DB)
  const cookies = parseCookies(c.req.header('cookie'))
  const userId = await resolveOptionalUserId(c)

  let record: typeof cookieConsents.$inferSelect | undefined

  if (userId) {
    const rows = await db
      .select()
      .from(cookieConsents)
      .where(eq(cookieConsents.userId, userId))
      .orderBy(desc(cookieConsents.updatedAt))
      .limit(1)
    record = rows[0]
  }

  const rawSubject = cookies[CONSENT_SUBJECT_COOKIE_NAME]
  if (!record && rawSubject && /^[a-zA-Z0-9_-]{8,80}$/.test(rawSubject)) {
    const rows = await db
      .select()
      .from(cookieConsents)
      .where(eq(cookieConsents.subjectId, rawSubject))
      .limit(1)
    record = rows[0]
  }

  if (!record && cookies[CONSENT_COOKIE_NAME]) {
    try {
      const parsed = JSON.parse(decodeURIComponent(cookies[CONSENT_COOKIE_NAME])) as {
        policyVersion?: string
        functional?: boolean
        analytics?: boolean
        marketing?: boolean
        timestamp?: string
      }
      if (parsed && typeof parsed.policyVersion === 'string') {
        return c.json({
          currentPolicyVersion: CONSENT_POLICY_VERSION,
          consent: {
            policyVersion: parsed.policyVersion,
            necessary: true,
            functional: Boolean(parsed.functional),
            analytics: Boolean(parsed.analytics),
            marketing: Boolean(parsed.marketing),
            timestamp: parsed.timestamp || new Date().toISOString(),
            needsRenewal: parsed.policyVersion !== CONSENT_POLICY_VERSION,
          },
        })
      }
    } catch {
      // ignore malformed client cookie
    }
  }

  if (!record) {
    return c.json({
      currentPolicyVersion: CONSENT_POLICY_VERSION,
      consent: null,
    })
  }

  return c.json({
    currentPolicyVersion: CONSENT_POLICY_VERSION,
    consent: {
      policyVersion: record.policyVersion,
      necessary: true,
      functional: record.functional,
      analytics: record.analytics,
      marketing: record.marketing,
      source: record.source,
      timestamp: record.updatedAt.toISOString(),
      needsRenewal: record.policyVersion !== CONSENT_POLICY_VERSION,
    },
  })
})

consentRoutes.post('/', async (c) => {
  const db = createDb(c.env.DB)
  const ip = getClientIp(c.req.raw)
  const limit = await enforceRateLimit(db, `consent:ip:${ip}`, 60_000, 30)
  if (!limit.allowed) {
    return c.json(
      { error: `Too many consent updates. Try again in ${limit.retryAfterSeconds}s.` },
      429
    )
  }

  const body = await c.req.json().catch(() => null)
  const parsed = saveConsentSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid consent preferences' }, 400)
  }

  const userId = await resolveOptionalUserId(c)
  const cookies = parseCookies(c.req.header('cookie'))
  const existingAnonSubject = cookies[CONSENT_SUBJECT_COOKIE_NAME]
  const validAnonSubject =
    existingAnonSubject && /^[a-zA-Z0-9_-]{8,80}$/.test(existingAnonSubject)
      ? existingAnonSubject
      : crypto.randomUUID()

  const subjectId = userId ? `user:${userId}` : validAnonSubject
  const nowDate = new Date()

  await db
    .insert(cookieConsents)
    .values({
      id: crypto.randomUUID(),
      userId,
      subjectId,
      policyVersion: CONSENT_POLICY_VERSION,
      necessary: true,
      functional: parsed.data.functional,
      analytics: parsed.data.analytics,
      marketing: parsed.data.marketing,
      source: parsed.data.source,
      consentedAt: nowDate,
      updatedAt: nowDate,
    })
    .onConflictDoUpdate({
      target: cookieConsents.subjectId,
      set: {
        userId,
        policyVersion: CONSENT_POLICY_VERSION,
        necessary: true,
        functional: parsed.data.functional,
        analytics: parsed.data.analytics,
        marketing: parsed.data.marketing,
        source: parsed.data.source,
        updatedAt: nowDate,
      },
    })

  const baseURL = resolveBaseURL(c.env, c.req.url)
  const isHttps = baseURL.startsWith('https://') || c.req.url.startsWith('https://')

  const consentSnapshot = {
    policyVersion: CONSENT_POLICY_VERSION,
    necessary: true,
    functional: parsed.data.functional,
    analytics: parsed.data.analytics,
    marketing: parsed.data.marketing,
    timestamp: nowDate.toISOString(),
  }

  const headers = new Headers({ 'Content-Type': 'application/json' })
  headers.append(
    'Set-Cookie',
    formatSetCookie(CONSENT_SUBJECT_COOKIE_NAME, subjectId, {
      isHttps,
      httpOnly: true,
      maxAge: CONSENT_MAX_AGE_SECONDS,
    })
  )
  headers.append(
    'Set-Cookie',
    formatSetCookie(CONSENT_COOKIE_NAME, encodeURIComponent(JSON.stringify(consentSnapshot)), {
      isHttps,
      httpOnly: false,
      maxAge: CONSENT_MAX_AGE_SECONDS,
    })
  )

  return new Response(
    JSON.stringify({
      currentPolicyVersion: CONSENT_POLICY_VERSION,
      consent: {
        ...consentSnapshot,
        source: parsed.data.source,
        needsRenewal: false,
      },
    }),
    {
      status: 200,
      headers,
    }
  )
})
