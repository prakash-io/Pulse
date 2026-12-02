import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/lib/auth-context'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { seedDemoData } from '@/lib/seed-data'

export default function LoginPage() {
  const { login, signup } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (!email || !password) {
        throw new Error('Please enter both email and password.')
      }

      try {
        await login(email, password)
      } catch {
        // If account does not exist in local demo, auto-create and seed demo data for an effortless seamless experience
        const username = email.split('@')[0] || 'Member'
        await signup(email, password, username)
        const stored = localStorage.getItem('pulse_user')
        if (stored) {
          const u = JSON.parse(stored)
          seedDemoData(u.id)
        }
      }

      navigate('/app')
    } catch (err: any) {
      setError(err.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  const handleQuickDemo = async () => {
    setLoading(true)
    try {
      const demoEmail = 'alex@pulse.dev'
      const demoPass = 'password123'
      try {
        await login(demoEmail, demoPass)
      } catch {
        await signup(demoEmail, demoPass, 'alex_builder')
        const stored = localStorage.getItem('pulse_user')
        if (stored) {
          const u = JSON.parse(stored)
          seedDemoData(u.id)
        }
      }
      navigate('/app')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#080808] flex">
      {/* Left Form Column */}
      <div className="w-full lg:w-1/2 flex flex-col justify-between p-8 sm:p-12 md:p-16 z-10">
        <Link to="/" className="flex items-center gap-2 group w-fit">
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
            <div className="p-3 mb-6 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-[#FF806B]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Input
              type="email"
              label="Email address"
              placeholder="alex@domain.com"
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

          <p className="mt-8 text-center text-xs text-[#858585]">
            New to PULSE?{' '}
            <Link to="/signup" className="text-[#F5F5F2] hover:text-[#C7F36B] font-medium underline">
              Create an account
            </Link>
          </p>
        </div>

        <div className="text-xs text-[#505050] font-mono">
          PULSE Security Protocol &bull; Zero Password Tracking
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
          <span>Protected by Row Level Security</span>
          <span>&bull;</span>
          <span>Ghost Mode Enabled</span>
        </div>
      </div>
    </div>
  )
}
