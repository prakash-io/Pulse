import React from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/Button'

export function CTASection() {
  return (
    <section className="relative py-32 px-6 z-10 text-center">
      {/* Ambient background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[250px] bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#C7F36B]/15 via-transparent to-transparent blur-3xl pointer-events-none" />

      <div className="max-w-2xl mx-auto flex flex-col items-center relative z-10">
        <h2 className="text-4xl sm:text-6xl font-black tracking-tight text-[#FFFFFF] mb-4 leading-tight">
          Make consistency <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-b from-[#FFFFFF] via-[#d0d0d0] to-[#707070]">
            your advantage.
          </span>
        </h2>

        <p className="text-sm sm:text-base text-[#858585] max-w-md mb-8 leading-relaxed">
          Join thousands of builders, researchers, and endurance athletes building habits that stick.
        </p>

        <Link to="/signup">
          <Button variant="primary" size="lg" className="rounded-full px-8 h-12 text-sm font-semibold shadow-[0_0_24px_rgba(199,243,107,0.25)]">
            Start building for free &rarr;
          </Button>
        </Link>
      </div>
    </section>
  )
}

export default CTASection
