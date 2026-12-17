import { and, eq, like, lt } from 'drizzle-orm'
import type { PulseDb } from '../db'
import { account as accountTable, verification } from '../db/schema'

export type StepUpReauthPurpose = 'email_change' | 'account_delete'

export const OAUTH_REAUTH_STATE_COOKIE = 'pulse_oauth_reauth'
export const EMAIL_REAUTH_PROOF_COOKIE = 'pulse_email_reauth'
export const DELETE_REAUTH_PROOF_COOKIE = 'pulse_delete_reauth'
export const OAUTH_REAUTH_STATE_PREFIX = 'reauth_'
export const OAUTH_REAUTH_TTL_MS = 5 * 60 * 1000 // 5 minutes
const OAUTH_REAUTH_DB_PREFIX = 'oauth-reauth:'
const STEPUP_PROOF_DB_PREFIX = 'email-reauth-proof:'

const encoder = new TextEncoder()

export interface OAuthReauthChallengeRecord {
  purpose: StepUpReauthPurpose
  userId: string
  sessionId: string
  providerId: string
  expectedAccountId: string
  codeVerifier: string
  idTokenNonce?: string
  cookieNonceHash: string
  redirectPath: '/app/settings'
}

interface StepUpReauthProofRecord {
  purpose: StepUpReauthPurpose
  userId: string
  sessionId: string
  providerId: string
  accountId: string
  authenticatedAt: number
}

export function getProofCookieName(purpose: StepUpReauthPurpose): string {
  return purpose === 'account_delete' ? DELETE_REAUTH_PROOF_COOKIE : EMAIL_REAUTH_PROOF_COOKIE
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount)
  crypto.getRandomValues(bytes)
  return toHex(bytes)
}

export function generatePkceVerifier(length = 64): string {
  const charset = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => charset[b % charset.length]).join('')
}

export function generateOidcNonce(): string {
  return randomHex(16)
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length === 0 || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

async function sha256Hex(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(raw))
  return toHex(new Uint8Array(digest))
}

async function hmacSignHex(secret: string, purpose: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(`${purpose}:${payload}`))
  return toHex(new Uint8Array(sig))
}

async function signBoundCookieValue(secret: string, purpose: string, raw: string): Promise<string> {
  const mac = await hmacSignHex(secret, purpose, raw)
  return `${raw}.${mac}`
}

async function verifyBoundCookieValue(secret: string, purpose: string, signed: string): Promise<string | null> {
  const lastDot = signed.lastIndexOf('.')
  if (lastDot <= 0 || lastDot === signed.length - 1) return null
  const raw = signed.slice(0, lastDot)
  const providedMac = signed.slice(lastDot + 1)
  const expectedMac = await hmacSignHex(secret, purpose, raw)
  return constantTimeEqual(providedMac, expectedMac) ? raw : null
}

export function parseCookieHeader(headerValue: string | undefined): Record<string, string> {
  if (!headerValue) return {}
  const out: Record<string, string> = {}
  for (const part of headerValue.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const key = part.slice(0, idx).trim()
    const val = part.slice(idx + 1).trim()
    out[key] = val
  }
  return out
}

export function formatHttpOnlyCookie(
  name: string,
  value: string,
  opts: { isHttps: boolean; maxAgeSeconds: number }
): string {
  const parts = [
    `${name}=${value}`,
    'Path=/',
    `Max-Age=${opts.maxAgeSeconds}`,
    'HttpOnly',
    'SameSite=Lax',
  ]
  if (opts.isHttps) parts.push('Secure')
  return parts.join('; ')
}

export function clearHttpOnlyCookie(name: string, isHttps: boolean): string {
  return formatHttpOnlyCookie(name, '', { isHttps, maxAgeSeconds: 0 })
}

async function cleanupExpiredReauthRecords(db: PulseDb, nowDate: Date): Promise<void> {
  await Promise.all([
    db
      .delete(verification)
      .where(and(like(verification.identifier, `${OAUTH_REAUTH_DB_PREFIX}%`), lt(verification.expiresAt, nowDate))),
    db
      .delete(verification)
      .where(and(like(verification.identifier, `${STEPUP_PROOF_DB_PREFIX}%`), lt(verification.expiresAt, nowDate))),
  ])
}

