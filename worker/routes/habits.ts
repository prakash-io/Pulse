import { Hono } from 'hono'
import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { habits } from '../db/schema'
import { requireAuth, type AppContextEnv } from '../middleware/auth'
import { syncUserAchievements } from '../lib/achievements'
import { enforceRateLimit } from '../lib/otp'
import { isValidTimezone } from '../lib/user-serializer'

const habitTypeSchema = z.enum(['boolean', 'count', 'duration', 'quantity', 'reduction'])
const habitFreqSchema = z.enum(['daily', 'weekdays', 'custom'])
const privacySchema = z.enum(['private', 'friends', 'public'])
const categorySchema = z.enum([
  'health',
  'fitness',
  'learning',
  'mindfulness',
  'productivity',
  'social',
  'creative',
  'finance',
  'other',
])

const createHabitSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
  category: categorySchema.default('productivity'),
  icon: z.string().trim().min(1).max(16).default('⚡'),
  accentColor: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).default('#C7F36B'),
  type: habitTypeSchema.default('boolean'),
  targetValue: z.number().finite().positive().max(100000).default(1),
  unit: z.string().trim().min(1).max(32).default('times'),
  frequency: habitFreqSchema.default('daily'),
  selectedDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([0, 1, 2, 3, 4, 5, 6]),
  reminderTime: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Reminder time must use HH:MM format')
    .optional()
    .nullable(),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine(isValidTimezone, 'Invalid IANA timezone')
    .default('UTC'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  restDays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
  privacy: privacySchema.default('friends'),
  tags: z.array(z.string().trim().max(32)).max(10).default([]),
})

const updateHabitSchema = createHabitSchema.partial().extend({
  archived: z.boolean().optional(),
  order: z.number().int().min(0).max(10000).optional(),
})

function serializeHabit(row: typeof habits.$inferSelect) {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    description: row.description ?? undefined,
    category: row.category,
    icon: row.icon,
    accentColor: row.accentColor,
    type: row.type,
    targetValue: row.targetValue,
    unit: row.unit,
    frequency: row.frequency,
    selectedDays: JSON.parse(row.selectedDays) as number[],
    reminderTime: row.reminderTime ?? undefined,
    timezone: row.timezone,
    startDate: row.startDate,
    endDate: row.endDate ?? undefined,
    restDays: JSON.parse(row.restDays) as number[],
    privacy: row.privacy,
    tags: JSON.parse(row.tags) as string[],
    archived: row.archived,
    isDemo: row.isDemo,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    order: row.order,
  }
}

export const habitRoutes = new Hono<AppContextEnv>()

habitRoutes.use('*', requireAuth)

habitRoutes.get('/', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const rows = await db
    .select()
    .from(habits)
    .where(eq(habits.userId, authUser.id))
    .orderBy(asc(habits.order), asc(habits.createdAt))

  return c.json({ habits: rows.map(serializeHabit) })
})

