import React from 'react'
import { Link } from 'react-router-dom'
import { LegalLayout } from '@/components/legal/LegalLayout'
import { CookiePreferencesPanel } from '@/components/legal/CookieConsent'

export default function CookiePolicyPage() {
  return (
    <LegalLayout
      title="Cookie Policy & Preferences"
      subtitle="Exact technical inventory of cookies and browser storage used by Pulse Habit, with live preference controls."
      version="Draft 1.1 (2026-12-04.2)"
      effectiveDate="Pending Owner Confirmation"
      revisionDate="December 4, 2026"
    >
      <div
        role="note"
        className="p-4 rounded-xl bg-[#1C160C] border border-amber-500/35 text-xs text-amber-200 leading-relaxed"
      >
        <strong>DRAFT STATUS — PENDING OWNER DETAILS:</strong> The technical cookie inventory below is verified
        directly against the application source code. Operator contact details in our{' '}
        <Link to="/privacy" className="underline text-amber-100">
          Privacy Policy
        </Link>{' '}
        are awaiting owner confirmation prior to public launch.
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">1. How Pulse Habit Uses Cookies &amp; Browser Storage</h2>
        <p className="text-[#BDBDBD]">
          Pulse Habit operates as a single-origin Cloudflare Worker (`pulse-habit.in`)
          using first-party `HttpOnly` cookies for Better Auth authentication and step-up verification security.
          The application does <strong>not</strong> write to `localStorage` or `sessionStorage`, and does{' '}
          <strong>not</strong> include advertising pixels or third-party analytics SDKs. Optional categories remain
          off until you affirmatively grant consent.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-white">2. Complete Technical Inventory</h2>
        <div className="overflow-x-auto rounded-xl border border-[#262626]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#151515] text-[#A3A3A3] font-mono uppercase">
              <tr>
                <th className="p-3 border-b border-[#262626]">Name / Storage</th>
                <th className="p-3 border-b border-[#262626]">Category</th>
                <th className="p-3 border-b border-[#262626]">Purpose</th>
                <th className="p-3 border-b border-[#262626]">Lifetime (Code)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#202020] bg-[#101010] text-[#D4D4D4]">
              <tr>
                <td className="p-3 font-mono text-[#C7F36B]">
                  __Secure-better-auth.session_token
                  <div className="text-[10px] text-[#757575]">(better-auth.session_token over HTTP)</div>
                </td>
                <td className="p-3">Strictly Necessary (Auth)</td>
                <td className="p-3">Authenticates your D1-backed Better Auth session (`HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS).</td>
                <td className="p-3">7 days max / deleted on logout</td>
              </tr>
              <tr>
                <td className="p-3 font-mono text-[#C7F36B]">__Secure-better-auth.state</td>
                <td className="p-3">Strictly Necessary (OAuth CSRF)</td>
                <td className="p-3">Protects Google and GitHub OAuth sign-in callbacks against CSRF and state replay.</td>
                <td className="p-3">Transient during OAuth flow</td>
              </tr>
              <tr>
                <td className="p-3 font-mono text-[#C7F36B]">pulse_oauth_reauth</td>
                <td className="p-3">Strictly Necessary (Step-Up State)</td>
                <td className="p-3">HMAC-signed `HttpOnly` cookie binding an OAuth email-change reauthentication challenge to your active browser session.</td>
                <td className="p-3">5 minutes / cleared after callback</td>
              </tr>
              <tr>
                <td className="p-3 font-mono text-[#C7F36B]">pulse_email_reauth</td>
                <td className="p-3">Strictly Necessary (Step-Up Proof)</td>
                <td className="p-3">HMAC-signed `HttpOnly` single-use token proving recent same-provider OAuth reauthentication for an email change.</td>
                <td className="p-3">5 minutes / consumed on update</td>
              </tr>
              <tr>
                <td className="p-3 font-mono text-[#C7F36B]">pulse_delete_reauth</td>
                <td className="p-3">Strictly Necessary (Step-Up Proof)</td>
                <td className="p-3">HMAC-signed `HttpOnly` single-use token proving recent same-provider OAuth reauthentication for account deletion.</td>
                <td className="p-3">5 minutes / consumed on delete</td>
              </tr>
              <tr>
                <td className="p-3 font-mono text-[#C7F36B]">pulse_consent_subject &amp; pulse_cookie_consent</td>
                <td className="p-3">Strictly Necessary (Consent)</td>
                <td className="p-3">Persists your consent version (`2026-12-04.1`), timestamp, and chosen categories (`pulse_consent_subject` is `HttpOnly`).</td>
                <td className="p-3">180 days (or until updated)</td>
              </tr>
              <tr>
                <td className="p-3 font-mono">In-memory SPA Cache (`store.ts`)</td>
                <td className="p-3">Ephemeral Browser RAM</td>
                <td className="p-3">Holds active dashboard view state in memory only (`zero localStorage / sessionStorage`); cleared on logout or reload.</td>
                <td className="p-3">Current tab lifetime only</td>
              </tr>
              <tr>
                <td className="p-3 font-mono">Google Fonts (`fonts.googleapis.com`)</td>
                <td className="p-3">Optional Functional</td>
                <td className="p-3">External typography stylesheets. Never requested unless you enable Functional preferences.</td>
                <td className="p-3">Browser HTTP cache when allowed</td>
              </tr>
              <tr>
                <td className="p-3 font-mono">Analytics / Marketing</td>
                <td className="p-3">Optional (None Active)</td>
                <td className="p-3">No analytics or advertising tracking scripts or cookies are loaded.</td>
                <td className="p-3">None</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-white">3. Manage or Withdraw Your Cookie Consent</h2>
        <p className="text-[#BDBDBD]">
          Update or withdraw optional consent anytime below. Disabling Optional Functional stops future loading
          of optional external webfonts without interrupting login or security cookies.
        </p>
        <div className="p-5 sm:p-6 rounded-2xl bg-[#121212] border border-[#262626]">
          <CookiePreferencesPanel source="policy_page" />
        </div>
      </section>
    </LegalLayout>
  )
}
