import { and, eq, sql } from 'drizzle-orm'
import type { PulseDb } from '../db'
import {
  challengeParticipants,
  focusSessions,
  friendships,
  habitCompletions,
  habits,
  userAchievements,
} from '../db/schema'

export interface AchievementDefinition {
  id: string
  name: string
  description: string
  icon: string
  category: 'streak' | 'completion' | 'social' | 'challenge' | 'milestone'
}

export const ACHIEVEMENT_CATALOG: AchievementDefinition[] = [
  { id: 'first-habit', name: 'First Step', description: 'Create your first habit', icon: '🌱', category: 'milestone' },
  { id: 'first-checkin', name: 'Day One', description: 'Complete your first check-in', icon: '✓', category: 'completion' },
  { id: 'streak-7', name: 'Week Warrior', description: 'Reach a 7-day streak', icon: '🔥', category: 'streak' },
  { id: 'streak-30', name: 'Monthly Master', description: 'Reach a 30-day streak', icon: '⚡', category: 'streak' },
  { id: 'completions-100', name: 'Century', description: 'Complete 100 check-ins', icon: '💯', category: 'completion' },
  { id: 'first-friend', name: 'Better Together', description: 'Add your first friend', icon: '🤝', category: 'social' },
  { id: 'first-challenge', name: 'Challenger', description: 'Complete a challenge', icon: '🏆', category: 'challenge' },
  { id: 'focus-hour', name: 'Deep Focus', description: 'Complete 1 hour of focus time', icon: '🎯', category: 'milestone' },
]

export async function getUserAchievements(db: PulseDb, userId: string) {
  const earnedRows = await db
    .select()
    .from(userAchievements)
    .where(eq(userAchievements.userId, userId))

  const earnedMap = new Map(earnedRows.map((row) => [row.achievementId, row]))

  return ACHIEVEMENT_CATALOG.map((def) => {
    const earned = earnedMap.get(def.id)
    return {
      ...def,
      earnedAt: earned?.earnedAt,
      isDemo: earned?.isDemo ?? false,
    }
  })
}

/**
 * Evaluates all milestone criteria against persisted D1 source data and unlocks
 * any newly qualified achievements atomically (INSERT OR IGNORE).
 */
export async function syncUserAchievements(
  db: PulseDb,
  userId: string,
  maxStreakHint = 0,
  options?: { isDemo?: boolean }
): Promise<string[]> {
  const [habitCountRow, completionCountRow, focusRow, friendRow, completedChallengeRow, existingRows] =
    await Promise.all([
      db
        .select({ count: sql<number>`count(*)` })
        .from(habits)
        .where(eq(habits.userId, userId)),
      db
        .select({ count: sql<number>`count(*)` })
        .from(habitCompletions)
        .where(and(eq(habitCompletions.userId, userId), sql`${habitCompletions.value} > 0`)),
      db
        .select({ totalElapsed: sql<number>`coalesce(sum(${focusSessions.elapsed}), 0)` })
        .from(focusSessions)
        .where(and(eq(focusSessions.userId, userId), eq(focusSessions.status, 'completed'))),
      db
        .select({ count: sql<number>`count(*)` })
        .from(friendships)
        .where(
          and(
            eq(friendships.status, 'accepted'),
            sql`(${friendships.requesterId} = ${userId} OR ${friendships.addresseeId} = ${userId})`
          )
        ),
      db
        .select({ count: sql<number>`count(*)` })
        .from(challengeParticipants)
        .where(
          and(
            eq(challengeParticipants.userId, userId),
            sql`${challengeParticipants.progress} >= 100`
          )
        ),
      db.select().from(userAchievements).where(eq(userAchievements.userId, userId)),
    ])

  const alreadyEarned = new Set(existingRows.map((r) => r.achievementId))
  const toUnlock: string[] = []

  const habitCount = Number(habitCountRow[0]?.count ?? 0)
  const completionCount = Number(completionCountRow[0]?.count ?? 0)
  const focusSeconds = Number(focusRow[0]?.totalElapsed ?? 0)
  const friendCount = Number(friendRow[0]?.count ?? 0)
  const completedChallenges = Number(completedChallengeRow[0]?.count ?? 0)

  if (habitCount >= 1 && !alreadyEarned.has('first-habit')) toUnlock.push('first-habit')
  if (completionCount >= 1 && !alreadyEarned.has('first-checkin')) toUnlock.push('first-checkin')
  if (completionCount >= 100 && !alreadyEarned.has('completions-100')) toUnlock.push('completions-100')
  if (maxStreakHint >= 7 && !alreadyEarned.has('streak-7')) toUnlock.push('streak-7')
  if (maxStreakHint >= 30 && !alreadyEarned.has('streak-30')) toUnlock.push('streak-30')
  if (friendCount >= 1 && !alreadyEarned.has('first-friend')) toUnlock.push('first-friend')
  if (completedChallenges >= 1 && !alreadyEarned.has('first-challenge')) toUnlock.push('first-challenge')
  if (focusSeconds >= 3600 && !alreadyEarned.has('focus-hour')) toUnlock.push('focus-hour')

  if (toUnlock.length === 0) return []

  const now = new Date().toISOString()
  const isDemo = options?.isDemo ?? false
  for (const achievementId of toUnlock) {
    await db
      .insert(userAchievements)
      .values({
        id: crypto.randomUUID(),
        userId,
        achievementId,
        isDemo,
        earnedAt: now,
      })
      .onConflictDoNothing()
  }

  return toUnlock
}
