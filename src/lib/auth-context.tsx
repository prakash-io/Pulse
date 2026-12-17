import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'
import { authClient } from './auth-client'
import { apiRequest } from './api-client'
import { clearClientStoreCache } from './store'

export type VisibilityLevel = 'private' | 'friends' | 'public'

export interface User {
  id: string
  email: string
  username: string
  displayName: string
  avatarUrl?: string
  timezone: string
  createdAt: string
  onboarded: boolean
  onboardingStep?: number
  dailyHabitGoal?: number
  habitInterests?: string[]
  reminderTime?: string
  notificationsEnabled?: boolean
  ghostMode?: boolean
  profileVisibility?: VisibilityLevel
  activityVisibility?: VisibilityLevel
  dailyReminders?: boolean
  deletionRequestedAt?: string
  scheduledPurgeAt?: string
  providers?: string[]
}

export interface OnboardingProgressPayload {
  step?: number
  displayName?: string
  username?: string
  avatarUrl?: string | null
  timezone?: string
  dailyReminders?: boolean
  reminderTime?: string | null
  dailyHabitGoal?: number
  habitInterests?: string[]
  notificationsEnabled?: boolean
  ghostMode?: boolean
  profileVisibility?: VisibilityLevel
  activityVisibility?: VisibilityLevel
}

export interface CompleteOnboardingPayload extends OnboardingProgressPayload {
  createStarterHabits?: boolean
}

export interface AuthProvidersStatus {
  google: boolean
  github: boolean
  demoEnabled: boolean
}

export interface RegisterOtpInput {
  name: string
  email: string
  password: string
  confirmPassword: string
  username?: string
}

export interface RegisterOtpResult {
  pendingVerification: boolean
  email: string
  expiresInSeconds: number
  cooldownSeconds: number
}

export interface ResendOtpResult {
  sent: boolean
  cooldownSeconds: number
  expiresInSeconds: number
  message?: string
}

export class AuthRequestError extends Error {
  code?: string
  status?: number
  retryAfterSeconds?: number
  constructor(message: string, details?: { code?: string; status?: number; retryAfterSeconds?: number }) {
    super(message)
    this.name = 'AuthRequestError'
    this.code = details?.code
    this.status = details?.status
    this.retryAfterSeconds = details?.retryAfterSeconds
  }
}

interface AuthContextType {
  user: User | null
  loading: boolean
  providersStatus: AuthProvidersStatus
  refreshUser: () => Promise<User | null>
  login: (emailOrUsername: string, password: string) => Promise<void>
  registerWithOtp: (input: RegisterOtpInput) => Promise<RegisterOtpResult>
  verifyEmailOtp: (email: string, otp: string) => Promise<void>
  resendEmailOtp: (email: string) => Promise<ResendOtpResult>
  loginWithGoogle: () => Promise<void>
  loginWithGitHub: () => Promise<void>
  loginDemo: () => Promise<void>
  logout: () => Promise<void>
  updateUser: (updates: Partial<User>) => Promise<void>
  saveOnboardingProgress: (payload: OnboardingProgressPayload) => Promise<User>
  completeOnboarding: (payload?: CompleteOnboardingPayload) => Promise<{ user: User; starterHabitsCreated: number }>
  checkUsernameAvailable: (username: string) => Promise<{ valid: boolean; available: boolean; error?: string }>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [providersStatus, setProvidersStatus] = useState<AuthProvidersStatus>({
    google: false,
    github: false,
    demoEnabled: false,
  })

