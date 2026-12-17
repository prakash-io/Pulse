import { Hono } from 'hono'
import { and, desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { focusSessions, habits } from '../db/schema'
import { requireAuth, type AppContextEnv } from '../middleware/auth'
import { syncUserAchievements } from '../lib/achievements'
import { enforceRateLimit } from '../lib/otp'

const createFocusSchema = z.object({
  title: z.string().trim().min(1).max(160),
  duration: z.number().int().min(60).max(86400),
  habitId: z.string().min(1).optional().nullable(),
})

const updateFocusSchema = z.object({
  elapsed: z.number().int().min(0).max(86400).optional(),
  status: z.enum(['active', 'paused', 'completed', 'cancelled']).optional(),
  completedAt: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid completedAt timestamp')
    .optional()
    .nullable(),
})

function serializeSession(row: typeof focusSessions.$inferSelect) {
  return {
    id: row.id,
    userId: row.userId,
    habitId: row.habitId ?? undefined,
    title: row.title,
    duration: row.duration,
    elapsed: row.elapsed,
    status: row.status,
    isDemo: row.isDemo,
    startedAt: row.startedAt,
    completedAt: row.completedAt ?? undefined,
  }
}

export const focusRoutes = new Hono<AppContextEnv>()

focusRoutes.use('*', requireAuth)

focusRoutes.get('/', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') || 50)))
  const offset = Math.max(0, Number(c.req.query('offset') || 0))

  const rows = await db
    .select()
    .from(focusSessions)
    .where(eq(focusSessions.userId, authUser.id))
    .orderBy(desc(focusSessions.startedAt))
    .limit(limit)
    .offset(offset)

  return c.json({ sessions: rows.map(serializeSession) })
})

focusRoutes.post('/', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `focus:create:${authUser.id}`, 60_000, 30)
  if (!limit.allowed) {
    return c.json({ error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` }, 429)
  }

  const body = await c.req.json().catch(() => null)
  const parsed = createFocusSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid focus session input' }, 400)
  }

  let verifiedHabitId: string | null = null
  if (parsed.data.habitId) {
    const habitCheck = await db
      .select({ id: habits.id })
      .from(habits)
      .where(and(eq(habits.id, parsed.data.habitId), eq(habits.userId, authUser.id)))
      .limit(1)

    if (habitCheck.length === 0) {
      return c.json({ error: 'Linked habit not found' }, 404)
    }
    verifiedHabitId = habitCheck[0].id
  }

  const inserted = await db
    .insert(focusSessions)
    .values({
      id: crypto.randomUUID(),
      userId: authUser.id,
      habitId: verifiedHabitId,
      title: parsed.data.title,
      duration: parsed.data.duration,
      elapsed: 0,
      status: 'active',
      startedAt: new Date().toISOString(),
      completedAt: null,
    })
    .returning()

  return c.json({ session: serializeSession(inserted[0]) }, 201)
})

focusRoutes.patch('/:id', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const id = c.req.param('id')

  const body = await c.req.json().catch(() => null)
  const parsed = updateFocusSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid update input' }, 400)
  }

  const existing = await db
    .select()
    .from(focusSessions)
    .where(and(eq(focusSessions.id, id), eq(focusSessions.userId, authUser.id)))
    .limit(1)

  if (existing.length === 0) {
    return c.json({ error: 'Focus session not found' }, 404)
  }

  const updates: Partial<typeof focusSessions.$inferInsert> = {}
  if (parsed.data.elapsed !== undefined) updates.elapsed = parsed.data.elapsed
  if (parsed.data.status !== undefined) updates.status = parsed.data.status
  if (parsed.data.completedAt !== undefined) updates.completedAt = parsed.data.completedAt

  const updated = await db
    .update(focusSessions)
    .set(updates)
    .where(and(eq(focusSessions.id, id), eq(focusSessions.userId, authUser.id)))
    .returning()

  if (parsed.data.status === 'completed') {
    await syncUserAchievements(db, authUser.id)
  }

  return c.json({ session: serializeSession(updated[0]) })
})

focusRoutes.delete('/:id', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const id = c.req.param('id')

  const deleted = await db
    .delete(focusSessions)
    .where(and(eq(focusSessions.id, id), eq(focusSessions.userId, authUser.id)))
    .returning({ id: focusSessions.id })

  if (deleted.length === 0) {
    return c.json({ error: 'Focus session not found' }, 404)
  }

  return c.json({ deleted: true, id })
})
