import React from 'react'
import { Link } from 'react-router-dom'
import { LegalLayout } from '@/components/legal/LegalLayout'

export default function PrivacyPolicyPage() {
  return (
    <LegalLayout
      title="Privacy Policy"
      subtitle="Transparent explanation of how Pulse Habit processes, stores, protects, exports, and deletes data across Cloudflare Workers, Cloudflare D1, Better Auth, and Resend."
      version="1.2 (2026-12-18)"
      effectiveDate="December 18, 2026"
      revisionDate="December 18, 2026"
    >
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">1. Information We Collect</h2>
        <p className="text-[#BDBDBD]">
          Depending on how you register and configure your account, Pulse Habit processes the following
          categories of data stored in Cloudflare D1 (<code className="text-[#D4D4D4]">pulse-db</code>):
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-[#BDBDBD]">
          <li>
            <strong>Account &amp; Profile Information:</strong> Display name, unique lowercase username
            handle, email address, email verification flag, optional profile avatar (built-in preset ID,
            OAuth photo URL, or <code className="text-[#D4D4D4]">https://</code> image URL you choose), and
            account creation/update timestamps.
          </li>
          <li>
            <strong>Authentication &amp; Provider Records:</strong> Salted Better Auth scrypt password
            hashes (only if you register with email/password), linked Google or GitHub OAuth account
            identifiers and provider tokens in <code className="text-[#D4D4D4]">account</code>, salted
            HMAC-SHA256 6-digit OTP verification digests in <code className="text-[#D4D4D4]">email_otps</code>{' '}
            (never plaintext codes), and transient OAuth sign-in or step-up reauthentication challenge records in{' '}
            <code className="text-[#D4D4D4]">verification</code>.
          </li>
          <li>
            <strong>Habits, Completions &amp; Focus Sessions:</strong> Habit names, descriptions,
            categories, schedules, target values, rest days, tags, per-habit privacy settings, numeric/boolean
            completion logs (including optional notes and mood selections), deep-work focus session records,
            and server-computed milestone achievements (<code className="text-[#D4D4D4]">user_achievements</code>).
            Optional sample workspace items created during local evaluation are tagged{' '}
            <code className="text-[#D4D4D4]">is_demo</code>.
          </li>
          <li>
            <strong>Social Features &amp; Communities:</strong> Friend requests and statuses (pending,
            accepted, blocked), challenges you create or join, challenge streak/day progress counters,
            open or invite-only community memberships, and accountability feed events (
            <code className="text-[#D4D4D4]">activity_feed</code>).
          </li>
          <li>
            <strong>User Preferences &amp; Onboarding State:</strong> Confirmed IANA timezone, daily
            habit goal, selected habit interests, onboarding step completion state, reminder toggle and
            reminder time, browser notification preference, Ghost Mode setting, profile visibility
            (private, friends, or public), and activity feed visibility.
          </li>
          <li>
            <strong>Cookie Consent Records:</strong> Consent policy version, category flags (necessary,
            functional, analytics, marketing), consent source (banner, modal, settings, or policy page),
            pseudonymous subject key (<code className="text-[#D4D4D4]">pulse_consent_subject</code> or
            user identifier), and timestamps (<code className="text-[#D4D4D4]">cookie_consents</code>).
          </li>
          <li>
            <strong>Security Audit Events, Sessions &amp; Rate-Limit Counters:</strong> Active Better Auth
            session records (expiration timestamp, IP address, User-Agent),{' '}
            <code className="text-[#D4D4D4]">rate_limit</code> anti-abuse counters, and security audit
            records (<code className="text-[#D4D4D4]">audit_logs</code> storing event types such as login,
            logout, OTP lockout, CSRF blocks, password/email changes, session revocations, data export, and
            account deletion events alongside truncated masked CIDR IP addresses — <code className="text-[#D4D4D4]">/24</code>{' '}
            IPv4 or <code className="text-[#D4D4D4]">/48</code> IPv6 — and shortened User-Agent strings).
          </li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">2. How &amp; Why We Process This Information</h2>
        <ul className="list-disc pl-5 space-y-1.5 text-[#BDBDBD]">
          <li>To authenticate your account via Email OTP or Google/GitHub OAuth and keep active sessions secure.</li>
          <li>
            To require step-up verification (current password, or fresh same-provider OAuth authentication for
            OAuth-only accounts) plus new-email OTP confirmation before updating an account email address, and
            equivalent password or fresh same-provider OAuth authentication before account deletion.
          </li>
          <li>To compute daily schedules, streaks, analytics, focus timers, and achievements in your confirmed timezone.</li>
          <li>To operate opt-in social accountability features strictly within the visibility and block boundaries you set.</li>
          <li>To enforce D1 rate limiting, CSRF origin validation, OAuth state/PKCE checks, and security auditing.</li>
          <li>To persist and honor cookie consent selections and withdrawals without third-party ad networks.</li>
          <li>To respond to user support, account data, security, and legal inquiries sent to our official contact address.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">3. Infrastructure &amp; Third-Party Processors</h2>
        <ul className="list-disc pl-5 space-y-1.5 text-[#BDBDBD]">
          <li>
            <strong>Cloudflare, Inc. (Cloudflare Workers, Assets &amp; Cloudflare D1):</strong> Serves the
            application runtime, edge transport security, Workers Observability structured diagnostic logs
            (configured to exclude passwords, OTP codes, session tokens, and API keys), and manages
            serverless SQLite persistence (<code className="text-[#D4D4D4]">pulse-db</code>).
          </li>
          <li>
            <strong>Resend (Transactional Email API):</strong> Receives your recipient email address,
            display name, and OTP verification message payload via authenticated HTTPS API calls using the
            configured <code className="text-[#D4D4D4]">EMAIL_FROM</code> sender secret so transactional
            registration and email-change OTP codes can be queued for delivery.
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
          Pulse Habit does not sell personal data, run advertising pixels, or load third-party ad networks.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">4. Social Visibility &amp; Ghost Mode Controls</h2>
        <p className="text-[#BDBDBD]">
          You control visibility per habit (private, friends, or public), account-level profile visibility,
          activity visibility, and <strong>Ghost Mode</strong>. Enabling Ghost Mode or setting activity visibility
          to private suppresses publishing new milestones to friends&apos; feeds and masks your identity as
          &ldquo;Private Member&rdquo; on challenge leaderboards; setting profile visibility to private also
          prevents handle discovery through new friend requests.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">5. Retention &amp; Automated Lifetimes</h2>
        <p className="text-[#BDBDBD]">
          Active account profile records, habits, completions, and focus sessions remain stored while your account
          is active, until you delete individual items or delete your account. Ephemeral security tokens use
          fixed expiration windows enforced in application code:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-[#BDBDBD]">
          <li>
            <strong>Authentication sessions:</strong> 7-day maximum expiry (refreshed at 24-hour activity intervals),
            or deleted immediately upon logout or session revocation.
          </li>
          <li>
            <strong>Email OTP records:</strong> 5-minute code validity; unconsumed expired rows are purged 15 minutes
            after expiry, and consumed OTP rows are purged after 24 hours.
          </li>
          <li>
            <strong>OAuth step-up reauth challenges &amp; proofs:</strong> 5-minute single-use expiry.
          </li>
          <li>
            <strong>Cookie consent browser cookies:</strong> 180-day <code className="text-[#D4D4D4]">Max-Age</code>{' '}
            unless updated or cleared earlier.
          </li>
          <li>
            <strong>Scheduled account deletion grace window:</strong> 14-day reversible hold before permanent
            account purge (all active sessions revoked and private visibility applied immediately), unless you
            choose immediate permanent deletion.
          </li>
          <li>
            <strong>Security audit logs &amp; platform telemetry:</strong> Security audit records are retained
            for account security review and anonymized upon account purge; Cloudflare Workers logs and D1 backups
            follow Cloudflare&apos;s underlying platform lifecycle.
          </li>
        </ul>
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
          Account deletion requires current password verification (or fresh same-provider OAuth reauthentication for
          OAuth-only accounts) plus explicit confirmation. Upon immediate purge (or after the 14-day grace period),
          personal account, session, OTP, consent, habit, focus, friendship, and non-shared activity rows are
          permanently deleted; prior <code className="text-[#D4D4D4]">audit_logs</code> rows are anonymized
          (user identifier, masked IP, and User-Agent cleared); and shared multi-member challenges and communities
          automatically reassign creator ownership to an existing participant or member. Email-keyed transient
          verification and OTP rate-limit rows are also deleted with the account.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">7. Security Practices &amp; Vulnerability Reporting</h2>
        <p className="text-[#BDBDBD]">
          Pulse Habit applies HTTPS with HSTS, strict <code className="text-[#D4D4D4]">Content-Security-Policy</code>,{' '}
          <code className="text-[#D4D4D4]">X-Frame-Options: DENY</code>, <code className="text-[#D4D4D4]">HttpOnly</code>{' '}
          / <code className="text-[#D4D4D4]">SameSite=Lax</code> / <code className="text-[#D4D4D4]">Secure</code>{' '}
          session and step-up cookies, CSRF origin/Referer/Content-Type guards, parameterized D1 queries, D1 atomic
          rate limits, scrypt password hashing, salted HMAC-SHA256 OTP digests, and single-use OAuth PKCE/state
          verification. No online system can guarantee absolute security. If you discover a security vulnerability,
          please report it responsibly to{' '}
          <a href="mailto:contact@pulse-habit.in" className="text-[#C7F36B] hover:underline font-medium">
            contact@pulse-habit.in
          </a>
          .
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">8. Contact, Operator &amp; User Rights Requests</h2>
        <div className="p-4 sm:p-5 rounded-xl bg-[#151515] border border-[#2a2a2a] text-xs sm:text-sm text-[#BDBDBD] space-y-2.5">
          <p className="text-[#E5E5E5]">
            For questions about privacy, account data, cookies, terms, security reports, or other matters relating to
            Pulse Habit, contact us at{' '}
            <a href="mailto:contact@pulse-habit.in" className="text-[#C7F36B] hover:underline font-medium break-all">
              contact@pulse-habit.in
            </a>
            .
          </p>
          <div className="text-xs space-y-1 text-[#A3A3A3]">
            <div>
              <strong className="text-[#D4D4D4]">Service:</strong> Pulse Habit (
              <span className="font-mono">https://pulse-habit.in</span>)
            </div>
            <div>
              <strong className="text-[#D4D4D4]">Contact:</strong>{' '}
              <a href="mailto:contact@pulse-habit.in" className="text-[#C7F36B] hover:underline font-mono break-all">
                contact@pulse-habit.in
              </a>
            </div>
            <div>
              <strong className="text-[#D4D4D4]">Operator Disclosure:</strong> Pulse Habit is operated as an
              independent web application and does not claim status as a registered corporate entity. Personal
              operator details are omitted from public pages to protect individual privacy; all privacy, account,
              security, and legal communications are handled through the official contact address above.
            </div>
          </div>
          <p className="text-xs text-[#9C9C9C]">
            Where you cannot complete an access, correction, export, or deletion request directly in{' '}
            <Link to="/app/settings" className="text-[#C7F36B] hover:underline">
              Settings
            </Link>
            , email{' '}
            <a href="mailto:contact@pulse-habit.in" className="text-[#C7F36B] hover:underline">
              contact@pulse-habit.in
            </a>{' '}
            from your registered account address so we can verify your request safely.
          </p>
        </div>
      </section>
    </LegalLayout>
  )
}
