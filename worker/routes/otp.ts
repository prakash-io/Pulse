import { Hono } from 'hono'
import { and, desc, eq, gt, isNull, lt, ne, sql } from 'drizzle-orm'
import { createEmailVerificationToken } from 'better-auth/api'
import { z } from 'zod'
import { createAuth } from '../auth'
import { createDb } from '../db'
import { account as accountTable, emailOtps, user as userTable } from '../db/schema'
import type { AppContextEnv } from '../middleware/auth'
import {
  EmailConfigurationError,
  EmailDeliveryError,
  sendOtpVerificationEmail,
} from '../lib/email'
import { recordAuditEvent } from '../lib/audit'
import {
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_PURPOSE_VERIFICATION,
  OTP_RESEND_COOLDOWN_MS,
  cleanupExpiredOtps,
  enforceRateLimit,
  generateSixDigitOtp,
  hashOtp,
  verifyOtpHash,
} from '../lib/otp'

const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
    email: z.string().trim().email('Please enter a valid email address').max(254),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password must be at most 128 characters'),
    confirmPassword: z.string().optional(),
    username: z
      .string()
      .trim()
      .min(3, 'Username must be at least 3 characters')
      .max(30, 'Username must be at most 30 characters')
      .regex(/^[a-zA-Z0-9_]+$/, 'Username may contain only letters, numbers, and underscores')
      .optional(),
  })
  .refine((data) => data.confirmPassword === undefined || data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

const resendSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(254),
})

const verifySchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').max(254),
  otp: z.string().trim().regex(/^\d{6}$/, 'Verification code must be 6 digits'),
})

function getClientIp(rawRequest: Request): string {
  return (
    rawRequest.headers.get('cf-connecting-ip')?.trim() ||
    rawRequest.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'local'
  )
}

export const otpRoutes = new Hono<AppContextEnv>()

/**
 * Step 1–3: Manual Registration -> Secure OTP Creation -> Transactional Email Delivery.
 * Never returns a session or activates the account until OTP verification succeeds.
 */
