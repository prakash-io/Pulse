# Pulse Production Deployment Guide (Cloudflare Workers + D1 + Better Auth)

This project runs as a **single Cloudflare Worker** serving both the compiled React/Vite SPA (`./dist` via Workers Static Assets) and the backend API (`/api/*` via Hono + Better Auth + Drizzle ORM) backed by **Cloudflare D1** (serverless SQLite).

Because the frontend and backend share the exact same origin, authentication uses **same-origin `HttpOnly`, `SameSite=Lax` cookies** with zero third-party cookie or CORS fragility.

---

## 1. Architecture & Database Schema Overview

### Better Auth Managed Tables (`worker/db/schema.ts`)
- **`user`**: Stores canonical user identity (`id`, `name`, `email`, `emailVerified`, `image`, `createdAt`, `updatedAt`), Pulse handle fields (`username`, `displayUsername` via Better Auth's `username` plugin), and user workspace preferences (`timezone`, `onboarded`, `ghostMode`, `dailyReminders` via `user.additionalFields`).
- **`session`**: Server-side persistent sessions (`token`, `expiresAt`, `userId -> user.id CASCADE`, `ipAddress`, `userAgent`). Cookie caching is intentionally disabled so logout immediately revokes sessions in D1.
- **`account`**: Email/password hashes and linked OAuth provider tokens (`providerId`, `accountId`, `userId -> user.id CASCADE`). Trusted automatic account linking is enabled for `google` and `github`.
- **`verification`**: OAuth state/PKCE and verification records (`identifier`, `value`, `expiresAt`).
- **`rate_limit`**: D1-backed auth rate-limiting counters (`key`, `count`, `lastRequest`) shared across stateless Worker isolates.

### Pulse Application Domain Tables
- **`habits`**: User-owned habit protocols (`type`: `boolean | count | duration | quantity | reduction`, `targetValue`, `unit`, `frequency`, `selectedDays`, `restDays`, `privacy`, `tags`, `archived`, `sortOrder`, `userId -> user.id CASCADE`).
- **`habit_completions`**: Individual completion logs (`habitId -> habits.id CASCADE`, `userId -> user.id CASCADE`, `date`, `value`, `notes`, `mood`, `completedAt`), indexed on `(user_id, date)` and `(habit_id, date)` for fast dashboard, trendline, and 365-day heatmap queries.
- **`focus_sessions`**: Deep-work timer records (`userId -> user.id CASCADE`, optional `habitId -> habits.id SET NULL`, `duration`, `elapsed`, `status`, `startedAt`, `completedAt`).
- **`friendships`**: Directional peer relationships (`requesterId`, `addresseeId`, `status`: `pending | accepted | blocked`, unique on `(requester_id, addressee_id)`).
- **`challenges` & `challenge_participants`**: Cohort endurance sprints and normalized per-user progress (`progress`, `daysCompleted`, `currentStreak`, `lastLoggedDate`, unique on `(challenge_id, user_id)`).
- **`communities` & `community_members`**: Open/invite-only guilds with membership composite primary key `(community_id, user_id)`. Member counts are computed dynamically.
- **`activity_feed`**: Server-emitted activity events joined with live user metadata and filtered by friendship status and `ghost_mode`.
- **`user_achievements`**: Unlocked achievement IDs per user (`unique(user_id, achievement_id)`), evaluated server-side against D1 data.

---

## 2. Prerequisites

1. A free **Cloudflare account** (`dash.cloudflare.com`).
2. **Google Cloud Console** OAuth 2.0 Client credentials (Web application).
3. **GitHub Developer Settings** OAuth App credentials.
4. Node.js 20+ and npm dependencies installed (`npm install`).

---

## 3. Initial Cloudflare Setup

### Step 1: Authenticate Wrangler
```bash
npx wrangler login
```

### Step 2: Create the D1 Database
```bash
npx wrangler d1 create pulse-db
```
Copy the printed `database_id` (UUID) and replace `REPLACE_WITH_YOUR_D1_DATABASE_ID` in `wrangler.jsonc`.

### Step 3: Apply Database Migrations to Remote D1
```bash
npm run db:migrate:remote
```

---

## 4. Configure OAuth Providers

Replace `<YOUR_ORIGIN>` with your deployed URL (e.g., `https://pulse-habit-tracker.<your-subdomain>.workers.dev` or your custom domain) and use `http://localhost:5173` for local dev.

### Google OAuth
1. Go to **Google Cloud Console → APIs & Services → Credentials → Create Credentials → OAuth client ID**.
2. Application type: **Web application**.
3. **Authorized JavaScript origins**:
   - `http://localhost:5173` (local dev)
   - `<YOUR_ORIGIN>` (production)
4. **Authorized redirect URIs**:
   - `http://localhost:5173/api/auth/callback/google`
   - `<YOUR_ORIGIN>/api/auth/callback/google`

### GitHub OAuth
1. Go to **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App**.
2. **Homepage URL**: `<YOUR_ORIGIN>` (or `http://localhost:5173` for local dev app).
3. **Authorization callback URL**:
   - `http://localhost:5173/api/auth/callback/github` (dev)
   - `<YOUR_ORIGIN>/api/auth/callback/github` (prod — create a separate GitHub OAuth App for production since GitHub allows one callback URL per OAuth App).

---

## 5. Production Secrets & Environment Variables

Set secrets securely in Cloudflare Workers (never commit secrets to git):

```bash
# Generate a strong 32+ byte secret: openssl rand -base64 32
npx wrangler secret put BETTER_AUTH_SECRET

# Your canonical production origin (no trailing slash), e.g. https://pulse.example.com
npx wrangler secret put BETTER_AUTH_URL

# Google OAuth credentials
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET

# GitHub OAuth credentials
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
# Transactional Email via Resend (see Section 5A before switching away from sandbox)
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put EMAIL_FROM
```

### 5A. Resend Custom Sending Subdomain Configuration & Verification Checklist

To protect root-domain deliverability while enabling public OTP delivery beyond Resend's sandbox (`onboarding@resend.dev`), verify a dedicated sending subdomain in Resend (for example, `mail.yourdomain.com`, sending from `verify@mail.yourdomain.com` or `noreply@mail.yourdomain.com`). Do not change production secrets until DNS verification passes.

**Step 1 — Add & Verify Sending Subdomain in Resend (Owner Action):**
1. Purchase or select your production domain and choose a sending subdomain (e.g., `mail.<yourdomain>`).
2. In **Resend → Domains → Add Domain**, enter your chosen sending domain/subdomain.
3. Publish the exact SPF/DKIM/DMARC DNS records generated by the Resend dashboard inside your DNS provider (never copy placeholder/unverified DNS values).
4. Wait until Resend displays status **Verified** for all required DNS records.

**Step 2 — Update Cloudflare Worker `EMAIL_FROM` Secret Only After Verification:**
```bash
# Keep RESEND_API_KEY private; never commit secrets or overwrite without confirmation.
npx wrangler secret put EMAIL_FROM
# Enter the verified sender header when prompted, e.g.:
# Pulse Habit <verify@mail.yourdomain.com>
```

**Step 3 — Production Email Verification Checklist:**
- [ ] `GET /api/health` returns `ok: true` and `emailConfigured: true`.
- [ ] Resend dashboard shows the custom sending subdomain as **Verified**.
- [ ] Trigger `/api/auth/otp/register` to a real external test mailbox (non-`@resend.dev`) and confirm HTTP `201` with `deliveryStatus: "queued"`.
- [ ] Confirm OTP email arrives in inbox (and verify authentication headers / SPF & DKIM pass), then complete `/api/auth/otp/verify`.
- [ ] Test verified email change OTP on `/app/settings` with the custom sender and confirm receipt + completion.
- [ ] Inspect `npx wrangler tail --format json` for `monitoring: "email_provider_accepted"` (`senderDomain`, `messageId`, `deliveryStatus: "queued"`) with zero OTPs, full emails, or `RESEND_API_KEY` logged.
- [ ] Confirm Resend **Emails** dashboard shows `Delivered` with zero bounce/suppression errors.

### 5B. Real-Provider OAuth Testing Checklist (Google & GitHub)

Before declaring production live, run this manual browser verification checklist against `https://pulse-habit.in` (fallback Worker URL: `https://pulse-habit-tracker.pk45.workers.dev`) using isolated test accounts (leaving real users untouched):

**1. Provider Configuration Pre-Check:**
- [ ] `GET /api/auth/providers` returns `google: true`, `github: true`, `demoEnabled: false`.
- [ ] Google Cloud Console OAuth Web Client authorizes origin `https://pulse-habit.in` and callback `https://pulse-habit.in/api/auth/callback/google`.
- [ ] GitHub OAuth App Homepage URL is `https://pulse-habit.in` and Authorization callback URL is `https://pulse-habit.in/api/auth/callback/github`.

**2. Normal Sign-In & Onboarding:**
- [ ] Sign up/in cleanly with **Google OAuth** → redirects via `/api/auth/callback/google` into `/app/onboarding` (for first-time user) and completes onboarding cleanly into `/app`.
- [ ] Sign up/in cleanly with **GitHub OAuth** in a separate private browser window → reaches onboarding/dashboard cleanly.
- [ ] Verify existing pre-deployed Google/GitHub/email-verified accounts bypass onboarding directly to `/app`.

**3. OAuth-Only Step-Up Email Change (Google & GitHub):**
- [ ] In Settings → **Profile & Email**, confirm email-change fields stay gated until **"Verify with Google"** / **"Verify with GitHub"** completes.
- [ ] Negative test: start step-up verification, sign into a *different* Google/GitHub account on the consent prompt, confirm redirect back to `/app/settings?reauth=error&reason=identity_mismatch` and current session remains unchanged.
- [ ] Positive test: verify with the matching Google/GitHub account (`prompt=login` for Google), confirm verified status badge (`5`-minute TTL), submit new email, verify OTP, confirm second browser session is revoked (`401`) while current session stays active (`200`).

**4. OAuth-Only Step-Up Account Deletion (Google & GitHub Test Accounts Only):**
- [ ] In Settings → **Privacy, Export & Account → Delete Account**, confirm OAuth-only account requires **"Verify with Google/GitHub"** before deletion button enables.
- [ ] Complete matching OAuth step-up verification, schedule **14-Day Grace Period** deletion, confirm all active sessions are immediately logged out, sign back in via Google/GitHub and click **Cancel Deletion** cleanly.
- [ ] Re-verify with matching Google/GitHub, execute **Immediate Purge** on the disposable test account only, confirm immediate session invalidation (`401`) and zero leftover data.

Optional non-secret variables in `wrangler.jsonc` (`"vars"`):
- `ALLOW_DEMO_AUTH`: Defaults to `"false"` in production (`wrangler.jsonc`) so unauthenticated visitors cannot create demo workspaces, while `.dev.vars.example` sets `"true"` to preserve one-click demo access locally.
- `TRUSTED_ORIGINS`: Comma-separated list of additional allowed origins if you attach custom domains.

---

## 6. Local Development Workflow

1. Copy `.dev.vars.example` to `.dev.vars` and fill in `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL="http://localhost:5173"`, and your dev OAuth client IDs/secrets.
2. Apply migrations to local D1:
   ```bash
   npm run db:migrate:local
   ```
3. Run the Worker locally in Terminal 1 (`http://127.0.0.1:8787`):
   ```bash
   npm run dev:worker
   ```
4. Run the Vite frontend in Terminal 2 (`http://localhost:5173`, proxies `/api/*` with `changeOrigin: false` so cookies bind cleanly to `localhost:5173`):
   ```bash
   npm run dev
   ```

---

## 7. Build & Deploy to Production

```bash
npm run typecheck
npm run test
npm run deploy
```

`npm run deploy` runs `tsc -b && vite build` to produce `./dist` and deploys both the Worker API and static assets via `wrangler deploy`.

---

## 8. Database Migrations, Backup & Recovery

- **Generate a new migration** after editing `worker/db/schema.ts`:
  ```bash
  npm run db:generate
  ```
- **D1 migration safety rule**: Cloudflare D1 keeps `PRAGMA foreign_keys = ON` and executes migrations inside implicit transactions, so `PRAGMA foreign_keys = OFF` is ignored. If a future migration requires rebuilding a table referenced by a foreign key, add `PRAGMA defer_foreign_keys = ON;` at the top of the SQL migration file and verify locally with `npm run db:migrate:local` before applying remotely.
- **Export / Backup remote D1 database**:
  ```bash
  npx wrangler d1 export pulse-db --remote --output="./backup-$(date +%Y%m%d).sql"
  ```
- **Restore from backup**:
  ```bash
  npx wrangler d1 execute pulse-db --remote --file="./backup-YYYYMMDD.sql"
  ```
- **Cloudflare Time Travel**: D1 also includes automatic Time Travel point-in-time recovery via `npx wrangler d1 time-travel info pulse-db` and `restore`.

---

## 9. Production Monitoring, Integrity & Recovery Runbook (Phase 6–7)

### Security Headers & CORS (`public/_headers` + `worker/index.ts`)
- Every SPA route (`/*` via `public/_headers` -> `dist/_headers` and `c.env.ASSETS.fetch`) and `/api/*` response sets:
  - `Content-Security-Policy` (`default-src 'self'`, `script-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, allowing Google Fonts stylesheet only when consented and `https:` OAuth avatars)
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` (HTTPS origins)
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`
  - `Cache-Control: no-store` on authenticated/mutating `/api/*` responses
- Cross-origin CORS allows strictly origins configured in `BETTER_AUTH_URL` / `TRUSTED_ORIGINS` (never wildcard `*`), and `csrfOriginGuard` rejects cross-site `sec-fetch-site`, untrusted `Origin`/`Referer`, and form-encoded `Content-Type` mutations (`415`).

### Privacy-Safe Monitoring & Structured Logs (`audit_logs` + Workers Logs)
- Workers Observability (`logs.enabled: true`, `head_sampling_rate: 1`) records structured JSON events without logging passwords, OTPs, cookies, API keys, or OAuth tokens:
  - Security audit events (`audit_logs` + stdout JSON): `login_success`, `login_failure`, `logout`, `email_verified`, `password_changed`, `email_change_requested`, `email_changed`, `session_revoked`, `sessions_revoked_others`, `data_exported`, `account_deletion_requested`, `account_deletion_cancelled`, `account_deleted`, `auth_blocked`
  - Operational monitoring JSON alerts: `monitoring: "worker_error"` (HTTP 500), `monitoring: "database_error"` (`/api/health` 503), `monitoring: "rate_limited"` (HTTP 429), and Resend email provider failures (`worker/lib/email.ts`)
- Tail live logs safely:
  ```bash
  npx wrangler tail --format json
  ```
- Deployment health check:
  ```bash
  curl -fsS https://pulse-habit.in/api/health
  # Fallback Worker URL:
  curl -fsS https://pulse-habit-tracker.pk45.workers.dev/api/health
  ```
  Expect `ok: true`, `database: "d1"`, `authConfigured: true`, `emailConfigured: true`.

### Backup Policy, Integrity Checks & Restoration Drill
- **Pre-deployment mandatory backup check (never assume a backup exists without running and verifying):**
  1. Capture current Time Travel bookmark and record it in your deploy log:
     ```bash
     npx wrangler d1 time-travel info pulse-db
     ```
  2. Export a full logical SQL snapshot before any remote migration:
     ```bash
     npx wrangler d1 export pulse-db --remote --output="./backups/pulse-db-$(date +%Y%m%d-%H%M).sql"
     ```
  3. Store encrypted backups outside git (never commit SQL snapshots containing user data) and retain daily/pre-release snapshots on a rolling **30-day** schedule alongside Cloudflare D1 Time Travel retention.
- **Database Integrity Verification:**
  ```bash
  npx wrangler d1 migrations list pulse-db --remote
  # Note: Cloudflare D1's remote query API restricts PRAGMA commands (SQLITE_AUTH 7500).
  # Verify schema/FK/SQLite integrity directly against the latest exported backup snapshot via sqlite3:
  sqlite3 :memory: ".read ./backups/pulse-db-YYYYMMDD-HHMM.sql" "PRAGMA integrity_check;" "PRAGMA foreign_key_check;"
  ```
- **Restoration Testing Drill (safe local test without touching production):**
  ```bash
  # D1 exports emit tables alphabetically inside `PRAGMA defer_foreign_keys=TRUE;`.
  # Restore via `sqlite3` (handles deferred FKs cleanly across the script) and run post-migration dry-runs:
  rm -f /tmp/pulse-restore-drill.sqlite
  sqlite3 /tmp/pulse-restore-drill.sqlite ".read ./backups/pulse-db-YYYYMMDD-HHMM.sql" "PRAGMA integrity_check;" "PRAGMA foreign_key_check;" "SELECT COUNT(*) AS users FROM user;"
  rm -f /tmp/pulse-restore-drill.sqlite
  ```
- **Migration Rollback Strategy:**
  - All schema changes (`0000`–`0005`) are additive (`CREATE TABLE`, `CREATE INDEX`, `ALTER TABLE ADD COLUMN`).
  - If a deployment causes an application regression after an additive migration, redeploy the previous known-good Worker bundle (`npx wrangler rollback`) without dropping D1 columns/tables, OR restore to the pre-migration Time Travel bookmark (`npx wrangler d1 time-travel restore pulse-db --bookmark=<BOOKMARK>`) only during maintenance after confirming impact.

### Dependency Audit Note
- `npm audit --omit=dev --json` flagged `cross-spawn@7.0.6` (transitive under `@react-three/drei -> cross-env`, Windows batch-file advisory) and `drizzle-kit` / `esbuild` (`devDependencies`). None of these packages run inside Cloudflare Workers isolates or user browsers; keep packages monitored cleanly on dependency upgrades.

---

## 10. Cloudflare Free-Tier Quotas & Limitations

- **Zero inactivity suspension**: Unlike free-tier managed Postgres providers that sleep after inactivity, Cloudflare D1 and Workers stay warm/serverless with no cold pause bill or database suspension.
- **D1 Free Plan limits** (verify current limits in Cloudflare Docs before high-scale launch):
  - 5 GB total database storage (up to 10 databases per account)
  - 5 million rows read / day
  - 100,000 rows written / day
  - Single SQL statement bound-parameter cap: 100 variables max (handled via chunked inserts in `worker/lib/seed.ts`).
- **Workers Free Plan limits**:
  - 100,000 Worker requests / day (static asset fetches routed directly by Workers Assets when not matching `/api/*` help preserve Worker invocations)
  - 10 ms CPU time / Worker invocation
- **OAuth verification note**: Real Google and GitHub OAuth sign-in flows require configuring live `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` and `GITHUB_CLIENT_ID`/`GITHUB_CLIENT_SECRET` secrets and verifying end-to-end on your deployed origin.
