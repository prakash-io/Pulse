import { Hono } from 'hono'
import { and, desc, eq, inArray, or } from 'drizzle-orm'
import { z } from 'zod'
import {
  activityFeed,
  challengeParticipants,
  challenges,
  friendships,
  user as userTable,
} from '../db/schema'
import { requireAuth, type AppContextEnv } from '../middleware/auth'
import { syncUserAchievements } from '../lib/achievements'
import { enforceRateLimit } from '../lib/otp'

const createChallengeSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(500),
    habitType: z.enum(['boolean', 'count', 'duration', 'quantity', 'reduction']).default('duration'),
    targetPerDay: z.number().finite().positive().max(100000),
    unit: z.string().trim().min(1).max(32),
    durationDays: z.number().int().min(1).max(365),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    privacy: z.enum(['private', 'friends', 'public']).default('public'),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  })

async function getRelationshipSets(db: AppContextEnv['Variables']['db'], userId: string) {
  const rows = await db
    .select()
    .from(friendships)
    .where(or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId)))

  const friendIds: string[] = []
  const blockedSet = new Set<string>()
  for (const r of rows) {
    const peerId = r.requesterId === userId ? r.addresseeId : r.requesterId
    if (r.status === 'accepted') friendIds.push(peerId)
    else if (r.status === 'blocked') blockedSet.add(peerId)
  }
  return { friendIds, friendSet: new Set(friendIds), blockedSet }
}

export const challengeRoutes = new Hono<AppContextEnv>()

challengeRoutes.use('*', requireAuth)

challengeRoutes.get('/', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const [{ friendIds, friendSet, blockedSet }, myParticipantRows] = await Promise.all([
    getRelationshipSets(db, authUser.id),
    db
      .select({ challengeId: challengeParticipants.challengeId })
      .from(challengeParticipants)
      .where(eq(challengeParticipants.userId, authUser.id)),
  ])

  const myChallengeIds = myParticipantRows.map((p) => p.challengeId)

  const visibilityConditions = [
    eq(challenges.privacy, 'public'),
    eq(challenges.creatorId, authUser.id),
  ]
  if (myChallengeIds.length > 0) {
    visibilityConditions.push(inArray(challenges.id, myChallengeIds))
  }
  if (friendIds.length > 0) {
    visibilityConditions.push(
      and(eq(challenges.privacy, 'friends'), inArray(challenges.creatorId, friendIds))!
    )
  }

  const rawVisibleChallenges = await db
    .select()
    .from(challenges)
    .where(
      and(
        or(...visibilityConditions),
        or(eq(challenges.isDemo, false), eq(challenges.creatorId, authUser.id))
      )
    )
    .orderBy(desc(challenges.createdAt))

  const visibleChallenges = rawVisibleChallenges.filter((ch) => !blockedSet.has(ch.creatorId))

  if (visibleChallenges.length === 0) {
    return c.json({ challenges: [] })
  }

  const challengeIds = visibleChallenges.map((ch) => ch.id)
  const participantRows = await db
    .select()
    .from(challengeParticipants)
    .where(inArray(challengeParticipants.challengeId, challengeIds))

  const participantUserIds = Array.from(new Set(participantRows.map((p) => p.userId)))
  const users =
    participantUserIds.length > 0
      ? await db
          .select({
            id: userTable.id,
            username: userTable.username,
            name: userTable.name,
            image: userTable.image,
            ghostMode: userTable.ghostMode,
            profileVisibility: userTable.profileVisibility,
          })
          .from(userTable)
          .where(inArray(userTable.id, participantUserIds))
      : []

  const userMap = new Map(users.map((u) => [u.id, u]))
  const todayStr = new Date().toISOString().split('T')[0]

  const result = visibleChallenges.map((ch) => {
    const parts = participantRows
      .filter((p) => p.challengeId === ch.id && !blockedSet.has(p.userId))
      .sort((a, b) => b.progress - a.progress || b.daysCompleted - a.daysCompleted)
      .map((p) => {
        const u = userMap.get(p.userId)
        const isSelf = p.userId === authUser.id
        const isHiddenIdentity =
          !isSelf &&
          (Boolean(u?.ghostMode) ||
            u?.profileVisibility === 'private' ||
            (u?.profileVisibility === 'friends' && !friendSet.has(p.userId)))

        if (isHiddenIdentity) {
          return {
            userId: 'anonymous',
            username: 'private',
            displayName: 'Private Member',
            avatarUrl: undefined,
            progress: p.progress,
            daysCompleted: p.daysCompleted,
            currentStreak: p.currentStreak,
          }
        }

        return {
          userId: p.userId,
          username: u?.username || 'member',
          displayName: isSelf ? `${u?.name || authUser.name} (You)` : u?.name || 'Member',
          avatarUrl: u?.image ?? undefined,
          progress: p.progress,
          daysCompleted: p.daysCompleted,
          currentStreak: p.currentStreak,
        }
      })

    const computedStatus: 'upcoming' | 'active' | 'completed' =
      ch.status === 'completed' || ch.endDate < todayStr
        ? 'completed'
        : ch.startDate > todayStr
        ? 'upcoming'
        : 'active'

    return {
      id: ch.id,
      title: ch.title,
      description: ch.description,
      habitType: ch.habitType,
      targetPerDay: ch.targetPerDay,
      unit: ch.unit,
      durationDays: ch.durationDays,
      startDate: ch.startDate,
      endDate: ch.endDate,
      creatorId: ch.creatorId,
      privacy: ch.privacy,
      status: computedStatus,
      isDemo: ch.isDemo,
      participants: parts,
    }
  })

  return c.json({ challenges: result })
})

