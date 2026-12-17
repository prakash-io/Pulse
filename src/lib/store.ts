import { useState, useEffect, useCallback } from 'react'
import { apiRequest } from './api-client'
import {
  Habit,
  HabitCompletion,
  FocusSession,
  Challenge,
  Friend,
  ActivityFeedItem,
  Achievement,
  Community,
} from './types'

type SliceName =
  | 'habits'
  | 'completions'
  | 'focus'
  | 'friends'
  | 'feed'
  | 'challenges'
  | 'communities'
  | 'achievements'
  | 'demoStatus'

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

const EMPTY_DEMO_STATUS: DemoWorkspaceStatus = {
  hasDemoData: false,
  counts: {
    habits: 0,
    completions: 0,
    focusSessions: 0,
    friendships: 0,
    challenges: 0,
    communities: 0,
    activityFeed: 0,
    achievements: 0,
  },
}

interface WorkspaceCache {
  userId: string | null
  habits: Habit[] | null
  completions: HabitCompletion[] | null
  focus: FocusSession[] | null
  friends: Friend[] | null
  feed: ActivityFeedItem[] | null
  challenges: Challenge[] | null
  communities: Community[] | null
  achievements: Achievement[] | null
  demoStatus: DemoWorkspaceStatus | null
}

const cache: WorkspaceCache = {
  userId: null,
  habits: null,
  completions: null,
  focus: null,
  friends: null,
  feed: null,
  challenges: null,
  communities: null,
  achievements: null,
  demoStatus: null,
}

const listeners = new Map<SliceName, Set<() => void>>()
const inFlight = new Map<string, Promise<unknown>>()

function notify(slice: SliceName) {
  const subs = listeners.get(slice)
  if (!subs) return
  for (const fn of subs) fn()
}

function ensureUserScope(userId: string) {
  if (cache.userId !== userId) {
    cache.userId = userId
    cache.habits = null
    cache.completions = null
    cache.focus = null
    cache.friends = null
    cache.feed = null
    cache.challenges = null
    cache.communities = null
    cache.achievements = null
    cache.demoStatus = null
    inFlight.clear()
  }
}

export function clearClientStoreCache() {
  cache.userId = null
  cache.habits = null
  cache.completions = null
  cache.focus = null
  cache.friends = null
  cache.feed = null
  cache.challenges = null
  cache.communities = null
  cache.achievements = null
  cache.demoStatus = null
  inFlight.clear()
  for (const slice of [
    'habits',
    'completions',
    'focus',
    'friends',
    'feed',
    'challenges',
    'communities',
    'achievements',
    'demoStatus',
  ] as SliceName[]) {
    notify(slice)
  }
}

function useSliceSubscription<T>(
  slice: SliceName,
  userId: string,
  fetcher: () => Promise<T>,
  readValue: () => T | null,
  writeValue: (val: T) => void,
  fallback: T
): [T, boolean, () => Promise<void>] {
  const isAuthenticatedUser = Boolean(userId && userId !== 'guest')
  const [, setTick] = useState(0)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let set = listeners.get(slice)
    if (!set) {
      set = new Set()
      listeners.set(slice, set)
    }
    const trigger = () => setTick((t) => t + 1)
    set.add(trigger)
    return () => {
      set?.delete(trigger)
    }
  }, [slice])

  const load = useCallback(
    async (force = false) => {
      if (!isAuthenticatedUser) return
      ensureUserScope(userId)

      if (!force && readValue() !== null) return

      const flightKey = `${userId}:${slice}`
      let promise = inFlight.get(flightKey) as Promise<T> | undefined
      if (!promise) {
        setLoading(true)
        promise = fetcher()
          .then((data) => {
            if (cache.userId === userId) {
              writeValue(data)
              notify(slice)
            }
            return data
          })
          .finally(() => {
            inFlight.delete(flightKey)
            setLoading(false)
          })
        inFlight.set(flightKey, promise)
      }
      await promise.catch(() => {
        // Ignore transient unauthenticated/network errors in passive slice loaders
      })
    },
    [isAuthenticatedUser, userId, slice, fetcher, readValue, writeValue]
  )

  useEffect(() => {
    void load(false)
  }, [load])

  const current = isAuthenticatedUser && cache.userId === userId ? readValue() ?? fallback : fallback
  return [current, loading, () => load(true)]
}

