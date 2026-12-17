import { Hono } from 'hono'
import { requireAuth, type AppContextEnv } from '../middleware/auth'
import { enforceRateLimit } from '../lib/otp'
import { getUserAchievements, syncUserAchievements } from '../lib/achievements'
import { calculateMaxStreakForUser } from '../lib/streak'
import {
  clearUserDemoDataInD1,
  getWorkspaceDemoStatus,
  seedUserWorkspaceInD1,
} from '../lib/seed'

export const workspaceRoutes = new Hono<AppContextEnv>()

workspaceRoutes.use('*', requireAuth)

workspaceRoutes.get('/achievements', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const maxStreak = await calculateMaxStreakForUser(db, authUser.id)
  await syncUserAchievements(db, authUser.id, maxStreak)
  const achievements = await getUserAchievements(db, authUser.id)

  return c.json({ achievements })
})

workspaceRoutes.get('/workspace/demo-status', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const status = await getWorkspaceDemoStatus(db, authUser.id)
  return c.json(status)
})

workspaceRoutes.post('/workspace/seed', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const limit = await enforceRateLimit(db, `workspace:seed:${authUser.id}`, 60_000, 5)
  if (!limit.allowed) {
    return c.json({ error: `Too many seed requests. Try again in ${limit.retryAfterSeconds}s.` }, 429)
  }

  const result = await seedUserWorkspaceInD1(db, authUser.id)
  return c.json(result)
})

workspaceRoutes.delete('/workspace/demo', async (c) => {
  const db = c.get('db')
  const authUser = c.get('authUser')

  const result = await clearUserDemoDataInD1(db, authUser.id)
  return c.json(result)
})
