# Pulse Habit — Owner Information Required Before Public Launch

The following items cannot be invented in code or legal text and must be confirmed by the platform owner (and legal counsel where applicable) before removing the draft notices on `/privacy`, `/terms`, and `/cookies` and opening registration to the public.

---

## 1. Custom Domain & Resend Email Delivery (Task 1)

- [ ] **Sending domain:** What custom domain (or subdomain, e.g., `mail.yourdomain.com`) have you purchased and verified in the Resend dashboard?
- [ ] **Sender address (`EMAIL_FROM`):** What display name and verified sender address should be stored in Cloudflare secret `EMAIL_FROM` (for example, `Pulse Habit <verify@yourdomain.com>`)?
- [ ] **Verification confirmation:** Confirm Resend shows status **Verified** for your domain's DNS records in your Resend dashboard before switching `EMAIL_FROM` away from `onboarding@resend.dev`.

---

## 2. Legal Operator Identity & Contact Details (Task 3)

Required in [PrivacyPolicyPage.tsx](file:///Users/prakash/Desktop/Pulse/src/pages/legal/PrivacyPolicyPage.tsx) and [TermsPage.tsx](file:///Users/prakash/Desktop/Pulse/src/pages/legal/TermsPage.tsx):

- [ ] **Operator / Legal Entity Name:** Individual operator name or registered company/LLC name acting as Data Fiduciary / Operator.
- [ ] **Registered Business or Mailing Address:** Physical address required for privacy notices and legal notices.
- [ ] **Privacy / Grievance Contact Email:** Official monitored email address for data access/deletion inquiries and Grievance Officer contact.
- [ ] **Support / Legal Contact Email:** Official email address for user support and Terms notices (can be the same or separate alias).

---

## 3. Eligibility, Governing Law & Jurisdiction (Task 3)

Required in [TermsPage.tsx](file:///Users/prakash/Desktop/Pulse/src/pages/legal/TermsPage.tsx):

- [ ] **Minimum Eligible Age:** Confirm required age threshold based on your target jurisdictions (for example, `18+` in India under DPDP Act or `13+`/`16+` elsewhere with appropriate parental consent rules).
- [ ] **Governing Law:** Country/state law governing the Terms of Service.
- [ ] **Dispute Resolution & Venue:** Courts/arbitration forum and location.
- [ ] **Liability Cap & Statutory Review:** Legal counsel sign-off on warranty disclaimers, statutory consumer carve-outs, and liability caps.

---

## 4. Operational Data Retention Schedule (Task 3)

Technically enforced TTLs (7-day sessions, 5-minute OTPs, 5-minute OAuth reauth challenges/proofs, 14-day deletion grace window, 180-day consent cookie TTL) are already implemented in code. Confirm written policy schedules for long-lived records:

- [ ] **Inactive Account Policy:** Whether inactive user accounts are kept indefinitely until user deletion or archived/purged after X months/years of inactivity.
- [ ] **Security Audit Logs (`audit_logs`):** Maximum retention period for un-deleted account security event rows (anonymized on immediate/grace-period deletion).
- [ ] **Rate-Limit Table (`rate_limit`):** Periodic pruning policy for stale fixed-window counters.
- [ ] **Backups (D1 Time Travel & Manual SQL Exports):** Retention window (for example, 30 days for manual offline encrypted backups alongside your Cloudflare plan's D1 Time Travel window).
- [ ] **Effective Date:** Target go-live effective date to replace `"Pending Owner Confirmation"` once approved.

---

## 5. Remaining Legal & Policy Decisions (Owner + Counsel)

Before removing draft notices and claims disclaimers on `/privacy`, `/terms`, and `/cookies`:

- [ ] **Applicable Statutory Scope & Grievance SLA:** Confirm target markets/laws (such as India DPDP Act 2023, GDPR/UK GDPR, CCPA/CPRA) and publish any legally mandated Grievance Officer / privacy response turnaround SLA (e.g., X business days) plus supervisory authority complaint rights if required.
- [ ] **Children / Parental Consent Rule:** Decide whether users under the chosen minimum age are strictly prohibited or require verifiable parental consent before registration.
- [ ] **Cross-Border Data Processing Disclosure:** Confirm wording acknowledging Cloudflare global edge routing / D1 region placement and US/global sub-processor transfers (Cloudflare, Resend, Google, GitHub).
- [ ] **Terms Notice Period & Remedies:** Decide whether material changes to Terms or Privacy Policy carry an advance notice window (e.g., 14 or 30 days email notice) and finalize warranty disclaimers, indemnity, and liability caps with legal counsel.
- [ ] **Final Counsel Sign-Off:** Obtain legal approval to replace all bracketed `[OWNER INFORMATION REQUIRED]` / `[LEGAL COUNSEL REVIEW REQUIRED]` sections and set live Version `1.0`.
