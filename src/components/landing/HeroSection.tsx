import React from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'

export function HeroSection() {
  return (
    <section className="relative min-h-[82vh] flex flex-col items-center justify-center text-center px-6 pt-32 pb-16 z-10">
      {/* Ambient Radial Gradient Halo */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#C7F36B]/15 via-[#C7F36B]/5 to-transparent blur-3xl pointer-events-none" />

      {/* Pill Badge */}
      <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#141414] border border-[#2b2b2b] mb-8 shadow-sm">
        <span className="w-2 h-2 rounded-full bg-[#C7F36B] shadow-[0_0_8px_#C7F36B]" />
        <span className="text-xs font-mono tracking-wider uppercase text-[#a0a0a0]">
          PULSE &bull; Social Habit Protocol
        </span>
      </div>

      {/* Hero Headline */}
      <h1 className="text-5xl sm:text-7xl lg:text-8xl font-black tracking-[-0.035em] text-[#FFFFFF] max-w-4xl leading-[1.04] mb-6 select-none">
        Small actions. <br />
        <span className="text-transparent bg-clip-text bg-gradient-to-b from-[#FFFFFF] via-[#d0d0d0] to-[#707070]">
          Extraordinary momentum.
        </span>
      </h1>

      {/* Subtitle */}
      <p className="text-base sm:text-lg text-[#8a8a8a] max-w-xl font-normal leading-relaxed mb-9">
        The social habit-building platform. Architect atomic routines, build streaks with friends, and unlock your Consistency DNA.
      </p>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row items-center gap-4">
        <Link to="/signup">
          <Button variant="primary" size="lg" className="rounded-full px-8 h-12 text-sm font-semibold shadow-[0_0_24px_rgba(199,243,107,0.25)]">
            Start building for free
          </Button>
        </Link>
        <a href="#product">
          <Button variant="secondary" size="lg" className="rounded-full px-8 h-12 text-sm font-medium">
            Explore Workspace &rarr;
          </Button>
        </a>
      </div>
    </section>
  )
}

export default HeroSection
