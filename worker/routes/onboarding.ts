import { Hono } from 'hono'
import { and, eq, ne, sql } from 'drizzle-orm'
import { z } from 'zod'
import { account, habits, user as userTable } from '../db/schema'
import { requireAuth, type AppContextEnv } from '../middleware/auth'
import { enforceRateLimit } from '../lib/otp'
import { syncUserAchievements } from '../lib/achievements'
import {
  HABIT_CATEGORIES,
  isValidAvatarUrl,
  isValidTimezone,
  parseHabitInterests,
  parseVisibility,
  serializeUser,
  type HabitCategory,
} from '../lib/user-serializer'

const MAX_ONBOARDING_STEP = 5

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(30, 'Username must be at most 30 characters')
  .regex(
    /^[a-zA-Z0-9_.]+$/,
    'Username may contain only letters, numbers, underscores, and dots'
  )

const visibilitySchema = z.enum(['private', 'friends', 'public'])
const categoryEnum = z.enum(HABIT_CATEGORIES)

const progressSchema = z.object({
  step: z.number().int().min(0).max(MAX_ONBOARDING_STEP).optional(),
  displayName: z.string().trim().min(2, 'Display name must be at least 2 characters').max(80).optional(),
  username: usernameSchema.optional(),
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
  dailyReminders: z.boolean().optional(),
  reminderTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Reminder time must use HH:MM 24-hour format')
    .nullable()
    .optional(),
  dailyHabitGoal: z.number().int().min(1).max(20).optional(),
  habitInterests: z.array(categoryEnum).max(HABIT_CATEGORIES.length).optional(),
  notificationsEnabled: z.boolean().optional(),
  ghostMode: z.boolean().optional(),
  profileVisibility: visibilitySchema.optional(),
  activityVisibility: visibilitySchema.optional(),
})

const completeSchema = progressSchema.extend({
  createStarterHabits: z.boolean().optional(),
})

const STARTER_HABIT_TEMPLATES: Record<
  HabitCategory,
  { name: string; icon: string; accentColor: string; type: 'boolean' | 'duration' | 'count' | 'quantity'; targetValue: number; unit: string }
> = {
  health: { name: 'Daily Hydration', icon: '💧', accentColor: '#66BFFF', type: 'quantity', targetValue: 2.5, unit: 'litres' },
  fitness: { name: 'Daily Movement', icon: '⚡', accentColor: '#C7F36B', type: 'duration', targetValue: 30, unit: 'mins' },
  learning: { name: 'Focused Reading', icon: '📚', accentColor: '#9B8CFF', type: 'count', targetValue: 15, unit: 'pages' },
  mindfulness: { name: 'Evening Reflection', icon: '✍️', accentColor: '#FF806B', type: 'boolean', targetValue: 1, unit: 'entry' },
  productivity: { name: 'Deep Work Block', icon: '💻', accentColor: '#C7F36B', type: 'duration', targetValue: 45, unit: 'mins' },
  social: { name: 'Check in with a Friend', icon: '🤝', accentColor: '#66BFFF', type: 'boolean', targetValue: 1, unit: 'check-in' },
  creative: { name: 'Creative Practice', icon: '🎨', accentColor: '#9B8CFF', type: 'duration', targetValue: 25, unit: 'mins' },
  finance: { name: 'Daily Expense Review', icon: '📒', accentColor: '#C7F36B', type: 'boolean', targetValue: 1, unit: 'review' },
  other: { name: 'Core Daily Protocol', icon: '🎯', accentColor: '#C7F36B', type: 'boolean', targetValue: 1, unit: 'session' },
}

