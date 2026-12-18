import React from 'react'
import { Link } from 'react-router-dom'
import { LegalLayout } from '@/components/legal/LegalLayout'

export default function TermsPage() {
  return (
    <LegalLayout
      title="Terms of Service"
      subtitle="Terms governing access to, acceptable use of, content responsibilities for, and operation of Pulse Habit."
      version="1.2 (2026-12-18)"
      effectiveDate="December 18, 2026"
      revisionDate="December 18, 2026"
    >
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">1. Service Description</h2>
        <p className="text-[#BDBDBD]">
          Pulse Habit (<span className="font-mono text-[#D4D4D4]">https://pulse-habit.in</span>) is a web-based
          personal habit tracking and consistency platform providing habit scheduling, daily check-ins, focus
          timer sessions, consistency analytics, milestone achievements, and opt-in social accountability features
          (friend connections, challenges, communities, and activity feeds) hosted on Cloudflare Workers and
          Cloudflare D1.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">2. Eligibility &amp; Account Registration</h2>
        <p className="text-[#BDBDBD]">
          To create an account, you must be legally permitted to use online services and form a binding agreement
          under the laws of your jurisdiction, and satisfy any applicable minimum digital consent age where you
          reside. Manual accounts require email ownership verified via Email OTP; OAuth accounts authenticate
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
          and should notify us promptly at{' '}
          <a href="mailto:contact@pulse-habit.in" className="text-[#C7F36B] hover:underline">
            contact@pulse-habit.in
          </a>{' '}
          if you suspect unauthorized access or discover a security issue.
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
          that content solely to operate the service according to your selected privacy controls (private, friends,
          public, and Ghost Mode).
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">6. Social Interactions &amp; Community Rules</h2>
        <p className="text-[#BDBDBD]">
          Social features are optional and intended for constructive accountability. You can set items private,
          enable Ghost Mode, block connections, or leave challenges and communities at any time. If you delete
          your account while shared multi-member challenges or communities you created still have active members,
          ownership is automatically reassigned to another existing participant or member rather than erasing shared
          records for others.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">7. Intellectual Property</h2>
        <p className="text-[#BDBDBD]">
          Except for your user-generated content and third-party open-source packages licensed under their own terms,
          the Pulse Habit software, interface design, branding, and visual assets remain the property of Pulse Habit
          and its independent service operator. You may not copy, resell, or redistribute proprietary platform
          components except as permitted by law or explicit written permission via{' '}
          <a href="mailto:contact@pulse-habit.in" className="text-[#C7F36B] hover:underline">
            contact@pulse-habit.in
          </a>
          .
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
          in Settings. Pulse Habit may suspend or terminate accounts involved in security attacks, abuse of rate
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
          implied warranties of merchantability, fitness for a particular purpose, or non-infringement, and Pulse Habit
          and its operator shall not be liable for indirect, incidental, consequential, or lost-data damages arising from
          service interruptions or user-submitted content. Where mandatory local consumer or statutory laws do not allow
          certain warranty exclusions or liability limitations, those statutory protections remain unaffected.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold text-white">12. Legal Notices, Disputes &amp; Contact Details</h2>
        <div className="p-4 sm:p-5 rounded-xl bg-[#151515] border border-[#2a2a2a] text-xs sm:text-sm text-[#BDBDBD] space-y-2.5">
          <p className="text-[#E5E5E5]">
            For questions about privacy, account data, cookies, terms, or other matters relating to Pulse Habit,
            contact us at{' '}
            <a href="mailto:contact@pulse-habit.in" className="text-[#C7F36B] hover:underline font-medium break-all">
              contact@pulse-habit.in
            </a>
            .
          </p>
          <p className="text-xs text-[#A3A3A3]">
            Privacy and cookie practices are described separately in our{' '}
            <Link to="/privacy" className="text-[#C7F36B] hover:underline">
              Privacy Policy
            </Link>{' '}
            and{' '}
            <Link to="/cookies" className="text-[#C7F36B] hover:underline">
              Cookie Policy
            </Link>
            .
          </p>
          <div className="text-xs space-y-1 text-[#A3A3A3]">
            <div>
              <strong className="text-[#D4D4D4]">Service:</strong> Pulse Habit (
              <span className="font-mono">https://pulse-habit.in</span>)
            </div>
            <div>
              <strong className="text-[#D4D4D4]">Support, Account, Security &amp; Legal Contact:</strong>{' '}
              <a href="mailto:contact@pulse-habit.in" className="text-[#C7F36B] hover:underline font-mono break-all">
                contact@pulse-habit.in
              </a>
            </div>
            <div>
              <strong className="text-[#D4D4D4]">Operator Status:</strong> Independent web service operated without
              claiming registered corporate status; private personal details are withheld for individual privacy.
            </div>
            <div>
              <strong className="text-[#D4D4D4]">Disputes &amp; Applicable Consumer Rights:</strong> Nothing in these
              Terms limits non-waivable statutory rights under applicable local law. Please contact{' '}
              <a href="mailto:contact@pulse-habit.in" className="text-[#C7F36B] hover:underline">
                contact@pulse-habit.in
              </a>{' '}
              first so we can attempt to resolve any concern informally and promptly.
            </div>
          </div>
        </div>
      </section>
    </LegalLayout>
  )
}
