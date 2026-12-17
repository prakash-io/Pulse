import { eq } from 'drizzle-orm'
import { createMiddleware } from 'hono/factory'
import { createAuth, resolveBaseURL } from '../auth'
import { createDb, type PulseDb } from '../db'
import { user as userTable } from '../db/schema'
import { recordAuditEvent } from '../lib/audit'
import type { WorkerEnv } from '../env'

export interface AuthenticatedUser {
  id: string
  sessionId: string
  sessionUpdatedAt: Date
  email: string
  name: string
  image?: string | null
  username?: string | null
  displayUsername?: string | null
  timezone: string
  onboarded: boolean
  onboardingStep: number
  dailyHabitGoal: number
  habitInterests: string[]
  reminderTime: string | null
  notificationsEnabled: boolean
  ghostMode: boolean
  profileVisibility: 'private' | 'friends' | 'public'
  activityVisibility: 'private' | 'friends' | 'public'
  dailyReminders: boolean
  createdAt: Date
}

export type AppContextEnv = {
  Bindings: WorkerEnv
  Variables: {
    authUser: AuthenticatedUser
    db: PulseDb
  }
}

export function getAllowedOrigins(env: WorkerEnv, requestUrl: string): Set<string> {
  const allowed = new Set<string>()
  try {
    allowed.add(new URL(requestUrl).origin)
  } catch {
    // ignore malformed URL
  }
  const baseURL = resolveBaseURL(env, requestUrl)
  try {
    allowed.add(new URL(baseURL).origin)
  } catch {
    // ignore invalid baseURL
  }
  if (env.TRUSTED_ORIGINS) {
    for (const part of env.TRUSTED_ORIGINS.split(',')) {
      const trimmed = part.trim()
      if (trimmed) allowed.add(trimmed)
    }
  }
  if (baseURL.startsWith('http://localhost') || baseURL.startsWith('http://127.0.0.1')) {
    allowed.add('http://localhost:5173')
    allowed.add('http://127.0.0.1:5173')
    allowed.add('http://localhost:8787')
    allowed.add('http://127.0.0.1:8787')
  }
  return allowed
}

export function isAllowedOrigin(request: Request, env: WorkerEnv): boolean {
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite === 'cross-site') {
    return false
  }

  const allowed = getAllowedOrigins(env, request.url)
  const origin = request.headers.get('origin')
  if (origin) {
    return allowed.has(origin)
  }

  const referer = request.headers.get('referer')
  if (referer) {
    try {
      return allowed.has(new URL(referer).origin)
    } catch {
      return false
    }
  }

  return true
}

const DISALLOWED_FORM_CONTENT_TYPES = [
  'application/x-www-form-urlencoded',
  'multipart/form-data',
  'text/plain',
]

export const csrfOriginGuard = createMiddleware<AppContextEnv>(async (c, next) => {
  const method = c.req.method.toUpperCase()
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    if (!isAllowedOrigin(c.req.raw, c.env)) {
      await recordAuditEvent(createDb(c.env.DB), {
        eventType: 'auth_blocked',
        outcome: 'blocked',
        request: c.req.raw,
        metadata: { reason: 'csrf_origin_mismatch', path: c.req.path },
      })
      return c.json({ error: 'Invalid request origin' }, 403)
    }

    const contentType = (c.req.header('content-type') || '').toLowerCase()
    if (contentType && DISALLOWED_FORM_CONTENT_TYPES.some((t) => contentType.includes(t))) {
      await recordAuditEvent(createDb(c.env.DB), {
        eventType: 'auth_blocked',
        outcome: 'blocked',
        request: c.req.raw,
        metadata: { reason: 'disallowed_content_type', path: c.req.path },
      })
      return c.json({ error: 'Unsupported media type. Use application/json.' }, 415)
    }
  }
  await next()
})

export const requireAuth = createMiddleware<AppContextEnv>(async (c, next) => {
  const auth = createAuth(c.env, c.req.url)
  const session = await auth.api.getSession({
    headers: c.req.raw.headers,
  })

  if (!session?.user) {
    return c.json({ error: 'Authentication required' }, 401)
  }

  const rawUser = session.user as Record<string, unknown>
  const rawSession = session.session as Record<string, unknown>
  if (!rawUser.emailVerified) {
    return c.json({ error: 'Email verification required' }, 403)
  }

  const db = createDb(c.env.DB)
  const freshUserRows = await db
    .select({ scheduledPurgeAt: userTable.scheduledPurgeAt })
    .from(userTable)
    .where(eq(userTable.id, String(rawUser.id)))
    .limit(1)
  if (freshUserRows[0]?.scheduledPurgeAt && freshUserRows[0].scheduledPurgeAt.getTime() <= Date.now()) {
    await db.delete(userTable).where(eq(userTable.id, String(rawUser.id)))
    return c.json({ error: 'Account has been permanently deleted per scheduled request.' }, 401)
  }

  let parsedInterests: string[] = []
  if (typeof rawUser.habitInterests === 'string') {
    try {
      const val = JSON.parse(rawUser.habitInterests)
      if (Array.isArray(val)) parsedInterests = val.filter((v): v is string => typeof v === 'string')
    } catch {
      parsedInterests = []
    }
  } else if (Array.isArray(rawUser.habitInterests)) {
    parsedInterests = rawUser.habitInterests.filter((v): v is string => typeof v === 'string')
  }

  const profileVisibility =
    rawUser.profileVisibility === 'private' ||
    rawUser.profileVisibility === 'friends' ||
    rawUser.profileVisibility === 'public'
      ? rawUser.profileVisibility
      : 'friends'

  const activityVisibility =
    rawUser.activityVisibility === 'private' ||
    rawUser.activityVisibility === 'friends' ||
    rawUser.activityVisibility === 'public'
      ? rawUser.activityVisibility
      : 'friends'

  c.set('authUser', {
    id: String(rawUser.id),
    sessionId: String(rawSession.id || ''),
    sessionUpdatedAt:
      rawSession.updatedAt instanceof Date
        ? rawSession.updatedAt
        : new Date(String(rawSession.updatedAt || Date.now())),
    email: String(rawUser.email),
    name: String(rawUser.name || rawUser.username || 'Member'),
    image: (rawUser.image as string | null | undefined) ?? null,
    username: (rawUser.username as string | null | undefined) ?? null,
    displayUsername: (rawUser.displayUsername as string | null | undefined) ?? null,
    timezone: typeof rawUser.timezone === 'string' ? rawUser.timezone : 'UTC',
    onboarded: Boolean(rawUser.onboarded ?? false),
    onboardingStep: typeof rawUser.onboardingStep === 'number' ? rawUser.onboardingStep : 0,
    dailyHabitGoal: typeof rawUser.dailyHabitGoal === 'number' ? rawUser.dailyHabitGoal : 3,
    habitInterests: parsedInterests,
    reminderTime: typeof rawUser.reminderTime === 'string' ? rawUser.reminderTime : null,
    notificationsEnabled: Boolean(rawUser.notificationsEnabled ?? false),
    ghostMode: Boolean(rawUser.ghostMode ?? false),
    profileVisibility,
    activityVisibility,
    dailyReminders: rawUser.dailyReminders === undefined ? true : Boolean(rawUser.dailyReminders),
    createdAt: rawUser.createdAt instanceof Date ? rawUser.createdAt : new Date(String(rawUser.createdAt)),
  })
  c.set('db', db)

  await next()
})