  const refreshUser = useCallback(async (): Promise<User | null> => {
    try {
      const data = await apiRequest<{ user: User }>('/api/profile')
      setUser(data.user)
      return data.user
    } catch {
      setUser(null)
      return null
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const [profileRes, providersRes] = await Promise.allSettled([
          apiRequest<{ user: User }>('/api/profile'),
          apiRequest<AuthProvidersStatus>('/api/auth/providers'),
        ])

        if (!active) return

        if (profileRes.status === 'fulfilled') {
          setUser(profileRes.value.user)
        } else {
          setUser(null)
        }

        if (providersRes.status === 'fulfilled') {
          setProvidersStatus(providersRes.value)
        }
      } finally {
        if (active) setLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [])

  const login = useCallback(
    async (emailOrUsername: string, password: string) => {
      const trimmed = emailOrUsername.trim()
      const res = trimmed.includes('@')
        ? await authClient.signIn.email({ email: trimmed, password })
        : await authClient.signIn.username({ username: trimmed.replace(/^@/, ''), password })

      if (res.error) {
        throw new AuthRequestError(res.error.message || 'Invalid email or password', {
          code: res.error.code,
          status: res.error.status,
        })
      }

      clearClientStoreCache()
      await refreshUser()
    },
    [refreshUser]
  )

  const postOtpEndpoint = useCallback(async <T,>(path: string, payload: unknown): Promise<T> => {
    const response = await fetch(path, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    const data = (await response.json().catch(() => null)) as
      | (T & { error?: string; retryAfterSeconds?: number })
      | null

    if (!response.ok) {
      throw new AuthRequestError(data?.error || `Request failed (${response.status})`, {
        status: response.status,
        retryAfterSeconds:
          typeof data?.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined,
      })
    }

    return data as T
  }, [])

  const registerWithOtp = useCallback(
    async (input: RegisterOtpInput): Promise<RegisterOtpResult> => {
      return postOtpEndpoint<RegisterOtpResult>('/api/auth/otp/register', {
        name: input.name.trim(),
        email: input.email.trim(),
        password: input.password,
        confirmPassword: input.confirmPassword,
        ...(input.username?.trim() ? { username: input.username.trim() } : {}),
      })
    },
    [postOtpEndpoint]
  )

  const verifyEmailOtp = useCallback(
    async (email: string, otp: string): Promise<void> => {
      await postOtpEndpoint<{ verified: boolean; email: string }>('/api/auth/otp/verify', {
        email: email.trim(),
        otp: otp.trim(),
      })
      clearClientStoreCache()
      await refreshUser()
    },
    [postOtpEndpoint, refreshUser]
  )

  const resendEmailOtp = useCallback(
    async (email: string): Promise<ResendOtpResult> => {
      return postOtpEndpoint<ResendOtpResult>('/api/auth/otp/resend', {
        email: email.trim(),
      })
    },
    [postOtpEndpoint]
  )

  const loginWithGoogle = useCallback(async () => {
    if (!providersStatus.google) {
      throw new Error(
        'Google OAuth is not configured on the server yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.'
      )
    }
    const res = await authClient.signIn.social({
      provider: 'google',
      callbackURL: '/app',
      errorCallbackURL: '/login?oauth_error=google',
    })
    if (res?.error) {
      throw new Error(res.error.message || 'Google sign-in failed')
    }
  }, [providersStatus.google])

  const loginWithGitHub = useCallback(async () => {
    if (!providersStatus.github) {
      throw new Error(
        'GitHub OAuth is not configured on the server yet. Add GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET.'
      )
    }
    const res = await authClient.signIn.social({
      provider: 'github',
      callbackURL: '/app',
      errorCallbackURL: '/login?oauth_error=github',
    })
    if (res?.error) {
      throw new Error(res.error.message || 'GitHub sign-in failed')
    }
  }, [providersStatus.github])

  const loginDemo = useCallback(async () => {
    await apiRequest('/api/auth/demo', { method: 'POST' })
    clearClientStoreCache()
    await refreshUser()
  }, [refreshUser])

  const logout = useCallback(async () => {
    try {
      await authClient.signOut({})
    } finally {
      clearClientStoreCache()
      setUser(null)
    }
  }, [])

  const updateUser = useCallback(async (updates: Partial<User>) => {
    const payload: Record<string, unknown> = {}
    if (updates.displayName !== undefined) payload.displayName = updates.displayName
    if (updates.username !== undefined) payload.username = updates.username
    if (updates.avatarUrl !== undefined) payload.avatarUrl = updates.avatarUrl || null
    if (updates.timezone !== undefined) payload.timezone = updates.timezone
    if (updates.dailyHabitGoal !== undefined) payload.dailyHabitGoal = updates.dailyHabitGoal
    if (updates.habitInterests !== undefined) payload.habitInterests = updates.habitInterests
    if (updates.reminderTime !== undefined) payload.reminderTime = updates.reminderTime || null
    if (updates.notificationsEnabled !== undefined) payload.notificationsEnabled = updates.notificationsEnabled
    if (updates.ghostMode !== undefined) payload.ghostMode = updates.ghostMode
    if (updates.profileVisibility !== undefined) payload.profileVisibility = updates.profileVisibility
    if (updates.activityVisibility !== undefined) payload.activityVisibility = updates.activityVisibility
    if (updates.dailyReminders !== undefined) payload.dailyReminders = updates.dailyReminders

    const res = await apiRequest<{ user: User }>('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
    setUser(res.user)
  }, [])

  const saveOnboardingProgress = useCallback(async (payload: OnboardingProgressPayload): Promise<User> => {
    const res = await apiRequest<{ user: User }>('/api/onboarding/progress', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
    setUser(res.user)
    return res.user
  }, [])

  const completeOnboarding = useCallback(
    async (
      payload: CompleteOnboardingPayload = {}
    ): Promise<{ user: User; starterHabitsCreated: number }> => {
      const res = await apiRequest<{ user: User; starterHabitsCreated: number }>(
        '/api/onboarding/complete',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      )
      setUser(res.user)
      return res
    },
    []
  )

  const checkUsernameAvailable = useCallback(
    async (username: string): Promise<{ valid: boolean; available: boolean; error?: string }> => {
      try {
        const res = await apiRequest<{ valid: boolean; available: boolean }>(
          `/api/onboarding/username-available?username=${encodeURIComponent(username)}`
        )
        return res
      } catch (err: any) {
        return {
          valid: false,
          available: false,
          error: err?.message || 'Invalid username format',
        }
      }
    },
    []
  )

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        providersStatus,
        refreshUser,
        login,
        registerWithOtp,
        verifyEmailOtp,
        resendEmailOtp,
        loginWithGoogle,
        loginWithGitHub,
        loginDemo,
        logout,
        updateUser,
        saveOnboardingProgress,
        completeOnboarding,
        checkUsernameAvailable,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
