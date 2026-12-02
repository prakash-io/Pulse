import React, { lazy, Suspense } from 'react'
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
