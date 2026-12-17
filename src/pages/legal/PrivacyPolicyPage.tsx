import React from 'react'
import { Link } from 'react-router-dom'
import { LegalLayout } from '@/components/legal/LegalLayout'

export default function PrivacyPolicyPage() {
  return (
    <LegalLayout
      title="Privacy Policy"
      subtitle="Transparent summary of how Pulse Habit processes, stores, protects, exports, and deletes data across Cloudflare Workers, Cloudflare D1, Better Auth, and Resend."
      version="Draft 1.1 (2026-12-04.2)"
      effectiveDate="Pending Owner Confirmation"
      revisionDate="December 4, 2026"
    >
      <div
        role="note"
        className="p-4 rounded-xl bg-[#1C160C] border border-amber-500/35 text-xs text-amber-200 leading-relaxed space-y-1.5"
      >
        <div>
          <strong>DRAFT STATUS — AWAITING OWNER INFORMATION &amp; LEGAL REVIEW:</strong> The technical
          descriptions below reflect the deployed Pulse Habit codebase. Marked fields (legal operator
          identity, physical address, privacy/support email, jurisdiction, and policy-level retention
          schedules) are incomplete placeholders awaiting owner supply before public launch.
        </div>
        <div>
          No regulatory certification or statutory compliance is claimed unless independently verified
          against finalized operator details and applicable law.
        </div>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">1. Information We Collect</h2>
        <p className="text-[#BDBDBD]">
          Depending on how you register and configure your account, Pulse Habit processes the following
          categories of data stored in Cloudflare D1 (`pulse-db`):
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-[#BDBDBD]">
          <li>
            <strong>Account &amp; Profile Information:</strong> Display name, unique lowercase username
            handle, email address, email verification flag, optional profile avatar (built-in preset ID,
            OAuth photo URL, or `https://` image URL you choose), and account creation/update timestamps.
          </li>
          <li>
            <strong>Authentication &amp; Provider Records:</strong> Salted Better Auth scrypt password
            hashes (only if you register with email/password), linked Google or GitHub OAuth account
            identifiers and provider tokens in `account`, salted HMAC-SHA256 6-digit OTP verification
            digests in `email_otps` (never plaintext codes), and transient OAuth sign-in or step-up
            reauthentication challenge records in `verification`.
          </li>
          <li>
            <strong>Habits, Completions &amp; Focus Sessions:</strong> Habit names, descriptions,
            categories, schedules, target values, rest days, tags, per-habit privacy settings, numeric/boolean
            completion logs (including optional notes and mood selections), deep-work focus session records,
            and server-computed milestone achievements (`user_achievements`). Isolated optional demo datasets
            loaded from the dashboard are marked (`is_demo = true`).
          </li>
          <li>
            <strong>Social Features &amp; Communities:</strong> Friend requests and statuses (`pending`,
            `accepted`, `blocked`), challenges you create or join, challenge streak/day progress counters,
            open or invite-only community memberships, and accountability feed events (`activity_feed`).
          </li>
          <li>
            <strong>User Preferences &amp; Onboarding State:</strong> Confirmed IANA timezone, daily
            habit goal, selected habit interests, onboarding step completion state, reminder toggle and
            reminder time, browser notification preference, Ghost Mode setting, profile visibility
            (`private`, `friends`, `public`), and activity feed visibility.
          </li>
          <li>
            <strong>Cookie Consent Records:</strong> Consent policy version, category flags (`necessary`,
            `functional`, `analytics`, `marketing`), consent source (`banner`, `modal`, `settings`,
            `policy_page`), pseudonymous subject key (`pulse_consent_subject` or `user:&lt;id&gt;`), and
            timestamps (`cookie_consents`).
          </li>
          <li>
            <strong>Security Audit Events, Sessions &amp; Rate-Limit Counters:</strong> Active Better Auth
            session records (`expires_at`, IP address, User-Agent), `rate_limit` anti-abuse counters, and
            security audit records (`audit_logs` storing event types such as login, logout, OTP lockout,
            CSRF blocks, password/email changes, session revocations, data export, and account deletion
            events alongside truncated masked CIDR IP addresses — `/24` IPv4 or `/48` IPv6 — and shortened
            User-Agent strings).
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">2. How &amp; Why We Process This Information</h2>
        <ul className="list-disc pl-5 space-y-1.5 text-[#BDBDBD]">
          <li>To authenticate your account via Email OTP or Google/GitHub OAuth and keep active sessions secure.</li>
          <li>To require step-up verification (current password, or fresh same-provider OAuth authentication for OAuth-only accounts) plus new-email OTP confirmation before updating an account email address, and equivalent password or fresh same-provider OAuth authentication before account deletion.</li>
          <li>To compute daily schedules, streaks, analytics, focus timers, and achievements in your confirmed timezone.</li>
          <li>To operate opt-in social accountability features strictly within the visibility and block boundaries you set.</li>
          <li>To enforce D1 rate limiting, CSRF origin validation, OAuth state/PKCE checks, and security auditing.</li>
          <li>To persist and honor cookie consent selections and withdrawals without third-party ad networks.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">3. Infrastructure &amp; Third-Party Processors</h2>
        <ul className="list-disc pl-5 space-y-1.5 text-[#BDBDBD]">
          <li>
            <strong>Cloudflare, Inc. (Cloudflare Workers, Assets &amp; Cloudflare D1):</strong> Serves the
            application runtime, edge transport security, Workers Observability structured diagnostic logs
            (configured to exclude passwords, OTP codes, session tokens, and API keys), and manages
            serverless SQLite persistence (`pulse-db`).
          </li>
          <li>
            <strong>Resend (Transactional Email API):</strong> Receives your recipient email address,
            display name, and OTP verification message payload via authenticated HTTPS API calls using the
            configured `EMAIL_FROM` sender secret so transactional registration and email-change OTP codes
            can be queued for delivery.
          </li>
          <li>
            <strong>Google LLC &amp; GitHub, Inc. (OAuth 2.0, Optional):</strong> Processed only when you
            initiate sign-in or step-up reauthentication with Google or GitHub.
          </li>
          <li>
            <strong>Google Fonts (Optional Consent-Gated):</strong> Requested only if you explicitly enable
            optional Functional cookies; disabled by default.
          </li>
        </ul>
        <p className="text-xs text-[#9C9C9C]">
          Pulse Habit does not sell personal data, run advertising pixels, or load third-party analytics SDKs.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">4. Social Visibility &amp; Ghost Mode Controls</h2>
        <p className="text-[#BDBDBD]">
          You control visibility per habit (`private`, `friends`, `public`), account-level `profileVisibility`,
          `activityVisibility`, and <strong>Ghost Mode</strong>. Enabling Ghost Mode or setting activity visibility
          to `private` suppresses publishing new milestones to friends&apos; feeds and masks your identity as
          &ldquo;Private Member&rdquo; on challenge leaderboards; setting profile visibility to `private` also
          prevents handle discovery through new friend requests (`POST /api/friends`).
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">5. Technically Enforced Lifetimes &amp; Retention</h2>
        <p className="text-[#BDBDBD]">
          Certain ephemeral security tokens have fixed expiration windows enforced automatically in application code:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-[#BDBDBD]">
          <li><strong>Authentication sessions:</strong> 7-day maximum expiry (refreshed at 24-hour activity intervals), or deleted immediately upon logout or revocation.</li>
          <li><strong>Email OTP records:</strong> 5-minute code validity; unconsumed expired rows are purged 15 minutes after expiry, and consumed OTP rows are purged after 24 hours.</li>
          <li><strong>OAuth step-up reauth challenges &amp; proofs:</strong> 5-minute single-use expiry.</li>
          <li><strong>Cookie consent browser cookies:</strong> 180-day `Max-Age` unless updated or cleared earlier.</li>
          <li><strong>Scheduled account deletion grace window:</strong> 14 days reversible hold before permanent purge (all sessions revoked and private visibility applied immediately).</li>
        </ul>
        <div className="p-3.5 rounded-xl bg-[#151515] border border-[#2a2a2a] text-xs text-amber-200 space-y-1">
          <div>
            <strong>[OWNER CONFIRMATION REQUIRED — Policy Retention Schedules]</strong> Formal retention
            windows for inactive accounts, security `audit_logs` records, `rate_limit` entries, and
            Cloudflare D1 backups / manual SQL exports must be finalized by the platform owner before publication:
          </div>
          <div className="font-mono text-[11px] text-[#B8B8B8]">
            - Inactive Account Retention: [OWNER TO SPECIFY] &bull; Audit Log Retention: [OWNER TO SPECIFY] &bull; Backup Retention: [OWNER TO SPECIFY]
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">6. Data Export, Correction &amp; Account Deletion</h2>
        <p className="text-[#BDBDBD]">
          Authenticated users can manage profile details, change verified email addresses, update passwords,
          inspect active sessions, revoke sessions, review recent security events, download a scoped JSON data
          export (using a 60-second signed export token, excluding secrets, passwords, OTP hashes, and unrelated
          users), and initiate account deletion directly in{' '}
          <Link to="/app/settings" className="text-[#C7F36B] hover:underline">
            Account &amp; Privacy Settings
          </Link>
          . Cookie preferences can be modified or withdrawn anytime in Settings or the{' '}
          <Link to="/cookies" className="text-[#C7F36B] hover:underline">
            Cookie Policy
          </Link>
          .
        </p>
        <p className="text-[#BDBDBD]">
          You can review and adjust your privacy settings or schedule/permanently delete your account in{' '}
          <Link to="/app/settings" className="text-[#C7F36B] hover:underline">
            Settings
          </Link>
          . Deletion requires current password verification (or fresh same-provider OAuth reauthentication for
          OAuth-only accounts) plus explicit confirmation. Upon immediate purge (or after the 14-day grace period), personal account, session, OTP, consent,
          habit, focus, friendship, and non-shared activity rows are permanently deleted; prior `audit_logs` rows
          are anonymized (`user_id`, `ip_masked`, and `user_agent` cleared); and shared multi-member challenges
          and communities automatically reassign creator ownership to an existing participant/member. Any email-keyed
          transient verification rows (`verification` and OTP `rate_limit` keys) are deleted alongside the account.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">7. Security Practices</h2>
        <p className="text-[#BDBDBD]">
          Pulse Habit applies HTTPS with HSTS, `Content-Security-Policy`, `X-Frame-Options: DENY`, `HttpOnly` /
          `SameSite=Lax` / `Secure` session and step-up cookies, CSRF origin/Referer/Content-Type guards, parameterized
          D1 queries, D1 atomic fixed-window rate limits, scrypt password hashing, salted HMAC-SHA256 OTP digests, and
          single-use OAuth PKCE/state verification. No network system can guarantee absolute security.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">8. Privacy Contact &amp; User Rights Procedure</h2>
        <div className="p-4 rounded-xl bg-[#151515] border border-amber-500/30 text-xs text-[#BDBDBD] space-y-1.5">
          <div>
            <strong>Data Controller / Operator Name:</strong>{' '}
            <span className="text-amber-300 font-mono">[OWNER INFORMATION REQUIRED]</span>
          </div>
          <div>
            <strong>Privacy &amp; Support Contact Email:</strong>{' '}
            <span className="text-amber-300 font-mono">[OWNER INFORMATION REQUIRED]</span>
          </div>
          <div>
            <strong>Registered Address &amp; Jurisdiction:</strong>{' '}
            <span className="text-amber-300 font-mono">[OWNER INFORMATION REQUIRED]</span>
          </div>
          <p className="pt-1 text-[#9C9C9C]">
            Where you cannot complete an access, correction, export, or deletion request directly in Settings,
            you may submit a verified request to the privacy contact listed above once published by the operator.
          </p>
        </div>
      </section>
    </LegalLayout>
  )
}
