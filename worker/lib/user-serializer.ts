import { user as userTable } from '../db/schema'

export const HABIT_CATEGORIES = [
  'health',
  'fitness',
  'learning',
  'mindfulness',
  'productivity',
  'social',
  'creative',
  'finance',
  'other',
] as const

export type HabitCategory = (typeof HABIT_CATEGORIES)[number]
export type VisibilityLevel = 'private' | 'friends' | 'public'

export const AVATAR_PRESETS = [
  'preset:lime-orbit',
  'preset:violet-pulse',
  'preset:sky-horizon',
  'preset:coral-spark',
  'preset:emerald-grid',
  'preset:obsidian-core',
] as const

export function isValidTimezone(tz: string): boolean {
  if (!tz || tz.length > 64) return false
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export function isValidAvatarUrl(value: string): boolean {
  if (!value) return true
  if (value.length > 512) return false
  if ((AVATAR_PRESETS as readonly string[]).includes(value)) return true
  try {
    const url = new URL(value)
    return url.protocol === 'https:'
  } catch {
    return false
  }
}

export function parseHabitInterests(raw: string | null | undefined): HabitCategory[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const valid = new Set<string>(HABIT_CATEGORIES)
    return Array.from(new Set(parsed.filter((v): v is HabitCategory => typeof v === 'string' && valid.has(v))))
  } catch {
    return []
  }
}

export function parseVisibility(raw: string | null | undefined): VisibilityLevel {
  if (raw === 'private' || raw === 'friends' || raw === 'public') return raw
  return 'friends'
}

export function serializeUser(row: typeof userTable.$inferSelect, providers: string[]) {
  return {
    id: row.id,
    email: row.email,
    username: row.username || row.email.split('@')[0],
    displayName: row.name,
    avatarUrl: row.image || undefined,
    timezone: row.timezone,
    onboarded: row.onboarded,
    onboardingStep: row.onboardingStep,
    dailyHabitGoal: row.dailyHabitGoal,
    habitInterests: parseHabitInterests(row.habitInterests),
    reminderTime: row.reminderTime || undefined,
    notificationsEnabled: row.notificationsEnabled,
    ghostMode: row.ghostMode,
    profileVisibility: parseVisibility(row.profileVisibility),
    activityVisibility: parseVisibility(row.activityVisibility),
    dailyReminders: row.dailyReminders,
    deletionRequestedAt: row.deletionRequestedAt ? row.deletionRequestedAt.toISOString() : undefined,
    scheduledPurgeAt: row.scheduledPurgeAt ? row.scheduledPurgeAt.toISOString() : undefined,
    createdAt: row.createdAt.toISOString(),
    providers,
  }
}
