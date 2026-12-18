import React, { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth, type VisibilityLevel } from '@/lib/auth-context'
import { apiRequest } from '@/lib/api-client'
import { clearClientStoreCache } from '@/lib/store'
import { AVATAR_PRESET_STYLES, Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { Tabs } from '@/components/ui/Tabs'
import { Toggle } from '@/components/ui/Toggle'
import { CookiePreferencesPanel } from '@/components/legal/CookieConsent'
import { cn } from '@/lib/utils'

interface ActiveSessionInfo {
  id: string
  isCurrent: boolean
  ipMasked: string
  userAgent: string
  createdAt: string
  updatedAt: string
  expiresAt: string
}

interface SecurityEventInfo {
  id: string
  eventType: string
  outcome: 'success' | 'failure' | 'blocked'
  ipMasked: string
  userAgent?: string
  createdAt: string
}

export default function SettingsPage() {
  const { user, refreshUser, updateUser, logout } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'privacy'>('profile')

  // Profile fields
  const [displayName, setDisplayName] = useState(user?.displayName || '')
  const [username, setUsername] = useState(user?.username || '')
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '')
  const [customAvatarUrl, setCustomAvatarUrl] = useState(
    user?.avatarUrl && !user.avatarUrl.startsWith('preset:') ? user.avatarUrl : ''
  )
  const [timezone, setTimezone] = useState(user?.timezone || 'UTC')

  // Privacy & reminder fields
  const [ghostMode, setGhostMode] = useState(Boolean(user?.ghostMode))
  const [profileVisibility, setProfileVisibility] = useState<VisibilityLevel>(
    user?.profileVisibility ?? 'friends'
  )
  const [activityVisibility, setActivityVisibility] = useState<VisibilityLevel>(
    user?.activityVisibility ?? 'friends'
  )
  const [dailyReminders, setDailyReminders] = useState(user?.dailyReminders ?? true)
  const [reminderTime, setReminderTime] = useState(user?.reminderTime || '20:00')
  const [notificationsEnabled, setNotificationsEnabled] = useState(Boolean(user?.notificationsEnabled))

  const [saving, setSaving] = useState(false)
  const [savedSuccess, setSavedSuccess] = useState('')
  const [saveError, setSaveError] = useState('')

  // Email Change OTP & OAuth Step-Up Reauthentication state
  const [newEmail, setNewEmail] = useState('')
  const [emailChangePassword, setEmailChangePassword] = useState('')
  const [emailOtpStep, setEmailOtpStep] = useState<'idle' | 'verify'>('idle')
  const [emailOtpCode, setEmailOtpCode] = useState('')
  const [emailChangeLoading, setEmailChangeLoading] = useState(false)
  const [emailChangeMsg, setEmailChangeMsg] = useState('')
  const [emailChangeError, setEmailChangeError] = useState('')
  const [oauthReauthStatus, setOauthReauthStatus] = useState<{
    reauthRequiredForEmailChange: boolean
    verified: boolean
    providerId?: string
    expiresAt?: string
    linkedOAuthProviders: ('google' | 'github')[]
  } | null>(null)
  const [deleteReauthStatus, setDeleteReauthStatus] = useState<{
    reauthRequired: boolean
    verified: boolean
    providerId?: string
    expiresAt?: string
    linkedOAuthProviders: ('google' | 'github')[]
  } | null>(null)
  const [startingOAuthReauth, setStartingOAuthReauth] = useState<string | null>(null)

  // Password Change state
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [pwLoading, setPwLoading] = useState(false)
  const [pwMsg, setPwMsg] = useState('')
  const [pwError, setPwError] = useState('')

  // Sessions & security events
  const [sessions, setSessions] = useState<ActiveSessionInfo[]>([])
  const [events, setEvents] = useState<SecurityEventInfo[]>([])
  const [securityLoading, setSecurityLoading] = useState(false)
  const [sessionMsg, setSessionMsg] = useState('')

  // Export & Account deletion state
  const [exporting, setExporting] = useState(false)
  const [exportMsg, setExportMsg] = useState('')
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deleteMode, setDeleteMode] = useState<'grace_period' | 'immediate'>('grace_period')
  const [deletePassword, setDeletePassword] = useState('')
  const [deletePhrase, setDeletePhrase] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [cancellingDeletion, setCancellingDeletion] = useState(false)

  const hasCredentialProvider = Boolean(user?.providers?.includes('credential'))

  const loadOAuthReauthStatus = useCallback(async () => {
    if (!user || hasCredentialProvider) return
    try {
      const [emailRes, deleteRes] = await Promise.all([
        apiRequest<{
          reauthRequiredForEmailChange: boolean
          verified: boolean
          providerId?: string
          expiresAt?: string
          linkedOAuthProviders: ('google' | 'github')[]
        }>('/api/account/reauth/status?purpose=email_change'),
        apiRequest<{
          reauthRequired: boolean
          verified: boolean
          providerId?: string
          expiresAt?: string
          linkedOAuthProviders: ('google' | 'github')[]
        }>('/api/account/reauth/status?purpose=account_delete'),
      ])
      setOauthReauthStatus(emailRes)
      setDeleteReauthStatus(deleteRes)
    } catch {
      // handled silently until action
    }
  }, [user, hasCredentialProvider])

  useEffect(() => {
    if (!user) return
    setDisplayName(user.displayName || '')
    setUsername(user.username || '')
    setAvatarUrl(user.avatarUrl || '')
    setCustomAvatarUrl(
      user.avatarUrl && !user.avatarUrl.startsWith('preset:') ? user.avatarUrl : ''
    )
    setTimezone(user.timezone || 'UTC')
    setGhostMode(Boolean(user.ghostMode))
    setProfileVisibility(user.profileVisibility ?? 'friends')
    setActivityVisibility(user.activityVisibility ?? 'friends')
    setDailyReminders(user.dailyReminders ?? true)
    setReminderTime(user.reminderTime || '20:00')
    setNotificationsEnabled(Boolean(user.notificationsEnabled))
  }, [user])

  useEffect(() => {
    const reauthParam = searchParams.get('reauth')
    const reasonParam = searchParams.get('reason')
    const providerParam = searchParams.get('provider')
    const purposeParam = searchParams.get('purpose')
    const providerLabel = providerParam
      ? `${providerParam.charAt(0).toUpperCase()}${providerParam.slice(1)} `
      : ''

    if (reauthParam === 'verified') {
      if (purposeParam === 'account_delete') {
        setActiveTab('privacy')
        setDeleteError('')
        setDeleteModalOpen(true)
      } else {
        setEmailChangeError('')
        setEmailChangeMsg(
          `Fresh ${providerLabel}identity verification confirmed (valid for 5 minutes). Enter your new email below.`
        )
      }
      setSearchParams({}, { replace: true })
    } else if (reauthParam === 'error') {
      const friendlyErrors: Record<string, string> = {
        identity_mismatch:
          'Verification failed: the signed-in Google/GitHub account did not match your linked account.',
        provider_denied: 'Provider verification was cancelled or denied.',
        expired_state: 'Verification request expired. Please verify your provider again.',
        session_mismatch: 'Your session changed during verification. Please try again.',
        invalid_state: 'Security state validation failed. Please retry provider verification.',
      }
      const message =
        friendlyErrors[reasonParam || ''] || 'Provider verification could not be completed.'
      if (purposeParam === 'account_delete') {
        setActiveTab('privacy')
        setDeleteError(message)
        setDeleteModalOpen(true)
      } else {
        setEmailChangeError(message)
      }
      setSearchParams({}, { replace: true })
    }
    void loadOAuthReauthStatus()
  }, [searchParams, setSearchParams, loadOAuthReauthStatus])

  const handleStartOAuthReauth = async (
    provider: 'google' | 'github',
    purpose: 'email_change' | 'account_delete' = 'email_change'
  ) => {
    if (purpose === 'account_delete') {
      setDeleteError('')
    } else {
      setEmailChangeError('')
      setEmailChangeMsg('')
    }
    setStartingOAuthReauth(`${purpose}:${provider}`)
    try {
      const res = await apiRequest<{ url: string }>('/api/account/reauth/start', {
        method: 'POST',
        body: JSON.stringify({ provider, purpose }),
      })
      window.location.assign(res.url)
    } catch (err: any) {
      const msg = err.message || `Could not start ${provider} reauthentication`
      if (purpose === 'account_delete') {
        setDeleteError(msg)
      } else {
        setEmailChangeError(msg)
      }
      setStartingOAuthReauth(null)
    }
  }

  const loadSecurityData = async () => {
    setSecurityLoading(true)
    try {
      const [sessRes, evRes] = await Promise.all([
        apiRequest<{ sessions: ActiveSessionInfo[] }>('/api/account/sessions'),
        apiRequest<{ events: SecurityEventInfo[] }>('/api/account/security-events'),
      ])
      setSessions(sessRes.sessions)
      setEvents(evRes.events)
    } catch {
      // handled gracefully with empty states
    } finally {
      setSecurityLoading(false)
    }
  }

  useEffect(() => {
    if (activeTab === 'security') {
      void loadSecurityData()
    }
  }, [activeTab])

  const handleSaveProfileOrPrivacy = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setSaveError('')
    setSavedSuccess('')
    try {
      await updateUser({
        displayName,
        username,
        avatarUrl: avatarUrl || undefined,
        timezone,
        ghostMode,
        profileVisibility,
        activityVisibility,
        dailyReminders,
        reminderTime: dailyReminders ? reminderTime : undefined,
        notificationsEnabled,
      })
      setSavedSuccess('Preferences saved cleanly to Cloudflare D1.')
      setTimeout(() => setSavedSuccess(''), 3500)
    } catch (err: any) {
      setSaveError(err.message || 'Could not save preferences')
    } finally {
      setSaving(false)
    }
  }

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault()
    setEmailChangeError('')
    setEmailChangeMsg('')
    setEmailChangeLoading(true)
    try {
      const res = await apiRequest<{ newEmail: string }>('/api/account/email/request-change', {
        method: 'POST',
        body: JSON.stringify({
          newEmail: newEmail.trim(),
          ...(hasCredentialProvider ? { currentPassword: emailChangePassword } : {}),
        }),
      })
      setEmailOtpStep('verify')
      setEmailChangeMsg(
        `Verification code queued for delivery to ${res.newEmail}. Expires in 5 minutes.`
      )
    } catch (err: any) {
      setEmailChangeError(err.message || 'Could not send email verification code')
      if (!hasCredentialProvider) {
        void loadOAuthReauthStatus()
      }
    } finally {
      setEmailChangeLoading(false)
    }
  }

  const handleConfirmEmailChange = async (e: React.FormEvent) => {
    e.preventDefault()
    setEmailChangeError('')
    setEmailChangeMsg('')
    setEmailChangeLoading(true)
    try {
      await apiRequest('/api/account/email/confirm-change', {
        method: 'POST',
        body: JSON.stringify({
          newEmail: newEmail.trim(),
          otp: emailOtpCode.trim(),
        }),
      })
      await refreshUser()
      setEmailOtpStep('idle')
      setEmailOtpCode('')
      setEmailChangePassword('')
      setNewEmail('')
      setEmailChangeMsg('Email address updated and verified. Other sessions have been signed out.')
      void loadOAuthReauthStatus()
    } catch (err: any) {
      setEmailChangeError(err.message || 'Invalid verification code')
      if (!hasCredentialProvider) {
        void loadOAuthReauthStatus()
      }
    } finally {
      setEmailChangeLoading(false)
    }
  }

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()
    setPwError('')
    setPwMsg('')
    setPwLoading(true)
    try {
      await apiRequest('/api/account/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmNewPassword,
        }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
      setPwMsg('Password updated cleanly. Other active sessions were revoked.')
      void loadSecurityData()
    } catch (err: any) {
      setPwError(err.message || 'Failed to update password')
    } finally {
      setPwLoading(false)
    }
  }

  const handleRevokeSession = async (id: string, isCurrent: boolean) => {
    setSessionMsg('')
    try {
      await apiRequest(`/api/account/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })
      if (isCurrent) {
        await logout()
        navigate('/login', { replace: true })
        return
      }
      setSessionMsg('Session revoked.')
      void loadSecurityData()
    } catch (err: any) {
      setSessionMsg(err.message || 'Could not revoke session')
    }
  }

  const handleRevokeOthers = async () => {
    setSessionMsg('')
    try {
      const res = await apiRequest<{ revokedCount: number }>('/api/account/sessions/revoke-others', {
        method: 'POST',
      })
      setSessionMsg(
        res.revokedCount > 0
          ? `Signed out ${res.revokedCount} other active session(s).`
          : 'No other active sessions found.'
      )
      void loadSecurityData()
    } catch (err: any) {
      setSessionMsg(err.message || 'Failed to revoke other sessions')
    }
  }

  const handleExportData = async () => {
    setExporting(true)
    setExportMsg('')
    try {
      const { downloadUrl } = await apiRequest<{ downloadUrl: string; expiresInSeconds: number }>(
        '/api/account/export-token',
        { method: 'POST' }
      )
      const response = await fetch(downloadUrl, { credentials: 'include' })
      if (!response.ok) {
        throw new Error('Could not generate data export')
      }
      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = `pulse-habit-export-${new Date().toISOString().split('T')[0]}.json`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(objectUrl)
      setExportMsg('Personal data export downloaded (JSON).')
    } catch (err: any) {
      setExportMsg(err.message || 'Data export failed')
    } finally {
      setExporting(false)
    }
  }

  const handleConfirmDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    setDeleteError('')
    setDeleting(true)
    try {
      await apiRequest('/api/account/delete', {
        method: 'POST',
        body: JSON.stringify({
          confirmPhrase: deletePhrase,
          mode: deleteMode,
          ...(hasCredentialProvider ? { password: deletePassword } : {}),
        }),
      })
      clearClientStoreCache()
      setDeleteModalOpen(false)
      await refreshUser()
      navigate('/login', { replace: true })
    } catch (err: any) {
      setDeleteError(err.message || 'Could not process account deletion')
      if (!hasCredentialProvider) {
        void loadOAuthReauthStatus()
      }
    } finally {
      setDeleting(false)
    }
  }

  const handleCancelDeletion = async () => {
    setCancellingDeletion(true)
    try {
      await apiRequest('/api/account/delete/cancel', { method: 'POST' })
      await refreshUser()
      setSavedSuccess('Scheduled account deletion has been cancelled.')
    } catch (err: any) {
      setSaveError(err.message || 'Could not cancel scheduled deletion')
    } finally {
      setCancellingDeletion(false)
    }
  }

  return (
    <div className="flex flex-col gap-6 max-w-4xl mx-auto">
      <div>
        <h1
          className="text-2xl sm:text-3xl font-extrabold text-[#FFFFFF]"
          style={{ letterSpacing: '-0.02em', lineHeight: 1.15 }}
        >
          Account &amp; Privacy Settings
        </h1>
        <p className="text-xs text-[#858585] mt-1">
          Manage your profile, verified email, sessions, Ghost Mode, cookie consent, data export, and account deletion.
        </p>
      </div>

      {user?.deletionRequestedAt && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="text-xs text-[#FF9E8D]">
            <strong>Account Scheduled for Deletion:</strong> Permanent removal scheduled on{' '}
            <span className="font-mono">
              {user.scheduledPurgeAt ? new Date(user.scheduledPurgeAt).toLocaleDateString() : 'upcoming'}
            </span>
            . Cancel anytime before that date to keep your workspace.
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={cancellingDeletion}
            onClick={() => void handleCancelDeletion()}
          >
            Cancel Deletion
          </Button>
        </div>
      )}

      {savedSuccess && (
        <div role="status" className="p-3 rounded-xl bg-[#C7F36B]/15 border border-[#C7F36B]/30 text-xs font-mono text-[#C7F36B]">
          {savedSuccess}
        </div>
      )}

      {saveError && (
        <div role="alert" className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-[#FF806B]">
          {saveError}
        </div>
      )}

      <Tabs
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as 'profile' | 'security' | 'privacy')}
        tabs={[
          { id: 'profile', label: 'Profile & Email' },
          { id: 'security', label: 'Security & Sessions' },
          { id: 'privacy', label: 'Privacy, Export & Account' },
        ]}
      />

      {activeTab === 'profile' && (
        <div className="flex flex-col gap-6">
          <form onSubmit={handleSaveProfileOrPrivacy} className="flex flex-col gap-6">
            <Card className="p-6 bg-[#121212]/90 border-[#262626] flex flex-col gap-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase">
                  Profile &amp; Avatar
                </h2>
                {user?.providers && user.providers.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    {user.providers.map((p) => (
                      <Badge key={p} variant="outline" size="sm" className="font-mono text-[10px] uppercase">
                        {p === 'credential' ? 'email' : p}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-xl bg-[#171717] border border-[#262626]">
                <Avatar name={displayName || username || 'User'} src={avatarUrl || undefined} size="xl" />
                <div className="flex-1 w-full flex flex-col gap-2.5 text-left">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium uppercase tracking-wider text-[#858585]">
                      Profile Picture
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
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {Object.entries(AVATAR_PRESET_STYLES).map(([presetKey, meta]) => (
                      <button
                        key={presetKey}
                        type="button"
                        title={meta.label}
                        onClick={() => {
                          setAvatarUrl(presetKey)
                          setCustomAvatarUrl('')
                        }}
                        className={cn(
                          'w-8 h-8 rounded-full flex items-center justify-center text-xs border transition-all cursor-pointer',
                          meta.bg,
                          avatarUrl === presetKey
                            ? 'ring-2 ring-[#C7F36B] ring-offset-2 ring-offset-[#171717]'
                            : 'border-[#303030] opacity-80 hover:opacity-100'
                        )}
                      >
                        {meta.glyph}
                      </button>
                    ))}
                  </div>

                  <Input
                    placeholder="Or paste an https:// avatar URL"
                    value={customAvatarUrl}
                    onChange={(e) => {
                      setCustomAvatarUrl(e.target.value)
                      setAvatarUrl(e.target.value)
                    }}
                  />
                </div>
              </div>

              <Input
                label="Display Name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />

              <Input
                label="Username Handle"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                helper="Used by friends to connect with your accountability pod."
                required
              />

              <Select
                label="Timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                options={[
                  { label: 'UTC (Universal Coordinated Time)', value: 'UTC' },
                  { label: 'Asia/Kolkata (IST)', value: 'Asia/Kolkata' },
                  { label: 'America/New_York (Eastern)', value: 'America/New_York' },
                  { label: 'America/Chicago (Central)', value: 'America/Chicago' },
                  { label: 'America/Los_Angeles (Pacific)', value: 'America/Los_Angeles' },
                  { label: 'Europe/London (GMT)', value: 'Europe/London' },
                  { label: 'Europe/Berlin (CET)', value: 'Europe/Berlin' },
                  { label: 'Asia/Singapore (SGT)', value: 'Asia/Singapore' },
                  { label: 'Asia/Tokyo (JST)', value: 'Asia/Tokyo' },
                ]}
              />

              <div className="flex justify-end pt-1">
                <Button type="submit" variant="primary" loading={saving}>
                  Save Profile
                </Button>
              </div>
            </Card>
          </form>

          {/* Verified Email Change */}
          <Card className="p-6 bg-[#121212]/90 border-[#262626] flex flex-col gap-4">
            <div>
              <h2 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase">
                Email Address &amp; Verification
              </h2>
              <p className="text-xs text-[#858585] mt-1">
                Current verified email: <span className="font-mono text-white">{user?.email}</span>
              </p>
            </div>

            {emailChangeMsg && (
              <div className="p-3 rounded-xl bg-[#C7F36B]/10 border border-[#C7F36B]/30 text-xs text-[#E8FFAF]">
                {emailChangeMsg}
              </div>
            )}
            {emailChangeError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-[#FF806B]">
                {emailChangeError}
              </div>
            )}

            {emailOtpStep === 'idle' ? (
              <form onSubmit={handleRequestEmailChange} className="flex flex-col gap-3">
                {!hasCredentialProvider && (
                  <div className="p-3.5 rounded-xl bg-[#171717] border border-[#282828] flex flex-col gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-white">
                        Step-Up Identity Verification Required
                      </span>
                      {oauthReauthStatus?.verified ? (
                        <Badge variant="lime" size="sm" className="font-mono text-[10px]">
                          Verified ({oauthReauthStatus.providerId})
                        </Badge>
                      ) : (
                        <Badge variant="outline" size="sm" className="font-mono text-[10px]">
                          Unverified
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-[#858585]">
                      {oauthReauthStatus?.verified
                        ? `Fresh authentication verified${oauthReauthStatus.expiresAt ? ` until ${new Date(oauthReauthStatus.expiresAt).toLocaleTimeString()}` : ''}. You can now submit your new email address.`
                        : 'Because this account signs in via OAuth without a password, you must reauthenticate with the same linked provider within the last 5 minutes before changing your email.'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(oauthReauthStatus?.linkedOAuthProviders?.length
                        ? oauthReauthStatus.linkedOAuthProviders
                        : (user?.providers?.filter((p): p is 'google' | 'github' => p === 'google' || p === 'github') ?? [])
                      ).map((prov) => (
                        <Button
                          key={prov}
                          type="button"
                          variant={oauthReauthStatus?.verified ? 'ghost' : 'secondary'}
                          size="sm"
                          loading={startingOAuthReauth === `email_change:${prov}`}
                          onClick={() => void handleStartOAuthReauth(prov, 'email_change')}
                        >
                          {oauthReauthStatus?.verified
                            ? `Re-verify ${prov === 'google' ? 'Google' : 'GitHub'}`
                            : `Verify with ${prov === 'google' ? 'Google' : 'GitHub'}`}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                <Input
                  type="email"
                  label="New Email Address"
                  placeholder="new-email@domain.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  disabled={!hasCredentialProvider && !oauthReauthStatus?.verified}
                  required
                />
                {hasCredentialProvider && (
                  <Input
                    type="password"
                    label="Current Password"
                    placeholder="Confirm current password"
                    value={emailChangePassword}
                    onChange={(e) => setEmailChangePassword(e.target.value)}
                    required
                  />
                )}
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    loading={emailChangeLoading}
                    disabled={!hasCredentialProvider && !oauthReauthStatus?.verified}
                  >
                    Send Verification OTP
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleConfirmEmailChange} className="flex flex-col gap-3">
                <Input
                  label="6-Digit Verification OTP"
                  placeholder="000000"
                  maxLength={6}
                  value={emailOtpCode}
                  onChange={(e) => setEmailOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                />
                <div className="flex items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEmailOtpStep('idle')
                      setEmailOtpCode('')
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" loading={emailChangeLoading}>
                    Verify &amp; Update Email
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>
      )}

      {activeTab === 'security' && (
        <div className="flex flex-col gap-6">
          {/* Password Change */}
          <Card className="p-6 bg-[#121212]/90 border-[#262626] flex flex-col gap-4">
            <h2 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase">
              Password Security
            </h2>
            {!hasCredentialProvider ? (
              <p className="text-xs text-[#858585]">
                Your account signs in via Google or GitHub OAuth and does not store a local password.
              </p>
            ) : (
              <form onSubmit={handlePasswordChange} className="flex flex-col gap-3">
                {pwMsg && (
                  <div className="p-3 rounded-xl bg-[#C7F36B]/10 border border-[#C7F36B]/30 text-xs text-[#E8FFAF]">
                    {pwMsg}
                  </div>
                )}
                {pwError && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-[#FF806B]">
                    {pwError}
                  </div>
                )}
                <Input
                  type="password"
                  label="Current Password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    type="password"
                    label="New Password (8+ chars)"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                  <Input
                    type="password"
                    label="Confirm New Password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" variant="primary" size="sm" loading={pwLoading}>
                    Update Password
                  </Button>
                </div>
              </form>
            )}
          </Card>

          {/* Active Sessions */}
          <Card className="p-6 bg-[#121212]/90 border-[#262626] flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase">
                  Active Sessions
                </h2>
                <p className="text-xs text-[#858585] mt-0.5">
                  Revoke unfamiliar browsers or sign out everywhere else.
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => void handleRevokeOthers()}>
                Log Out All Other Sessions
              </Button>
            </div>

            {sessionMsg && (
              <div className="p-2.5 rounded-lg bg-[#1c2313] border border-[#C7F36B]/30 text-xs text-[#E8FFAF]">
                {sessionMsg}
              </div>
            )}

            {securityLoading ? (
              <p className="text-xs text-[#858585] font-mono">Loading sessions...</p>
            ) : sessions.length === 0 ? (
              <p className="text-xs text-[#858585]">No active sessions reported.</p>
            ) : (
              <div className="flex flex-col gap-2.5">
                {sessions.map((sess) => (
                  <div
                    key={sess.id}
                    className="p-3.5 rounded-xl bg-[#171717] border border-[#262626] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-white truncate max-w-md">
                          {sess.userAgent}
                        </span>
                        {sess.isCurrent && (
                          <Badge variant="lime" size="sm" className="font-mono text-[10px]">
                            Current
                          </Badge>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-[#757575] mt-0.5">
                        Subnet: {sess.ipMasked} &bull; Expires{' '}
                        {new Date(sess.expiresAt).toLocaleDateString()}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant={sess.isCurrent ? 'danger' : 'secondary'}
                      size="sm"
                      onClick={() => void handleRevokeSession(sess.id, sess.isCurrent)}
                    >
                      {sess.isCurrent ? 'Sign Out' : 'Revoke'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Recent Security Events */}
          <Card className="p-6 bg-[#121212]/90 border-[#262626] flex flex-col gap-4">
            <h2 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase">
              Recent Security Events
            </h2>
            {events.length === 0 ? (
              <p className="text-xs text-[#858585]">No security events recorded yet.</p>
            ) : (
              <div className="flex flex-col divide-y divide-[#202020]">
                {events.map((ev) => (
                  <div key={ev.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <span className="font-mono text-white">{ev.eventType}</span>
                      <span className="text-[#757575] font-mono ml-2">({ev.ipMasked})</span>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <Badge
                        variant={ev.outcome === 'success' ? 'lime' : 'outline'}
                        size="sm"
                        className="font-mono text-[10px] uppercase"
                      >
                        {ev.outcome}
                      </Badge>
                      <span className="text-[11px] font-mono text-[#757575]">
                        {new Date(ev.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === 'privacy' && (
        <div className="flex flex-col gap-6">
          <form onSubmit={handleSaveProfileOrPrivacy} className="flex flex-col gap-6">
            <Card className="p-6 bg-[#121212]/90 border-[#262626] flex flex-col gap-4">
              <h2 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase">
                Visibility &amp; Notification Preferences
              </h2>

              <Toggle
                label="Ghost Mode"
                description="Hide your streak milestones and active completions from social feeds and challenge leaderboards."
                checked={ghostMode}
                onChange={setGhostMode}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <Select
                  label="Profile Visibility"
                  value={profileVisibility}
                  onChange={(e) => setProfileVisibility(e.target.value as VisibilityLevel)}
                  options={[
                    { value: 'private', label: 'Private (Only you)' },
                    { value: 'friends', label: 'Friends only' },
                    { value: 'public', label: 'Public cohorts' },
                  ]}
                />
                <Select
                  label="Activity Feed Visibility"
                  value={activityVisibility}
                  onChange={(e) => setActivityVisibility(e.target.value as VisibilityLevel)}
                  options={[
                    { value: 'private', label: 'Private (Never share feed events)' },
                    { value: 'friends', label: 'Friends only' },
                    { value: 'public', label: 'Public cohorts' },
                  ]}
                />
              </div>

              <div className="pt-2 border-t border-[#222222] flex flex-col gap-3">
                <Toggle
                  label="Daily Smart Prompts"
                  description="Schedule daily check-in prompts before midnight."
                  checked={dailyReminders}
                  onChange={setDailyReminders}
                />
                {dailyReminders && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#858585]">Preferred Reminder Time</span>
                    <input
                      type="time"
                      value={reminderTime}
                      onChange={(e) => setReminderTime(e.target.value)}
                      className="bg-[#171717] text-white text-xs font-mono rounded-lg px-3 py-1.5 border border-[#303030]"
                    />
                  </div>
                )}
                <Toggle
                  label="Browser Notification Alerts"
                  description="Allow local browser alerts when notification permission is granted."
                  checked={notificationsEnabled}
                  onChange={setNotificationsEnabled}
                />
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" variant="primary" loading={saving}>
                  Save Privacy Preferences
                </Button>
              </div>
            </Card>
          </form>

          {/* Cookie Preferences */}
          <Card className="p-6 bg-[#121212]/90 border-[#262626] flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase">
                  Cookie Consent Preferences
                </h2>
                <p className="text-xs text-[#858585] mt-1">
                  Manage optional categories or withdraw consent anytime.
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono">
                <Link to="/privacy" className="text-[#858585] hover:text-white underline">Privacy</Link>
                <Link to="/terms" className="text-[#858585] hover:text-white underline">Terms</Link>
                <Link to="/cookies" className="text-[#C7F36B] hover:underline">Cookie Policy</Link>
              </div>
            </div>
            <CookiePreferencesPanel source="settings" />
          </Card>

          {/* Personal Data Export */}
          <Card className="p-6 bg-[#121212]/90 border-[#262626] flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase">
                  Personal Data Export
                </h2>
                <p className="text-xs text-[#858585] mt-1">
                  Download a structured JSON archive containing your profile, habits, completion history,
                  focus sessions, achievements, social memberships, consent records, and security events.
                  Secrets, passwords, OTP digests, and other users&apos; private data are excluded.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={exporting}
                onClick={() => void handleExportData()}
                className="shrink-0"
              >
                Download Data (JSON)
              </Button>
            </div>
            {exportMsg && (
              <div className="text-xs font-mono text-[#C7F36B]">{exportMsg}</div>
            )}
            <p className="text-[11px] text-[#787878]">
              For account, data, privacy, or security inquiries, contact{' '}
              <a
                href="mailto:contact@pulse-habit.in"
                className="text-[#C7F36B] hover:underline font-mono"
              >
                contact@pulse-habit.in
              </a>
              .
            </p>
          </Card>

          {/* Danger Zone: Account Deletion */}
          <Card className="p-6 bg-[#181010] border-red-500/30 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-[#FF806B] font-mono uppercase">
                  Delete Account &amp; Data Erasure
                </h2>
                <p className="text-xs text-[#C2A09A] mt-1">
                  Schedule a 14-day reversible deletion grace period or permanently purge your account and
                  personal habit data immediately. Multi-member communities and challenges are handed off to
                  co-members; Cloudflare D1 Time Travel backups expire automatically per platform retention policy.
                </p>
              </div>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => {
                  setDeleteError('')
                  setDeleteModalOpen(true)
                }}
                className="shrink-0"
              >
                Delete Account
              </Button>
            </div>
          </Card>
        </div>
      )}

      <div className="flex justify-start pt-2">
        <Button type="button" variant="outline" size="sm" onClick={logout}>
          Log Out of Current Session
        </Button>
      </div>

      {/* Confirmation Modal for Account Deletion */}
      <Modal
        open={deleteModalOpen}
        onClose={() => !deleting && setDeleteModalOpen(false)}
        title="Confirm Account Deletion"
        description="Please review consequences and verify your identity before proceeding."
        size="md"
      >
        <form onSubmit={handleConfirmDeleteAccount} className="flex flex-col gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-[#FFB0A3] space-y-1">
            <div>&bull; All active sessions will be revoked immediately.</div>
            <div>&bull; Habits, check-ins, focus sessions, friendships, and preferences are erased.</div>
            <div>&bull; Shared multi-user challenges/communities transfer to another participant.</div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDeleteMode('grace_period')}
              className={cn(
                'p-3 rounded-xl border text-left cursor-pointer',
                deleteMode === 'grace_period'
                  ? 'bg-[#1f2416] border-[#C7F36B] text-white'
                  : 'bg-[#141414] border-[#2c2c2c] text-[#858585]'
              )}
            >
              <div className="font-semibold">14-Day Grace Period</div>
              <div className="text-[11px] opacity-80 mt-0.5">Reversible before purge date</div>
            </button>
            <button
              type="button"
              onClick={() => setDeleteMode('immediate')}
              className={cn(
                'p-3 rounded-xl border text-left cursor-pointer',
                deleteMode === 'immediate'
                  ? 'bg-[#2a1414] border-[#FF806B] text-white'
                  : 'bg-[#141414] border-[#2c2c2c] text-[#858585]'
              )}
            >
              <div className="font-semibold">Immediate Purge</div>
              <div className="text-[11px] opacity-80 mt-0.5">Permanent right away</div>
            </button>
          </div>

          {hasCredentialProvider ? (
            <Input
              type="password"
              label="Current Password (Re-authentication)"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              required
            />
          ) : (
            <div className="p-3.5 rounded-xl bg-[#171717] border border-[#2c2c2c] flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-white">OAuth Step-Up Reauthentication Required</span>
                {deleteReauthStatus?.verified ? (
                  <Badge variant="lime" size="sm" className="font-mono text-[10px]">
                    Verified ({deleteReauthStatus.providerId})
                  </Badge>
                ) : (
                  <Badge variant="outline" size="sm" className="font-mono text-[10px]">
                    Unverified
                  </Badge>
                )}
              </div>
              <p className="text-[#858585] leading-relaxed">
                {deleteReauthStatus?.verified
                  ? `Fresh ${deleteReauthStatus.providerId} authentication confirmed${deleteReauthStatus.expiresAt ? ` until ${new Date(deleteReauthStatus.expiresAt).toLocaleTimeString()}` : ''}.`
                  : 'Reauthenticate with your linked Google or GitHub account within 5 minutes before deleting this account.'}
              </p>
              <div className="flex flex-wrap gap-2">
                {(deleteReauthStatus?.linkedOAuthProviders?.length
                  ? deleteReauthStatus.linkedOAuthProviders
                  : (user?.providers?.filter((p): p is 'google' | 'github' => p === 'google' || p === 'github') ?? [])
                ).map((prov) => (
                  <Button
                    key={prov}
                    type="button"
                    variant={deleteReauthStatus?.verified ? 'ghost' : 'secondary'}
                    size="sm"
                    loading={startingOAuthReauth === `account_delete:${prov}`}
                    onClick={() => void handleStartOAuthReauth(prov, 'account_delete')}
                  >
                    {deleteReauthStatus?.verified
                      ? `Re-verify ${prov === 'google' ? 'Google' : 'GitHub'}`
                      : `Verify with ${prov === 'google' ? 'Google' : 'GitHub'}`}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <Input
            label='Type "DELETE MY ACCOUNT" to confirm'
            placeholder="DELETE MY ACCOUNT"
            value={deletePhrase}
            onChange={(e) => setDeletePhrase(e.target.value)}
            required
          />

          {deleteError && (
            <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-500/30 text-[#FF806B]">
              {deleteError}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={deleting}
              onClick={() => setDeleteModalOpen(false)}
            >
              Keep Account
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              loading={deleting}
              disabled={
                deletePhrase !== 'DELETE MY ACCOUNT' ||
                (!hasCredentialProvider && !deleteReauthStatus?.verified)
              }
            >
              {deleteMode === 'immediate' ? 'Permanently Delete Now' : 'Schedule Deletion (14 Days)'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
