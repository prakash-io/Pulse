import { Hono } from 'hono'
import { and, desc, eq, inArray, or } from 'drizzle-orm'
import { z } from 'zod'
import { activityFeed, friendships, user as userTable } from '../db/schema'
import { requireAuth, type AppContextEnv } from '../middleware/auth'
import { syncUserAchievements } from '../lib/achievements'
import { enforceRateLimit } from '../lib/otp'

const addFriendSchema = z.object({
  username: z.string().trim().min(1).max(40),
})

const updateFriendSchema = z.object({
  status: z.enum(['accepted', 'blocked']),
})

export const socialRoutes = new Hono<AppContextEnv>()

socialRoutes.use('*', requireAuth)

socialRoutes.get('/friends', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const rows = await db
    .select()
    .from(friendships)
    .where(or(eq(friendships.requesterId, authUser.id), eq(friendships.addresseeId, authUser.id)))

  if (rows.length === 0) {
    return c.json({ friends: [] })
  }

  const peerIds = Array.from(
    new Set(rows.map((r) => (r.requesterId === authUser.id ? r.addresseeId : r.requesterId)))
  )

  const peers = await db
    .select({
      id: userTable.id,
      username: userTable.username,
      name: userTable.name,
      image: userTable.image,
    })
    .from(userTable)
    .where(inArray(userTable.id, peerIds))

  const peerMap = new Map(peers.map((p) => [p.id, p]))

  const friends = rows
    .map((r) => {
      // Never expose an active block record's ID or status to the blocked requester
      if (r.status === 'blocked' && r.addresseeId !== authUser.id) return null

      const peerId = r.requesterId === authUser.id ? r.addresseeId : r.requesterId
      const peer = peerMap.get(peerId)
      if (!peer) return null

      let mappedStatus: 'pending_sent' | 'pending_received' | 'accepted' | 'blocked'
      if (r.status === 'accepted') mappedStatus = 'accepted'
      else if (r.status === 'blocked') mappedStatus = 'blocked'
      else mappedStatus = r.requesterId === authUser.id ? 'pending_sent' : 'pending_received'

      return {
        id: r.id,
        peerUserId: peer.id,
        username: peer.username || peer.name.toLowerCase().replace(/\s+/g, '_'),
        displayName: peer.name,
        avatarUrl: peer.image ?? undefined,
        status: mappedStatus,
        isDemo: r.isDemo,
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)

  return c.json({ friends })
})

socialRoutes.post('/friends', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `friends:req:${authUser.id}`, 60_000, 15)
  if (!limit.allowed) {
    return c.json({ error: `Too many friend requests. Try again in ${limit.retryAfterSeconds}s.` }, 429)
  }

  const body = await c.req.json().catch(() => null)
  const parsed = addFriendSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid username' }, 400)
  }

  const handle = parsed.data.username.replace(/^@/, '').toLowerCase()
  const targetRows = await db
    .select({
      id: userTable.id,
      username: userTable.username,
      name: userTable.name,
      image: userTable.image,
      profileVisibility: userTable.profileVisibility,
    })
    .from(userTable)
    .where(eq(userTable.username, handle))
    .limit(1)

  const target = targetRows[0]
  if (!target || target.profileVisibility === 'private') {
    return c.json({ error: `User @${handle} not found` }, 404)
  }
  if (target.id === authUser.id) {
    return c.json({ error: 'You cannot add yourself as a friend' }, 400)
  }

  const existingRows = await db
    .select()
    .from(friendships)
    .where(
      or(
        and(eq(friendships.requesterId, authUser.id), eq(friendships.addresseeId, target.id)),
        and(eq(friendships.requesterId, target.id), eq(friendships.addresseeId, authUser.id))
      )
    )
    .limit(1)

  const now = new Date().toISOString()

  if (existingRows.length > 0) {
    const existing = existingRows[0]
    if (existing.status === 'accepted') {
      return c.json({ error: `Already connected with @${handle}` }, 409)
    }
    if (existing.status === 'blocked') {
      return c.json({ error: 'Unable to send friend request' }, 403)
    }
    // Reciprocal pending request exists from target -> auto-accept
    if (existing.requesterId === target.id && existing.addresseeId === authUser.id) {
      await db
        .update(friendships)
        .set({ status: 'accepted', updatedAt: now })
        .where(eq(friendships.id, existing.id))

      await Promise.all([
        syncUserAchievements(db, authUser.id),
        syncUserAchievements(db, target.id),
      ])

      return c.json({
        friend: {
          id: existing.id,
          peerUserId: target.id,
          username: target.username || handle,
          displayName: target.name,
          avatarUrl: target.image ?? undefined,
          status: 'accepted',
        },
      })
    }

    return c.json({ error: `Friend request already sent to @${handle}` }, 409)
  }

  const inserted = await db
    .insert(friendships)
    .values({
      id: crypto.randomUUID(),
      requesterId: authUser.id,
      addresseeId: target.id,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    })
    .returning()

  return c.json(
    {
      friend: {
        id: inserted[0].id,
        peerUserId: target.id,
        username: target.username || handle,
        displayName: target.name,
        avatarUrl: target.image ?? undefined,
        status: 'pending_sent',
      },
    },
    201
  )
})