async function invalidateSlices(userId: string, slices: SliceName[]) {
  if (!userId || userId === 'guest' || cache.userId !== userId) return
  await Promise.all(
    slices.map(async (slice) => {
      try {
        if (slice === 'achievements') {
          const res = await apiRequest<{ achievements: Achievement[] }>('/api/achievements')
          if (cache.userId === userId) {
            cache.achievements = res.achievements
            notify('achievements')
          }
        } else if (slice === 'feed') {
          const res = await apiRequest<{ feed: ActivityFeedItem[] }>('/api/feed')
          if (cache.userId === userId) {
            cache.feed = res.feed
            notify('feed')
          }
        }
      } catch {
        // non-blocking background refresh
      }
    })
  )
}

export async function seedWorkspaceInBackend(): Promise<{
  seeded: boolean
  alreadyLoaded?: boolean
  demoStatus: DemoWorkspaceStatus
}> {
  const res = await apiRequest<{
    seeded: boolean
    alreadyLoaded?: boolean
    demoStatus: DemoWorkspaceStatus
  }>('/api/workspace/seed', { method: 'POST' })
  clearClientStoreCache()
  return res
}

export async function clearDemoWorkspaceInBackend(): Promise<{
  cleared: boolean
  clearedCount: number
  demoStatus: DemoWorkspaceStatus
}> {
  const res = await apiRequest<{
    cleared: boolean
    clearedCount: number
    demoStatus: DemoWorkspaceStatus
  }>('/api/workspace/demo', { method: 'DELETE' })
  clearClientStoreCache()
  return res
}

export function useDemoWorkspace(userId: string) {
  const fetcher = useCallback(async () => {
    return apiRequest<DemoWorkspaceStatus>('/api/workspace/demo-status')
  }, [])
  const read = useCallback(() => cache.demoStatus, [])
  const write = useCallback((val: DemoWorkspaceStatus) => {
    cache.demoStatus = val
  }, [])

  const [demoStatus, loading, refreshDemoStatus] = useSliceSubscription<DemoWorkspaceStatus>(
    'demoStatus',
    userId,
    fetcher,
    read,
    write,
    EMPTY_DEMO_STATUS
  )

  return { demoStatus, loading, refreshDemoStatus }
}

