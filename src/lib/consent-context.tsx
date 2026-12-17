import React, { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react'
import { apiRequest } from './api-client'
import { useAuth } from './auth-context'

export const CURRENT_CONSENT_POLICY_VERSION = '2026-12-04.1'
const CONSENT_COOKIE_NAME = 'pulse_cookie_consent'
const OPTIONAL_FONTS_LINK_ID = 'pulse-optional-google-fonts'
const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap'

export interface ConsentPreferences {
  policyVersion: string
  necessary: true
  functional: boolean
  analytics: boolean
  marketing: boolean
  timestamp: string
  source?: string
  needsRenewal?: boolean
}

export type ConsentSource = 'banner' | 'modal' | 'settings' | 'policy_page'

interface ConsentContextType {
  consent: ConsentPreferences | null
  loading: boolean
  saving: boolean
  needsConsentPrompt: boolean
  preferencesOpen: boolean
  openPreferences: () => void
  closePreferences: () => void
  acceptAll: (source?: ConsentSource) => Promise<void>
  rejectOptional: (source?: ConsentSource) => Promise<void>
  savePreferences: (
    prefs: { functional: boolean; analytics: boolean; marketing: boolean },
    source?: ConsentSource
  ) => Promise<void>
  withdrawOptionalConsent: (source?: ConsentSource) => Promise<void>
}

const ConsentContext = createContext<ConsentContextType | null>(null)

function readInitialConsentCookie(): ConsentPreferences | null {
  if (typeof document === 'undefined') return null
  try {
    const match = document.cookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${CONSENT_COOKIE_NAME}=`))
    if (!match) return null
    const raw = match.slice(CONSENT_COOKIE_NAME.length + 1)
    const parsed = JSON.parse(decodeURIComponent(raw)) as Partial<ConsentPreferences>
    if (!parsed || typeof parsed.policyVersion !== 'string') return null
    return {
      policyVersion: parsed.policyVersion,
      necessary: true,
      functional: Boolean(parsed.functional),
      analytics: Boolean(parsed.analytics),
      marketing: Boolean(parsed.marketing),
      timestamp: typeof parsed.timestamp === 'string' ? parsed.timestamp : new Date().toISOString(),
      needsRenewal: parsed.policyVersion !== CURRENT_CONSENT_POLICY_VERSION,
    }
  } catch {
    return null
  }
}

function syncOptionalGoogleFonts(enabled: boolean) {
  if (typeof document === 'undefined') return
  const existing = document.getElementById(OPTIONAL_FONTS_LINK_ID)
  if (enabled) {
    if (!existing) {
      const link = document.createElement('link')
      link.id = OPTIONAL_FONTS_LINK_ID
      link.rel = 'stylesheet'
      link.href = GOOGLE_FONTS_HREF
      document.head.appendChild(link)
    }
  } else if (existing) {
    existing.remove()
  }
}

export function useCookieConsent() {
  const ctx = useContext(ConsentContext)
  if (!ctx) throw new Error('useCookieConsent must be used within ConsentProvider')
  return ctx
}

export function ConsentProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [consent, setConsent] = useState<ConsentPreferences | null>(() => readInitialConsentCookie())
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [preferencesOpen, setPreferencesOpen] = useState(false)

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const res = await apiRequest<{
          currentPolicyVersion: string
          consent: ConsentPreferences | null
        }>('/api/consent')
        if (!active) return
        if (res.consent) {
          setConsent(res.consent)
        }
      } catch {
        // Fallback to local cookie snapshot if offline/transient failure
      } finally {
        if (active) setLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [user?.id])

  // Strict gate: optional external resources only load after valid consent matching current policy version
  useEffect(() => {
    const validCurrentConsent =
      Boolean(consent) && consent?.policyVersion === CURRENT_CONSENT_POLICY_VERSION
    syncOptionalGoogleFonts(Boolean(validCurrentConsent && consent?.functional))
  }, [consent])

  const persistConsent = useCallback(
    async (
      prefs: { functional: boolean; analytics: boolean; marketing: boolean },
      source: ConsentSource
    ) => {
      setSaving(true)
      try {
        const res = await apiRequest<{
          currentPolicyVersion: string
          consent: ConsentPreferences
        }>('/api/consent', {
          method: 'POST',
          body: JSON.stringify({ ...prefs, source }),
        })
        setConsent(res.consent)
      } finally {
        setSaving(false)
      }
    },
    []
  )

  const acceptAll = useCallback(
    async (source: ConsentSource = 'banner') => {
      await persistConsent({ functional: true, analytics: true, marketing: false }, source)
      setPreferencesOpen(false)
    },
    [persistConsent]
  )

  const rejectOptional = useCallback(
    async (source: ConsentSource = 'banner') => {
      await persistConsent({ functional: false, analytics: false, marketing: false }, source)
      setPreferencesOpen(false)
    },
    [persistConsent]
  )

  const savePreferences = useCallback(
    async (
      prefs: { functional: boolean; analytics: boolean; marketing: boolean },
      source: ConsentSource = 'modal'
    ) => {
      await persistConsent(prefs, source)
      setPreferencesOpen(false)
    },
    [persistConsent]
  )

  const withdrawOptionalConsent = useCallback(
    async (source: ConsentSource = 'settings') => {
      await persistConsent({ functional: false, analytics: false, marketing: false }, source)
    },
    [persistConsent]
  )

  const needsConsentPrompt =
    !loading &&
    (!consent ||
      consent.needsRenewal === true ||
      consent.policyVersion !== CURRENT_CONSENT_POLICY_VERSION)

  return (
    <ConsentContext.Provider
      value={{
        consent,
        loading,
        saving,
        needsConsentPrompt,
        preferencesOpen,
        openPreferences: () => setPreferencesOpen(true),
        closePreferences: () => setPreferencesOpen(false),
        acceptAll,
        rejectOptional,
        savePreferences,
        withdrawOptionalConsent,
      }}
    >
      {children}
    </ConsentContext.Provider>
  )
}