otpRoutes.post('/register', async (c) => {
  const body = await c.req.json().catch(() => null)
  const parsed = registerSchema.safeParse(body)
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message || 'Invalid registration details' },
      400
    )
  }

  const db = createDb(c.env.DB)
  const nowMs = Date.now()
  const nowDate = new Date(nowMs)
  const normalizedEmail = parsed.data.email.toLowerCase()
  const ip = getClientIp(c.req.raw)

  const [ipLimit, emailLimit] = await Promise.all([
    enforceRateLimit(db, `otp:reg:ip:${ip}`, 60_000, 10, nowMs),
    enforceRateLimit(db, `otp:reg:email:${normalizedEmail}`, 60_000, 5, nowMs),
  ])
  if (!ipLimit.allowed || !emailLimit.allowed) {
    const retryAfterSeconds = Math.max(ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds)
    return c.json(
      {
        error: `Too many registration attempts. Please try again in ${retryAfterSeconds}s.`,
        retryAfterSeconds,
      },
      429
    )
  }

  await cleanupExpiredOtps(db, nowMs)

  const existingUsers = await db
    .select()
    .from(userTable)
    .where(eq(userTable.email, normalizedEmail))
    .limit(1)
  const existingUser = existingUsers[0]

  if (existingUser?.emailVerified) {
    return c.json(
      { error: 'An account with this email already exists. Please log in instead.' },
      409
    )
  }

  // Enforce strict 60s resend cooldown for existing unverified pending emails
  const recentOtps = await db
    .select()
    .from(emailOtps)
    .where(
      and(
        eq(emailOtps.email, normalizedEmail),
        eq(emailOtps.purpose, OTP_PURPOSE_VERIFICATION)
      )
    )
    .orderBy(desc(emailOtps.createdAt))
    .limit(1)

  if (recentOtps.length > 0) {
    const elapsedMs = nowMs - recentOtps[0].lastSentAt.getTime()
    if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000))
      return c.json(
        {
          error: `Please wait ${retryAfterSeconds}s before requesting another verification code.`,
          retryAfterSeconds,
        },
        429
      )
    }
  }

  const normalizedUsername = parsed.data.username?.toLowerCase()
  if (normalizedUsername) {
    const taken = await db
      .select({ id: userTable.id })
      .from(userTable)
      .where(
        existingUser
          ? and(eq(userTable.username, normalizedUsername), ne(userTable.id, existingUser.id))
          : eq(userTable.username, normalizedUsername)
      )
      .limit(1)
    if (taken.length > 0) {
      return c.json({ error: 'That username is already taken. Please choose another.' }, 409)
    }
  }

  const auth = createAuth(c.env, c.req.url)
  const authCtx = await auth.$context

  let targetUserId: string
  let createdFreshUser = false

  if (existingUser) {
    // Update pending unverified user registration safely
    targetUserId = existingUser.id
    const passwordHash = await authCtx.password.hash(parsed.data.password)

    await db
      .update(userTable)
      .set({
        name: parsed.data.name,
        ...(normalizedUsername
          ? { username: normalizedUsername, displayUsername: parsed.data.username }
          : {}),
        updatedAt: nowDate,
      })
      .where(and(eq(userTable.id, existingUser.id), eq(userTable.emailVerified, false)))

    const credAccounts = await db
      .select({ id: accountTable.id })
      .from(accountTable)
      .where(and(eq(accountTable.userId, existingUser.id), eq(accountTable.providerId, 'credential')))
      .limit(1)

    if (credAccounts.length > 0) {
      await db
        .update(accountTable)
        .set({ password: passwordHash, updatedAt: nowDate })
        .where(eq(accountTable.id, credAccounts[0].id))
    } else {
      await authCtx.internalAdapter.linkAccount({
        userId: existingUser.id,
        providerId: 'credential',
        accountId: existingUser.id,
        password: passwordHash,
      })
    }
  } else {
    const signUpRes = await auth.api.signUpEmail({
      body: {
        email: normalizedEmail,
        password: parsed.data.password,
        name: parsed.data.name,
        ...(normalizedUsername
          ? { username: normalizedUsername, displayUsername: parsed.data.username }
          : {}),
      },
      headers: c.req.raw.headers,
      asResponse: true,
    })

    if (!signUpRes.ok) {
      const errBody = (await signUpRes.json().catch(() => null)) as { message?: string } | null
      return c.json(
        { error: errBody?.message || 'Unable to register with those details.' },
        signUpRes.status === 422 ? 409 : 400
      )
    }

    const createdPayload = (await signUpRes.json()) as { user?: { id?: string } }
    if (!createdPayload.user?.id) {
      return c.json({ error: 'Failed to initialize registration.' }, 500)
    }
    targetUserId = createdPayload.user.id
    createdFreshUser = true
  }

  const otp = generateSixDigitOtp()
  const otpHash = await hashOtp(otp, normalizedEmail, c.env.BETTER_AUTH_SECRET)
  const otpId = crypto.randomUUID()

  await db.insert(emailOtps).values({
    id: otpId,
    email: normalizedEmail,
    userId: targetUserId,
    purpose: OTP_PURPOSE_VERIFICATION,
    otpHash,
    attempts: 0,
    expiresAt: new Date(nowMs + OTP_EXPIRY_MS),
    consumedAt: null,
    lastSentAt: nowDate,
    createdAt: nowDate,
  })

  let emailDispatch: { deliveryStatus: 'queued' }
  try {
    emailDispatch = await sendOtpVerificationEmail(c.env, {
      to: normalizedEmail,
      name: parsed.data.name,
      otp,
      expiresInMinutes: 5,
      purpose: 'email-verification',
      idempotencyKey: `otp-verification/${otpId}`,
    })
  } catch (err) {
    // Roll back unsent OTP (and brand-new unverified user so retry is clean)
    await db.delete(emailOtps).where(eq(emailOtps.id, otpId))
    if (createdFreshUser) {
      await db
        .delete(userTable)
        .where(and(eq(userTable.id, targetUserId), eq(userTable.emailVerified, false)))
    }
    if (err instanceof EmailConfigurationError || err instanceof EmailDeliveryError) {
      return c.json({ error: err.message }, err.status)
    }
    return c.json({ error: 'Unable to send verification email. Please try again.' }, 502)
  }

  // Invalidate any prior unconsumed OTPs only once new OTP delivery succeeds
  await db
    .update(emailOtps)
    .set({ consumedAt: nowDate })
    .where(
      and(
        eq(emailOtps.email, normalizedEmail),
        eq(emailOtps.purpose, OTP_PURPOSE_VERIFICATION),
        isNull(emailOtps.consumedAt),
        ne(emailOtps.id, otpId)
      )
    )

  return c.json(
    {
      pendingVerification: true,
      email: normalizedEmail,
      deliveryStatus: emailDispatch.deliveryStatus,
      expiresInSeconds: OTP_EXPIRY_MS / 1000,
      cooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
    },
    201
  )
})

