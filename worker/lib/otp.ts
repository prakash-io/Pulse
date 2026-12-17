import { and, eq, isNotNull, isNull, lte, or, sql } from 'drizzle-orm'
import type { PulseDb } from '../db'
import { emailOtps, rateLimit } from '../db/schema'

export const OTP_LENGTH = 6
export const OTP_EXPIRY_MS = 5 * 60 * 1000 // 5 minutes
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000 // 60 seconds
export const OTP_MAX_ATTEMPTS = 5
export const OTP_PURPOSE_VERIFICATION = 'email-verification'

const encoder = new TextEncoder()

/**
 * Generates a uniform cryptographically random 6-digit numeric OTP using rejection sampling.
 */
export function generateSixDigitOtp(): string {
  const maxUnbiased = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000
  const buf = new Uint32Array(1)
  while (true) {
    crypto.getRandomValues(buf)
    if (buf[0] < maxUnbiased) {
      return String(buf[0] % 1_000_000).padStart(OTP_LENGTH, '0')
    }
  }
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function fromHex(hex: string): Uint8Array | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    return null
  }
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

async function computeOtpHmac(secret: string, saltHex: string, email: string, otp: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const payload = `${saltHex}:${email.toLowerCase()}:${otp}`
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(payload))
  return new Uint8Array(sig)
}

/**
 * Produces a salted HMAC-SHA256 digest of the OTP bound to normalized email and server secret.
 */
export async function hashOtp(otp: string, email: string, secret: string): Promise<string> {
  const salt = new Uint8Array(16)
  crypto.getRandomValues(salt)
  const saltHex = toHex(salt)
  const mac = await computeOtpHmac(secret, saltHex, email, otp)
  return `${saltHex}:${toHex(mac)}`
}

/**
 * Constant-time HMAC comparison to protect against timing side-channels.
 */
export async function verifyOtpHash(
  otp: string,
  email: string,
  secret: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split(':')
  if (parts.length !== 2) return false
  const [saltHex, expectedHex] = parts
  const expectedBytes = fromHex(expectedHex)
  if (!expectedBytes || expectedBytes.length !== 32) return false

  const actualBytes = await computeOtpHmac(secret, saltHex, email, otp)
  if (actualBytes.length !== expectedBytes.length) return false

  let diff = 0
  for (let i = 0; i < expectedBytes.length; i++) {
    diff |= actualBytes[i] ^ expectedBytes[i]
  }
  return diff === 0
}

/**
 * Atomically enforces fixed-window D1 rate limits keyed by IP/email/action.
 */
export async function enforceRateLimit(
  db: PulseDb,
  key: string,
  windowMs: number,
  maxRequests: number,
  nowMs = Date.now()
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const windowStart = nowMs - windowMs
  const rows = await db
    .insert(rateLimit)
    .values({
      id: crypto.randomUUID(),
      key,
      count: 1,
      lastRequest: nowMs,
    })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`CASE WHEN ${rateLimit.lastRequest} <= ${windowStart} THEN 1 ELSE ${rateLimit.count} + 1 END`,
        lastRequest: sql`CASE WHEN ${rateLimit.lastRequest} <= ${windowStart} THEN ${nowMs} ELSE ${rateLimit.lastRequest} END`,
      },
    })
    .returning()

  const row = rows[0]
  if (!row) {
    return { allowed: true, retryAfterSeconds: 0 }
  }

  if (row.count > maxRequests) {
    const elapsed = Math.max(0, nowMs - row.lastRequest)
    const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - elapsed) / 1000))
    return { allowed: false, retryAfterSeconds }
  }

  return { allowed: true, retryAfterSeconds: 0 }
}

/**
 * Purges expired OTP rows (> 15m past expiry so recent expiries return clear UX errors)
 * and consumed rows older than 24h.
 */
export async function cleanupExpiredOtps(db: PulseDb, nowMs = Date.now()): Promise<void> {
  const expiredCutoff = new Date(nowMs - 15 * 60 * 1000)
  const consumedCutoff = new Date(nowMs - 24 * 60 * 60 * 1000)

  await db
    .delete(emailOtps)
    .where(
      or(
        and(isNull(emailOtps.consumedAt), lte(emailOtps.expiresAt, expiredCutoff)),
        and(isNotNull(emailOtps.consumedAt), lte(emailOtps.consumedAt, consumedCutoff))
      )
    )
}
