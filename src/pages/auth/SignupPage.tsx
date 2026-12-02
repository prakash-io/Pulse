import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '@/lib/auth-context'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { seedDemoData } from '@/lib/seed-data'

export default function SignupPage() {
  const { signup } = useAuth()
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      if (!username || !email || !password) {
        throw new Error('Please complete all fields.')
      }

      if (password.length < 6) {
        throw new Error('Password must be at least 6 characters.')
      }

      await signup(email, password, username)

      // Seed with initial realistic habits
      const stored = localStorage.getItem('pulse_user')
      if (stored) {
        const u = JSON.parse(stored)
        seedDemoData(u.id)
      }

      navigate('/app')
    } catch (err: any) {
      setError(err.message || 'Signup failed')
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
              Create your account
            </h1>
            <p className="text-sm text-[#858585]">
              Begin your consistency journey with atomic habits and accountability.
            </p>
          </div>

          {error && (
            <div className="p-3 mb-6 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-[#FF806B]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Input
              label="Username"
              placeholder="e.g. alex_builder"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />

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
              label="Password (min 6 chars)"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <Button type="submit" variant="primary" loading={loading} className="w-full mt-2">
              Start building with PULSE
            </Button>
          </form>

          <p className="mt-8 text-center text-xs text-[#858585]">
            Already have an account?{' '}
            <Link to="/login" className="text-[#F5F5F2] hover:text-[#C7F36B] font-medium underline">
              Log in
            </Link>
          </p>
        </div>

        <div className="text-xs text-[#505050] font-mono">
          Terms &bull; Privacy &bull; Zero Third-Party Ad Cookies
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
