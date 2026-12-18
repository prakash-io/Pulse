import React, { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { AuthRequestError, useAuth } from '@/lib/auth-context'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { SocialAuthButtons } from '@/components/auth/SocialAuthButtons'

export default function LoginPage() {
  const { user, loading: authLoading, providersStatus, login, loginWithGoogle, loginWithGitHub, loginDemo } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [needsVerificationEmail, setNeedsVerificationEmail] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!authLoading && user) {
      navigate('/app', { replace: true })
    }
  }, [authLoading, user, navigate])

  useEffect(() => {
    const provider = searchParams.get('oauth_error')
    const errorCode = searchParams.get('error')
    const errorDesc = searchParams.get('error_description')

    if (!provider && !errorCode) return

    const label = provider ? `${provider}: ` : ''
    if (errorCode === 'email_not_found') {
      setError(
        `Authentication failed (${label}${errorCode}). GitHub did not share an email address — enable "Account permissions -> Email addresses: Read-only" on the GitHub App or make a verified email public.`
      )
    } else if (errorCode === 'account_not_linked' || errorCode === 'email_doesn_t_match') {
      setError(
        `Authentication failed (${label}${errorCode}). An account with this email exists under another login method.`
      )
    } else if (errorCode === 'unable_to_get_user_info') {
      setError(
        `Authentication failed (${label}${errorCode}). Could not exchange the OAuth code or load user profile — verify the provider client secret and callback URL.`
      )
    } else if (errorCode === 'invalid_code') {
      setError(
        `Authentication failed (${label}${errorCode}). Token exchange with ${provider || 'the OAuth provider'} failed — verify the client secret matches the configured Client ID and callback URL.`
      )
    } else if (errorCode === 'state_mismatch' || errorCode === 'state_not_found') {
      setError(
        `Authentication failed (${label}${errorCode}). OAuth state cookie expired or was blocked. Please try again.`
      )
    } else if (errorCode === 'access_denied') {
      setError('Sign-in was cancelled or denied.')
    } else {
      const details = [provider, errorCode, errorDesc].filter(Boolean).join(': ')
      setError(`Authentication failed (${details}). Please try again.`)
    }
  }, [searchParams])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setNeedsVerificationEmail(null)
    setLoading(true)

    try {
      if (!email.trim() || !password) {
        throw new Error('Please enter both email/username and password.')
      }

      await login(email, password)
      navigate('/app')
    } catch (err: any) {
      const isUnverified =
        (err instanceof AuthRequestError &&
          (err.code === 'EMAIL_NOT_VERIFIED' || err.status === 403)) ||
        /not verified|verify your email/i.test(String(err?.message || ''))
      if (isUnverified) {
        setError('Please verify your email address with the 6-digit OTP before logging in.')
        setNeedsVerificationEmail(email.trim().includes('@') ? email.trim().toLowerCase() : '')
      } else {
        setError(err.message || 'Login failed')
      }
    } finally {
      setLoading(false)
    }
  }

  const handleOAuth = async (fn: () => Promise<void>) => {
    setError('')
    setLoading(true)
    try {
      await fn()
    } catch (err: any) {
      setError(err.message || 'OAuth authentication failed')
      setLoading(false)
    }
  }

  const handleQuickDemo = async () => {
    setError('')
    setLoading(true)
    try {
      await loginDemo()
      navigate('/app')
    } catch (err: any) {
      setError(err.message || 'Could not start demo workspace')
    } finally {
      setLoading(false)
    }
  }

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
          <div className="mb-8">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#FFFFFF] mb-2">
              Welcome back
            </h1>
            <p className="text-sm text-[#858585]">
              Resume your streaks and sync with your accountability pods.
            </p>
          </div>

          {error && (
            <div className="p-3 mb-6 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-[#FF806B] flex flex-col gap-2">
              <span>{error}</span>
              {needsVerificationEmail !== null && (
                <Link
                  to={
                    needsVerificationEmail
                      ? `/signup?verify_email=${encodeURIComponent(needsVerificationEmail)}`
                      : '/signup'
                  }
                  className="text-[#C7F36B] hover:underline font-medium w-fit"
                >
                  Verify email with OTP &rarr;
                </Link>
              )}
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
              or continue with email
            </span>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Input
              type="text"
              label="Email or username"
              placeholder="alex@domain.com or alex_builder"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <Input
              type="password"
              label="Password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <Button type="submit" variant="primary" loading={loading} className="w-full mt-2">
              Log in to PULSE
            </Button>
          </form>

          {providersStatus.demoEnabled && (
            <>
              <div className="relative my-6 text-center">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-[#202020]" />
                </div>
                <span className="relative bg-[#080808] px-3 text-xs text-[#606060] uppercase font-mono">
                  or instant access
                </span>
              </div>

              <Button
                type="button"
                variant="secondary"
                onClick={handleQuickDemo}
                loading={loading}
                className="w-full text-xs font-mono"
              >
                One-Click Demo Workspace (Pre-loaded) &rarr;
              </Button>
            </>
          )}

          <p className="mt-8 text-center text-xs text-[#858585]">
            New to PULSE?{' '}
            <Link to="/signup" className="text-[#F5F5F2] hover:text-[#C7F36B] font-medium underline">
              Create an account
            </Link>
          </p>
        </div>

        <div className="text-xs text-[#505050] font-mono flex flex-wrap items-center gap-3">
          <span>PULSE Security Protocol</span>
          <span>&bull;</span>
          <Link to="/privacy" className="hover:text-white">Privacy</Link>
          <Link to="/terms" className="hover:text-white">Terms</Link>
          <Link to="/cookies" className="hover:text-white">Cookies</Link>
          <span>&bull;</span>
          <a href="mailto:contact@pulse-habit.in" className="hover:text-white">contact@pulse-habit.in</a>
        </div>
      </div>

      {/* Right Editorial Showcase Column */}
      <div className="hidden lg:flex w-1/2 bg-[#0d0d0d] border-l border-[#202020] p-16 flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_var(--tw-gradient-stops))] from-[#C7F36B]/5 via-transparent to-transparent pointer-events-none" />

        <div className="flex justify-end">
          <span className="text-xs font-mono text-[#858585] uppercase tracking-widest">
            Consistency Architecture
          </span>
        </div>

        <div className="max-w-md">
          <div className="text-4xl font-extrabold tracking-tight text-[#FFFFFF] mb-6 leading-tight">
            "Your progress is personal. Your consistency is powerful."
          </div>
          <p className="text-sm text-[#858585] leading-relaxed">
            Every log, every rep, every focus block compounds into mathematical momentum. PULSE gives you the feedback loops to never drop the chain.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono text-[#606060]">
          <span>Protected by Cloudflare D1 Isolation</span>
          <span>&bull;</span>
          <span>Ghost Mode Enabled</span>
        </div>
      </div>
    </div>
  )
}
