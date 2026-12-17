import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCookieConsent } from '@/lib/consent-context'
import { Button } from '@/components/ui/Button'
import { Toggle } from '@/components/ui/Toggle'
import { Badge } from '@/components/ui/Badge'

export function CookiePreferencesPanel({
  source = 'policy_page',
}: {
  source?: 'modal' | 'settings' | 'policy_page'
}) {
  const { consent, saving, savePreferences, acceptAll, rejectOptional } = useCookieConsent()
  const [functional, setFunctional] = useState(Boolean(consent?.functional))
  const [analytics, setAnalytics] = useState(Boolean(consent?.analytics))
  const [marketing, setMarketing] = useState(Boolean(consent?.marketing))
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    setFunctional(Boolean(consent?.functional))
    setAnalytics(Boolean(consent?.analytics))
    setMarketing(Boolean(consent?.marketing))
  }, [consent])

  const handleSave = async () => {
    setFeedback('')
    await savePreferences({ functional, analytics, marketing }, source)
    setFeedback('Cookie preferences updated and recorded.')
  }

  const handleAcceptAll = async () => {
    setFeedback('')
    await acceptAll(source)
    setFeedback('Preferences saved.')
  }

  const handleRejectAll = async () => {
    setFeedback('')
    await rejectOptional(source)
    setFeedback('Optional cookies disabled and recorded.')
  }

  return (
    <div className="flex flex-col gap-4 text-left">
      <div className="p-4 rounded-xl bg-[#161616] border border-[#282828] flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-white">Strictly Necessary</span>
            <Badge variant="lime" size="sm" className="font-mono text-[10px]">
              Always Active
            </Badge>
          </div>
          <p className="text-xs text-[#858585] mt-1">
            Required for Better Auth session cookies, OAuth CSRF state protection, and saving your
            consent preferences. Cannot be disabled without breaking login and security.
          </p>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-[#161616] border border-[#282828]">
        <Toggle
          label="Optional Functional Enhancements"
          description="Allows optional external typography stylesheets (Google Fonts). Core UI uses built-in system fonts cleanly when off."
          checked={functional}
          onChange={setFunctional}
          disabled={saving}
        />
      </div>

      <div className="p-4 rounded-xl bg-[#161616] border border-[#282828]">
        <Toggle
          label="Optional Product Analytics"
          description="Reserved for aggregated reliability diagnostics. Pulse Habit currently runs zero third-party analytics trackers."
          checked={analytics}
          onChange={setAnalytics}
          disabled={saving}
        />
      </div>

      <div className="p-4 rounded-xl bg-[#161616] border border-[#282828]">
        <Toggle
          label="Marketing & Ad Tracking"
          description="Pulse Habit does not display third-party ads or use ad-targeting cookies."
          checked={marketing}
          onChange={setMarketing}
          disabled={saving}
        />
      </div>

      {consent && (
        <div className="text-[11px] font-mono text-[#757575]">
          Saved version: {consent.policyVersion} &bull; Updated{' '}
          {new Date(consent.timestamp).toLocaleString()}
        </div>
      )}

      {feedback && (
        <div role="status" className="p-2.5 rounded-lg bg-[#C7F36B]/10 border border-[#C7F36B]/30 text-xs text-[#E8FFAF]">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
        <Button type="button" variant="secondary" size="sm" loading={saving} onClick={() => void handleRejectAll()}>
          Reject Optional
        </Button>
        <Button type="button" variant="outline" size="sm" loading={saving} onClick={() => void handleSave()}>
          Save Preferences
        </Button>
        <Button type="button" variant="primary" size="sm" loading={saving} onClick={() => void handleAcceptAll()}>
          Accept All
        </Button>
      </div>
    </div>
  )
}

export function CookieConsentManager() {
  const {
    consent,
    saving,
    needsConsentPrompt,
    preferencesOpen,
    openPreferences,
    closePreferences,
    acceptAll,
    rejectOptional,
  } = useCookieConsent()

  useEffect(() => {
    if (!preferencesOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePreferences()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [preferencesOpen, closePreferences])

  return (
    <>
      {needsConsentPrompt && !preferencesOpen && (
        <aside
          aria-label="Cookie and privacy consent"
          className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:max-w-lg z-50 pulse-glass rounded-2xl bg-[#111111]/95 backdrop-blur-xl border border-[#303030] p-5 shadow-[0_16px_48px_rgba(0,0,0,0.75)]"
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-white">
                  {consent?.needsRenewal ? 'Updated Cookie Preferences' : 'Cookies & Privacy Choices'}
                </h2>
                <p className="text-xs text-[#A3A3A3] mt-1 leading-relaxed">
                  PULSE uses strictly necessary cookies for authentication and security. Optional
                  preferences (like optional webfonts) stay off unless you allow them.{' '}
                  <Link to="/cookies" className="text-[#C7F36B] hover:underline">
                    Cookie Policy
                  </Link>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => void rejectOptional('banner')}
              >
                Reject Optional
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={openPreferences}
              >
                Customize
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={saving}
                onClick={() => void acceptAll('banner')}
              >
                Accept All
              </Button>
            </div>
          </div>
        </aside>
      )}

      {preferencesOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-prefs-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={closePreferences}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#121212] border border-[#2c2c2c] p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 id="cookie-prefs-title" className="text-lg font-bold text-white">
                  Cookie &amp; Consent Preferences
                </h2>
                <p className="text-xs text-[#858585] mt-1">
                  Manage optional categories anytime. Changes take effect immediately.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close cookie preferences"
                onClick={closePreferences}
                className="p-1.5 rounded-lg text-[#858585] hover:text-white hover:bg-[#1f1f1f] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <CookiePreferencesPanel source="modal" />

            <div className="mt-4 pt-3 border-t border-[#222222] flex items-center justify-between text-[11px] text-[#757575]">
              <Link to="/privacy" onClick={closePreferences} className="hover:text-white underline">
                Privacy Policy
              </Link>
              <Link to="/cookies" onClick={closePreferences} className="hover:text-white underline">
                Full Cookie Policy
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