async function applyOnboardingUpdates(
  db: AppContextEnv['Variables']['db'],
  userId: string,
  data: z.infer<typeof progressSchema>
): Promise<{ ok: true } | { ok: false; status: 400 | 409; error: string }> {
  const updates: Partial<typeof userTable.$inferInsert> = {
    updatedAt: new Date(),
  }

  if (data.step !== undefined) updates.onboardingStep = data.step
  if (data.displayName !== undefined) updates.name = data.displayName
  if (data.avatarUrl !== undefined) updates.image = data.avatarUrl || null
  if (data.timezone !== undefined) updates.timezone = data.timezone
  if (data.dailyReminders !== undefined) updates.dailyReminders = data.dailyReminders
  if (data.reminderTime !== undefined) updates.reminderTime = data.reminderTime
  if (data.dailyHabitGoal !== undefined) updates.dailyHabitGoal = data.dailyHabitGoal
  if (data.habitInterests !== undefined) {
    updates.habitInterests = JSON.stringify(Array.from(new Set(data.habitInterests)))
  }
  if (data.notificationsEnabled !== undefined) updates.notificationsEnabled = data.notificationsEnabled
  if (data.ghostMode !== undefined) updates.ghostMode = data.ghostMode
  if (data.profileVisibility !== undefined) updates.profileVisibility = data.profileVisibility
  if (data.activityVisibility !== undefined) updates.activityVisibility = data.activityVisibility

  if (data.username !== undefined) {
    const normalized = data.username.toLowerCase()
    const taken = await db
      .select({ id: userTable.id })
      .from(userTable)
      .where(and(eq(userTable.username, normalized), ne(userTable.id, userId)))
      .limit(1)

    if (taken.length > 0) {
      return { ok: false, status: 409, error: 'That username is already taken' }
    }

    updates.username = normalized
    updates.displayUsername = data.username
  }

  await db.update(userTable).set(updates).where(eq(userTable.id, userId))
  return { ok: true }
}

export const onboardingRoutes = new Hono<AppContextEnv>()

onboardingRoutes.use('*', requireAuth)

onboardingRoutes.get('/', async (c) => {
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

onboardingRoutes.get('/username-available', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `onboarding:uname:${authUser.id}`, 60_000, 30)
  if (!limit.allowed) {
    return c.json(
      { error: `Too many availability checks. Try again in ${limit.retryAfterSeconds}s.` },
      429
    )
  }

  const raw = c.req.query('username') ?? ''
  const parsed = usernameSchema.safeParse(raw)
  if (!parsed.success) {
    return c.json(
      {
        available: false,
        valid: false,
        error: parsed.error.issues[0]?.message || 'Invalid username format',
      },
      400
    )
  }

  const normalized = parsed.data.toLowerCase()
  const existing = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(and(eq(userTable.username, normalized), ne(userTable.id, authUser.id)))
    .limit(1)

  return c.json({
    valid: true,
    available: existing.length === 0,
    normalized,
  })
})

onboardingRoutes.patch('/progress', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const rawBody = (await c.req.json().catch(() => null)) as Record<string, unknown> | null
  if (rawBody && typeof rawBody === 'object' && 'onboarded' in rawBody) {
    return c.json({ error: 'Onboarding completion requires /api/onboarding/complete' }, 400)
  }

  const parsed = progressSchema.safeParse(rawBody)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid onboarding input' }, 400)
  }

  const applied = await applyOnboardingUpdates(db, authUser.id, parsed.data)
  if (!applied.ok) {
    return c.json({ error: applied.error }, applied.status)
  }

  const [rows, accounts] = await Promise.all([
    db.select().from(userTable).where(eq(userTable.id, authUser.id)).limit(1),
    db
      .select({ providerId: account.providerId })
      .from(account)
      .where(eq(account.userId, authUser.id)),
  ])

  return c.json({
    user: serializeUser(
      rows[0],
      accounts.map((a) => a.providerId)
    ),
  })
})

