import type { WorkerEnv } from '../env'

export class EmailConfigurationError extends Error {
  readonly status = 503
  constructor(message = 'Verification email service is not configured. Missing RESEND_API_KEY or EMAIL_FROM.') {
    super(message)
    this.name = 'EmailConfigurationError'
  }
}

export class EmailDeliveryError extends Error {
  readonly status = 502
  constructor(message = 'Failed to deliver verification email. Please verify your email address and try again.') {
    super(message)
    this.name = 'EmailDeliveryError'
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export interface SendOtpEmailInput {
  to: string
  name: string
  otp: string
  expiresInMinutes: number
  purpose?: 'email-verification' | 'email-change'
  idempotencyKey?: string
}

export interface SendOtpEmailResult {
  messageId: string
  acceptedByProvider: true
  deliveryStatus: 'queued'
  senderDomain: string
}

function extractEmailDomain(addressSpec: string): string {
  const angleMatch = addressSpec.match(/<([^<>]+)>/)
  const addr = (angleMatch ? angleMatch[1] : addressSpec).trim()
  const atIdx = addr.lastIndexOf('@')
  if (atIdx <= 0 || atIdx === addr.length - 1 || /\s/.test(addr)) {
    return ''
  }
  return addr.slice(atIdx + 1).toLowerCase()
}

function parseRetryAfterMs(headerVal: string | null): number | null {
  if (!headerVal) return null
  const seconds = Number(headerVal)
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(2000, Math.max(50, Math.round(seconds * 1000)))
  }
  return null
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function sendOtpVerificationEmail(
  env: WorkerEnv,
  input: SendOtpEmailInput
): Promise<SendOtpEmailResult> {
  const apiKey = env.RESEND_API_KEY?.trim()
  const from = env.EMAIL_FROM?.trim()
  const senderDomain = from ? extractEmailDomain(from) : ''

  if (!apiKey || !from || !senderDomain) {
    console.error(
      JSON.stringify({
        monitoring: 'email_config_error',
        provider: 'resend',
        hasApiKey: Boolean(apiKey),
        hasFrom: Boolean(from),
        validSenderDomain: Boolean(senderDomain),
        at: new Date().toISOString(),
      })
    )
    throw new EmailConfigurationError()
  }

  const safeName = escapeHtml(input.name || 'there')
  const safeOtp = escapeHtml(input.otp)

  const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Verify your Pulse Habit email</title>
  </head>
  <body style="margin:0;padding:0;background-color:#080808;color:#F5F5F2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#080808;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#111111;border:1px solid #262626;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px 28px 18px 28px;border-bottom:1px solid #1f1f1f;">
                <span style="display:inline-block;font-size:15px;font-weight:800;letter-spacing:0.06em;color:#FFFFFF;">
                  <span style="color:#C7F36B;">&#9679;</span> PULSE HABIT
                </span>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px 0;font-size:20px;font-weight:700;color:#FFFFFF;">
                  Verify your email address
                </h1>
                <p style="margin:0 0 22px 0;font-size:14px;line-height:1.6;color:#A3A3A3;">
                  Hi ${safeName}, use the 6-digit verification code below to activate your Pulse Habit account.
                </p>
                <div style="margin:0 0 22px 0;padding:18px 20px;background-color:#171717;border:1px solid #303030;border-radius:12px;text-align:center;">
                  <span style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:32px;font-weight:800;letter-spacing:0.28em;color:#C7F36B;">
                    ${safeOtp}
                  </span>
                </div>
                <p style="margin:0 0 12px 0;font-size:13px;line-height:1.5;color:#D4D4D4;">
                  This verification code expires in <strong>${input.expiresInMinutes} minutes</strong> and can only be used once.
                </p>
                <p style="margin:0;padding:12px 14px;background-color:#1A1212;border:1px solid #3A2222;border-radius:10px;font-size:12px;line-height:1.5;color:#F3A499;">
                  <strong>Security notice:</strong> Never share this code with anyone. Pulse Habit will never ask you for your verification code by phone, chat, or email.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;background-color:#0C0C0C;border-top:1px solid #1f1f1f;font-size:11px;color:#666666;">
                If you did not create a Pulse Habit account, you can safely ignore this email.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`

  const text = [
    'PULSE HABIT — Verify your email address',
    '',
    `Hi ${input.name || 'there'},`,
    '',
    `Your verification code is: ${input.otp}`,
    '',
    `This code expires in ${input.expiresInMinutes} minutes and can only be used once.`,
    'Security notice: Never share this code with anyone. Pulse Habit will never ask you for this code.',
    '',
    'If you did not request this, you can safely ignore this email.',
  ].join('\n')

  const maxRetries = 2
  const requestHeaders: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  }
  if (input.idempotencyKey) {
    requestHeaders['Idempotency-Key'] = input.idempotencyKey.slice(0, 256)
  }

  const requestBody = JSON.stringify({
    from,
    to: [input.to],
    subject: 'Verify your Pulse Habit email',
    html,
    text,
  })

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    let response: Response
    try {
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: requestHeaders,
        body: requestBody,
        signal: AbortSignal.timeout(10_000),
      })
    } catch (err) {
      if (attempt < maxRetries) {
        await sleep(250 * 2 ** attempt)
        continue
      }
      console.error(
        JSON.stringify({
          monitoring: 'email_provider_network_error',
          provider: 'resend',
          purpose: input.purpose ?? 'email-verification',
          senderDomain,
          attempts: attempt + 1,
          error: err instanceof Error ? err.message : String(err),
          at: new Date().toISOString(),
        })
      )
      throw new EmailDeliveryError()
    }

    const rawBody = await response.text()
    let parsed: { id?: unknown; message?: unknown; name?: unknown } | null = null
    try {
      parsed = JSON.parse(rawBody) as { id?: unknown; message?: unknown; name?: unknown }
    } catch {
      parsed = null
    }

    if (response.ok && typeof parsed?.id === 'string' && parsed.id.length > 0) {
      // Log provider acceptance without exposing OTPs, full recipient addresses, or secrets.
      // Acceptance (200 + messageId) means queued by Resend — not guaranteed inbox delivery.
      console.info(
        JSON.stringify({
          monitoring: 'email_provider_accepted',
          provider: 'resend',
          purpose: input.purpose ?? 'email-verification',
          deliveryStatus: 'queued',
          messageId: parsed.id,
          senderDomain,
          attempts: attempt + 1,
          at: new Date().toISOString(),
        })
      )
      return {
        messageId: parsed.id,
        acceptedByProvider: true,
        deliveryStatus: 'queued',
        senderDomain,
      }
    }

    const isRetryable = response.status === 429 || response.status >= 500
    if (isRetryable && attempt < maxRetries) {
      const retryDelayMs =
        response.status === 429
          ? parseRetryAfterMs(response.headers.get('retry-after')) ?? 300 * 2 ** attempt
          : 250 * 2 ** attempt
      await sleep(retryDelayMs)
      continue
    }

    console.error(
      JSON.stringify({
        monitoring: 'email_provider_rejected',
        provider: 'resend',
        purpose: input.purpose ?? 'email-verification',
        senderDomain,
        status: response.status,
        attempts: attempt + 1,
        errorName: typeof parsed?.name === 'string' ? parsed.name : undefined,
        errorDetail: typeof parsed?.message === 'string' ? parsed.message : undefined,
        at: new Date().toISOString(),
      })
    )
    throw new EmailDeliveryError()
  }

  throw new EmailDeliveryError()
}