habitRoutes.post('/', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `habits:create:${authUser.id}`, 60_000, 30)
  if (!limit.allowed) {
    return c.json({ error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` }, 429)
  }

  const body = await c.req.json().catch(() => null)
  const parsed = createHabitSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid habit payload' }, 400)
  }
  if (parsed.data.endDate && parsed.data.endDate < parsed.data.startDate) {
    return c.json({ error: 'End date must be on or after start date' }, 400)
  }

  const existing = await db
    .select({ id: habits.id })
    .from(habits)
    .where(eq(habits.userId, authUser.id))

  const now = new Date().toISOString()
  const newRow: typeof habits.$inferInsert = {
    id: crypto.randomUUID(),
    userId: authUser.id,
    name: parsed.data.name,
    description: parsed.data.description ?? null,
    category: parsed.data.category,
    icon: parsed.data.icon,
    accentColor: parsed.data.accentColor,
    type: parsed.data.type,
    targetValue: parsed.data.targetValue,
    unit: parsed.data.unit,
    frequency: parsed.data.frequency,
    selectedDays: JSON.stringify(parsed.data.selectedDays),
    reminderTime: parsed.data.reminderTime ?? null,
    timezone: parsed.data.timezone,
    startDate: parsed.data.startDate,
    endDate: parsed.data.endDate ?? null,
    restDays: JSON.stringify(parsed.data.restDays),
    privacy: parsed.data.privacy,
    tags: JSON.stringify(parsed.data.tags),
    archived: false,
    order: existing.length,
    createdAt: now,
    updatedAt: now,
  }

  const inserted = await db.insert(habits).values(newRow).returning()
  await syncUserAchievements(db, authUser.id)

  return c.json({ habit: serializeHabit(inserted[0]) }, 201)
})

habitRoutes.patch('/:id', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const id = c.req.param('id')

  const body = await c.req.json().catch(() => null)
  const parsed = updateHabitSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid update payload' }, 400)
  }

  const existing = await db
    .select()
    .from(habits)
    .where(and(eq(habits.id, id), eq(habits.userId, authUser.id)))
    .limit(1)

  if (existing.length === 0) {
    return c.json({ error: 'Habit not found' }, 404)
  }

  const nextStart = parsed.data.startDate ?? existing[0].startDate
  const nextEnd = parsed.data.endDate !== undefined ? parsed.data.endDate : existing[0].endDate
  if (nextEnd && nextEnd < nextStart) {
    return c.json({ error: 'End date must be on or after start date' }, 400)
  }

  const updates: Partial<typeof habits.$inferInsert> = {
    updatedAt: new Date().toISOString(),
  }

  if (parsed.data.name !== undefined) updates.name = parsed.data.name
  if (parsed.data.description !== undefined) updates.description = parsed.data.description
  if (parsed.data.category !== undefined) updates.category = parsed.data.category
  if (parsed.data.icon !== undefined) updates.icon = parsed.data.icon
  if (parsed.data.accentColor !== undefined) updates.accentColor = parsed.data.accentColor
  if (parsed.data.type !== undefined) updates.type = parsed.data.type
  if (parsed.data.targetValue !== undefined) updates.targetValue = parsed.data.targetValue
  if (parsed.data.unit !== undefined) updates.unit = parsed.data.unit
  if (parsed.data.frequency !== undefined) updates.frequency = parsed.data.frequency
  if (parsed.data.selectedDays !== undefined) updates.selectedDays = JSON.stringify(parsed.data.selectedDays)
  if (parsed.data.reminderTime !== undefined) updates.reminderTime = parsed.data.reminderTime
  if (parsed.data.timezone !== undefined) updates.timezone = parsed.data.timezone
  if (parsed.data.startDate !== undefined) updates.startDate = parsed.data.startDate
  if (parsed.data.endDate !== undefined) updates.endDate = parsed.data.endDate
  if (parsed.data.restDays !== undefined) updates.restDays = JSON.stringify(parsed.data.restDays)
  if (parsed.data.privacy !== undefined) updates.privacy = parsed.data.privacy
  if (parsed.data.tags !== undefined) updates.tags = JSON.stringify(parsed.data.tags)
  if (parsed.data.archived !== undefined) updates.archived = parsed.data.archived
  if (parsed.data.order !== undefined) updates.order = parsed.data.order

  const updated = await db
    .update(habits)
    .set(updates)
    .where(and(eq(habits.id, id), eq(habits.userId, authUser.id)))
    .returning()

  return c.json({ habit: serializeHabit(updated[0]) })
})

habitRoutes.delete('/:id', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const id = c.req.param('id')

  const deleted = await db
    .delete(habits)
    .where(and(eq(habits.id, id), eq(habits.userId, authUser.id)))
    .returning({ id: habits.id })

  if (deleted.length === 0) {
    return c.json({ error: 'Habit not found' }, 404)
  }

  return c.json({ deleted: true, id })
})