/**
 * Step 4 (Resend): Strict 60s per-email cooldown, invalidates previous OTPs, avoids enumeration.
 */
otpRoutes.post('/resend', async (c) => {
  const body = await c.req.json().catch(() => null)
  const parsed = resendSchema.safeParse(body)
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid email address' }, 400)
  }

  const db = createDb(c.env.DB)
  const nowMs = Date.now()
  const nowDate = new Date(nowMs)
  const normalizedEmail = parsed.data.email.toLowerCase()
  const ip = getClientIp(c.req.raw)

  const [ipLimit, emailLimit] = await Promise.all([
    enforceRateLimit(db, `otp:resend:ip:${ip}`, 60_000, 10, nowMs),
    enforceRateLimit(db, `otp:resend:email:${normalizedEmail}`, 60_000, 5, nowMs),
  ])
  if (!ipLimit.allowed || !emailLimit.allowed) {
    const retryAfterSeconds = Math.max(ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds)
    return c.json(
      {
        error: `Too many verification requests. Please wait ${retryAfterSeconds}s.`,
        retryAfterSeconds,
      },
      429
    )
  }

  const recentOtps = await db
    .select()
    .from(emailOtps)
    .where(
      and(
        eq(emailOtps.email, normalizedEmail),
        eq(emailOtps.purpose, OTP_PURPOSE_VERIFICATION)
      )
    )
    .orderBy(desc(emailOtps.createdAt))
    .limit(1)

  if (recentOtps.length > 0) {
    const elapsedMs = nowMs - recentOtps[0].lastSentAt.getTime()
    if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000))
      return c.json(
        {
          error: `Please wait ${retryAfterSeconds}s before requesting a new verification code.`,
          retryAfterSeconds,
        },
        429
      )
    }
  }

  const users = await db
    .select()
    .from(userTable)
    .where(eq(userTable.email, normalizedEmail))
    .limit(1)
  const pendingUser = users[0]

  // Avoid leaking whether an email belongs to an existing verified or nonexistent account
  if (!pendingUser || pendingUser.emailVerified) {
    return c.json({
      sent: true,
      cooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
      expiresInSeconds: OTP_EXPIRY_MS / 1000,
      message: 'If this email has a pending registration, a new verification code has been sent.',
    })
  }

  const otp = generateSixDigitOtp()
  const otpHash = await hashOtp(otp, normalizedEmail, c.env.BETTER_AUTH_SECRET)
  const otpId = crypto.randomUUID()

  await db.insert(emailOtps).values({
    id: otpId,
    email: normalizedEmail,
    userId: pendingUser.id,
    purpose: OTP_PURPOSE_VERIFICATION,
    otpHash,
    attempts: 0,
    expiresAt: new Date(nowMs + OTP_EXPIRY_MS),
    consumedAt: null,
    lastSentAt: nowDate,
    createdAt: nowDate,
  })

  let resendDispatch: { deliveryStatus: 'queued' }
  try {
    resendDispatch = await sendOtpVerificationEmail(c.env, {
      to: normalizedEmail,
      name: pendingUser.name,
      otp,
      expiresInMinutes: 5,
      purpose: 'email-verification',
      idempotencyKey: `otp-verification/${otpId}`,
    })
  } catch (err) {
    await db.delete(emailOtps).where(eq(emailOtps.id, otpId))
    if (err instanceof EmailConfigurationError || err instanceof EmailDeliveryError) {
      return c.json({ error: err.message }, err.status)
    }
    return c.json({ error: 'Unable to send verification email. Please try again.' }, 502)
  }

  await db
    .update(emailOtps)
    .set({ consumedAt: nowDate })
    .where(
      and(
        eq(emailOtps.email, normalizedEmail),
        eq(emailOtps.purpose, OTP_PURPOSE_VERIFICATION),
        isNull(emailOtps.consumedAt),
        ne(emailOtps.id, otpId)
      )
    )

  return c.json({
    sent: true,
    deliveryStatus: resendDispatch.deliveryStatus,
    cooldownSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
    expiresInSeconds: OTP_EXPIRY_MS / 1000,
  })
})

