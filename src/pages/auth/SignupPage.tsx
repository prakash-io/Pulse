import React, { useState, useEffect, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthRequestError, useAuth } from '@/lib/auth-context'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons'

const OTP_LENGTH = 6

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds)
  const mins = Math.floor(clamped / 60)
  const secs = clamped % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export default function SignupPage() {
  const {
    user,
    loading: authLoading,
    registerWithOtp,
    verifyEmailOtp,
    resendEmailOtp,
    loginWithGoogle,
    loginWithGitHub,
  } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [fullName, setFullName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [step, setStep] = useState<'register' | 'verify'>('register')
  const [pendingEmail, setPendingEmail] = useState('')
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(OTP_LENGTH).fill(''))
  const [expirySeconds, setExpirySeconds] = useState(300)
  const [cooldownSeconds, setCooldownSeconds] = useState(0)

  const [error, setError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)
  const [verified, setVerified] = useState(false)

  const digitRefs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    if (!authLoading && user && !verified) {
      navigate('/app', { replace: true })
    }
  }, [authLoading, user, verified, navigate])

  useEffect(() => {
    const verifyEmailParam = searchParams.get('verify_email')?.trim().toLowerCase()
    if (verifyEmailParam && step === 'register') {
      setEmail(verifyEmailParam)
      setPendingEmail(verifyEmailParam)
      setStep('verify')
      setExpirySeconds(300)
      setCooldownSeconds(0)
      setStatusMessage(
        `Enter your 6-digit verification code for ${verifyEmailParam}, or click Resend OTP below.`
      )
    }
  }, [searchParams, step])

  useEffect(() => {
    if (step !== 'verify') return
    const timer = window.setInterval(() => {
      setExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0))
      setCooldownSeconds((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [step])

  useEffect(() => {
    if (step === 'verify') {
      const id = window.setTimeout(() => {
        digitRefs.current[0]?.focus()
      }, 40)
      return () => window.clearTimeout(id)
    }
  }, [step])

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    setError('')
    setStatusMessage('')
    setLoading(true)

    try {
      const trimmedName = fullName.trim()
      const trimmedEmail = email.trim().toLowerCase()
      const trimmedUsername = username.trim()

      if (trimmedName.length < 2) {
        throw new Error('Please enter your full name (at least 2 characters).')
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        throw new Error('Please enter a valid email address.')
      }

      if (trimmedUsername && !/^[a-zA-Z0-9_]{3,30}$/.test(trimmedUsername)) {
        throw new Error('Username must be 3-30 characters (letters, numbers, underscores).')
      }

      if (password.length < 8) {
        throw new Error('Password must be at least 8 characters.')
      }

      if (password !== confirmPassword) {
        throw new Error('Passwords do not match.')
      }

      const result = await registerWithOtp({
        name: trimmedName,
        email: trimmedEmail,
        password,
        confirmPassword,
        ...(trimmedUsername ? { username: trimmedUsername } : {}),
      })

      setPendingEmail(result.email)
      setOtpDigits(Array(OTP_LENGTH).fill(''))
      setExpirySeconds(result.expiresInSeconds)
      setCooldownSeconds(result.cooldownSeconds)
      setStatusMessage(`We sent a 6-digit verification code to ${result.email}.`)
      setStep('verify')
    } catch (err: unknown) {
      if (err instanceof AuthRequestError && err.retryAfterSeconds) {
        setCooldownSeconds(err.retryAfterSeconds)
      }
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  const submitOtp = async (codeOverride?: string) => {
    if (loading || verified) return
    const otp = codeOverride ?? otpDigits.join('')
    if (!/^\d{6}$/.test(otp)) {
      setError('Please enter all 6 digits of your verification code.')
      return
    }
    if (expirySeconds <= 0) {
      setError('Your verification code has expired. Please request a new code.')
      return
    }

    setError('')
    setStatusMessage('')
    setLoading(true)

    try {
      await verifyEmailOtp(pendingEmail, otp)
      setVerified(true)
      setStatusMessage('Email verified. Activating your Pulse workspace...')
      window.setTimeout(() => {
        navigate('/app', { replace: true })
      }, 650)
    } catch (err: unknown) {
      if (err instanceof AuthRequestError && err.retryAfterSeconds) {
        setCooldownSeconds(err.retryAfterSeconds)
      }
      setError(err instanceof Error ? err.message : 'Verification failed')
      setOtpDigits(Array(OTP_LENGTH).fill(''))
      window.setTimeout(() => {
        digitRefs.current[0]?.focus()
      }, 20)
    } finally {
      setLoading(false)
    }
  }

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    await submitOtp()
  }

  const handleResendOtp = async () => {
    if (resending || cooldownSeconds > 0 || !pendingEmail) return
    setError('')
    setStatusMessage('')
    setResending(true)

    try {
      const res = await resendEmailOtp(pendingEmail)
      setOtpDigits(Array(OTP_LENGTH).fill(''))
      setCooldownSeconds(res.cooldownSeconds)
      setExpirySeconds(res.expiresInSeconds)
      setStatusMessage(
        res.message || `A fresh 6-digit verification code was sent to ${pendingEmail}.`
      )
      window.setTimeout(() => {
        digitRefs.current[0]?.focus()
      }, 20)
    } catch (err: unknown) {
      if (err instanceof AuthRequestError && err.retryAfterSeconds) {
        setCooldownSeconds(err.retryAfterSeconds)
      }
      setError(err instanceof Error ? err.message : 'Could not resend verification code')
    } finally {
      setResending(false)
    }
  }

  const handleChangeEmail = () => {
    setError('')
    setStatusMessage('')
    setOtpDigits(Array(OTP_LENGTH).fill(''))
    setStep('register')
  }

  const handleDigitChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, '')
    if (!cleaned) {
      setOtpDigits((prev) => {
        const next = [...prev]
        next[index] = ''
        return next
      })
      return
    }

    // Handle multi-digit paste or OS one-time-code autofill inside an input
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, OTP_LENGTH).split('')
      const next = Array(OTP_LENGTH).fill('')
      chars.forEach((ch, i) => {
        next[i] = ch
      })
      setOtpDigits(next)
      const targetIndex = Math.min(chars.length, OTP_LENGTH - 1)
      digitRefs.current[targetIndex]?.focus()
      return
    }

    setOtpDigits((prev) => {
      const next = [...prev]
      next[index] = cleaned
      return next
    })
    if (index < OTP_LENGTH - 1) {
      digitRefs.current[index + 1]?.focus()
    }
  }

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (otpDigits[index]) {
        setOtpDigits((prev) => {
          const next = [...prev]
          next[index] = ''
          return next
        })
      } else if (index > 0) {
        e.preventDefault()
        setOtpDigits((prev) => {
          const next = [...prev]
          next[index - 1] = ''
          return next
        })
        digitRefs.current[index - 1]?.focus()
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault()
      digitRefs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      e.preventDefault()
      digitRefs.current[index + 1]?.focus()
    }
  }

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH)
    if (!pasted) return
    const next = Array(OTP_LENGTH).fill('')
    pasted.split('').forEach((ch, i) => {
      next[i] = ch
    })
    setOtpDigits(next)
    digitRefs.current[Math.min(pasted.length, OTP_LENGTH - 1)]?.focus()
  }

  const handleOAuth = async (fn: () => Promise<void>) => {
    setError('')
    setStatusMessage('')
    setLoading(true)
    try {
      await fn()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'OAuth authentication failed')
      setLoading(false)
    }
  }

  const isOtpComplete = otpDigits.every((d) => /^\d$/.test(d))

  return (
    <div className="min-h-screen bg-[#080808] flex">
      {/* Left Form Column */}
      <div className="w-full lg:w-1/2 flex flex-col justify-between p-8 sm:p-12 md:p-16 z-10">
        <Link to={user ? '/app' : '/'} className="flex items-center gap-2 group w-fit">
          <div className="w-6 h-6 rounded bg-[#171717] border border-[#303030] flex items-center justify-center group-hover:border-[#C7F36B] transition-colors">
            <span className="w-2 h-2 rounded-full bg-[#C7F36B]" />
          </div>
          <span className="font-bold tracking-tight text-lg text-[#FFFFFF]">PULSE</span>
        </Link>

        <div className="max-w-sm w-full mx-auto my-auto py-12">
          {step === 'register' ? (
            <>
              <div className="mb-8">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#FFFFFF] mb-2">
                  Create your account
                </h1>
                <p className="text-sm text-[#858585]">
                  Begin your consistency journey with atomic habits and accountability.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 mb-6 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-[#FF806B]"
                >
                  {error}
                </div>
              )}

              <div className="mb-6">
                <SocialAuthButtons
                  onGoogle={() => handleOAuth(loginWithGoogle)}
                  onGitHub={() => handleOAuth(loginWithGitHub)}
                  disabled={loading}
                />
              </div>

              <div className="relative mb-6 text-center">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[#202020]" />
                </div>
                <span className="relative bg-[#080808] px-3 text-xs text-[#606060] uppercase font-mono">
                  or sign up with email
                </span>
              </div>

              <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-4">
                <Input
                  label="Full name"
                  placeholder="Alex Rivera"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />

                <Input
                  label="Username (optional)"
                  placeholder="e.g. alex_builder"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />

                <Input
                  type="email"
                  label="Email address"
                  placeholder="alex@domain.com"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />

                <Input
                  type="password"
                  label="Password (min 8 chars)"
                  placeholder="••••••••"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />

                <Input
                  type="password"
                  label="Confirm password"
                  placeholder="••••••••"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  error={
                    confirmPassword && confirmPassword !== password
                      ? 'Passwords do not match'
                      : undefined
                  }
                  required
                />

                <Button type="submit" variant="primary" loading={loading} className="w-full mt-2">
                  Continue with Email Verification
                </Button>
              </form>

              <p className="mt-8 text-center text-xs text-[#858585]">
                Already have an account?{' '}
                <Link to="/login" className="text-[#F5F5F2] hover:text-[#C7F36B] font-medium underline">
                  Log in
                </Link>
              </p>
            </>
          ) : (
            <>
              <div className="mb-6">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#C7F36B] mb-2">
                  Email Security Check
                </span>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#FFFFFF] mb-2">
                  Verify your email
                </h1>
                <p className="text-sm text-[#858585] leading-relaxed">
                  Enter the 6-digit verification code sent to{' '}
                  <span className="text-[#F5F5F2] font-medium break-all">{pendingEmail}</span>.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="p-3 mb-5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-[#FF806B]"
                >
                  {error}
                </div>
              )}

              {statusMessage && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`p-3 mb-5 rounded-xl border text-xs ${
                    verified
                      ? 'bg-[#C7F36B]/15 border-[#C7F36B]/40 text-[#E8FFAF]'
                      : 'bg-[#141414] border-[#282828] text-[#D4D4D4]'
                  }`}
                >
                  {statusMessage}
                </div>
              )}

              <form onSubmit={handleVerifySubmit} className="flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#D4D4D4]">6-digit code</span>
                    <span
                      className={`font-mono ${
                        expirySeconds <= 60 ? 'text-[#FF806B]' : 'text-[#858585]'
                      }`}
                    >
                      {expirySeconds > 0
                        ? `Expires in ${formatCountdown(expirySeconds)}`
                        : 'Code expired'}
                    </span>
                  </div>

                  <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                    {otpDigits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => {
                          digitRefs.current[index] = el
                        }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={index === 0 ? OTP_LENGTH : 1}
                        autoComplete={index === 0 ? 'one-time-code' : 'off'}
                        aria-label={`Verification digit ${index + 1} of ${OTP_LENGTH}`}
                        value={digit}
                        disabled={loading || verified}
                        onChange={(e) => handleDigitChange(index, e.target.value)}
                        onKeyDown={(e) => handleDigitKeyDown(index, e)}
                        onPaste={handleOtpPaste}
                        className="h-12 sm:h-14 w-full rounded-xl bg-[#121212] border border-[#2b2b2b] text-center text-lg sm:text-xl font-mono font-bold text-[#FFFFFF] focus:outline-none focus:border-[#C7F36B] focus:ring-2 focus:ring-[#C7F36B]/25 transition-colors motion-reduce:transition-none disabled:opacity-50"
                      />
                    ))}
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  loading={loading}
                  disabled={!isOtpComplete || expirySeconds <= 0 || verified}
                  className="w-full"
                >
                  {verified ? 'Verified — Opening Workspace...' : 'Verify Email'}
                </Button>
              </form>

              <div className="mt-6 pt-5 border-t border-[#1c1c1c] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={resending}
                  disabled={cooldownSeconds > 0 || loading || verified}
                  onClick={handleResendOtp}
                >
                  {cooldownSeconds > 0
                    ? `Resend OTP in ${cooldownSeconds}s`
                    : 'Resend OTP'}
                </Button>

                <button
                  type="button"
                  onClick={handleChangeEmail}
                  disabled={loading || resending || verified}
                  className="text-xs text-[#858585] hover:text-[#FFFFFF] underline text-left sm:text-right cursor-pointer disabled:opacity-40"
                >
                  Change email address
                </button>
              </div>
            </>
          )}
        </div>

        <div className="text-xs text-[#505050] font-mono flex flex-wrap items-center gap-3">
          <Link to="/terms" className="hover:text-white">Terms</Link>
          <span>&bull;</span>
          <Link to="/privacy" className="hover:text-white">Privacy</Link>
          <span>&bull;</span>
          <Link to="/cookies" className="hover:text-white">Cookies</Link>
          <span>&bull;</span>
          <a href="mailto:contact@pulse-habit.in" className="hover:text-white">contact@pulse-habit.in</a>
        </div>
      </div>

      {/* Right Editorial Showcase Column */}
      <div className="hidden lg:flex w-1/2 bg-[#0d0d0d] border-l border-[#202020] p-16 flex-col justify-between relative overflow-hidden">
        <div className="flex justify-end">
          <span className="text-xs font-mono text-[#C7F36B] uppercase tracking-widest">
            Join 12,000+ Habit Engineers
          </span>
        </div>

        <div className="max-w-md">
          <div className="text-4xl font-extrabold tracking-tight text-[#FFFFFF] mb-6 leading-tight">
            "We don't rise to the level of our goals. We fall to the level of our systems."
          </div>
          <p className="text-sm text-[#858585] leading-relaxed">
            PULSE equips you with custom scheduling, automatic rest days, recovery modes, and cohort accountability pods.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono text-[#606060]">
          <span>Stanford &bull; MIT &bull; Berkeley &bull; Tech Guilds</span>
        </div>
      </div>
    </div>
  )
}
