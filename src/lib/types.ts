export type HabitType = 'boolean' | 'count' | 'duration' | 'quantity' | 'reduction'
export type HabitFrequency = 'daily' | 'weekdays' | 'custom'
export type PrivacyLevel = 'private' | 'friends' | 'public'
export type HabitCategory = 'health' | 'fitness' | 'learning' | 'mindfulness' | 'productivity' | 'social' | 'creative' | 'finance' | 'other'

export interface Habit {
  id: string
  userId: string
  name: string
  description?: string
  category: HabitCategory
  icon: string
  accentColor: string
  type: HabitType
  targetValue: number
  unit: string
  frequency: HabitFrequency
  selectedDays: number[] // 0=Sun ... 6=Sat
  reminderTime?: string
  timezone: string
  startDate: string
  endDate?: string
  restDays: number[] // day indices that are rest days
  privacy: PrivacyLevel
  tags: string[]
  archived: boolean
  isDemo?: boolean
  createdAt: string
  updatedAt: string
  order: number
}

export interface HabitCompletion {
  id: string
  habitId: string
  userId: string
  date: string // YYYY-MM-DD
  value: number
  notes?: string
  mood?: 'great' | 'good' | 'okay' | 'bad' | 'terrible'
  isDemo?: boolean
  completedAt: string
}

export interface DayStatus {
  date: string
  scheduled: boolean
  restDay: boolean
  completions: HabitCompletion[]
  totalValue: number
  targetValue: number
  completed: boolean
  percentage: number
}

export interface Streak {
  current: number
  longest: number
  lastCompletedDate: string | null
}

export interface FocusSession {
  id: string
  userId: string
  habitId?: string
  title: string
  duration: number // planned duration in seconds
  elapsed: number // actual elapsed seconds
  status: 'active' | 'paused' | 'completed' | 'cancelled'
  isDemo?: boolean
  startedAt: string
  completedAt?: string
}

export interface Friend {
  id: string
  peerUserId?: string
  username: string
  displayName: string
  avatarUrl?: string
  status: 'pending_sent' | 'pending_received' | 'accepted' | 'blocked'
  isDemo?: boolean
}

export interface Challenge {
  id: string
  title: string
  description: string
  habitType: HabitType
  targetPerDay: number
  unit: string
  durationDays: number
  startDate: string
  endDate: string
  creatorId: string
  privacy: PrivacyLevel
  participants: ChallengeParticipant[]
  status: 'upcoming' | 'active' | 'completed'
  isDemo?: boolean
}

export interface ChallengeParticipant {
  userId: string
  username: string
  displayName: string
  avatarUrl?: string
  progress: number // 0-100
  daysCompleted: number
  currentStreak: number
}

export interface Achievement {
  id: string
  name: string
  description: string
  icon: string
  earnedAt?: string
  isDemo?: boolean
  category: 'streak' | 'completion' | 'social' | 'challenge' | 'milestone'
}

export interface ActivityFeedItem {
  id: string
  userId: string
  username: string
  displayName: string
  avatarUrl?: string
  type: 'habit_complete' | 'streak_milestone' | 'challenge_complete' | 'friend_joined' | 'achievement'
  message: string
  timestamp: string
  isDemo?: boolean
  metadata?: Record<string, unknown>
}

export interface Community {
  id: string
  name: string
  description: string
  memberCount: number
  creatorId: string
  privacy: 'open' | 'invite_only'
  createdAt: string
  joined?: boolean
  isDemo?: boolean
}
