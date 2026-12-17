import React, { lazy, Suspense } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '@/lib/auth-context'
import Navbar from '@/components/landing/Navbar'
import HeroSection from '@/components/landing/HeroSection'
import ProductShowcase from '@/components/landing/ProductShowcase'
import FeaturesSection from '@/components/landing/FeaturesSection'
import AnalyticsPreview from '@/components/landing/AnalyticsPreview'
import CTASection from '@/components/landing/CTASection'
import Footer from '@/components/landing/Footer'

// 3D particle canvas (fixed background layer)
const ParticleScene = lazy(() => import('@/components/three/ParticleScene'))

export default function LandingPage() {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen bg-[#080808] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-2 border-[#303030] border-t-[#C7F36B] rounded-full animate-spin" />
          <p className="text-[#858585] text-xs font-mono">Checking session...</p>
        </div>
      </div>
    )
  }

  if (user) {
    return <Navigate to="/app" replace />
  }

  return (
    <div className="min-h-screen bg-[#080808] text-[#F5F5F2] relative selection:bg-[#C7F36B]/20 selection:text-white overflow-x-hidden">
      {/* 3D Particle Scene (Fixed Background Layer - Untouched) */}
      <Suspense fallback={null}>
        <ParticleScene />
      </Suspense>

      {/* Floating Top Navigation */}
      <Navbar />

      {/* Main SaaS Flow (Centered, balanced grid width) */}
      <main className="relative z-10 flex flex-col gap-12 sm:gap-20">
        <HeroSection />
        <ProductShowcase />
        <FeaturesSection />
        <AnalyticsPreview />
        <CTASection />
      </main>

      {/* Minimal Footer */}
      <Footer />
    </div>
  )
}
