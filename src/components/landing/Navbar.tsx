import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/lib/auth-context'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/utils'

export function Navbar() {
  const { user } = useAuth()
  const [scrolled, setScrolled] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20)
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <header className="fixed top-0 left-0 right-0 z-50 flex justify-center px-4 py-4 pointer-events-none">
      <div
        className={cn(
          'w-full max-w-6xl rounded-full px-6 py-3 flex items-center justify-between transition-all duration-300 pointer-events-auto',
          scrolled
            ? 'bg-[#101010]/90 backdrop-blur-xl border border-[#2b2b2b] shadow-[0_8px_32px_rgba(0,0,0,0.6)]'
            : 'bg-[#101010]/60 backdrop-blur-md border border-[#222222]'
        )}
      >
        {/* Brand Logo */}
        <Link to={user ? '/app' : '/'} className="flex items-center gap-2.5 group">
          <div className="w-6 h-6 rounded-md bg-[#1a1a1a] border border-[#303030] flex items-center justify-center group-hover:border-[#C7F36B] transition-colors">
            <span className="w-2 h-2 rounded-full bg-[#C7F36B] shadow-[0_0_8px_#C7F36B]" />
          </div>
          <span className="font-bold tracking-tight text-sm text-[#FFFFFF]">
            PULSE
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-8">
          <a
            href="#product"
            className="text-xs font-medium text-[#858585] hover:text-[#FFFFFF] transition-colors"
          >
            Product
          </a>
          <a
            href="#features"
            className="text-xs font-medium text-[#858585] hover:text-[#FFFFFF] transition-colors"
          >
            Features
          </a>
          <a
            href="#system"
            className="text-xs font-medium text-[#858585] hover:text-[#FFFFFF] transition-colors"
          >
            Architecture
          </a>
          <Link
            to="/app"
            className="text-xs font-medium text-[#858585] hover:text-[#FFFFFF] transition-colors"
          >
            Workspace
          </Link>
        </nav>

        {/* CTA Actions */}
        <div className="hidden md:flex items-center gap-3">
          {user ? (
            <Link to="/app">
              <Button variant="primary" size="sm" className="rounded-full text-xs px-5 py-2 h-8 font-semibold">
                Dashboard
              </Button>
            </Link>
          ) : (
            <>
              <Link to="/login">
                <button className="text-xs font-medium text-[#858585] hover:text-white px-3 py-1.5 transition-colors cursor-pointer">
                  Log in
                </button>
              </Link>
              <Link to="/signup">
                <Button variant="primary" size="sm" className="rounded-full text-xs px-5 py-2 h-8 font-semibold">
                  Get started
                </Button>
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="md:hidden text-[#858585] hover:text-white p-1"
          aria-label="Toggle menu"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            {mobileMenuOpen ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed top-16 left-4 right-4 bg-[#121212] border border-[#2a2a2a] rounded-2xl p-5 flex flex-col gap-3 shadow-2xl pointer-events-auto">
          <a
            href="#product"
            onClick={() => setMobileMenuOpen(false)}
            className="text-sm text-[#858585] hover:text-white py-1"
          >
            Product
          </a>
          <a
            href="#features"
            onClick={() => setMobileMenuOpen(false)}
            className="text-sm text-[#858585] hover:text-white py-1"
          >
            Features
          </a>
          <div className="pt-3 border-t border-[#202020] flex gap-2">
            {user ? (
              <Link to="/app" className="flex-1" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="primary" size="sm" className="w-full">
                  Dashboard
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login" className="flex-1" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="secondary" size="sm" className="w-full">
                    Log in
                  </Button>
                </Link>
                <Link to="/signup" className="flex-1" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="primary" size="sm" className="w-full">
                    Get started
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

export default Navbar
