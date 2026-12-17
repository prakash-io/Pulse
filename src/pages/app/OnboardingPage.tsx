import React, { useEffect, useMemo, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth, type VisibilityLevel } from '@/lib/auth-context'
import { AVATAR_PRESET_STYLES, Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Toggle } from '@/components/ui/Toggle'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/lib/utils'

const STEPS = [
  { id: 0, label: 'Welcome', short: 'Start' },
  { id: 1, label: 'Identity', short: 'Profile' },
  { id: 2, label: 'Rhythm', short: 'Schedule' },
  { id: 3, label: 'Focus Areas', short: 'Interests' },
  { id: 4, label: 'Privacy & Alerts', short: 'Privacy' },
  { id: 5, label: 'Launch', short: 'Finish' },
] as const

const CATEGORY_OPTIONS = [
  { id: 'health', label: 'Health', icon: '💧', desc: 'Hydration, sleep, nutrition' },
  { id: 'fitness', label: 'Fitness', icon: '⚡', desc: 'Strength, cardio, mobility' },
  { id: 'learning', label: 'Learning', icon: '📚', desc: 'Reading, languages, study' },
  { id: 'mindfulness', label: 'Mindfulness', icon: '✍️', desc: 'Journaling, breathwork, calm' },
  { id: 'productivity', label: 'Productivity', icon: '💻', desc: 'Deep work, planning, screen cap' },
  { id: 'social', label: 'Social', icon: '🤝', desc: 'Accountability & relationships' },
  { id: 'creative', label: 'Creative', icon: '🎨', desc: 'Writing, music, design' },
  { id: 'finance', label: 'Finance', icon: '📒', desc: 'Budgeting & savings discipline' },
  { id: 'other', label: 'Custom', icon: '🎯', desc: 'Personal routines & goals' },
] as const

const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
]

function detectBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export default function OnboardingPage() {
  const {
    user,
    saveOnboardingProgress,
    completeOnboarding,
    checkUsernameAvailable,
  } = useAuth()
  const navigate = useNavigate()

  const detectedTz = useMemo(() => detectBrowserTimezone(), [])
  const timezoneOptions = useMemo(() => {
    const set = new Set<string>([detectedTz, ...COMMON_TIMEZONES])
    if (user?.timezone) set.add(user.timezone)
    return Array.from(set).map((tz) => ({
      value: tz,
      label: tz === detectedTz ? `${tz} (Detected)` : tz,
    }))
  }, [detectedTz, user?.timezone])

  const initialStep = Math.min(5, Math.max(0, user?.onboardingStep ?? 0))
  const [step, setStep] = useState<number>(initialStep)
  const [initializedForUserId, setInitializedForUserId] = useState<string | null>(null)

  const [displayName, setDisplayName] = useState(user?.displayName || '')
  const [username, setUsername] = useState(user?.username || '')
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '')
  const [customAvatarUrl, setCustomAvatarUrl] = useState(
    user?.avatarUrl && !user.avatarUrl.startsWith('preset:') ? user.avatarUrl : ''
  )
  const [timezone, setTimezone] = useState(
    user?.timezone && user.timezone !== 'UTC' ? user.timezone : detectedTz
  )
  const [dailyHabitGoal, setDailyHabitGoal] = useState<number>(user?.dailyHabitGoal ?? 3)
  const [dailyReminders, setDailyReminders] = useState<boolean>(user?.dailyReminders ?? true)
  const [reminderTime, setReminderTime] = useState<string>(user?.reminderTime || '20:00')
  const [habitInterests, setHabitInterests] = useState<string[]>(user?.habitInterests ?? [])
  const [createStarterHabits, setCreateStarterHabits] = useState<boolean>(true)
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    user?.notificationsEnabled ?? false
  )
  const [ghostMode, setGhostMode] = useState<boolean>(user?.ghostMode ?? false)
  const [profileVisibility, setProfileVisibility] = useState<VisibilityLevel>(
    user?.profileVisibility ?? 'friends'
  )
  const [activityVisibility, setActivityVisibility] = useState<VisibilityLevel>(
    user?.activityVisibility ?? 'friends'
  )

  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle')
  const [usernameFeedback, setUsernameFeedback] = useState('')
  const [notificationPermissionState, setNotificationPermissionState] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
    return Notification.permission
  })

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [statusNotice, setStatusNotice] = useState('')

  useEffect(() => {
    if (!user || initializedForUserId === user.id) return
    setInitializedForUserId(user.id)
    setStep(Math.min(5, Math.max(0, user.onboardingStep ?? 0)))
    setDisplayName(user.displayName || '')
    setUsername(user.username || '')
    setAvatarUrl(user.avatarUrl || '')
    setCustomAvatarUrl(user.avatarUrl && !user.avatarUrl.startsWith('preset:') ? user.avatarUrl : '')
    setTimezone(user.timezone && user.timezone !== 'UTC' ? user.timezone : detectedTz)
    setDailyHabitGoal(user.dailyHabitGoal ?? 3)
    setDailyReminders(user.dailyReminders ?? true)
    setReminderTime(user.reminderTime || '20:00')
    setHabitInterests(user.habitInterests ?? [])
    setNotificationsEnabled(user.notificationsEnabled ?? false)
    setGhostMode(user.ghostMode ?? false)
    setProfileVisibility(user.profileVisibility ?? 'friends')
    setActivityVisibility(user.activityVisibility ?? 'friends')
  }, [user, initializedForUserId, detectedTz])

  useEffect(() => {
    if (step !== 1 || !user) return
    const trimmed = username.trim()
    if (!trimmed) {
      setUsernameStatus('invalid')
      setUsernameFeedback('Username is required.')
      return
    }
    if (!/^[a-zA-Z0-9_.]{3,30}$/.test(trimmed)) {
      setUsernameStatus('invalid')
      setUsernameFeedback('3–30 chars: letters, numbers, underscores, or dots.')
      return
    }

    setUsernameStatus('checking')
    const handle = window.setTimeout(async () => {
      const res = await checkUsernameAvailable(trimmed)
      if (!res.valid) {
        setUsernameStatus('invalid')
        setUsernameFeedback(res.error || 'Invalid username')
      } else if (res.available) {
        setUsernameStatus('available')
        setUsernameFeedback(`@${trimmed.toLowerCase()} is available`)
      } else {
        setUsernameStatus('taken')
        setUsernameFeedback(`@${trimmed.toLowerCase()} is already taken`)
      }
    }, 280)

    return () => window.clearTimeout(handle)
  }, [username, step, user, checkUsernameAvailable])

  if (!user) return null
  if (user.onboarded) return <Navigate to="/app" replace />

  const buildProgressPayloadForStep = (targetStep: number) => ({
    step: targetStep,
    displayName: displayName.trim(),
    username: username.trim().toLowerCase(),
    avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
    timezone,
    dailyHabitGoal,
    dailyReminders,
    reminderTime: dailyReminders ? reminderTime : null,
    habitInterests,
    notificationsEnabled,
    ghostMode,
    profileVisibility,
    activityVisibility,
  })

  const validateCurrentStep = (): string | null => {
    if (step === 1) {
      if (displayName.trim().length < 2) {
        return 'Please enter your display name (at least 2 characters).'
      }
      if (!/^[a-zA-Z0-9_.]{3,30}$/.test(username.trim())) {
        return 'Username must be 3–30 characters using letters, numbers, underscores, or dots.'
      }
      if (usernameStatus === 'taken') {
        return 'That username is already in use. Please pick another handle.'
      }
      if (avatarUrl.trim() && !avatarUrl.startsWith('preset:')) {
        try {
          const u = new URL(avatarUrl.trim())
          if (u.protocol !== 'https:') {
            return 'Custom profile picture URL must start with https://'
          }
        } catch {
          return 'Please enter a valid HTTPS image URL or choose a preset.'
        }
      }
    }
    if (step === 2) {
      if (!timezone) return 'Please confirm your timezone.'
      if (dailyHabitGoal < 1 || dailyHabitGoal > 20) return 'Daily goal must be between 1 and 20.'
      if (dailyReminders && !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)) {
        return 'Please choose a valid reminder time.'
      }
    }
    return null
  }

  const goToStep = async (nextStep: number, skipCurrentOptional = false) => {
    setError('')
    setStatusNotice('')

    if (nextStep > step && !skipCurrentOptional) {
      const validationError = validateCurrentStep()
      if (validationError) {
        setError(validationError)
        return
      }
    }

    setSaving(true)
    try {
      const payload =
        step === 0
          ? { step: nextStep }
          : step === 1
            ? {
                step: nextStep,
                displayName: displayName.trim(),
                username: username.trim().toLowerCase(),
                avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
              }
            : step === 2
              ? {
                  step: nextStep,
                  timezone,
                  dailyHabitGoal,
                  dailyReminders,
                  reminderTime: dailyReminders ? reminderTime : null,
                }
              : step === 3
                ? {
                    step: nextStep,
                    habitInterests: skipCurrentOptional ? [] : habitInterests,
                  }
                : {
                    step: nextStep,
                    notificationsEnabled,
                    ghostMode,
                    profileVisibility,
                    activityVisibility,
                  }

      await saveOnboardingProgress(payload)
      setStep(nextStep)
    } catch (err: any) {
      setError(err?.message || 'Could not save your progress. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const handleRequestNotifications = async () => {
    setError('')
    setStatusNotice('')
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermissionState('unsupported')
      setNotificationsEnabled(false)
      setStatusNotice('Browser notifications are not supported on this device/browser.')
      return
    }
    try {
      const permission = await Notification.requestPermission()
      setNotificationPermissionState(permission)
      if (permission === 'granted') {
        setNotificationsEnabled(true)
        setStatusNotice('Browser notifications enabled for daily check-in reminders.')
      } else {
        setNotificationsEnabled(false)
        setStatusNotice(
          permission === 'denied'
            ? 'Permission declined — you can still manage reminders inside Settings anytime.'
            : 'Notification permission dismissed — skipped for now.'
        )
      }
    } catch {
      setNotificationsEnabled(false)
      setStatusNotice('Could not request browser permission; skipping notification alerts.')
    }
  }

  const toggleInterest = (categoryId: string) => {
    setHabitInterests((prev) =>
      prev.includes(categoryId) ? prev.filter((item) => item !== categoryId) : [...prev, categoryId]
    )
  }

  const handleComplete = async () => {
    setError('')
    setSaving(true)
    try {
      await completeOnboarding({
        ...buildProgressPayloadForStep(5),
        createStarterHabits: createStarterHabits && habitInterests.length > 0,
      })
      navigate('/app', { replace: true })
    } catch (err: any) {
      setError(err?.message || 'Unable to finalize onboarding. Please review your details.')
    } finally {
      setSaving(false)
    }
  }

  const progressPercentage = Math.round(((step + 1) / STEPS.length) * 100)

  return (
    <div className="max-w-2xl mx-auto py-4 sm:py-8 flex flex-col gap-6">
      {/* Progress Header (Wayfinding) */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="text-[#C7F36B]">
            STEP {step + 1} OF {STEPS.length} &bull; {STEPS[step].label.toUpperCase()}
          </span>
          <span className="text-[#858585]">{progressPercentage}%</span>
        </div>

        <div className="h-1.5 w-full bg-[#1a1a1a] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#C7F36B] rounded-full transition-all duration-300 ease-out"
            style={{ width: `${progressPercentage}%` }}
          />
        </div>

        <nav aria-label="Onboarding steps" className="grid grid-cols-6 gap-1.5 pt-1">
          {STEPS.map((s) => {
            const isCurrent = s.id === step
            const isReachable = s.id <= Math.max(step, user.onboardingStep ?? 0)
            return (
              <button
                key={s.id}
                type="button"
                disabled={!isReachable || saving}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => isReachable && setStep(s.id)}
                className={cn(
                  'py-1.5 px-2 rounded-lg text-[11px] font-medium transition-colors text-center truncate',
                  isCurrent
                    ? 'bg-[#1c2313] text-[#C7F36B] border border-[#C7F36B]/40'
                    : isReachable
                      ? 'bg-[#141414] text-[#D4D4D4] border border-[#262626] hover:border-[#404040] cursor-pointer'
                      : 'bg-[#101010] text-[#555555] border border-[#1d1d1d] cursor-not-allowed'
                )}
              >
                {s.short}
              </button>
            )
          })}
        </nav>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-[#FF806B]"
        >
          {error}
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="p-3.5 rounded-xl bg-[#C7F36B]/10 border border-[#C7F36B]/30 text-xs text-[#E8FFAF]"
        >
          {statusNotice}
        </div>
      )}

      {/* Main Step Surface */}
      <div className="pulse-glass rounded-2xl bg-[#121212]/90 backdrop-blur-xl border border-[#262626] p-6 sm:p-8 shadow-2xl">
        {step === 0 && (
          <div className="flex flex-col gap-6">
            <div>
              <Badge variant="lime" size="sm" className="font-mono uppercase mb-3">
                First-Time Workspace Setup
              </Badge>
              <h1
                className="text-2xl sm:text-3xl font-extrabold text-[#FFFFFF]"
                style={{ letterSpacing: '-0.02em', lineHeight: 1.15 }}
              >
                Welcome to PULSE, {displayName || user.username}
              </h1>
              <p className="text-sm text-[#A3A3A3] mt-2 leading-relaxed">
                Let&apos;s tailor your profile, local timezone, daily target, and privacy boundaries so your
                streaks and accountability feed reflect how you actually want to work.
              </p>
            </div>

            {initialStep > 0 && (
              <div className="p-3.5 rounded-xl bg-[#181f11] border border-[#C7F36B]/25 text-xs text-[#D9F89E]">
                Your earlier setup progress was saved — pick up where you left off or review previous steps.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-4 rounded-xl bg-[#171717] border border-[#262626]">
                <div className="font-semibold text-white mb-1">1. Identity</div>
                <p className="text-[#858585]">Name, unique @handle, and optional profile avatar.</p>
              </div>
              <div className="p-4 rounded-xl bg-[#171717] border border-[#262626]">
                <div className="font-semibold text-white mb-1">2. Daily Cadence</div>
                <p className="text-[#858585]">Timezone, daily habit goal, and preferred reminder window.</p>
              </div>
              <div className="p-4 rounded-xl bg-[#171717] border border-[#262626]">
                <div className="font-semibold text-white mb-1">3. Privacy First</div>
                <p className="text-[#858585]">Ghost Mode, visibility rules, and opt-in browser alerts.</p>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={saving}
                onClick={() => void goToStep(1)}
              >
                Continue Setup &rarr;
              </Button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="flex flex-col gap-6">
            <div>
              <h2
                className="text-xl sm:text-2xl font-bold text-[#FFFFFF]"
                style={{ letterSpacing: '-0.02em', lineHeight: 1.2 }}
              >
                Profile &amp; Handle
              </h2>
              <p className="text-xs text-[#858585] mt-1">
                Confirm how your name and @username appear to friends and accountability cohorts.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl bg-[#171717] border border-[#262626]">
              <Avatar name={displayName || username || 'User'} src={avatarUrl || undefined} size="xl" />
              <div className="flex-1 w-full flex flex-col gap-2.5 text-left">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-[#858585]">
                    Profile Picture (Optional)
                  </span>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrl('')
                        setCustomAvatarUrl('')
                      }}
                      className="text-[11px] text-[#FF806B] hover:underline cursor-pointer"
                    >
                      Remove image
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {Object.entries(AVATAR_PRESET_STYLES).map(([presetKey, meta]) => {
                    const selected = avatarUrl === presetKey
                    return (
                      <button
                        key={presetKey}
                        type="button"
                        title={meta.label}
                        aria-label={`Select ${meta.label} avatar`}
                        onClick={() => {
                          setAvatarUrl(presetKey)
                          setCustomAvatarUrl('')
                        }}
                        className={cn(
                          'w-9 h-9 rounded-full flex items-center justify-center text-sm border transition-all active:scale-95 cursor-pointer',
                          meta.bg,
                          selected
                            ? 'ring-2 ring-[#C7F36B] ring-offset-2 ring-offset-[#171717] border-white/50'
                            : 'border-[#303030] opacity-80 hover:opacity-100'
                        )}
                      >
                        {meta.glyph}
                      </button>
                    )
                  })}
                  {user.avatarUrl && !user.avatarUrl.startsWith('preset:') && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrl(user.avatarUrl || '')
                        setCustomAvatarUrl(user.avatarUrl || '')
                      }}
                      className="px-2.5 py-1 rounded-lg text-[11px] bg-[#222222] border border-[#353535] text-[#F5F5F2] hover:border-[#C7F36B] cursor-pointer"
                    >
                      Use account photo
                    </button>
                  )}
                </div>

                <Input
                  placeholder="Or paste an https:// image URL (optional)"
                  value={customAvatarUrl}
                  onChange={(e) => {
                    const val = e.target.value
                    setCustomAvatarUrl(val)
                    setAvatarUrl(val)
                  }}
                />
              </div>
            </div>

            <Input
              label="Full / Display Name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Alex Morgan"
              required
            />

            <div className="flex flex-col gap-1.5">
              <Input
                label="Username Handle"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="alex_builder"
                required
              />
              {usernameStatus !== 'idle' && (
                <span
                  aria-live="polite"
                  className={cn(
                    'text-xs font-mono',
                    usernameStatus === 'available'
                      ? 'text-[#C7F36B]'
                      : usernameStatus === 'checking'
                        ? 'text-[#858585]'
                        : 'text-[#FF806B]'
                  )}
                >
                  {usernameStatus === 'checking' ? 'Checking availability...' : usernameFeedback}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button type="button" variant="ghost" onClick={() => setStep(0)} disabled={saving}>
                &larr; Back
              </Button>
              <Button type="button" variant="primary" loading={saving} onClick={() => void goToStep(2)}>
                Save &amp; Continue &rarr;
              </Button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="flex flex-col gap-6">
            <div>
              <h2
                className="text-xl sm:text-2xl font-bold text-[#FFFFFF]"
                style={{ letterSpacing: '-0.02em', lineHeight: 1.2 }}
              >
                Timezone, Daily Goal &amp; Reminders
              </h2>
              <p className="text-xs text-[#858585] mt-1">
                We anchor your habit streak boundaries and reminders to your local clock.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <Select
                label="Confirmed Timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                options={timezoneOptions}
                helper={`Browser detected: ${detectedTz}`}
              />
              {timezone !== detectedTz && (
                <button
                  type="button"
                  onClick={() => setTimezone(detectedTz)}
                  className="text-xs text-[#C7F36B] hover:underline w-fit cursor-pointer"
                >
                  Use detected timezone ({detectedTz})
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-[#858585]">
                  Daily Habit Goal
                </span>
                <span className="text-xs font-mono text-[#C7F36B]">
                  {dailyHabitGoal} {dailyHabitGoal === 1 ? 'habit' : 'habits'} / day
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 5, 7].map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => setDailyHabitGoal(goal)}
                    className={cn(
                      'py-2.5 rounded-xl border text-sm font-mono font-semibold transition-all active:scale-95 cursor-pointer',
                      dailyHabitGoal === goal
                        ? 'bg-[#C7F36B] text-[#080808] border-[#C7F36B]'
                        : 'bg-[#171717] text-[#D4D4D4] border-[#303030] hover:border-[#4A4A4A]'
                    )}
                  >
                    {goal}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[#757575]">
                Start sustainable: 2–3 core daily habits beats overloading day one.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#171717] border border-[#262626] flex flex-col gap-4">
              <Toggle
                label="Daily Check-In Prompts"
                description="Schedule an unobtrusive evening reminder to review open habits."
                checked={dailyReminders}
                onChange={setDailyReminders}
              />

              {dailyReminders && (
                <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#242424]">
                  <label htmlFor="reminder-time" className="text-xs text-[#A3A3A3]">
                    Preferred Reminder Time
                  </label>
                  <input
                    id="reminder-time"
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="bg-[#111111] text-[#F5F5F2] text-sm font-mono rounded-lg px-3 py-1.5 border border-[#303030] focus:outline-none focus:border-[#C7F36B]"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button type="button" variant="ghost" onClick={() => setStep(1)} disabled={saving}>
                &larr; Back
              </Button>
              <Button type="button" variant="primary" loading={saving} onClick={() => void goToStep(3)}>
                Save &amp; Continue &rarr;
              </Button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="flex flex-col gap-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  className="text-xl sm:text-2xl font-bold text-[#FFFFFF]"
                  style={{ letterSpacing: '-0.02em', lineHeight: 1.2 }}
                >
                  Habit Categories &amp; Interests
                </h2>
                <p className="text-xs text-[#858585] mt-1">
                  Optional: pick areas you care about, or skip and build from a clean slate.
                </p>
              </div>
              <Badge variant="outline" size="sm" className="font-mono">
                Optional
              </Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {CATEGORY_OPTIONS.map((cat) => {
                const selected = habitInterests.includes(cat.id)
                return (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleInterest(cat.id)}
                    className={cn(
                      'p-3.5 rounded-xl border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col gap-1',
                      selected
                        ? 'bg-[#192211] border-[#C7F36B] text-white'
                        : 'bg-[#171717] border-[#292929] text-[#D4D4D4] hover:border-[#444444]'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-lg">{cat.icon}</span>
                      {selected && <span className="text-[11px] font-mono text-[#C7F36B]">SELECTED</span>}
                    </div>
                    <div className="text-sm font-semibold">{cat.label}</div>
                    <div className="text-[11px] text-[#858585]">{cat.desc}</div>
                  </button>
                )
              })}
            </div>

            {habitInterests.length > 0 && (
              <div className="p-4 rounded-xl bg-[#171717] border border-[#262626]">
                <Toggle
                  label="Create up to 3 real starter habits for me"
                  description="Pre-populate your dashboard with real starter habits matching your top interests (never marked as demo data)."
                  checked={createStarterHabits}
                  onChange={setCreateStarterHabits}
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={() => setStep(2)} disabled={saving}>
                &larr; Back
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => {
                    setCreateStarterHabits(false)
                    void goToStep(4, true)
                  }}
                >
                  Skip step
                </Button>
                <Button type="button" variant="primary" loading={saving} onClick={() => void goToStep(4)}>
                  Continue &rarr;
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="flex flex-col gap-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  className="text-xl sm:text-2xl font-bold text-[#FFFFFF]"
                  style={{ letterSpacing: '-0.02em', lineHeight: 1.2 }}
                >
                  Notifications &amp; Privacy Boundaries
                </h2>
                <p className="text-xs text-[#858585] mt-1">
                  You decide who sees your streaks and whether browser alerts are enabled.
                </p>
              </div>
              <Badge variant="outline" size="sm" className="font-mono">
                Optional
              </Badge>
            </div>

            {/* Notification Explanation */}
            <div className="p-4 rounded-xl bg-[#171717] border border-[#262626] flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-white">Browser Check-In Alerts</h3>
                  <p className="text-xs text-[#858585] mt-0.5">
                    Why we ask: used strictly to trigger local check-in and focus timer alerts in your
                    browser — never marketing spam, and revocable anytime in browser or Pulse settings.
                  </p>
                </div>
                <Badge
                  variant={notificationPermissionState === 'granted' ? 'lime' : 'outline'}
                  size="sm"
                  className="font-mono shrink-0 uppercase"
                >
                  {notificationPermissionState}
                </Badge>
              </div>
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleRequestNotifications()}
                >
                  {notificationPermissionState === 'granted'
                    ? 'Browser Notifications Active ✓'
                    : 'Enable Browser Notifications'}
                </Button>
                {notificationsEnabled && (
                  <button
                    type="button"
                    onClick={() => setNotificationsEnabled(false)}
                    className="text-xs text-[#858585] hover:text-white cursor-pointer"
                  >
                    Turn off in Pulse
                  </button>
                )}
              </div>
            </div>

            {/* Privacy Controls */}
            <div className="p-4 rounded-xl bg-[#171717] border border-[#262626] flex flex-col gap-4">
              <Toggle
                label="Ghost Mode"
                description="Keep your habit completions and streak milestones invisible from social feeds and challenge leaderboards."
                checked={ghostMode}
                onChange={setGhostMode}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[#242424]">
                <Select
                  label="Profile Visibility"
                  value={profileVisibility}
                  onChange={(e) => setProfileVisibility(e.target.value as VisibilityLevel)}
                  options={[
                    { value: 'private', label: 'Private (Only you)' },
                    { value: 'friends', label: 'Friends only' },
                    { value: 'public', label: 'Public (Cohort discovery)' },
                  ]}
                />

                <Select
                  label="Activity Feed Visibility"
                  value={activityVisibility}
                  onChange={(e) => setActivityVisibility(e.target.value as VisibilityLevel)}
                  options={[
                    { value: 'private', label: 'Private (Never share updates)' },
                    { value: 'friends', label: 'Friends only' },
                    { value: 'public', label: 'Public cohorts' },
                  ]}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={() => setStep(3)} disabled={saving}>
                &larr; Back
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => void goToStep(5, true)}
                >
                  Skip step
                </Button>
                <Button type="button" variant="primary" loading={saving} onClick={() => void goToStep(5)}>
                  Review Summary &rarr;
                </Button>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="flex flex-col gap-6">
            <div>
              <Badge variant="lime" size="sm" className="font-mono uppercase mb-2">
                Ready to Launch
              </Badge>
              <h2
                className="text-xl sm:text-2xl font-bold text-[#FFFFFF]"
                style={{ letterSpacing: '-0.02em', lineHeight: 1.2 }}
              >
                Confirm Your Pulse Protocol
              </h2>
              <p className="text-xs text-[#858585] mt-1">
                Everything below can be refined anytime inside System Preferences.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#171717] border border-[#262626] flex items-center gap-4">
              <Avatar name={displayName || username || 'User'} src={avatarUrl || undefined} size="lg" />
              <div className="min-w-0">
                <div className="text-base font-bold text-white truncate">{displayName}</div>
                <div className="text-xs font-mono text-[#858585] truncate">
                  @{username.toLowerCase()} &bull; {timezone}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#161616] border border-[#252525]">
                <div className="text-[#858585] font-mono uppercase text-[10px]">Daily Goal</div>
                <div className="text-white font-semibold mt-1">
                  {dailyHabitGoal} {dailyHabitGoal === 1 ? 'habit' : 'habits'} / day
                </div>
                <div className="text-[#757575] mt-0.5">
                  Reminders: {dailyReminders ? `Daily at ${reminderTime}` : 'Off'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#161616] border border-[#252525]">
                <div className="text-[#858585] font-mono uppercase text-[10px]">Privacy &amp; Alerts</div>
                <div className="text-white font-semibold mt-1">
                  {ghostMode ? 'Ghost Mode ON' : `Profile: ${profileVisibility}`}
                </div>
                <div className="text-[#757575] mt-0.5">
                  Browser alerts: {notificationsEnabled ? 'Enabled' : 'Disabled'}
                </div>
              </div>

              <div className="sm:col-span-2 p-3.5 rounded-xl bg-[#161616] border border-[#252525]">
                <div className="text-[#858585] font-mono uppercase text-[10px]">Focus Interests</div>
                <div className="text-white font-semibold mt-1">
                  {habitInterests.length > 0
                    ? habitInterests.join(', ')
                    : 'No starter categories selected (clean slate)'}
                </div>
                {habitInterests.length > 0 && createStarterHabits && (
                  <div className="text-[#C7F36B] mt-0.5">
                    Will initialize up to {Math.min(3, habitInterests.length)} starter habits
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button type="button" variant="ghost" onClick={() => setStep(4)} disabled={saving}>
                &larr; Back
              </Button>
              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={saving}
                onClick={() => void handleComplete()}
              >
                Complete Setup &amp; Open Dashboard &rarr;
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