/**
 * Step 5: Atomic OTP Verification -> Account Activation -> Better Auth Session Creation.
 */
otpRoutes.post('/verify', async (c) => {
  const body = await c.req.json().catch(() => null)
  const parsed = verifySchema.safeParse(body)
  if (!parsed.success) {
    return c.json(
      { error: parsed.error.issues[0]?.message || 'Invalid verification code' },
      400
    )
  }

  const db = createDb(c.env.DB)
  const nowMs = Date.now()
  const nowDate = new Date(nowMs)
  const normalizedEmail = parsed.data.email.toLowerCase()
  const ip = getClientIp(c.req.raw)

  const [ipLimit, emailLimit] = await Promise.all([
    enforceRateLimit(db, `otp:verify:ip:${ip}`, 60_000, 15, nowMs),
    enforceRateLimit(db, `otp:verify:email:${normalizedEmail}`, 60_000, 10, nowMs),
  ])
  if (!ipLimit.allowed || !emailLimit.allowed) {
    const retryAfterSeconds = Math.max(ipLimit.retryAfterSeconds, emailLimit.retryAfterSeconds)
    return c.json(
      {
        error: `Too many verification attempts. Please try again in ${retryAfterSeconds}s.`,
        retryAfterSeconds,
      },
      429
    )
  }

  await cleanupExpiredOtps(db, nowMs)

  const pendingUsers = await db
    .select()
    .from(userTable)
    .where(eq(userTable.email, normalizedEmail))
    .limit(1)
  const pendingUser = pendingUsers[0]

  const latestOtps = await db
    .select()
    .from(emailOtps)
    .where(
      and(
        eq(emailOtps.email, normalizedEmail),
        eq(emailOtps.purpose, OTP_PURPOSE_VERIFICATION),
        isNull(emailOtps.consumedAt)
      )
    )
    .orderBy(desc(emailOtps.createdAt))
    .limit(1)
  const latestOtp = latestOtps[0]

  if (!pendingUser || pendingUser.emailVerified || !latestOtp) {
    return c.json({ error: 'Invalid or expired verification code.' }, 400)
  }

  if (latestOtp.expiresAt.getTime() <= nowMs) {
    await db
      .update(emailOtps)
      .set({ consumedAt: nowDate })
      .where(and(eq(emailOtps.id, latestOtp.id), isNull(emailOtps.consumedAt)))
    return c.json(
      { error: 'Verification code has expired. Please request a new code.' },
      400
    )
  }

  if (latestOtp.attempts >= OTP_MAX_ATTEMPTS) {
    return c.json(
      { error: 'Maximum verification attempts exceeded. Please request a new code.' },
      429
    )
  }

  // Atomic attempt slot claim in D1 to prevent concurrent brute-force race conditions
  const claimedRows = await db
    .update(emailOtps)
    .set({ attempts: sql`${emailOtps.attempts} + 1` })
    .where(
      and(
        eq(emailOtps.id, latestOtp.id),
        isNull(emailOtps.consumedAt),
        gt(emailOtps.expiresAt, nowDate),
        lt(emailOtps.attempts, OTP_MAX_ATTEMPTS)
      )
    )
    .returning()

  if (claimedRows.length === 0) {
    return c.json(
      { error: 'Maximum verification attempts exceeded or code expired. Please request a new code.' },
      429
    )
  }

  const claimed = claimedRows[0]
  const isValid = await verifyOtpHash(
    parsed.data.otp,
    normalizedEmail,
    c.env.BETTER_AUTH_SECRET,
    claimed.otpHash
  )

  if (!isValid) {
    const remaining = Math.max(0, OTP_MAX_ATTEMPTS - claimed.attempts)
    if (remaining === 0) {
      await db
        .update(emailOtps)
        .set({ consumedAt: nowDate })
        .where(and(eq(emailOtps.id, claimed.id), isNull(emailOtps.consumedAt)))
      await recordAuditEvent(db, {
        userId: pendingUser.id,
        eventType: 'auth_blocked',
        outcome: 'blocked',
        request: c.req.raw,
        metadata: { reason: 'otp_max_attempts' },
      })
      return c.json(
        {
          error: 'Maximum verification attempts reached. Please request a new code.',
          remainingAttempts: 0,
        },
        429
      )
    }
    return c.json(
      {
        error: `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        remainingAttempts: remaining,
      },
      400
    )
  }

  // Atomic single-use consumption gate to prevent concurrent reuse
  const consumedRows = await db
    .update(emailOtps)
    .set({ consumedAt: nowDate })
    .where(and(eq(emailOtps.id, claimed.id), isNull(emailOtps.consumedAt)))
    .returning({ id: emailOtps.id })

  if (consumedRows.length === 0) {
    return c.json({ error: 'Verification code has already been used.' }, 400)
  }

  // Invalidate any other leftover active OTPs for this email
  await db
    .update(emailOtps)
    .set({ consumedAt: nowDate })
    .where(
      and(
        eq(emailOtps.email, normalizedEmail),
        eq(emailOtps.purpose, OTP_PURPOSE_VERIFICATION),
        isNull(emailOtps.consumedAt)
      )
    )

  // Activate user and issue session through Better Auth's native verification + session pipeline
  const auth = createAuth(c.env, c.req.url)
  const authCtx = await auth.$context
  const verifyToken = await createEmailVerificationToken(
    authCtx.secret,
    normalizedEmail,
    undefined,
    60,
    { userId: pendingUser.id }
  )

  const verifyResponse = await auth.api.verifyEmail({
    query: { token: verifyToken },
    headers: c.req.raw.headers,
    asResponse: true,
  })

  if (!verifyResponse.ok) {
    return c.json({ error: 'Could not activate account after verification. Please try logging in.' }, 500)
  }

  const headers = new Headers(verifyResponse.headers)
  headers.set('Content-Type', 'application/json')

  await recordAuditEvent(db, {
    userId: pendingUser.id,
    eventType: 'email_verified',
    outcome: 'success',
    request: c.req.raw,
  })

  return new Response(
    JSON.stringify({
      verified: true,
      email: normalizedEmail,
    }),
    {
      status: 200,
      headers,
    }
  )
})
