import { Hono } from 'hono'
import { and, desc, eq, gte, lte } from 'drizzle-orm'
import { z } from 'zod'
import { activityFeed, habitCompletions, habits } from '../db/schema'
import { requireAuth, type AppContextEnv } from '../middleware/auth'
import { syncUserAchievements } from '../lib/achievements'
import { calculateMaxStreakForUser } from '../lib/streak'
import { enforceRateLimit } from '../lib/otp'

const createCompletionSchema = z.object({
  habitId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  value: z.number().finite().min(0).max(100000),
  notes: z.string().trim().max(500).optional(),
  mood: z.enum(['great', 'good', 'okay', 'bad', 'terrible']).optional(),
})

function serializeCompletion(row: typeof habitCompletions.$inferSelect) {
  return {
    id: row.id,
    habitId: row.habitId,
    userId: row.userId,
    date: row.date,
    value: row.value,
    notes: row.notes ?? undefined,
    mood: row.mood ?? undefined,
    isDemo: row.isDemo,
    completedAt: row.completedAt,
  }
}

export const completionRoutes = new Hono<AppContextEnv>()

completionRoutes.use('*', requireAuth)

completionRoutes.get('/', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const habitId = c.req.query('habitId')
  const startDate = c.req.query('startDate')
  const endDate = c.req.query('endDate')

  const conditions = [eq(habitCompletions.userId, authUser.id)]
  if (habitId) conditions.push(eq(habitCompletions.habitId, habitId))
  if (startDate) conditions.push(gte(habitCompletions.date, startDate))
  if (endDate) conditions.push(lte(habitCompletions.date, endDate))

  const rows = await db
    .select()
    .from(habitCompletions)
    .where(and(...conditions))
    .orderBy(desc(habitCompletions.date), desc(habitCompletions.completedAt))

  return c.json({ completions: rows.map(serializeCompletion) })
})

completionRoutes.post('/', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `comp:log:${authUser.id}`, 60_000, 60)
  if (!limit.allowed) {
    return c.json({ error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` }, 429)
  }

  const body = await c.req.json().catch(() => null)
  const parsed = createCompletionSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid completion payload' }, 400)
  }

  // Ownership check: verify the habit belongs to the authenticated user
  const ownedHabitRows = await db
    .select()
    .from(habits)
    .where(and(eq(habits.id, parsed.data.habitId), eq(habits.userId, authUser.id)))
    .limit(1)

  if (ownedHabitRows.length === 0) {
    return c.json({ error: 'Habit not found' }, 404)
  }

  const habit = ownedHabitRows[0]

  // Value === 0 represents toggling off / clearing completions for that habit on that date
  if (parsed.data.value === 0) {
    await db
      .delete(habitCompletions)
      .where(
        and(
          eq(habitCompletions.habitId, habit.id),
          eq(habitCompletions.userId, authUser.id),
          eq(habitCompletions.date, parsed.data.date)
        )
      )
    return c.json({ cleared: true, habitId: habit.id, date: parsed.data.date })
  }

  const now = new Date().toISOString()
  const inserted = await db
    .insert(habitCompletions)
    .values({
      id: crypto.randomUUID(),
      habitId: habit.id,
      userId: authUser.id,
      date: parsed.data.date,
      value: parsed.data.value,
      notes: parsed.data.notes ?? null,
      mood: parsed.data.mood ?? null,
      completedAt: now,
    })
    .returning()

  if (habit.privacy !== 'private' && !authUser.ghostMode && authUser.activityVisibility !== 'private') {
    await db.insert(activityFeed).values({
      id: crypto.randomUUID(),
      userId: authUser.id,
      type: 'habit_complete',
      message: `logged ${parsed.data.value} ${habit.unit} for ${habit.name} ${habit.icon}`,
      metadata: JSON.stringify({ habitId: habit.id, date: parsed.data.date }),
      createdAt: now,
    })
  }

  const maxStreak = await calculateMaxStreakForUser(db, authUser.id)
  await syncUserAchievements(db, authUser.id, maxStreak)

  return c.json({ completion: serializeCompletion(inserted[0]) }, 201)
})

completionRoutes.delete('/:id', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const id = c.req.param('id')

  const deleted = await db
    .delete(habitCompletions)
    .where(and(eq(habitCompletions.id, id), eq(habitCompletions.userId, authUser.id)))
    .returning({ id: habitCompletions.id })

  if (deleted.length === 0) {
    return c.json({ error: 'Completion not found' }, 404)
  }

  return c.json({ deleted: true, id })
})
