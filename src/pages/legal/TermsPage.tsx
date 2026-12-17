import React from 'react'
import { Link } from 'react-router-dom'
import { LegalLayout } from '@/components/legal/LegalLayout'

export default function TermsPage() {
  return (
    <LegalLayout
      title="Terms of Service"
      subtitle="Draft terms governing access to, acceptable use of, content responsibilities for, and operation of Pulse Habit."
      version="Draft 1.1 (2026-12-04.2)"
      effectiveDate="Pending Owner Confirmation"
      revisionDate="December 4, 2026"
    >
      <div
        role="note"
        className="p-4 rounded-xl bg-[#1C160C] border border-amber-500/35 text-xs text-amber-200 leading-relaxed"
      >
        <strong>DRAFT STATUS — LEGAL COUNSEL &amp; OWNER REVIEW REQUIRED:</strong> Bracketed sections
        (operator entity, registered address, support email, minimum age threshold, liability cap, governing
        law, and dispute forum) remain incomplete pending formal supply by the platform owner and legal counsel
        before public launch.
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">1. Service Description</h2>
        <p className="text-[#BDBDBD]">
          Pulse Habit is a web-based personal habit tracking and consistency platform providing habit
          scheduling, daily check-ins, focus timer sessions, consistency analytics, milestone achievements,
          and opt-in social accountability features (friend connections, challenges, communities, and activity
          feeds) hosted on Cloudflare Workers and Cloudflare D1.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">2. Eligibility &amp; Account Registration</h2>
        <p className="text-[#BDBDBD]">
          To create an account, you must meet the minimum age required to form a binding agreement and consent
          to data processing in your region:{' '}
          <span className="text-amber-300 font-mono text-xs">
            [OWNER INFORMATION REQUIRED — Minimum Eligible Age]
          </span>
          . Manual accounts require accurate email ownership verified via Email OTP; OAuth accounts authenticate
          via Google or GitHub.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">3. User Responsibilities &amp; Account Security</h2>
        <p className="text-[#BDBDBD]">
          You are responsible for keeping your password, connected OAuth accounts, and 6-digit verification OTP
          codes confidential, as well as all actions taken under your authenticated sessions. You may review and
          revoke active sessions anytime in{' '}
          <Link to="/app/settings" className="text-[#C7F36B] hover:underline">
            Settings
          </Link>{' '}
          and should notify the operator promptly if you suspect unauthorized access.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">4. Acceptable Use &amp; Prohibited Activities</h2>
        <p className="text-[#BDBDBD]">You agree not to:</p>
        <ul className="list-disc pl-5 space-y-1.5 text-[#BDBDBD]">
          <li>Probe, bypass, or defeat authentication, Email OTP locks, OAuth step-up verification, CSRF checks, or rate limits.</li>
          <li>Attempt to access, modify, export, or delete another user&apos;s private habits, logs, sessions, or account settings.</li>
          <li>Scrape handles/profiles, automate spam friend requests, or intentionally degrade Cloudflare Worker or D1 availability.</li>
          <li>Publish unlawful, harassing, hateful, fraudulent, or infringing text inside public challenges, communities, or profile names.</li>
        </ul>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">5. User-Generated Content</h2>
        <p className="text-[#BDBDBD]">
          You retain ownership of the habit names, notes, profile text, challenge descriptions, and community entries
          you create. You grant Pulse Habit a limited, non-exclusive license to store, process, display, and share
          that content solely to operate the service according to your selected privacy controls (`private`, `friends`,
          `public`, and Ghost Mode).
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">6. Social Interactions &amp; Community Rules</h2>
        <p className="text-[#BDBDBD]">
          Social features are optional and intended for constructive accountability. You can set items private,
          enable Ghost Mode, block connections, or leave challenges and communities at any time. If you delete
          your account while shared multi-member challenges or communities you created still have active members,
          ownership is automatically reassigned to another existing participant/member rather than erasing shared
          records for others.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">7. Intellectual Property</h2>
        <p className="text-[#BDBDBD]">
          Except for your user-generated content and third-party open-source packages licensed under their own terms,
          the Pulse Habit software, interface design, branding, and visual assets remain the property of{' '}
          <span className="text-amber-300 font-mono text-xs">[OWNER INFORMATION REQUIRED — Operator / Rights Holder]</span>.
          You may not copy, resell, or reverse-engineer proprietary platform components except as permitted by law.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">8. Health &amp; Productivity Disclaimer</h2>
        <p className="text-[#BDBDBD]">
          Pulse Habit is a self-directed personal habit and focus tool, not a medical device, healthcare provider,
          or licensed professional advisor.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">9. Account Suspension &amp; Termination</h2>
        <p className="text-[#BDBDBD]">
          You may schedule deletion (14-day reversible grace period) or permanently delete your account immediately
          in Settings. The operator may suspend or terminate accounts involved in security attacks, abuse of rate
          limits, harassment, or material breaches of these Terms.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">10. Service Availability</h2>
        <p className="text-[#BDBDBD]">
          Pulse Habit runs on Cloudflare Workers and D1 and depends on third-party infrastructure providers including
          Cloudflare, Resend, Google, and GitHub. The service is provided on an &ldquo;as-available&rdquo; basis and
          may experience maintenance windows, rate limits, or upstream outages.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">11. Warranties &amp; Limitation of Liability</h2>
        <p className="text-[#BDBDBD]">
          To the fullest extent allowed by applicable law, the service is provided &ldquo;as is&rdquo; without
          implied warranties of merchantability, fitness for a particular purpose, or non-infringement, and the
          operator shall not be liable for indirect, incidental, consequential, or lost-data damages arising from
          service interruptions or user-submitted content.{' '}
          <span className="text-amber-300 font-mono text-xs">
            [LEGAL COUNSEL REVIEW REQUIRED — Statutory Exceptions &amp; Liability Cap]
          </span>
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">12. Governing Law, Disputes &amp; Contact Details</h2>
        <div className="p-4 rounded-xl bg-[#151515] border border-amber-500/30 text-xs text-[#BDBDBD] space-y-1.5">
          <p>
            Privacy practices are described separately in our{' '}
            <Link to="/privacy" className="text-[#C7F36B] hover:underline">
              Privacy Policy
            </Link>{' '}
            and{' '}
            <Link to="/cookies" className="text-[#C7F36B] hover:underline">
              Cookie Policy
            </Link>
            .
          </p>
          <div>
            <strong>Legal Operator / Entity:</strong>{' '}
            <span className="text-amber-300 font-mono">[OWNER INFORMATION REQUIRED]</span>
          </div>
          <div>
            <strong>Registered Address:</strong>{' '}
            <span className="text-amber-300 font-mono">[OWNER INFORMATION REQUIRED]</span>
          </div>
          <div>
            <strong>Support &amp; Legal Contact Email:</strong>{' '}
            <span className="text-amber-300 font-mono">[OWNER INFORMATION REQUIRED]</span>
          </div>
          <div>
            <strong>Governing Law &amp; Dispute Resolution Forum:</strong>{' '}
            <span className="text-amber-300 font-mono">[OWNER / LEGAL COUNSEL REQUIRED]</span>
          </div>
        </div>
      </section>
    </LegalLayout>
  )
}