challengeRoutes.post('/', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `chal:create:${authUser.id}`, 60_000, 10)
  if (!limit.allowed) {
    return c.json({ error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` }, 429)
  }

  const body = await c.req.json().catch(() => null)
  const parsed = createChallengeSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid challenge input' }, 400)
  }

  const now = new Date().toISOString()
  const todayStr = now.split('T')[0]
  const status = parsed.data.startDate > todayStr ? 'upcoming' : 'active'
  const challengeId = crypto.randomUUID()

  await db.insert(challenges).values({
    id: challengeId,
    title: parsed.data.title,
    description: parsed.data.description,
    habitType: parsed.data.habitType,
    targetPerDay: parsed.data.targetPerDay,
    unit: parsed.data.unit,
    durationDays: parsed.data.durationDays,
    startDate: parsed.data.startDate,
    endDate: parsed.data.endDate,
    creatorId: authUser.id,
    privacy: parsed.data.privacy,
    status,
    createdAt: now,
  })

  await db.insert(challengeParticipants).values({
    id: crypto.randomUUID(),
    challengeId,
    userId: authUser.id,
    progress: 0,
    daysCompleted: 0,
    currentStreak: 0,
    lastLoggedDate: null,
    joinedAt: now,
  })

  return c.json(
    {
      challenge: {
        id: challengeId,
        ...parsed.data,
        creatorId: authUser.id,
        status,
        participants: [
          {
            userId: authUser.id,
            username: authUser.username || 'you',
            displayName: `${authUser.name} (You)`,
            avatarUrl: authUser.image ?? undefined,
            progress: 0,
            daysCompleted: 0,
            currentStreak: 0,
          },
        ],
      },
    },
    201
  )
})

challengeRoutes.delete('/:id', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const challengeId = c.req.param('id')

  const deleted = await db
    .delete(challenges)
    .where(and(eq(challenges.id, challengeId), eq(challenges.creatorId, authUser.id)))
    .returning({ id: challenges.id })

  if (deleted.length === 0) {
    return c.json({ error: 'Challenge not found' }, 404)
  }

  return c.json({ deleted: true, id: challengeId })
})

challengeRoutes.post('/:id/join', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const challengeId = c.req.param('id')

  const rows = await db.select().from(challenges).where(eq(challenges.id, challengeId)).limit(1)
  if (rows.length === 0) {
    return c.json({ error: 'Challenge not found' }, 404)
  }

  const ch = rows[0]
  if (ch.isDemo && ch.creatorId !== authUser.id) {
    return c.json({ error: 'Challenge not found' }, 404)
  }

  const { friendSet, blockedSet } = await getRelationshipSets(db, authUser.id)
  if (blockedSet.has(ch.creatorId)) {
    return c.json({ error: 'Forbidden' }, 403)
  }
  if (ch.privacy === 'private' && ch.creatorId !== authUser.id) {
    return c.json({ error: 'Challenge is private' }, 403)
  }
  if (ch.privacy === 'friends' && ch.creatorId !== authUser.id && !friendSet.has(ch.creatorId)) {
    return c.json({ error: 'Challenge is restricted to friends' }, 403)
  }

  await db
    .insert(challengeParticipants)
    .values({
      id: crypto.randomUUID(),
      challengeId,
      userId: authUser.id,
      progress: 0,
      daysCompleted: 0,
      currentStreak: 0,
      lastLoggedDate: null,
      joinedAt: new Date().toISOString(),
    })
    .onConflictDoNothing()

  return c.json({ joined: true, challengeId })
})

challengeRoutes.post('/:id/log', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const challengeId = c.req.param('id')

  const rows = await db.select().from(challenges).where(eq(challenges.id, challengeId)).limit(1)
  if (rows.length === 0) {
    return c.json({ error: 'Challenge not found' }, 404)
  }

  const ch = rows[0]
  if (ch.isDemo && ch.creatorId !== authUser.id) {
    return c.json({ error: 'Challenge not found' }, 404)
  }

  const { friendSet, blockedSet } = await getRelationshipSets(db, authUser.id)
  if (blockedSet.has(ch.creatorId)) {
    return c.json({ error: 'Forbidden' }, 403)
  }
  if (ch.privacy === 'private' && ch.creatorId !== authUser.id) {
    return c.json({ error: 'Forbidden' }, 403)
  }
  if (ch.privacy === 'friends' && ch.creatorId !== authUser.id && !friendSet.has(ch.creatorId)) {
    return c.json({ error: 'Forbidden' }, 403)
  }

  const existingParts = await db
    .select()
    .from(challengeParticipants)
    .where(
      and(
        eq(challengeParticipants.challengeId, challengeId),
        eq(challengeParticipants.userId, authUser.id)
      )
    )
    .limit(1)

  const todayStr = new Date().toISOString().split('T')[0]
  const nowIso = new Date().toISOString()

  if (existingParts.length === 0) {
    const initialProgress = Math.min(100, Math.round((1 / Math.max(1, ch.durationDays)) * 100))
    await db.insert(challengeParticipants).values({
      id: crypto.randomUUID(),
      challengeId,
      userId: authUser.id,
      progress: initialProgress,
      daysCompleted: 1,
      currentStreak: 1,
      lastLoggedDate: todayStr,
      joinedAt: nowIso,
    })

    if (initialProgress >= 100) {
      await syncUserAchievements(db, authUser.id)
    }

    return c.json({ logged: true, progress: initialProgress, daysCompleted: 1, currentStreak: 1 })
  }

  const part = existingParts[0]
  if (part.lastLoggedDate === todayStr) {
    return c.json({
      logged: false,
      alreadyLoggedToday: true,
      progress: part.progress,
      daysCompleted: part.daysCompleted,
      currentStreak: part.currentStreak,
    })
  }

  const nextDays = Math.min(ch.durationDays, part.daysCompleted + 1)
  const yesterdayStr = new Date(Date.now() - 86400000).toISOString().split('T')[0]
  const nextStreak = part.lastLoggedDate === yesterdayStr ? part.currentStreak + 1 : 1
  const nextProgress = Math.min(100, Math.round((nextDays / Math.max(1, ch.durationDays)) * 100))

  await db
    .update(challengeParticipants)
    .set({
      daysCompleted: nextDays,
      currentStreak: nextStreak,
      progress: nextProgress,
      lastLoggedDate: todayStr,
    })
    .where(and(eq(challengeParticipants.id, part.id), eq(challengeParticipants.userId, authUser.id)))

  if (nextProgress >= 100) {
    await syncUserAchievements(db, authUser.id)
    if (!authUser.ghostMode && authUser.activityVisibility !== 'private') {
      await db.insert(activityFeed).values({
        id: crypto.randomUUID(),
        userId: authUser.id,
        type: 'challenge_complete',
        message: `completed the "${ch.title}" challenge 🏆`,
        metadata: JSON.stringify({ challengeId: ch.id }),
        createdAt: nowIso,
      })
    }
  }

  return c.json({
    logged: true,
    progress: nextProgress,
    daysCompleted: nextDays,
    currentStreak: nextStreak,
  })
})
