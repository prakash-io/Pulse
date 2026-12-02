import { Habit, HabitCompletion, Friend, Challenge, Community, FocusSession, ActivityFeedItem } from './types'

export function seedDemoData(userId: string) {
  const habitsKey = `pulse_habits_${userId}`
  const completionsKey = `pulse_completions_${userId}`
  const friendsKey = `pulse_friends_${userId}`
  const feedKey = `pulse_feed_${userId}`
  const challengesKey = `pulse_challenges_${userId}`
  const communitiesKey = `pulse_communities_${userId}`
  const focusKey = `pulse_focus_${userId}`

  // Check if data already exists
  const existingHabits = localStorage.getItem(habitsKey)
  if (existingHabits && JSON.parse(existingHabits).length > 0) {
    return
  }

  const today = new Date()
  
  // 1. Habits (Diverse types)
  const habits: Habit[] = [
    {
      id: 'habit-1',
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
      selectedDays: [0, 1, 2, 3, 4, 5, 6],
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      startDate: new Date(today.getTime() - 60 * 86400000).toISOString().split('T')[0],
      restDays: [],
      privacy: 'friends',
      tags: ['study', 'mind'],
      archived: false,
      createdAt: new Date(today.getTime() - 60 * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
      order: 0,
    },
    {
      id: 'habit-2',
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
      selectedDays: [1, 2, 3, 4, 5],
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      startDate: new Date(today.getTime() - 50 * 86400000).toISOString().split('T')[0],
      restDays: [0, 6],
      privacy: 'public',
      tags: ['health', 'endurance'],
      archived: false,
      createdAt: new Date(today.getTime() - 50 * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
      order: 1,
    },
    {
      id: 'habit-3',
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
      selectedDays: [0, 1, 2, 3, 4, 5, 6],
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      startDate: new Date(today.getTime() - 70 * 86400000).toISOString().split('T')[0],
      restDays: [],
      privacy: 'friends',
      tags: ['vitality'],
      archived: false,
      createdAt: new Date(today.getTime() - 70 * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
      order: 2,
    },
    {
      id: 'habit-4',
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
      selectedDays: [0, 1, 2, 3, 4, 5, 6],
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      startDate: new Date(today.getTime() - 40 * 86400000).toISOString().split('T')[0],
      restDays: [],
      privacy: 'private',
      tags: ['mental-health'],
      archived: false,
      createdAt: new Date(today.getTime() - 40 * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
      order: 3,
    },
    {
      id: 'habit-5',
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
      selectedDays: [0, 1, 2, 3, 4, 5, 6],
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      startDate: new Date(today.getTime() - 30 * 86400000).toISOString().split('T')[0],
      restDays: [],
      privacy: 'friends',
      tags: ['digital-detox'],
      archived: false,
      createdAt: new Date(today.getTime() - 30 * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
      order: 4,
    },
    {
      id: 'habit-6',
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
      selectedDays: [1, 3, 5, 6],
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      startDate: new Date(today.getTime() - 45 * 86400000).toISOString().split('T')[0],
      restDays: [0, 2, 4],
      privacy: 'public',
      tags: ['dev', 'focus'],
      archived: false,
      createdAt: new Date(today.getTime() - 45 * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
      order: 5,
    }
  ]
  localStorage.setItem(habitsKey, JSON.stringify(habits))

  // 2. Realistic 60-day historical completions
  const completions: HabitCompletion[] = []
  for (let i = 60; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000)
    const dateStr = d.toISOString().split('T')[0]
    const dayOfWeek = d.getDay()
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6

    // habit-1 (reading): 85% completion rate
    if (Math.random() < 0.85) {
      completions.push({
        id: `c-1-${dateStr}`,
        habitId: 'habit-1',
        userId,
        date: dateStr,
        value: Math.floor(20 + Math.random() * 15),
        completedAt: new Date(d.getTime() + 72000000).toISOString(),
        mood: 'great'
      })
    }

    // habit-2 (cardio): weekdays only, ~80%
    if (!isWeekend && Math.random() < 0.82) {
      completions.push({
        id: `c-2-${dateStr}`,
        habitId: 'habit-2',
        userId,
        date: dateStr,
        value: Math.floor(45 + Math.random() * 20),
        completedAt: new Date(d.getTime() + 64800000).toISOString(),
        mood: 'good'
      })
    }

    // habit-3 (water): daily, ~90%
    if (Math.random() < 0.90) {
      completions.push({
        id: `c-3-${dateStr}`,
        habitId: 'habit-3',
        userId,
        date: dateStr,
        value: Number((3 + (Math.random() * 0.5 - 0.2)).toFixed(1)),
        completedAt: new Date(d.getTime() + 75600000).toISOString()
      })
    }

    // habit-4 (reflection): ~75%
    if (Math.random() < 0.75) {
      completions.push({
        id: `c-4-${dateStr}`,
        habitId: 'habit-4',
        userId,
        date: dateStr,
        value: 1,
        completedAt: new Date(d.getTime() + 79200000).toISOString(),
        notes: 'Felt very focused today. Momentum building.'
      })
    }

    // habit-6 (code sprint): selected days, ~85%
    if ([1, 3, 5, 6].includes(dayOfWeek) && Math.random() < 0.85) {
      completions.push({
        id: `c-6-${dateStr}`,
        habitId: 'habit-6',
        userId,
        date: dateStr,
        value: Math.floor(90 + Math.random() * 30),
        completedAt: new Date(d.getTime() + 54000000).toISOString(),
        mood: 'great'
      })
    }
  }
  localStorage.setItem(completionsKey, JSON.stringify(completions))

  // 3. Friends
  const friends: Friend[] = [
    {
      id: 'friend-1',
      username: 'elena_v',
      displayName: 'Elena Vance',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
      status: 'accepted'
    },
    {
      id: 'friend-2',
      username: 'marcus_k',
      displayName: 'Marcus Kane',
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
      status: 'accepted'
    },
    {
      id: 'friend-3',
      username: 'sophia_chen',
      displayName: 'Sophia Chen',
      avatarUrl: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80',
      status: 'accepted'
    },
    {
      id: 'friend-4',
      username: 'alex_nord',
      displayName: 'Alex Nord',
      status: 'pending_received'
    }
  ]
  localStorage.setItem(friendsKey, JSON.stringify(friends))

  // 4. Activity Feed
  const feed: ActivityFeedItem[] = [
    {
      id: 'feed-1',
      userId: 'friend-1',
      username: 'elena_v',
      displayName: 'Elena Vance',
      type: 'streak_milestone',
      message: 'reached a 21-day streak in Morning Meditation! 🔥',
      timestamp: new Date(today.getTime() - 25 * 60000).toISOString()
    },
    {
      id: 'feed-2',
      userId: 'friend-2',
      username: 'marcus_k',
      displayName: 'Marcus Kane',
      type: 'habit_complete',
      message: 'completed 10km Run (52 mins) 🏃',
      timestamp: new Date(today.getTime() - 2 * 3600000).toISOString()
    },
    {
      id: 'feed-3',
      userId: 'friend-3',
      username: 'sophia_chen',
      displayName: 'Sophia Chen',
      type: 'challenge_complete',
      message: 'completed the "7-Day Deep Focus Sprint" challenge 🏆',
      timestamp: new Date(today.getTime() - 5 * 3600000).toISOString()
    },
    {
      id: 'feed-4',
      userId: 'friend-1',
      username: 'elena_v',
      displayName: 'Elena Vance',
      type: 'habit_complete',
      message: 'read 35 pages of "Atomic Habits"',
      timestamp: new Date(today.getTime() - 9 * 3600000).toISOString()
    }
  ]
  localStorage.setItem(feedKey, JSON.stringify(feed))

  // 5. Challenges
  const challenges: Challenge[] = [
    {
      id: 'chal-1',
      title: '30-Day Zero Sugar & Hydration',
      description: 'Maintain 3L daily water and zero refined sugar for 30 consecutive days.',
      habitType: 'quantity',
      targetPerDay: 3,
      unit: 'L',
      durationDays: 30,
      startDate: new Date(today.getTime() - 10 * 86400000).toISOString().split('T')[0],
      endDate: new Date(today.getTime() + 20 * 86400000).toISOString().split('T')[0],
      creatorId: 'friend-1',
      privacy: 'public',
      status: 'active',
      participants: [
        { userId, username: 'you', displayName: 'You', progress: 85, daysCompleted: 9, currentStreak: 9 },
        { userId: 'friend-1', username: 'elena_v', displayName: 'Elena Vance', progress: 95, daysCompleted: 10, currentStreak: 10 },
        { userId: 'friend-2', username: 'marcus_k', displayName: 'Marcus Kane', progress: 70, daysCompleted: 7, currentStreak: 4 }
      ]
    },
    {
      id: 'chal-2',
      title: '14-Day Code Sprint',
      description: 'Ship code every single day without breaking the momentum chain.',
      habitType: 'duration',
      targetPerDay: 60,
      unit: 'mins',
      durationDays: 14,
      startDate: new Date(today.getTime() - 3 * 86400000).toISOString().split('T')[0],
      endDate: new Date(today.getTime() + 11 * 86400000).toISOString().split('T')[0],
      creatorId: userId,
      privacy: 'friends',
      status: 'active',
      participants: [
        { userId, username: 'you', displayName: 'You', progress: 100, daysCompleted: 4, currentStreak: 4 },
        { userId: 'friend-3', username: 'sophia_chen', displayName: 'Sophia Chen', progress: 100, daysCompleted: 4, currentStreak: 4 }
      ]
    }
  ]
  localStorage.setItem(challengesKey, JSON.stringify(challenges))

  // 6. Communities
  const communities: Community[] = [
    {
      id: 'comm-1',
      name: 'PULSE Builders & Engineers',
      description: 'Technical professionals and students shipping habits daily.',
      memberCount: 1420,
      creatorId: 'system',
      privacy: 'open',
      createdAt: '2026-01-01T00:00:00.000Z'
    },
    {
      id: 'comm-2',
      name: 'Biohackers & Endurance',
      description: 'Optimizing sleep, zone 2 cardio, hydration, and recovery protocols.',
      memberCount: 840,
      creatorId: 'system',
      privacy: 'open',
      createdAt: '2026-02-15T00:00:00.000Z'
    }
  ]
  localStorage.setItem(communitiesKey, JSON.stringify(communities))

  // 7. Focus sessions
  const focusSessions: FocusSession[] = [
    {
      id: 'focus-1',
      userId,
      habitId: 'habit-6',
      title: 'Distributed System Architecture',
      duration: 5400,
      elapsed: 5400,
      status: 'completed',
      startedAt: new Date(today.getTime() - 4 * 3600000).toISOString(),
      completedAt: new Date(today.getTime() - 2.5 * 3600000).toISOString()
    },
    {
      id: 'focus-2',
      userId,
      habitId: 'habit-1',
      title: 'Reading "Designing Data-Intensive Applications"',
      duration: 3000,
      elapsed: 3000,
      status: 'completed',
      startedAt: new Date(today.getTime() - 24 * 3600000).toISOString(),
      completedAt: new Date(today.getTime() - 23 * 3600000).toISOString()
    }
  ]
  localStorage.setItem(focusKey, JSON.stringify(focusSessions))
}

export function clearDemoData(userId: string) {
  localStorage.removeItem(`pulse_habits_${userId}`)
  localStorage.removeItem(`pulse_completions_${userId}`)
  localStorage.removeItem(`pulse_friends_${userId}`)
  localStorage.removeItem(`pulse_feed_${userId}`)
  localStorage.removeItem(`pulse_challenges_${userId}`)
  localStorage.removeItem(`pulse_communities_${userId}`)
  localStorage.removeItem(`pulse_focus_${userId}`)
}