socialRoutes.patch('/friends/:id', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const id = c.req.param('id')

  const body = await c.req.json().catch(() => null)
  const parsed = updateFriendSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: 'Invalid status update' }, 400)
  }

  const existing = await db
    .select()
    .from(friendships)
    .where(eq(friendships.id, id))
    .limit(1)

  if (existing.length === 0) {
    return c.json({ error: 'Friend request not found' }, 404)
  }

  const row = existing[0]
  if (row.requesterId !== authUser.id && row.addresseeId !== authUser.id) {
    return c.json({ error: 'Friend request not found' }, 404)
  }
  if (row.addresseeId !== authUser.id) {
    return c.json({ error: 'Only the recipient can accept or reject this request' }, 403)
  }
  if (row.status === 'blocked') {
    return c.json(
      { error: 'Blocked relationships cannot be accepted or modified. Unblock first to reconnect.' },
      409
    )
  }

  const now = new Date().toISOString()
  const alreadyAccepted = row.status === 'accepted'
  await db
    .update(friendships)
    .set({ status: parsed.data.status, updatedAt: now })
    .where(and(eq(friendships.id, id), eq(friendships.addresseeId, authUser.id)))

  if (parsed.data.status === 'accepted' && !alreadyAccepted) {
    await Promise.all([
      syncUserAchievements(db, authUser.id),
      syncUserAchievements(db, row.requesterId),
    ])

    if (!authUser.ghostMode && authUser.activityVisibility !== 'private') {
      await db.insert(activityFeed).values({
        id: crypto.randomUUID(),
        userId: authUser.id,
        type: 'friend_joined',
        message: 'connected to an accountability pod 🤝',
        metadata: JSON.stringify({ peerId: row.requesterId }),
        createdAt: now,
      })
    }
  }

  const peerRows = await db
    .select({ id: userTable.id, username: userTable.username, name: userTable.name, image: userTable.image })
    .from(userTable)
    .where(eq(userTable.id, row.requesterId))
    .limit(1)

  const peer = peerRows[0]
  return c.json({
    friend: {
      id: row.id,
      peerUserId: peer?.id ?? row.requesterId,
      username: peer?.username || 'member',
      displayName: peer?.name || 'Member',
      avatarUrl: peer?.image ?? undefined,
      status: parsed.data.status,
    },
  })
})

socialRoutes.delete('/friends/:id', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const id = c.req.param('id')

  const existing = await db
    .select()
    .from(friendships)
    .where(
      and(
        eq(friendships.id, id),
        or(eq(friendships.requesterId, authUser.id), eq(friendships.addresseeId, authUser.id))
      )
    )
    .limit(1)

  if (existing.length === 0) {
    return c.json({ error: 'Friendship not found' }, 404)
  }

  const row = existing[0]
  if (row.status === 'blocked' && row.addresseeId !== authUser.id) {
    return c.json({ error: 'Only the user who blocked this connection can remove the block' }, 403)
  }

  const deleted = await db
    .delete(friendships)
    .where(
      and(
        eq(friendships.id, id),
        row.status === 'blocked'
          ? eq(friendships.addresseeId, authUser.id)
          : or(eq(friendships.requesterId, authUser.id), eq(friendships.addresseeId, authUser.id))
      )
    )
    .returning({ id: friendships.id })

  if (deleted.length === 0) {
    return c.json({ error: 'Friendship not found' }, 404)
  }

  return c.json({ deleted: true, id })
})

socialRoutes.get('/feed', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') || 50)))
  const offset = Math.max(0, Number(c.req.query('offset') || 0))

  const acceptedRows = await db
    .select()
    .from(friendships)
    .where(
      and(
        eq(friendships.status, 'accepted'),
        or(eq(friendships.requesterId, authUser.id), eq(friendships.addresseeId, authUser.id))
      )
    )

  const friendIds = acceptedRows.map((r) =>
    r.requesterId === authUser.id ? r.addresseeId : r.requesterId
  )

  const visibleUserIds = Array.from(new Set([authUser.id, ...friendIds]))

  const [feedRows, users] = await Promise.all([
    db
      .select()
      .from(activityFeed)
      .where(inArray(activityFeed.userId, visibleUserIds))
      .orderBy(desc(activityFeed.createdAt))
      .limit(limit)
      .offset(offset),
    db
      .select({
        id: userTable.id,
        username: userTable.username,
        name: userTable.name,
        image: userTable.image,
        ghostMode: userTable.ghostMode,
        activityVisibility: userTable.activityVisibility,
      })
      .from(userTable)
      .where(inArray(userTable.id, visibleUserIds)),
  ])

  const userMap = new Map(users.map((u) => [u.id, u]))

  const feed = feedRows
    .map((item) => {
      const actor = userMap.get(item.userId)
      if (!actor) return null
      // Respect ghostMode and private activityVisibility for other users
      if (actor.id !== authUser.id && (actor.ghostMode || actor.activityVisibility === 'private')) {
        return null
      }

      return {
        id: item.id,
        userId: item.userId,
        username: actor.username || actor.name.toLowerCase().replace(/\s+/g, '_'),
        displayName: actor.name,
        avatarUrl: actor.image ?? undefined,
        type: item.type,
        message: item.message,
        timestamp: item.createdAt,
        isDemo: item.isDemo,
        metadata: item.metadata ? (JSON.parse(item.metadata) as Record<string, unknown>) : undefined,
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)

  return c.json({ feed })
})