onboardingRoutes.post('/complete', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const rawBody = await c.req.json().catch(() => ({}))
  const parsed = completeSchema.safeParse(rawBody ?? {})
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid onboarding completion input' }, 400)
  }

  const { createStarterHabits, ...profileFields } = parsed.data
  if (Object.keys(profileFields).length > 0) {
    const applied = await applyOnboardingUpdates(db, authUser.id, profileFields)
    if (!applied.ok) {
      return c.json({ error: applied.error }, applied.status)
    }
  }

  const [rows, accounts] = await Promise.all([
    db.select().from(userTable).where(eq(userTable.id, authUser.id)).limit(1),
    db
      .select({ providerId: account.providerId })
      .from(account)
      .where(eq(account.userId, authUser.id)),
  ])

  const current = rows[0]
  if (!current) {
    return c.json({ error: 'User not found' }, 404)
  }

  // Backend completeness checks so onboarding cannot be marked done prematurely
  if (current.onboardingStep < 2 && !(parsed.data.step !== undefined && parsed.data.step >= 2)) {
    return c.json(
      { error: 'Please confirm your profile and schedule preferences before completing onboarding.' },
      400
    )
  }

  if (!current.name || current.name.trim().length < 2) {
    return c.json({ error: 'Display name must be at least 2 characters before completing onboarding.' }, 400)
  }

  if (!current.username || !usernameSchema.safeParse(current.username).success) {
    return c.json({ error: 'A valid username handle is required before completing onboarding.' }, 400)
  }

  if (!isValidTimezone(current.timezone)) {
    return c.json({ error: 'A valid timezone must be confirmed before completing onboarding.' }, 400)
  }

  if (current.dailyHabitGoal < 1 || current.dailyHabitGoal > 20) {
    return c.json({ error: 'Daily habit goal must be between 1 and 20.' }, 400)
  }

  const nowDate = new Date()
  await db
    .update(userTable)
    .set({
      onboarded: true,
      onboardingStep: MAX_ONBOARDING_STEP,
      profileVisibility: parseVisibility(current.profileVisibility),
      activityVisibility: parseVisibility(current.activityVisibility),
      updatedAt: nowDate,
    })
    .where(eq(userTable.id, authUser.id))

  let starterHabitsCreated = 0
  if (createStarterHabits) {
    const interests = parseHabitInterests(current.habitInterests)
    const existingHabitsCountRow = await db
      .select({ count: sql<number>`count(*)` })
      .from(habits)
      .where(and(eq(habits.userId, authUser.id), eq(habits.isDemo, false)))
    const existingRealCount = Number(existingHabitsCountRow[0]?.count ?? 0)

    if (existingRealCount === 0 && interests.length > 0) {
      const todayStr = nowDate.toISOString().split('T')[0]
      const nowIso = nowDate.toISOString()
      const picked = interests.slice(0, 3)

      const habitRows = picked.map((category, idx) => {
        const tpl = STARTER_HABIT_TEMPLATES[category] || STARTER_HABIT_TEMPLATES.other
        return {
          id: crypto.randomUUID(),
          userId: authUser.id,
          name: tpl.name,
          description: `Starter ${category} protocol selected during onboarding`,
          category,
          icon: tpl.icon,
          accentColor: tpl.accentColor,
          type: tpl.type,
          targetValue: tpl.targetValue,
          unit: tpl.unit,
          frequency: 'daily',
          selectedDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
          reminderTime: current.dailyReminders ? current.reminderTime : null,
          timezone: current.timezone,
          startDate: todayStr,
          endDate: null,
          restDays: JSON.stringify([]),
          privacy: current.ghostMode ? 'private' : parseVisibility(current.activityVisibility),
          tags: JSON.stringify(['starter']),
          archived: false,
          order: idx,
          isDemo: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        }
      })

      await db.insert(habits).values(habitRows)
      starterHabitsCreated = habitRows.length
      await syncUserAchievements(db, authUser.id)
    }
  }

  const updatedRows = await db.select().from(userTable).where(eq(userTable.id, authUser.id)).limit(1)

  return c.json({
    user: serializeUser(
      updatedRows[0],
      accounts.map((a) => a.providerId)
    ),
    starterHabitsCreated,
  })
})