// ── Habits Store ──
export function useHabits(userId: string) {
  const fetchHabits = useCallback(async () => {
    const res = await apiRequest<{ habits: Habit[] }>('/api/habits')
    return res.habits
  }, [])
  const readHabits = useCallback(() => cache.habits, [])
  const writeHabits = useCallback((val: Habit[]) => {
    cache.habits = val
  }, [])

  const fetchCompletions = useCallback(async () => {
    const res = await apiRequest<{ completions: HabitCompletion[] }>('/api/completions')
    return res.completions
  }, [])
  const readCompletions = useCallback(() => cache.completions, [])
  const writeCompletions = useCallback((val: HabitCompletion[]) => {
    cache.completions = val
  }, [])

  const [habits, habitsLoading, refreshHabits] = useSliceSubscription<Habit[]>(
    'habits',
    userId,
    fetchHabits,
    readHabits,
    writeHabits,
    []
  )
  const [completions, completionsLoading, refreshCompletions] = useSliceSubscription<HabitCompletion[]>(
    'completions',
    userId,
    fetchCompletions,
    readCompletions,
    writeCompletions,
    []
  )

  const createHabit = useCallback(
    async (habit: Omit<Habit, 'id' | 'createdAt' | 'updatedAt' | 'archived' | 'order'>) => {
      const res = await apiRequest<{ habit: Habit }>('/api/habits', {
        method: 'POST',
        body: JSON.stringify(habit),
      })
      ensureUserScope(userId)
      cache.habits = [...(cache.habits ?? []), res.habit]
      notify('habits')
      void invalidateSlices(userId, ['achievements'])
      return res.habit
    },
    [userId]
  )

  const updateHabit = useCallback(
    async (id: string, updates: Partial<Habit>) => {
      const res = await apiRequest<{ habit: Habit }>(`/api/habits/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      })
      ensureUserScope(userId)
      cache.habits = (cache.habits ?? []).map((h) => (h.id === id ? res.habit : h))
      notify('habits')
      return res.habit
    },
    [userId]
  )

  const archiveHabit = useCallback(
    async (id: string) => {
      return updateHabit(id, { archived: true })
    },
    [updateHabit]
  )

  const deleteHabit = useCallback(
    async (id: string) => {
      await apiRequest(`/api/habits/${encodeURIComponent(id)}`, { method: 'DELETE' })
      ensureUserScope(userId)
      cache.habits = (cache.habits ?? []).filter((h) => h.id !== id)
      cache.completions = (cache.completions ?? []).filter((c) => c.habitId !== id)
      notify('habits')
      notify('completions')
    },
    [userId]
  )

  const completeHabit = useCallback(
    async (
      habitId: string,
      date: string,
      value: number,
      notes?: string,
      mood?: HabitCompletion['mood']
    ) => {
      const res = await apiRequest<{ completion?: HabitCompletion; cleared?: boolean }>('/api/completions', {
        method: 'POST',
        body: JSON.stringify({ habitId, date, value, notes, mood }),
      })
      ensureUserScope(userId)
      if (res.cleared) {
        cache.completions = (cache.completions ?? []).filter(
          (c) => !(c.habitId === habitId && c.date === date)
        )
      } else if (res.completion) {
        cache.completions = [res.completion, ...(cache.completions ?? [])]
      }
      notify('completions')
      void invalidateSlices(userId, ['achievements', 'feed'])
      return res.completion
    },
    [userId]
  )

  const removeCompletion = useCallback(
    async (id: string) => {
      await apiRequest(`/api/completions/${encodeURIComponent(id)}`, { method: 'DELETE' })
      ensureUserScope(userId)
      cache.completions = (cache.completions ?? []).filter((c) => c.id !== id)
      notify('completions')
    },
    [userId]
  )

  const getCompletionsForDate = useCallback(
    (date: string) => completions.filter((c) => c.date === date),
    [completions]
  )

  const getCompletionsForHabit = useCallback(
    (habitId: string, startDate?: string, endDate?: string) => {
      return completions.filter((c) => {
        if (c.habitId !== habitId) return false
        if (startDate && c.date < startDate) return false
        if (endDate && c.date > endDate) return false
        return true
      })
    },
    [completions]
  )

  const getHabitValueForDate = useCallback(
    (habitId: string, date: string): number => {
      const dayCompletions = completions.filter((c) => c.habitId === habitId && c.date === date)
      return dayCompletions.reduce((sum, c) => sum + c.value, 0)
    },
    [completions]
  )

  const isHabitScheduledForDate = useCallback((habit: Habit, date: string): boolean => {
    const d = new Date(date + 'T00:00:00')
    const dayOfWeek = d.getDay()

    if (habit.startDate > date) return false
    if (habit.endDate && habit.endDate < date) return false
    if (habit.restDays.includes(dayOfWeek)) return false

    if (habit.frequency === 'daily') return true
    if (habit.frequency === 'weekdays') return dayOfWeek >= 1 && dayOfWeek <= 5
    if (habit.frequency === 'custom') return habit.selectedDays.includes(dayOfWeek)

    return true
  }, [])

  const isHabitCompletedForDate = useCallback(
    (habit: Habit, date: string): boolean => {
      const value = getHabitValueForDate(habit.id, date)
      if (habit.type === 'boolean') return value >= 1
      if (habit.type === 'reduction') return value <= habit.targetValue
      return value >= habit.targetValue
    },
    [getHabitValueForDate]
  )

  const getStreak = useCallback(
    (habitId: string): { current: number; longest: number } => {
      const habit = habits.find((h) => h.id === habitId)
      if (!habit) return { current: 0, longest: 0 }

      let current = 0
      let longest = 0
      let tempStreak = 0
      let streakBroken = false
      const today = new Date()
      const checkDate = new Date(today)

      for (let i = 0; i < 365; i++) {
        const dateStr = checkDate.toISOString().split('T')[0]

        if (!isHabitScheduledForDate(habit, dateStr)) {
          checkDate.setDate(checkDate.getDate() - 1)
          continue
        }

        const hasLog = completions.some((c) => c.habitId === habit.id && c.date === dateStr && c.value > 0)
        const completed =
          habit.type === 'reduction'
            ? hasLog && getHabitValueForDate(habit.id, dateStr) <= habit.targetValue
            : isHabitCompletedForDate(habit, dateStr)

        if (completed) {
          tempStreak++
          if (!streakBroken) current = tempStreak
          longest = Math.max(longest, tempStreak)
        } else {
          // Allow today to still be in progress without zeroing out an active streak from yesterday
          if (i === 0) {
            checkDate.setDate(checkDate.getDate() - 1)
            continue
          }
          streakBroken = true
          tempStreak = 0
        }

        checkDate.setDate(checkDate.getDate() - 1)
      }

      return { current, longest }
    },
    [habits, completions, getHabitValueForDate, isHabitScheduledForDate, isHabitCompletedForDate]
  )

  const activeHabits = habits.filter((h) => !h.archived)
  const archivedHabits = habits.filter((h) => h.archived)

  return {
    habits: activeHabits,
    archivedHabits,
    allHabits: habits,
    completions,
    loading: habitsLoading || completionsLoading,
    refreshHabits,
    refreshCompletions,
    createHabit,
    updateHabit,
    archiveHabit,
    deleteHabit,
    completeHabit,
    removeCompletion,
    getCompletionsForDate,
    getCompletionsForHabit,
    getHabitValueForDate,
    isHabitScheduledForDate,
    isHabitCompletedForDate,
    getStreak,
  }
}

// ── Focus Sessions Store ──
export function useFocusSessions(userId: string) {
  const fetcher = useCallback(async () => {
    const res = await apiRequest<{ sessions: FocusSession[] }>('/api/focus')
    return res.sessions
  }, [])
  const read = useCallback(() => cache.focus, [])
  const write = useCallback((val: FocusSession[]) => {
    cache.focus = val
  }, [])

  const [sessions, loading, refreshSessions] = useSliceSubscription<FocusSession[]>(
    'focus',
    userId,
    fetcher,
    read,
    write,
    []
  )

  const startSession = useCallback(
    async (title: string, duration: number, habitId?: string) => {
      const res = await apiRequest<{ session: FocusSession }>('/api/focus', {
        method: 'POST',
        body: JSON.stringify({ title, duration, habitId: habitId || null }),
      })
      ensureUserScope(userId)
      cache.focus = [res.session, ...(cache.focus ?? [])]
      notify('focus')
      return res.session
    },
    [userId]
  )

  const updateSession = useCallback(
    async (id: string, updates: Partial<FocusSession>) => {
      const res = await apiRequest<{ session: FocusSession }>(`/api/focus/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      })
      ensureUserScope(userId)
      cache.focus = (cache.focus ?? []).map((s) => (s.id === id ? res.session : s))
      notify('focus')
      return res.session
    },
    [userId]
  )

  const completeSession = useCallback(
    async (id: string, elapsed: number) => {
      const updated = await updateSession(id, {
        status: 'completed',
        elapsed,
        completedAt: new Date().toISOString(),
      })
      void invalidateSlices(userId, ['achievements'])
      return updated
    },
    [updateSession, userId]
  )

  return { sessions, loading, refreshSessions, startSession, updateSession, completeSession }
}

