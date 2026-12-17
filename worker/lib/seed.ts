import { and, eq, inArray, or, sql } from 'drizzle-orm'
import type { PulseDb } from '../db'
import {
  activityFeed,
  challengeParticipants,
  challenges,
  communities,
  communityMembers,
  focusSessions,
  friendships,
  habitCompletions,
  habits,
  userAchievements,
} from '../db/schema'
import { syncUserAchievements } from './achievements'
import { calculateMaxStreakForUser } from './streak'

export interface DemoWorkspaceStatus {
  hasDemoData: boolean
  counts: {
    habits: number
    completions: number
    focusSessions: number
    friendships: number
    challenges: number
    communities: number
    activityFeed: number
    achievements: number
  }
}

export async function getWorkspaceDemoStatus(db: PulseDb, userId: string): Promise<DemoWorkspaceStatus> {
  const [
    habitRow,
    completionRow,
    focusRow,
    friendshipRow,
    challengeRow,
    challengePartRow,
    communityRow,
    communityMemRow,
    feedRow,
    achievementRow,
  ] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)` })
      .from(habits)
      .where(and(eq(habits.userId, userId), eq(habits.isDemo, true))),
    db
      .select({ count: sql<number>`count(*)` })
      .from(habitCompletions)
      .where(and(eq(habitCompletions.userId, userId), eq(habitCompletions.isDemo, true))),
    db
      .select({ count: sql<number>`count(*)` })
      .from(focusSessions)
      .where(and(eq(focusSessions.userId, userId), eq(focusSessions.isDemo, true))),
    db
      .select({ count: sql<number>`count(*)` })
      .from(friendships)
      .where(
        and(
          eq(friendships.isDemo, true),
          or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId))
        )
      ),
    db
      .select({ count: sql<number>`count(*)` })
      .from(challenges)
      .where(and(eq(challenges.creatorId, userId), eq(challenges.isDemo, true))),
    db
      .select({ count: sql<number>`count(*)` })
      .from(challengeParticipants)
      .where(and(eq(challengeParticipants.userId, userId), eq(challengeParticipants.isDemo, true))),
    db
      .select({ count: sql<number>`count(*)` })
      .from(communities)
      .where(and(eq(communities.creatorId, userId), eq(communities.isDemo, true))),
    db
      .select({ count: sql<number>`count(*)` })
      .from(communityMembers)
      .where(and(eq(communityMembers.userId, userId), eq(communityMembers.isDemo, true))),
    db
      .select({ count: sql<number>`count(*)` })
      .from(activityFeed)
      .where(and(eq(activityFeed.userId, userId), eq(activityFeed.isDemo, true))),
    db
      .select({ count: sql<number>`count(*)` })
      .from(userAchievements)
      .where(and(eq(userAchievements.userId, userId), eq(userAchievements.isDemo, true))),
  ])

  const counts = {
    habits: Number(habitRow[0]?.count ?? 0),
    completions: Number(completionRow[0]?.count ?? 0),
    focusSessions: Number(focusRow[0]?.count ?? 0),
    friendships: Number(friendshipRow[0]?.count ?? 0),
    challenges: Math.max(Number(challengeRow[0]?.count ?? 0), Number(challengePartRow[0]?.count ?? 0)),
    communities: Math.max(Number(communityRow[0]?.count ?? 0), Number(communityMemRow[0]?.count ?? 0)),
    activityFeed: Number(feedRow[0]?.count ?? 0),
    achievements: Number(achievementRow[0]?.count ?? 0),
  }

  const hasDemoData = Object.values(counts).some((c) => c > 0)
  return { hasDemoData, counts }
}

/**
 * Seeds realistic demo data into D1 for the authenticated user.
 * Marks every inserted record with `isDemo = true` so demo data can be
 * distinguished and cleared safely without touching real user data.
 * Idempotent: does nothing if demo data is already active for this user.
 */
export async function seedUserWorkspaceInD1(
  db: PulseDb,
  userId: string
): Promise<{ seeded: boolean; alreadyLoaded?: boolean; demoStatus: DemoWorkspaceStatus }> {
  const currentStatus = await getWorkspaceDemoStatus(db, userId)
  if (currentStatus.hasDemoData) {
    return { seeded: false, alreadyLoaded: true, demoStatus: currentStatus }
  }

  const existingHabitsCountRow = await db
    .select({ count: sql<number>`count(*)` })
    .from(habits)
    .where(eq(habits.userId, userId))
  const baseOrder = Number(existingHabitsCountRow[0]?.count ?? 0)

  const today = new Date()
  const nowIso = today.toISOString()
  const tz = 'UTC'
  const dateOffset = (daysAgo: number) =>
    new Date(today.getTime() - daysAgo * 86400000).toISOString().split('T')[0]

  const habitRows = [
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Deep Reading',
      description: 'Focus on non-fiction books & papers',
      category: 'learning',
      icon: '📚',
      accentColor: '#C7F36B',
      type: 'count',
      targetValue: 20,
      unit: 'pages',
      frequency: 'daily',
      selectedDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
      reminderTime: null,
      timezone: tz,
      startDate: dateOffset(60),
      endDate: null,
      restDays: JSON.stringify([]),
      privacy: 'friends',
      tags: JSON.stringify(['study', 'mind']),
      archived: false,
      order: baseOrder + 0,
      isDemo: true,
      createdAt: new Date(today.getTime() - 60 * 86400000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Zone 2 Cardio / Gym',
      description: 'Aerobic base building or lifting session',
      category: 'fitness',
      icon: '⚡',
      accentColor: '#9B8CFF',
      type: 'duration',
      targetValue: 45,
      unit: 'mins',
      frequency: 'weekdays',
      selectedDays: JSON.stringify([1, 2, 3, 4, 5]),
      reminderTime: null,
      timezone: tz,
      startDate: dateOffset(50),
      endDate: null,
      restDays: JSON.stringify([0, 6]),
      privacy: 'public',
      tags: JSON.stringify(['health', 'endurance']),
      archived: false,
      order: baseOrder + 1,
      isDemo: true,
      createdAt: new Date(today.getTime() - 50 * 86400000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Daily Hydration',
      description: 'Stay properly hydrated throughout work hours',
      category: 'health',
      icon: '💧',
      accentColor: '#66BFFF',
      type: 'quantity',
      targetValue: 3,
      unit: 'litres',
      frequency: 'daily',
      selectedDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
      reminderTime: null,
      timezone: tz,
      startDate: dateOffset(70),
      endDate: null,
      restDays: JSON.stringify([]),
      privacy: 'friends',
      tags: JSON.stringify(['vitality']),
      archived: false,
      order: baseOrder + 2,
      isDemo: true,
      createdAt: new Date(today.getTime() - 70 * 86400000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Evening Reflection & Journal',
      description: 'Document insights, gratitude, and tomorrow plans',
      category: 'mindfulness',
      icon: '✍️',
      accentColor: '#FF806B',
      type: 'boolean',
      targetValue: 1,
      unit: 'entry',
      frequency: 'daily',
      selectedDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
      reminderTime: null,
      timezone: tz,
      startDate: dateOffset(40),
      endDate: null,
      restDays: JSON.stringify([]),
      privacy: 'private',
      tags: JSON.stringify(['mental-health']),
      archived: false,
      order: baseOrder + 3,
      isDemo: true,
      createdAt: new Date(today.getTime() - 40 * 86400000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Screen Time Cap',
      description: 'Keep leisure phone screen time under 2 hours',
      category: 'productivity',
      icon: '📵',
      accentColor: '#C7F36B',
      type: 'reduction',
      targetValue: 120,
      unit: 'mins',
      frequency: 'daily',
      selectedDays: JSON.stringify([0, 1, 2, 3, 4, 5, 6]),
      reminderTime: null,
      timezone: tz,
      startDate: dateOffset(30),
      endDate: null,
      restDays: JSON.stringify([]),
      privacy: 'friends',
      tags: JSON.stringify(['digital-detox']),
      archived: false,
      order: baseOrder + 4,
      isDemo: true,
      createdAt: new Date(today.getTime() - 30 * 86400000).toISOString(),
      updatedAt: nowIso,
    },
    {
      id: crypto.randomUUID(),
      userId,
      name: 'Deep Code Sprint',
      description: 'Uninterrupted algorithmic problem solving or building',
      category: 'productivity',
      icon: '💻',
      accentColor: '#9B8CFF',
      type: 'duration',
      targetValue: 90,
      unit: 'mins',
      frequency: 'custom',
      selectedDays: JSON.stringify([1, 3, 5, 6]),
      reminderTime: null,
      timezone: tz,
      startDate: dateOffset(45),
      endDate: null,
      restDays: JSON.stringify([0, 2, 4]),
      privacy: 'public',
      tags: JSON.stringify(['dev', 'focus']),
      archived: false,
      order: baseOrder + 5,
      isDemo: true,
      createdAt: new Date(today.getTime() - 45 * 86400000).toISOString(),
      updatedAt: nowIso,
    },
  ]

  // D1 limits bound SQL parameters to 100 per statement; 24 cols * 3 rows = 72 params
  for (let i = 0; i < habitRows.length; i += 3) {
    await db.insert(habits).values(habitRows.slice(i, i + 3))
  }

  const [reading, cardio, water, reflection, screenCap, codeSprint] = habitRows
  const completionRows: Array<typeof habitCompletions.$inferInsert> = []

  for (let i = 60; i >= 1; i--) {
    const d = new Date(today.getTime() - i * 86400000)
    const dateStr = d.toISOString().split('T')[0]
    const dow = d.getDay()
    const isWeekend = dow === 0 || dow === 6

    if (Math.random() < 0.85) {
      completionRows.push({
        id: crypto.randomUUID(),
        habitId: reading.id,
        userId,
        date: dateStr,
        value: Math.floor(20 + Math.random() * 15),
        notes: null,
        mood: 'great',
        isDemo: true,
        completedAt: new Date(d.getTime() + 72000000).toISOString(),
      })
    }

    if (!isWeekend && i <= 50 && Math.random() < 0.82) {
      completionRows.push({
        id: crypto.randomUUID(),
        habitId: cardio.id,
        userId,
        date: dateStr,
        value: Math.floor(45 + Math.random() * 20),
        notes: null,
        mood: 'good',
        isDemo: true,
        completedAt: new Date(d.getTime() + 64800000).toISOString(),
      })
    }

    if (Math.random() < 0.9) {
      completionRows.push({
        id: crypto.randomUUID(),
        habitId: water.id,
        userId,
        date: dateStr,
        value: Number((3 + (Math.random() * 0.5 - 0.2)).toFixed(1)),
        notes: null,
        mood: null,
        isDemo: true,
        completedAt: new Date(d.getTime() + 75600000).toISOString(),
      })
    }

    if (i <= 40 && Math.random() < 0.75) {
      completionRows.push({
        id: crypto.randomUUID(),
        habitId: reflection.id,
        userId,
        date: dateStr,
        value: 1,
        notes: 'Felt focused today. Momentum building.',
        mood: 'good',
        isDemo: true,
        completedAt: new Date(d.getTime() + 79200000).toISOString(),
      })
    }

    if (i <= 30 && Math.random() < 0.78) {
      completionRows.push({
        id: crypto.randomUUID(),
        habitId: screenCap.id,
        userId,
        date: dateStr,
        value: Math.floor(70 + Math.random() * 40),
        notes: null,
        mood: null,
        isDemo: true,
        completedAt: new Date(d.getTime() + 80000000).toISOString(),
      })
    }

    if (i <= 45 && [1, 3, 5, 6].includes(dow) && Math.random() < 0.85) {
      completionRows.push({
        id: crypto.randomUUID(),
        habitId: codeSprint.id,
        userId,
        date: dateStr,
        value: Math.floor(90 + Math.random() * 30),
        notes: null,
        mood: 'great',
        isDemo: true,
        completedAt: new Date(d.getTime() + 54000000).toISOString(),
      })
    }
  }

  // Batch inserts in chunks of 8 (10 cols * 8 rows = 80 params, safely under D1's 100-param limit)
  const chunkSize = 8
  for (let i = 0; i < completionRows.length; i += chunkSize) {
    await db.insert(habitCompletions).values(completionRows.slice(i, i + chunkSize))
  }

  await db.insert(focusSessions).values([
    {
      id: crypto.randomUUID(),
      userId,
      habitId: codeSprint.id,
      title: 'Distributed System Architecture',
      duration: 5400,
      elapsed: 5400,
      status: 'completed',
      isDemo: true,
      startedAt: new Date(today.getTime() - 4 * 3600000).toISOString(),
      completedAt: new Date(today.getTime() - 2.5 * 3600000).toISOString(),
    },
    {
      id: crypto.randomUUID(),
      userId,
      habitId: reading.id,
      title: 'Reading "Designing Data-Intensive Applications"',
      duration: 3000,
      elapsed: 3000,
      status: 'completed',
      isDemo: true,
      startedAt: new Date(today.getTime() - 24 * 3600000).toISOString(),
      completedAt: new Date(today.getTime() - 23 * 3600000).toISOString(),
    },
  ])

  // Seed user-owned starter challenges
  const chal1Id = crypto.randomUUID()
  const chal2Id = crypto.randomUUID()
  await db.insert(challenges).values([
    {
      id: chal1Id,
      title: '30-Day Zero Sugar & Hydration',
      description: 'Maintain 3L daily water and zero refined sugar for 30 consecutive days.',
      habitType: 'quantity',
      targetPerDay: 3,
      unit: 'L',
      durationDays: 30,
      startDate: dateOffset(10),
      endDate: dateOffset(-20),
      creatorId: userId,
      privacy: 'public',
      status: 'active',
      isDemo: true,
      createdAt: nowIso,
    },
    {
      id: chal2Id,
      title: '14-Day Code Sprint',
      description: 'Ship code every single day without breaking the momentum chain.',
      habitType: 'duration',
      targetPerDay: 60,
      unit: 'mins',
      durationDays: 14,
      startDate: dateOffset(3),
      endDate: dateOffset(-11),
      creatorId: userId,
      privacy: 'friends',
      status: 'active',
      isDemo: true,
      createdAt: nowIso,
    },
  ])

  await db.insert(challengeParticipants).values([
    {
      id: crypto.randomUUID(),
      challengeId: chal1Id,
      userId,
      progress: 30,
      daysCompleted: 9,
      currentStreak: 9,
      lastLoggedDate: dateOffset(1),
      isDemo: true,
      joinedAt: nowIso,
    },
    {
      id: crypto.randomUUID(),
      challengeId: chal2Id,
      userId,
      progress: 29,
      daysCompleted: 4,
      currentStreak: 4,
      lastLoggedDate: dateOffset(1),
      isDemo: true,
      joinedAt: nowIso,
    },
  ])

  // Seed isolated starter demo communities for this user if they don't already have demo communities
  const existingComms = await db
    .select({ id: communities.id })
    .from(communities)
    .where(and(eq(communities.creatorId, userId), eq(communities.isDemo, true)))
    .limit(1)
  if (existingComms.length === 0) {
    const comm1Id = crypto.randomUUID()
    const comm2Id = crypto.randomUUID()
    await db.insert(communities).values([
      {
        id: comm1Id,
        name: 'PULSE Builders & Engineers',
        description: 'Technical professionals and students shipping habits daily.',
        creatorId: userId,
        privacy: 'open',
        isDemo: true,
        createdAt: nowIso,
      },
      {
        id: comm2Id,
        name: 'Biohackers & Endurance',
        description: 'Optimizing sleep, zone 2 cardio, hydration, and recovery protocols.',
        creatorId: userId,
        privacy: 'open',
        isDemo: true,
        createdAt: nowIso,
      },
    ])
    await db.insert(communityMembers).values([
      { communityId: comm1Id, userId, isDemo: true, joinedAt: nowIso },
      { communityId: comm2Id, userId, isDemo: true, joinedAt: nowIso },
    ])
  }

  await db.insert(activityFeed).values({
    id: crypto.randomUUID(),
    userId,
    type: 'habit_complete',
    message: 'initialized 6 atomic protocols in PULSE ⚡',
    metadata: null,
    isDemo: true,
    createdAt: nowIso,
  })

  const maxStreak = await calculateMaxStreakForUser(db, userId)
  await syncUserAchievements(db, userId, maxStreak, { isDemo: true })

  const demoStatus = await getWorkspaceDemoStatus(db, userId)
  return { seeded: true, demoStatus }
}

/**
 * Removes ONLY demo-generated records (`is_demo = 1`) belonging strictly to `userId`.
 * Preserves all real user data and leaves any other user's records untouched.
 */
export async function clearUserDemoDataInD1(
  db: PulseDb,
  userId: string
): Promise<{ cleared: boolean; clearedCount: number; demoStatus: DemoWorkspaceStatus }> {
  let clearedCount = 0

  const deletedCompletions = await db
    .delete(habitCompletions)
    .where(and(eq(habitCompletions.userId, userId), eq(habitCompletions.isDemo, true)))
    .returning({ id: habitCompletions.id })
  clearedCount += deletedCompletions.length

  const deletedFocus = await db
    .delete(focusSessions)
    .where(and(eq(focusSessions.userId, userId), eq(focusSessions.isDemo, true)))
    .returning({ id: focusSessions.id })
  clearedCount += deletedFocus.length

  const deletedHabits = await db
    .delete(habits)
    .where(and(eq(habits.userId, userId), eq(habits.isDemo, true)))
    .returning({ id: habits.id })
  clearedCount += deletedHabits.length

  const deletedParticipants = await db
    .delete(challengeParticipants)
    .where(and(eq(challengeParticipants.userId, userId), eq(challengeParticipants.isDemo, true)))
    .returning({ id: challengeParticipants.id })
  clearedCount += deletedParticipants.length

  const userDemoChallenges = await db
    .select({ id: challenges.id })
    .from(challenges)
    .where(and(eq(challenges.creatorId, userId), eq(challenges.isDemo, true)))

  if (userDemoChallenges.length > 0) {
    const demoChalIds = userDemoChallenges.map((c) => c.id)
    const remainingParts = await db
      .select({ challengeId: challengeParticipants.challengeId })
      .from(challengeParticipants)
      .where(inArray(challengeParticipants.challengeId, demoChalIds))
    const keepChalIds = new Set(remainingParts.map((r) => r.challengeId))
    const deletableChalIds = demoChalIds.filter((id) => !keepChalIds.has(id))
    if (deletableChalIds.length > 0) {
      const deletedChals = await db
        .delete(challenges)
        .where(
          and(
            eq(challenges.creatorId, userId),
            eq(challenges.isDemo, true),
            inArray(challenges.id, deletableChalIds)
          )
        )
        .returning({ id: challenges.id })
      clearedCount += deletedChals.length
    }
  }

  const deletedCommMembers = await db
    .delete(communityMembers)
    .where(and(eq(communityMembers.userId, userId), eq(communityMembers.isDemo, true)))
    .returning({ communityId: communityMembers.communityId })
  clearedCount += deletedCommMembers.length

  const userDemoCommunities = await db
    .select({ id: communities.id })
    .from(communities)
    .where(and(eq(communities.creatorId, userId), eq(communities.isDemo, true)))

  if (userDemoCommunities.length > 0) {
    const demoCommIds = userDemoCommunities.map((c) => c.id)
    const remainingMembers = await db
      .select({ communityId: communityMembers.communityId })
      .from(communityMembers)
      .where(inArray(communityMembers.communityId, demoCommIds))
    const keepCommIds = new Set(remainingMembers.map((r) => r.communityId))
    const deletableCommIds = demoCommIds.filter((id) => !keepCommIds.has(id))
    if (deletableCommIds.length > 0) {
      const deletedComms = await db
        .delete(communities)
        .where(
          and(
            eq(communities.creatorId, userId),
            eq(communities.isDemo, true),
            inArray(communities.id, deletableCommIds)
          )
        )
        .returning({ id: communities.id })
      clearedCount += deletedComms.length
    }
  }

  const deletedFriendships = await db
    .delete(friendships)
    .where(
      and(
        eq(friendships.isDemo, true),
        or(eq(friendships.requesterId, userId), eq(friendships.addresseeId, userId))
      )
    )
    .returning({ id: friendships.id })
  clearedCount += deletedFriendships.length

  const deletedFeed = await db
    .delete(activityFeed)
    .where(and(eq(activityFeed.userId, userId), eq(activityFeed.isDemo, true)))
    .returning({ id: activityFeed.id })
  clearedCount += deletedFeed.length

  const deletedAchievements = await db
    .delete(userAchievements)
    .where(and(eq(userAchievements.userId, userId), eq(userAchievements.isDemo, true)))
    .returning({ id: userAchievements.id })
  clearedCount += deletedAchievements.length

  // Re-evaluate achievements against remaining real user data so real milestones stay intact
  const remainingMaxStreak = await calculateMaxStreakForUser(db, userId)
  await syncUserAchievements(db, userId, remainingMaxStreak)

  const demoStatus = await getWorkspaceDemoStatus(db, userId)
  return { cleared: clearedCount > 0, clearedCount, demoStatus }
}
