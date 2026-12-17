import type { PulseDb } from '../db'
import { auditLogs } from '../db/schema'

export type AuditEventType =
  | 'login_success'
  | 'login_failure'
  | 'logout'
  | 'email_verified'
  | 'password_changed'
  | 'email_change_reauth'
  | 'email_change_requested'
  | 'email_changed'
  | 'session_revoked'
  | 'sessions_revoked_others'
  | 'data_exported'
  | 'account_deletion_requested'
  | 'account_deletion_cancelled'
  | 'account_deleted'
  | 'auth_blocked'
  | 'rate_limited'

export function extractRawClientIp(request?: Request): string {
  if (!request) return 'local'
  return (
    request.headers.get('cf-connecting-ip')?.trim() ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'local'
  )
}

export function maskIp(rawIp: string | null | undefined): string {
  const ip = (rawIp || '').trim()
  if (!ip || ip === 'local') return 'local'
  if (ip.includes('.')) {
    const parts = ip.split('.')
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`
    }
  }
  if (ip.includes(':')) {
    const parts = ip.split(':').filter(Boolean)
    return `${parts.slice(0, 3).join(':')}::/48`
  }
  return 'masked'
}

export function sanitizeUserAgent(rawUa: string | null | undefined): string | null {
  if (!rawUa) return null
  return rawUa.trim().slice(0, 160) || null
}

/**
 * Persists privacy-conscious security audit events without logging secrets, OTPs, cookies, or passwords.
 */
export async function recordAuditEvent(
  db: PulseDb,
  params: {
    userId?: string | null
    eventType: AuditEventType
    outcome: 'success' | 'failure' | 'blocked'
    request?: Request
    metadata?: Record<string, string | number | boolean | null | undefined>
  }
): Promise<void> {
  try {
    const ipMasked = maskIp(extractRawClientIp(params.request))
    const userAgent = sanitizeUserAgent(params.request?.headers.get('user-agent'))
    const now = new Date()
    const cleanMeta = params.metadata ? JSON.stringify(params.metadata) : null

    await db.insert(auditLogs).values({
      id: crypto.randomUUID(),
      userId: params.userId ?? null,
      eventType: params.eventType,
      outcome: params.outcome,
      ipMasked,
      userAgent,
      metadata: cleanMeta,
      createdAt: now,
    })

    console.info(
      JSON.stringify({
        audit: true,
        eventType: params.eventType,
        outcome: params.outcome,
        userId: params.userId ?? null,
        ipMasked,
        at: now.toISOString(),
      })
    )
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'audit log write failed',
        eventType: params.eventType,
        error: err instanceof Error ? err.message : String(err),
      })
    )
  }
}
