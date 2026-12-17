import { Hono } from 'hono'
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { communities, communityMembers } from '../db/schema'
import { requireAuth, type AppContextEnv } from '../middleware/auth'
import { enforceRateLimit } from '../lib/otp'

const createCommunitySchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(500),
  privacy: z.enum(['open', 'invite_only']).default('open'),
})

export const communityRoutes = new Hono<AppContextEnv>()

communityRoutes.use('*', requireAuth)

communityRoutes.get('/', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const myMemberships = await db
    .select({ communityId: communityMembers.communityId })
    .from(communityMembers)
    .where(eq(communityMembers.userId, authUser.id))

  const joinedSet = new Set(myMemberships.map((m) => m.communityId))
  const joinedIds = Array.from(joinedSet)

  const visibility = [eq(communities.privacy, 'open'), eq(communities.creatorId, authUser.id)]
  if (joinedIds.length > 0) {
    visibility.push(inArray(communities.id, joinedIds))
  }

  const rows = await db
    .select()
    .from(communities)
    .where(
      and(
        or(...visibility),
        or(eq(communities.isDemo, false), eq(communities.creatorId, authUser.id))
      )
    )
    .orderBy(desc(communities.createdAt))

  if (rows.length === 0) {
    return c.json({ communities: [] })
  }

  const counts = await db
    .select({
      communityId: communityMembers.communityId,
      count: sql<number>`count(*)`,
    })
    .from(communityMembers)
    .where(
      inArray(
        communityMembers.communityId,
        rows.map((r) => r.id)
      )
    )
    .groupBy(communityMembers.communityId)

  const countMap = new Map(counts.map((row) => [row.communityId, Number(row.count)]))

  return c.json({
    communities: rows.map((comm) => ({
      id: comm.id,
      name: comm.name,
      description: comm.description,
      memberCount: countMap.get(comm.id) ?? 0,
      creatorId: comm.creatorId,
      privacy: comm.privacy,
      createdAt: comm.createdAt,
      joined: joinedSet.has(comm.id),
      isDemo: comm.isDemo,
    })),
  })
})

communityRoutes.post('/', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `comm:create:${authUser.id}`, 60_000, 10)
  if (!limit.allowed) {
    return c.json({ error: `Rate limit exceeded. Try again in ${limit.retryAfterSeconds}s.` }, 429)
  }

  const body = await c.req.json().catch(() => null)
  const parsed = createCommunitySchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid community payload' }, 400)
  }

  const now = new Date().toISOString()
  const id = crypto.randomUUID()

  await db.insert(communities).values({
    id,
    name: parsed.data.name,
    description: parsed.data.description,
    creatorId: authUser.id,
    privacy: parsed.data.privacy,
    createdAt: now,
  })

  await db.insert(communityMembers).values({
    communityId: id,
    userId: authUser.id,
    joinedAt: now,
  })

  return c.json(
    {
      community: {
        id,
        name: parsed.data.name,
        description: parsed.data.description,
        memberCount: 1,
        creatorId: authUser.id,
        privacy: parsed.data.privacy,
        createdAt: now,
        joined: true,
      },
    },
    201
  )
})

communityRoutes.post('/:id/toggle', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const communityId = c.req.param('id')

  const rows = await db.select().from(communities).where(eq(communities.id, communityId)).limit(1)
  if (rows.length === 0) {
    return c.json({ error: 'Community not found' }, 404)
  }

  const comm = rows[0]
  if (comm.isDemo && comm.creatorId !== authUser.id) {
    return c.json({ error: 'Community not found' }, 404)
  }
  const existing = await db
    .select()
    .from(communityMembers)
    .where(
      and(
        eq(communityMembers.communityId, communityId),
        eq(communityMembers.userId, authUser.id)
      )
    )
    .limit(1)

  let joined: boolean
  if (existing.length > 0) {
    await db
      .delete(communityMembers)
      .where(
        and(
          eq(communityMembers.communityId, communityId),
          eq(communityMembers.userId, authUser.id)
        )
      )
    joined = false
  } else {
    if (comm.privacy === 'invite_only' && comm.creatorId !== authUser.id) {
      return c.json({ error: 'This community is invite-only' }, 403)
    }
    await db.insert(communityMembers).values({
      communityId,
      userId: authUser.id,
      joinedAt: new Date().toISOString(),
    })
    joined = true
  }

  const countRow = await db
    .select({ count: sql<number>`count(*)` })
    .from(communityMembers)
    .where(eq(communityMembers.communityId, communityId))

  return c.json({
    communityId,
    joined,
    memberCount: Number(countRow[0]?.count ?? 0),
  })
})

communityRoutes.delete('/:id', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const communityId = c.req.param('id')

  const deleted = await db
    .delete(communities)
    .where(and(eq(communities.id, communityId), eq(communities.creatorId, authUser.id)))
    .returning({ id: communities.id })

  if (deleted.length === 0) {
    return c.json({ error: 'Community not found' }, 404)
  }

  return c.json({ deleted: true, id: communityId })
})