// ── Friends Store ──
export function useFriends(userId: string) {
  const fetcher = useCallback(async () => {
    const res = await apiRequest<{ friends: Friend[] }>('/api/friends')
    return res.friends
  }, [])
  const read = useCallback(() => cache.friends, [])
  const write = useCallback((val: Friend[]) => {
    cache.friends = val
  }, [])

  const [friends, loading, refreshFriends] = useSliceSubscription<Friend[]>(
    'friends',
    userId,
    fetcher,
    read,
    write,
    []
  )

  const addFriend = useCallback(
    async (input: string | Pick<Friend, 'username'>) => {
      const username = typeof input === 'string' ? input : input.username
      const res = await apiRequest<{ friend: Friend }>('/api/friends', {
        method: 'POST',
        body: JSON.stringify({ username }),
      })
      ensureUserScope(userId)
      cache.friends = [...(cache.friends ?? []), res.friend]
      notify('friends')
      void invalidateSlices(userId, ['achievements', 'feed'])
      return res.friend
    },
    [userId]
  )

  const updateFriend = useCallback(
    async (id: string, updates: Partial<Friend>) => {
      const res = await apiRequest<{ friend: Friend }>(`/api/friends/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: updates.status || 'accepted' }),
      })
      ensureUserScope(userId)
      cache.friends = (cache.friends ?? []).map((f) => (f.id === id ? res.friend : f))
      notify('friends')
      void invalidateSlices(userId, ['achievements', 'feed'])
      return res.friend
    },
    [userId]
  )

  const removeFriend = useCallback(
    async (id: string) => {
      await apiRequest(`/api/friends/${encodeURIComponent(id)}`, { method: 'DELETE' })
      ensureUserScope(userId)
      cache.friends = (cache.friends ?? []).filter((f) => f.id !== id)
      notify('friends')
      void invalidateSlices(userId, ['feed'])
    },
    [userId]
  )

  const acceptedFriends = friends.filter((f) => f.status === 'accepted')
  const pendingReceived = friends.filter((f) => f.status === 'pending_received')
  const pendingSent = friends.filter((f) => f.status === 'pending_sent')

  return {
    friends,
    acceptedFriends,
    pendingReceived,
    pendingSent,
    loading,
    refreshFriends,
    addFriend,
    updateFriend,
    removeFriend,
  }
}

// ── Challenges Store ──
export function useChallenges(userId: string) {
  const fetcher = useCallback(async () => {
    const res = await apiRequest<{ challenges: Challenge[] }>('/api/challenges')
    return res.challenges
  }, [])
  const read = useCallback(() => cache.challenges, [])
  const write = useCallback((val: Challenge[]) => {
    cache.challenges = val
  }, [])

  const [challenges, loading, refreshChallenges] = useSliceSubscription<Challenge[]>(
    'challenges',
    userId,
    fetcher,
    read,
    write,
    []
  )

  const createChallenge = useCallback(
    async (challenge: Omit<Challenge, 'id' | 'status'>) => {
      const res = await apiRequest<{ challenge: Challenge }>('/api/challenges', {
        method: 'POST',
        body: JSON.stringify(challenge),
      })
      ensureUserScope(userId)
      cache.challenges = [res.challenge, ...(cache.challenges ?? [])]
      notify('challenges')
      return res.challenge
    },
    [userId]
  )

  const joinChallenge = useCallback(
    async (id: string) => {
      await apiRequest(`/api/challenges/${encodeURIComponent(id)}/join`, { method: 'POST' })
      await refreshChallenges()
    },
    [refreshChallenges]
  )

  const logChallengeProgress = useCallback(
    async (id: string) => {
      const res = await apiRequest<{
        logged: boolean
        alreadyLoggedToday?: boolean
        progress: number
        daysCompleted: number
        currentStreak: number
      }>(`/api/challenges/${encodeURIComponent(id)}/log`, { method: 'POST' })
      await refreshChallenges()
      void invalidateSlices(userId, ['achievements', 'feed'])
      return res
    },
    [refreshChallenges, userId]
  )

  return {
    challenges,
    loading,
    refreshChallenges,
    createChallenge,
    joinChallenge,
    logChallengeProgress,
  }
}

// ── Activity Feed ──
export function useActivityFeed(userId: string) {
  const fetcher = useCallback(async () => {
    const res = await apiRequest<{ feed: ActivityFeedItem[] }>('/api/feed')
    return res.feed
  }, [])
  const read = useCallback(() => cache.feed, [])
  const write = useCallback((val: ActivityFeedItem[]) => {
    cache.feed = val
  }, [])

  const [feed, loading, refreshFeed] = useSliceSubscription<ActivityFeedItem[]>(
    'feed',
    userId,
    fetcher,
    read,
    write,
    []
  )

  return { feed, loading, refreshFeed }
}

// ── Communities Store ──
export function useCommunities(userId: string) {
  const fetcher = useCallback(async () => {
    const res = await apiRequest<{ communities: Community[] }>('/api/communities')
    return res.communities
  }, [])
  const read = useCallback(() => cache.communities, [])
  const write = useCallback((val: Community[]) => {
    cache.communities = val
  }, [])

  const [communities, loading, refreshCommunities] = useSliceSubscription<Community[]>(
    'communities',
    userId,
    fetcher,
    read,
    write,
    []
  )

  const createCommunity = useCallback(
    async (community: Omit<Community, 'id' | 'createdAt' | 'memberCount'>) => {
      const res = await apiRequest<{ community: Community }>('/api/communities', {
        method: 'POST',
        body: JSON.stringify(community),
      })
      ensureUserScope(userId)
      cache.communities = [res.community, ...(cache.communities ?? [])]
      notify('communities')
      return res.community
    },
    [userId]
  )

  const toggleCommunity = useCallback(
    async (id: string) => {
      const res = await apiRequest<{ communityId: string; joined: boolean; memberCount: number }>(
        `/api/communities/${encodeURIComponent(id)}/toggle`,
        { method: 'POST' }
      )
      ensureUserScope(userId)
      cache.communities = (cache.communities ?? []).map((c) =>
        c.id === id ? { ...c, joined: res.joined, memberCount: res.memberCount } : c
      )
      notify('communities')
      return res
    },
    [userId]
  )

  return { communities, loading, refreshCommunities, createCommunity, toggleCommunity }
}

// ── Achievements Store ──
export function useAchievements(userId: string) {
  const fetcher = useCallback(async () => {
    const res = await apiRequest<{ achievements: Achievement[] }>('/api/achievements')
    return res.achievements
  }, [])
  const read = useCallback(() => cache.achievements, [])
  const write = useCallback((val: Achievement[]) => {
    cache.achievements = val
  }, [])

  const [achievements, loading, refreshAchievements] = useSliceSubscription<Achievement[]>(
    'achievements',
    userId,
    fetcher,
    read,
    write,
    []
  )

  return { achievements, loading, refreshAchievements }
}