export async function createOAuthReauthChallenge(
  db: PulseDb,
  secret: string,
  params: {
    purpose: StepUpReauthPurpose
    userId: string
    sessionId: string
    providerId: string
    expectedAccountId: string
    codeVerifier: string
    idTokenNonce?: string
    nowMs?: number
  }
): Promise<{ prefixedState: string; cookieValue: string }> {
  const nowMs = params.nowMs ?? Date.now()
  const nowDate = new Date(nowMs)
  await cleanupExpiredReauthRecords(db, nowDate)

  const rawState = randomHex(24)
  const cookieNonce = randomHex(16)
  const cookieNonceHash = await sha256Hex(cookieNonce)

  const record: OAuthReauthChallengeRecord = {
    purpose: params.purpose,
    userId: params.userId,
    sessionId: params.sessionId,
    providerId: params.providerId,
    expectedAccountId: params.expectedAccountId,
    codeVerifier: params.codeVerifier,
    idTokenNonce: params.idTokenNonce,
    cookieNonceHash,
    redirectPath: '/app/settings',
  }

  await db.insert(verification).values({
    id: crypto.randomUUID(),
    identifier: `${OAUTH_REAUTH_DB_PREFIX}${rawState}`,
    value: JSON.stringify(record),
    expiresAt: new Date(nowMs + OAUTH_REAUTH_TTL_MS),
    createdAt: nowDate,
    updatedAt: nowDate,
  })

  const cookieValue = await signBoundCookieValue(secret, 'oauth-reauth-state', `${rawState}:${cookieNonce}`)
  return {
    prefixedState: `${OAUTH_REAUTH_STATE_PREFIX}${rawState}`,
    cookieValue,
  }
}

export async function consumeOAuthReauthChallenge(
  db: PulseDb,
  secret: string,
  params: {
    prefixedState: string
    rawCookie: string | undefined
    currentUserId: string
    currentSessionId: string
    providerId: string
    nowMs?: number
  }
): Promise<
  | { ok: true; record: OAuthReauthChallengeRecord }
  | { ok: false; reason: 'invalid_state' | 'expired_state' | 'session_mismatch'; purpose?: StepUpReauthPurpose }
> {
  if (!params.prefixedState.startsWith(OAUTH_REAUTH_STATE_PREFIX) || !params.rawCookie) {
    return { ok: false, reason: 'invalid_state' }
  }

  const rawState = params.prefixedState.slice(OAUTH_REAUTH_STATE_PREFIX.length)
  if (!/^[0-9a-f]{48}$/.test(rawState)) {
    return { ok: false, reason: 'invalid_state' }
  }

  const verifiedCookie = await verifyBoundCookieValue(secret, 'oauth-reauth-state', params.rawCookie)
  if (!verifiedCookie) {
    return { ok: false, reason: 'invalid_state' }
  }

  const sepIdx = verifiedCookie.indexOf(':')
  if (sepIdx <= 0) {
    return { ok: false, reason: 'invalid_state' }
  }
  const cookieState = verifiedCookie.slice(0, sepIdx)
  const cookieNonce = verifiedCookie.slice(sepIdx + 1)

  if (!constantTimeEqual(cookieState, rawState) || !cookieNonce) {
    return { ok: false, reason: 'invalid_state' }
  }

  const deletedRows = await db
    .delete(verification)
    .where(eq(verification.identifier, `${OAUTH_REAUTH_DB_PREFIX}${rawState}`))
    .returning()

  const row = deletedRows[0]
  if (!row) {
    return { ok: false, reason: 'invalid_state' }
  }

  let record: OAuthReauthChallengeRecord
  try {
    record = JSON.parse(row.value) as OAuthReauthChallengeRecord
  } catch {
    return { ok: false, reason: 'invalid_state' }
  }

  const nowMs = params.nowMs ?? Date.now()
  if (row.expiresAt.getTime() <= nowMs) {
    return { ok: false, reason: 'expired_state', purpose: record.purpose }
  }

  const cookieHashMatches = constantTimeEqual(await sha256Hex(cookieNonce), record.cookieNonceHash || '')
  if (!cookieHashMatches || record.providerId !== params.providerId) {
    return { ok: false, reason: 'invalid_state', purpose: record.purpose }
  }

  if (record.userId !== params.currentUserId || record.sessionId !== params.currentSessionId) {
    return { ok: false, reason: 'session_mismatch', purpose: record.purpose }
  }

  return { ok: true, record }
}

