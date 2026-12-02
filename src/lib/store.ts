import { useState, useEffect, useCallback } from 'react'
import { Habit, HabitCompletion, FocusSession, Challenge, Friend, ActivityFeedItem, Achievement, Community } from './types'
import { generateId } from './utils'

// ── Generic local storage hook ──
function useLocalStorage<T>(key: string, initialValue: T): [T, (value: T | ((prev: T) => T)) => void] {
  const [storedValue, setStoredValue] = useState<T>(() => {
    try {
      const item = localStorage.getItem(key)
      return item ? JSON.parse(item) : initialValue
    } catch {
      return initialValue
    }
  })

  const setValue = useCallback((value: T | ((prev: T) => T)) => {
    setStoredValue(prev => {
      const newValue = value instanceof Function ? value(prev) : value
      localStorage.setItem(key, JSON.stringify(newValue))
      return newValue
    })
  }, [key])

  return [storedValue, setValue]
}

// ── Habits Store ──
export function useHabits(userId: string) {
  const [habits, setHabits] = useLocalStorage<Habit[]>(`pulse_habits_${userId}`, [])
  const [completions, setCompletions] = useLocalStorage<HabitCompletion[]>(`pulse_completions_${userId}`, [])

  const createHabit = useCallback((habit: Omit<Habit, 'id' | 'createdAt' | 'updatedAt' | 'archived' | 'order'>) => {
    const newHabit: Habit = {
      ...habit,
      id: generateId(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      archived: false,
      order: habits.length,
    }
    setHabits(prev => [...prev, newHabit])
    return newHabit
  }, [habits.length, setHabits])

  const updateHabit = useCallback((id: string, updates: Partial<Habit>) => {
    setHabits(prev => prev.map(h => h.id === id ? { ...h, ...updates, updatedAt: new Date().toISOString() } : h))
  }, [setHabits])

  const archiveHabit = useCallback((id: string) => {
    updateHabit(id, { archived: true })
  }, [updateHabit])

  const deleteHabit = useCallback((id: string) => {
    setHabits(prev => prev.filter(h => h.id !== id))
    setCompletions(prev => prev.filter(c => c.habitId !== id))
  }, [setHabits, setCompletions])

  const completeHabit = useCallback((habitId: string, date: string, value: number, notes?: string, mood?: HabitCompletion['mood']) => {
    const completion: HabitCompletion = {
      id: generateId(),
      habitId,
      userId,
      date,
      value,
      notes,
      mood,
      completedAt: new Date().toISOString(),
    }
    setCompletions(prev => [...prev, completion])
    return completion
  }, [userId, setCompletions])

  const removeCompletion = useCallback((id: string) => {
    setCompletions(prev => prev.filter(c => c.id !== id))
  }, [setCompletions])

  const getCompletionsForDate = useCallback((date: string) => {
    return completions.filter(c => c.date === date)
  }, [completions])

  const getCompletionsForHabit = useCallback((habitId: string, startDate?: string, endDate?: string) => {
    return completions.filter(c => {
      if (c.habitId !== habitId) return false
      if (startDate && c.date < startDate) return false
      if (endDate && c.date > endDate) return false
      return true
    })
  }, [completions])

  const getHabitValueForDate = useCallback((habitId: string, date: string): number => {
    const dayCompletions = completions.filter(c => c.habitId === habitId && c.date === date)
    return dayCompletions.reduce((sum, c) => sum + c.value, 0)
  }, [completions])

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

  const isHabitCompletedForDate = useCallback((habit: Habit, date: string): boolean => {
    const value = getHabitValueForDate(habit.id, date)
    if (habit.type === 'boolean') return value >= 1
    if (habit.type === 'reduction') return value <= habit.targetValue
    return value >= habit.targetValue
  }, [getHabitValueForDate])

  const getStreak = useCallback((habitId: string): { current: number; longest: number } => {
    const habit = habits.find(h => h.id === habitId)
    if (!habit) return { current: 0, longest: 0 }

    let current = 0
    let longest = 0
    let tempStreak = 0
    const today = new Date()
    const checkDate = new Date(today)

    // Go back up to 365 days
    for (let i = 0; i < 365; i++) {
      const dateStr = checkDate.toISOString().split('T')[0]
      
      if (!isHabitScheduledForDate(habit, dateStr)) {
        checkDate.setDate(checkDate.getDate() - 1)
        continue
      }

      if (isHabitCompletedForDate(habit, dateStr)) {
        tempStreak++
        if (i === 0 || current > 0) current = tempStreak
        longest = Math.max(longest, tempStreak)
      } else {
        if (i === 0) current = 0
        tempStreak = 0
        if (current > 0 && i > 0) break // past streak already counted for current
      }
      
      checkDate.setDate(checkDate.getDate() - 1)
    }

    return { current, longest }
  }, [habits, isHabitScheduledForDate, isHabitCompletedForDate])

  const activeHabits = habits.filter(h => !h.archived)
  const archivedHabits = habits.filter(h => h.archived)

  return {
    habits: activeHabits,
    archivedHabits,
    allHabits: habits,
    completions,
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
  const [sessions, setSessions] = useLocalStorage<FocusSession[]>(`pulse_focus_${userId}`, [])

  const startSession = useCallback((title: string, duration: number, habitId?: string) => {
    const session: FocusSession = {
      id: generateId(),
      userId,
      habitId,
      title,
      duration,
      elapsed: 0,
      status: 'active',
      startedAt: new Date().toISOString(),
    }
    setSessions(prev => [...prev, session])
    return session
  }, [userId, setSessions])

  const updateSession = useCallback((id: string, updates: Partial<FocusSession>) => {
    setSessions(prev => prev.map(s => s.id === id ? { ...s, ...updates } : s))
  }, [setSessions])

  const completeSession = useCallback((id: string, elapsed: number) => {
    updateSession(id, { status: 'completed', elapsed, completedAt: new Date().toISOString() })
  }, [updateSession])

  return { sessions, startSession, updateSession, completeSession }
}

// ── Friends Store ──
export function useFriends(userId: string) {
  const [friends, setFriends] = useLocalStorage<Friend[]>(`pulse_friends_${userId}`, [])

  const addFriend = useCallback((friend: Friend) => {
    setFriends(prev => [...prev, friend])
  }, [setFriends])

  const updateFriend = useCallback((id: string, updates: Partial<Friend>) => {
    setFriends(prev => prev.map(f => f.id === id ? { ...f, ...updates } : f))
  }, [setFriends])

  const removeFriend = useCallback((id: string) => {
    setFriends(prev => prev.filter(f => f.id !== id))
  }, [setFriends])

  const acceptedFriends = friends.filter(f => f.status === 'accepted')
  const pendingReceived = friends.filter(f => f.status === 'pending_received')
  const pendingSent = friends.filter(f => f.status === 'pending_sent')

  return { friends, acceptedFriends, pendingReceived, pendingSent, addFriend, updateFriend, removeFriend }
}

// ── Challenges Store ──
export function useChallenges(userId: string) {
  const [challenges, setChallenges] = useLocalStorage<Challenge[]>(`pulse_challenges_${userId}`, [])

  const createChallenge = useCallback((challenge: Omit<Challenge, 'id' | 'status'>) => {
    const newChallenge: Challenge = {
      ...challenge,
      id: generateId(),
      status: new Date(challenge.startDate) > new Date() ? 'upcoming' : 'active',
    }
    setChallenges(prev => [...prev, newChallenge])
    return newChallenge
  }, [setChallenges])

  const updateChallenge = useCallback((id: string, updates: Partial<Challenge>) => {
    setChallenges(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c))
  }, [setChallenges])

  return { challenges, createChallenge, updateChallenge }
}

// ── Activity Feed ──
export function useActivityFeed(userId: string) {
  const [feed, setFeed] = useLocalStorage<ActivityFeedItem[]>(`pulse_feed_${userId}`, [])

  const addActivity = useCallback((item: Omit<ActivityFeedItem, 'id' | 'timestamp'>) => {
    const newItem: ActivityFeedItem = {
      ...item,
      id: generateId(),
      timestamp: new Date().toISOString(),
    }
    setFeed(prev => [newItem, ...prev].slice(0, 100)) // Keep last 100
  }, [setFeed])

  return { feed, addActivity }
}

// ── Communities Store ──
export function useCommunities(userId: string) {
  const [communities, setCommunities] = useLocalStorage<Community[]>(`pulse_communities_${userId}`, [])

  const createCommunity = useCallback((community: Omit<Community, 'id' | 'createdAt' | 'memberCount'>) => {
    const newCommunity: Community = {
      ...community,
      id: generateId(),
      memberCount: 1,
      createdAt: new Date().toISOString(),
    }
    setCommunities(prev => [...prev, newCommunity])
    return newCommunity
  }, [setCommunities])

  return { communities, createCommunity }
}

// ── Achievements Store ──
export function useAchievements(userId: string) {
  const [achievements, setAchievements] = useLocalStorage<Achievement[]>(`pulse_achievements_${userId}`, [])

  const unlockAchievement = useCallback((achievement: Omit<Achievement, 'earnedAt'>) => {
    setAchievements(prev => {
      if (prev.find(a => a.id === achievement.id && a.earnedAt)) return prev
      return prev.map(a => a.id === achievement.id ? { ...a, earnedAt: new Date().toISOString() } : a)
    })
  }, [setAchievements])

  const initAchievements = useCallback(() => {
    if (achievements.length > 0) return
    const defaults: Achievement[] = [
      { id: 'first-habit', name: 'First Step', description: 'Create your first habit', icon: '🌱', category: 'milestone' },
      { id: 'first-checkin', name: 'Day One', description: 'Complete your first check-in', icon: '✓', category: 'completion' },
      { id: 'streak-7', name: 'Week Warrior', description: 'Reach a 7-day streak', icon: '🔥', category: 'streak' },
      { id: 'streak-30', name: 'Monthly Master', description: 'Reach a 30-day streak', icon: '⚡', category: 'streak' },
      { id: 'completions-100', name: 'Century', description: 'Complete 100 check-ins', icon: '💯', category: 'completion' },
      { id: 'first-friend', name: 'Better Together', description: 'Add your first friend', icon: '🤝', category: 'social' },
      { id: 'first-challenge', name: 'Challenger', description: 'Complete a challenge', icon: '🏆', category: 'challenge' },
      { id: 'focus-hour', name: 'Deep Focus', description: 'Complete 1 hour of focus time', icon: '🎯', category: 'milestone' },
    ]
    setAchievements(defaults)
  }, [achievements.length, setAchievements])

  return { achievements, unlockAchievement, initAchievements }
}
