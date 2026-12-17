import React, { useState } from 'react'
import { Outlet, NavLink, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/lib/auth-context'
import { Avatar } from '@/components/ui/Avatar'
import { cn } from '@/lib/utils'

export default function AppLayout() {
  const { user, loading, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Redirect unauthenticated visitors once session check completes
  React.useEffect(() => {
    if (!loading && !user) {
      navigate('/login', { replace: true })
    }
  }, [loading, user, navigate])

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080808] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-2 border-[#303030] border-t-[#C7F36B] rounded-full animate-spin" />
          <p className="text-[#858585] text-xs font-mono">Verifying session...</p>
        </div>
      </div>
    )
  }

  if (!user) return null

  const isOnboardingRoute = location.pathname === '/app/onboarding'
  if (!user.onboarded && !isOnboardingRoute) {
    return <Navigate to="/app/onboarding" replace />
  }
  if (user.onboarded && isOnboardingRoute) {
    return <Navigate to="/app" replace />
  }

  if (isOnboardingRoute) {
    return (
      <div className="min-h-screen bg-[#080808] text-[#F5F5F2] flex flex-col antialiased">
        <header className="sticky top-0 z-40 px-5 py-4 bg-[#0a0a0a]/90 backdrop-blur-lg border-b border-[#222222] flex items-center justify-between">
          <NavLink to="/app/onboarding" className="flex items-center gap-2.5 group">
            <div className="w-6 h-6 rounded-md bg-[#171717] border border-[#303030] flex items-center justify-center group-hover:border-[#C7F36B] transition-colors">
              <span className="w-2 h-2 rounded-full bg-[#C7F36B] shadow-[0_0_8px_#C7F36B]" />
            </div>
            <span className="font-bold tracking-tight text-base text-[#FFFFFF]">PULSE</span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1c1c1c] text-[#858585] border border-[#2b2b2b]">
              SETUP
            </span>
          </NavLink>

          <button
            type="button"
            onClick={logout}
            className="text-xs font-mono text-[#858585] hover:text-[#FF806B] px-3 py-1.5 rounded-lg hover:bg-[#171717] transition-colors cursor-pointer"
          >
            Save &amp; Log out
          </button>
        </header>

        <main className="flex-1 px-4 sm:px-6 pb-12">
          <Outlet />
        </main>
      </div>
    )
  }

  const navItems = [
    { to: '/app', label: 'Overview', icon: '⚡', exact: true },
    { to: '/app/habits', label: 'My Habits', icon: '🎯' },
    { to: '/app/calendar', label: 'Calendar', icon: '📅' },
    { to: '/app/analytics', label: 'Analytics', icon: '📈' },
    { to: '/app/friends', label: 'Friends', icon: '👥' },
    { to: '/app/communities', label: 'Communities', icon: '🌐' },
    { to: '/app/challenges', label: 'Challenges', icon: '🏆' },
    { to: '/app/focus', label: 'Focus Sprints', icon: '⏱️' },
  ]

  const secondaryNav = [
    { to: '/app/profile', label: 'Profile & Badges', icon: '👤' },
    { to: '/app/settings', label: 'Settings', icon: '⚙️' },
  ]

  return (
    <div className="min-h-screen bg-[#080808] text-[#F5F5F2] flex flex-col md:flex-row antialiased">
      {/* ── Desktop Sidebar Navigation (w-64) ── */}
      <aside className="hidden md:flex flex-col w-64 h-screen sticky top-0 bg-[#0a0a0a] border-r border-[#222222] p-5 justify-between select-none z-30 shrink-0">
        <div className="flex flex-col gap-6">
          {/* Brand Logo */}
          <NavLink to={user ? '/app' : '/'} end className="flex items-center gap-2.5 px-2 py-1 group">
            <div className="w-6 h-6 rounded-md bg-[#171717] border border-[#303030] flex items-center justify-center group-hover:border-[#C7F36B] transition-colors">
              <span className="w-2 h-2 rounded-full bg-[#C7F36B] shadow-[0_0_8px_#C7F36B]" />
            </div>
            <span className="font-bold tracking-tight text-lg text-[#FFFFFF]">PULSE</span>
            <span className="ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1c1c1c] text-[#858585] border border-[#2b2b2b]">
              PRO
            </span>
          </NavLink>

          {/* Primary Navigation */}
          <nav className="flex flex-col gap-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#555555] px-3 mb-1">
              Workspace
            </span>
            {navItems.map((item) => {
              const isActive = item.exact
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to)
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-150',
                    isActive
                      ? 'bg-[#1a1a1a] text-[#C7F36B] border border-[#2e2e2e]'
                      : 'text-[#858585] hover:text-[#FFFFFF] hover:bg-[#141414]'
                  )}
                >
                  <span className="text-base">{item.icon}</span>
                  <span>{item.label}</span>
                </NavLink>
              )
            })}
          </nav>

          {/* Secondary Navigation */}
          <div className="flex flex-col gap-1 pt-2 border-t border-[#1a1a1a]">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#555555] px-3 mb-1">
              Account
            </span>
            {secondaryNav.map((item) => {
              const isActive = location.pathname.startsWith(item.to)
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-150',
                    isActive
                      ? 'bg-[#1a1a1a] text-[#C7F36B] border border-[#2e2e2e]'
                      : 'text-[#858585] hover:text-[#FFFFFF] hover:bg-[#141414]'
                  )}
                >
                  <span className="text-base">{item.icon}</span>
                  <span>{item.label}</span>
                </NavLink>
              )
            })}
          </div>
        </div>

        {/* User Card & Logout */}
        <div className="pt-4 border-t border-[#1c1c1c] flex items-center justify-between">
          <NavLink to="/app/profile" className="flex items-center gap-3 overflow-hidden group">
            <Avatar name={user.displayName || user.username} src={user.avatarUrl} size="sm" status="online" />
            <div className="flex flex-col text-left truncate">
              <span className="text-xs font-semibold text-[#FFFFFF] truncate group-hover:text-[#C7F36B] transition-colors">
                {user.displayName || user.username}
              </span>
              <span className="text-[10px] text-[#707070] font-mono truncate">
                @{user.username}
              </span>
            </div>
          </NavLink>

          <button
            onClick={logout}
            title="Log out"
            className="p-1.5 text-[#707070] hover:text-[#FF806B] rounded-lg hover:bg-[#1a1a1a] transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      </aside>

      {/* ── Mobile Top Header ── */}
      <header className="md:hidden flex items-center justify-between px-5 py-3.5 bg-[#0a0a0a] border-b border-[#222222] sticky top-0 z-40">
        <NavLink to={user ? '/app' : '/'} end className="flex items-center gap-2">
          <div className="w-5 h-5 rounded bg-[#171717] border border-[#303030] flex items-center justify-center">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B]" />
          </div>
          <span className="font-bold tracking-tight text-sm text-[#FFFFFF]">PULSE</span>
        </NavLink>

        <div className="flex items-center gap-3">
          <NavLink to="/app/profile">
            <Avatar name={user.displayName || user.username} src={user.avatarUrl} size="xs" status="online" />
          </NavLink>
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="text-[#858585] hover:text-white p-1"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>
      </header>

      {/* Mobile Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#0e0e0e] border-b border-[#252525] p-4 flex flex-col gap-1 z-40 fixed top-[53px] left-0 right-0 max-h-[80vh] overflow-y-auto">
          {[...navItems, ...secondaryNav].map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-[#858585] hover:text-white hover:bg-[#171717]"
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
          <div className="pt-2 mt-2 border-t border-[#202020]">
            <button
              onClick={() => {
                setMobileMenuOpen(false)
                logout()
              }}
              className="w-full flex items-center gap-3 px-3 py-2 text-sm text-[#FF806B]"
            >
              <span>🚪</span>
              <span>Log out</span>
            </button>
          </div>
        </div>
      )}

      {/* ── Main Scrollable Content Area ── */}
      <main className="flex-1 overflow-y-auto min-h-screen pb-20 md:pb-8">
        <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
          {user.deletionRequestedAt && location.pathname !== '/app/settings' && (
            <div
              role="alert"
              className="mb-6 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 flex flex-wrap items-center justify-between gap-3 text-xs text-[#FFB0A3]"
            >
              <span>
                Your account is scheduled for permanent deletion on{' '}
                <strong className="font-mono">
                  {user.scheduledPurgeAt ? new Date(user.scheduledPurgeAt).toLocaleDateString() : 'upcoming'}
                </strong>
                .
              </span>
              <NavLink
                to="/app/settings"
                className="text-[#C7F36B] font-medium hover:underline"
              >
                Manage or cancel in Settings &rarr;
              </NavLink>
            </div>
          )}
          <Outlet />
        </div>
      </main>

      {/* ── Mobile Bottom Navigation Bar ── */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-[#0a0a0a]/95 backdrop-blur-lg border-t border-[#222222] py-2 px-4 flex justify-around items-center z-40">
        <NavLink
          to="/app"
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-1 text-[10px]', isActive ? 'text-[#C7F36B]' : 'text-[#858585]')
          }
        >
          <span className="text-lg">⚡</span>
          <span>Today</span>
        </NavLink>
        <NavLink
          to="/app/habits"
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-1 text-[10px]', isActive ? 'text-[#C7F36B]' : 'text-[#858585]')
          }
        >
          <span className="text-lg">🎯</span>
          <span>Habits</span>
        </NavLink>
        <NavLink
          to="/app/calendar"
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-1 text-[10px]', isActive ? 'text-[#C7F36B]' : 'text-[#858585]')
          }
        >
          <span className="text-lg">📅</span>
          <span>Calendar</span>
        </NavLink>
        <NavLink
          to="/app/analytics"
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-1 text-[10px]', isActive ? 'text-[#C7F36B]' : 'text-[#858585]')
          }
        >
          <span className="text-lg">📈</span>
          <span>Stats</span>
        </NavLink>
        <NavLink
          to="/app/focus"
          className={({ isActive }) =>
            cn('flex flex-col items-center gap-1 text-[10px]', isActive ? 'text-[#C7F36B]' : 'text-[#858585]')
          }
        >
          <span className="text-lg">⏱️</span>
          <span>Focus</span>
        </NavLink>
      </nav>
    </div>
  )
}
