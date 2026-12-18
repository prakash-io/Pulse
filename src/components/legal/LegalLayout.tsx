import React, { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '@/lib/auth-context'
import { useCookieConsent } from '@/lib/consent-context'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'

interface LegalLayoutProps {
  title: string
  subtitle: string
  version: string
  effectiveDate: string
  revisionDate: string
  children: ReactNode
}

export function LegalLayout({
  title,
  subtitle,
  version,
  effectiveDate,
  revisionDate,
  children,
}: LegalLayoutProps) {
  const { user } = useAuth()
  const { openPreferences } = useCookieConsent()

  const navLinks = [
    { to: '/privacy', label: 'Privacy Policy' },
    { to: '/terms', label: 'Terms of Service' },
    { to: '/cookies', label: 'Cookie Policy' },
  ]

  return (
    <div className="min-h-screen bg-[#080808] text-[#F5F5F2] flex flex-col antialiased">
      <header className="sticky top-0 z-40 pulse-glass bg-[#0a0a0a]/90 backdrop-blur-xl border-b border-[#222222] px-4 sm:px-8 py-3.5">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <Link to={user ? '/app' : '/'} className="flex items-center gap-2.5 group">
            <div className="w-6 h-6 rounded-md bg-[#171717] border border-[#303030] flex items-center justify-center group-hover:border-[#C7F36B] transition-colors">
              <span className="w-2 h-2 rounded-full bg-[#C7F36B] shadow-[0_0_8px_#C7F36B]" />
            </div>
            <span className="font-bold tracking-tight text-sm text-[#FFFFFF]">PULSE</span>
          </Link>

          <nav aria-label="Legal documents" className="flex items-center gap-1.5">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
                    isActive
                      ? 'bg-[#1b2212] text-[#C7F36B] border border-[#C7F36B]/30'
                      : 'text-[#858585] hover:text-white hover:bg-[#161616]'
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link to={user ? '/app' : '/'}>
              <Button variant="secondary" size="sm">
                {user ? 'Back to App' : 'Home'}
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 sm:px-8 py-10 sm:py-14">
        <article className="max-w-4xl mx-auto flex flex-col gap-8">
          <header className="flex flex-col gap-3 pb-6 border-b border-[#222222]">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="lime" size="sm" className="font-mono">
                Version {version}
              </Badge>
              <span className="text-xs font-mono text-[#858585]">
                Effective: {effectiveDate} &bull; Revised: {revisionDate}
              </span>
            </div>
            <h1
              className="text-3xl sm:text-4xl font-extrabold text-white"
              style={{ letterSpacing: '-0.02em', lineHeight: 1.12 }}
            >
              {title}
            </h1>
            <p className="text-sm text-[#A3A3A3] leading-relaxed max-w-2xl">{subtitle}</p>
          </header>

          <div className="flex flex-col gap-8 text-sm text-[#D4D4D4] leading-relaxed">{children}</div>
        </article>
      </main>

      <footer className="border-t border-[#1d1d1d] px-4 sm:px-8 py-6 text-xs text-[#757575]">
        <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span>PULSE Habit</span>
            <span aria-hidden="true">&bull;</span>
            <a
              href="mailto:contact@pulse-habit.in"
              className="text-[#BDBDBD] hover:text-white transition-colors"
            >
              Contact: contact@pulse-habit.in
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/privacy" className="hover:text-white">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-white">
              Terms of Service
            </Link>
            <Link to="/cookies" className="hover:text-white">
              Cookie Policy
            </Link>
            <button
              type="button"
              onClick={openPreferences}
              className="text-[#C7F36B] hover:underline cursor-pointer"
            >
              Cookie Preferences
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