export async function issueStepUpReauthProof(
  db: PulseDb,
  secret: string,
  params: {
    purpose: StepUpReauthPurpose
    userId: string
    sessionId: string
    providerId: string
    accountId: string
    nowMs?: number
  }
): Promise<{ cookieName: string; cookieValue: string; expiresAt: Date }> {
  const nowMs = params.nowMs ?? Date.now()
  const nowDate = new Date(nowMs)
  const expiresAt = new Date(nowMs + OAUTH_REAUTH_TTL_MS)
  const proofId = crypto.randomUUID()

  const record: StepUpReauthProofRecord = {
    purpose: params.purpose,
    userId: params.userId,
    sessionId: params.sessionId,
    providerId: params.providerId,
    accountId: params.accountId,
    authenticatedAt: nowMs,
  }

  await db.insert(verification).values({
    id: crypto.randomUUID(),
    identifier: `${STEPUP_PROOF_DB_PREFIX}${proofId}`,
    value: JSON.stringify(record),
    expiresAt,
    createdAt: nowDate,
    updatedAt: nowDate,
  })

  const cookieName = getProofCookieName(params.purpose)
  const cookieValue = await signBoundCookieValue(secret, `stepup:${params.purpose}`, proofId)
  return { cookieName, cookieValue, expiresAt }
}

export async function verifyStepUpReauthProof(
  db: PulseDb,
  secret: string,
  params: {
    purpose: StepUpReauthPurpose
    rawCookie: string | undefined
    userId: string
    sessionId: string
    consume?: boolean
    nowMs?: number
  }
): Promise<
  | { ok: true; providerId: string; accountId: string; expiresAt: Date }
  | { ok: false; reason: 'missing' | 'invalid' | 'expired' | 'session_mismatch' | 'purpose_mismatch' | 'unlinked' | 'already_used' }
> {
  if (!params.rawCookie) {
    return { ok: false, reason: 'missing' }
  }

  const proofId = await verifyBoundCookieValue(secret, `stepup:${params.purpose}`, params.rawCookie)
  if (!proofId) {
    return { ok: false, reason: 'invalid' }
  }

  const rows = await db
    .select()
    .from(verification)
    .where(eq(verification.identifier, `${STEPUP_PROOF_DB_PREFIX}${proofId}`))
    .limit(1)

  const row = rows[0]
  if (!row) {
    return { ok: false, reason: 'missing' }
  }

  const nowMs = params.nowMs ?? Date.now()
  if (row.expiresAt.getTime() <= nowMs) {
    await db.delete(verification).where(eq(verification.id, row.id))
    return { ok: false, reason: 'expired' }
  }

  let record: StepUpReauthProofRecord
  try {
    record = JSON.parse(row.value) as StepUpReauthProofRecord
  } catch {
    return { ok: false, reason: 'invalid' }
  }

  if (record.purpose !== params.purpose) {
    return { ok: false, reason: 'purpose_mismatch' }
  }

  if (record.userId !== params.userId || record.sessionId !== params.sessionId) {
    return { ok: false, reason: 'session_mismatch' }
  }

  const linkedAccount = await db
    .select({ id: accountTable.id })
    .from(accountTable)
    .where(
      and(
        eq(accountTable.userId, params.userId),
        eq(accountTable.providerId, record.providerId),
        eq(accountTable.accountId, record.accountId)
      )
    )
    .limit(1)

  if (linkedAccount.length === 0) {
    return { ok: false, reason: 'unlinked' }
  }

  if (params.consume) {
    const consumed = await db
      .delete(verification)
      .where(eq(verification.id, row.id))
      .returning({ id: verification.id })
    if (consumed.length === 0) {
      return { ok: false, reason: 'already_used' }
    }
  }

  return {
    ok: true,
    providerId: record.providerId,
    accountId: record.accountId,
    expiresAt: row.expiresAt,
  }
}
