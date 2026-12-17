import { Hono } from 'hono'
import { and, eq, ne } from 'drizzle-orm'
import { z } from 'zod'
import { account, user as userTable } from '../db/schema'
import { requireAuth, type AppContextEnv } from '../middleware/auth'
import { enforceRateLimit } from '../lib/otp'
import {
  HABIT_CATEGORIES,
  isValidAvatarUrl,
  isValidTimezone,
  serializeUser,
} from '../lib/user-serializer'

const visibilitySchema = z.enum(['private', 'friends', 'public'])

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_.]+$/, 'Username may contain only letters, numbers, underscores, and dots')
    .optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(512)
    .refine(isValidAvatarUrl, 'Avatar must be a preset or a valid HTTPS image URL')
    .nullable()
    .optional(),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine(isValidTimezone, 'Invalid IANA timezone identifier')
    .optional(),
  dailyHabitGoal: z.number().int().min(1).max(20).optional(),
  habitInterests: z.array(z.enum(HABIT_CATEGORIES)).max(HABIT_CATEGORIES.length).optional(),
  reminderTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Reminder time must use HH:MM 24-hour format')
    .nullable()
    .optional(),
  notificationsEnabled: z.boolean().optional(),
  ghostMode: z.boolean().optional(),
  profileVisibility: visibilitySchema.optional(),
  activityVisibility: visibilitySchema.optional(),
  dailyReminders: z.boolean().optional(),
})

export const profileRoutes = new Hono<AppContextEnv>()

profileRoutes.use('*', requireAuth)

profileRoutes.get('/', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const [rows, accounts] = await Promise.all([
    db.select().from(userTable).where(eq(userTable.id, authUser.id)).limit(1),
    db
      .select({ providerId: account.providerId })
      .from(account)
      .where(eq(account.userId, authUser.id)),
  ])

  if (rows.length === 0) {
    return c.json({ error: 'User not found' }, 404)
  }

  return c.json({
    user: serializeUser(
      rows[0],
      accounts.map((a) => a.providerId)
    ),
  })
})

profileRoutes.patch('/', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `profile:patch:${authUser.id}`, 60_000, 20)
  if (!limit.allowed) {
    return c.json({ error: `Too many profile updates. Try again in ${limit.retryAfterSeconds}s.` }, 429)
  }

  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
  if (body && typeof body === 'object' && 'onboarded' in body) {
    return c.json(
      { error: 'Onboarding completion must be finalized through /api/onboarding/complete' },
      400
    )
  }

  const parsed = updateProfileSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid profile input' }, 400)
  }

  const updates: Partial<typeof userTable.$inferInsert> = {
    updatedAt: new Date(),
  }

  if (parsed.data.displayName !== undefined) {
    updates.name = parsed.data.displayName
  }

  if (parsed.data.username !== undefined) {
    const normalized = parsed.data.username.toLowerCase()
    const taken = await db
      .select({ id: userTable.id })
      .from(userTable)
      .where(and(eq(userTable.username, normalized), ne(userTable.id, authUser.id)))
      .limit(1)

    if (taken.length > 0) {
      return c.json({ error: 'Username is already taken' }, 409)
    }

    updates.username = normalized
    updates.displayUsername = parsed.data.username
  }

  if (parsed.data.avatarUrl !== undefined) updates.image = parsed.data.avatarUrl || null
  if (parsed.data.timezone !== undefined) updates.timezone = parsed.data.timezone
  if (parsed.data.dailyHabitGoal !== undefined) updates.dailyHabitGoal = parsed.data.dailyHabitGoal
  if (parsed.data.habitInterests !== undefined) {
    updates.habitInterests = JSON.stringify(Array.from(new Set(parsed.data.habitInterests)))
  }
  if (parsed.data.reminderTime !== undefined) updates.reminderTime = parsed.data.reminderTime
  if (parsed.data.notificationsEnabled !== undefined) {
    updates.notificationsEnabled = parsed.data.notificationsEnabled
  }
  if (parsed.data.ghostMode !== undefined) updates.ghostMode = parsed.data.ghostMode
  if (parsed.data.profileVisibility !== undefined) {
    updates.profileVisibility = parsed.data.profileVisibility
  }
  if (parsed.data.activityVisibility !== undefined) {
    updates.activityVisibility = parsed.data.activityVisibility
  }
  if (parsed.data.dailyReminders !== undefined) updates.dailyReminders = parsed.data.dailyReminders

  await db.update(userTable).set(updates).where(eq(userTable.id, authUser.id))

  const [updatedRows, accounts] = await Promise.all([
    db.select().from(userTable).where(eq(userTable.id, authUser.id)).limit(1),
    db
      .select({ providerId: account.providerId })
      .from(account)
      .where(eq(account.userId, authUser.id)),
  ])

  return c.json({
    user: serializeUser(
      updatedRows[0],
      accounts.map((a) => a.providerId)
    ),
  })
})
