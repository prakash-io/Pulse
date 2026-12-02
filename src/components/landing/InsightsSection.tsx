import React from 'react'

export function InsightsSection() {
  return (
    <section id="analytics" className="relative py-28 px-6 z-10">
      <div className="max-w-5xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left: Minimal Typography & Metrics (No heavy boxes) */}
          <div className="lg:col-span-6 flex flex-col gap-6">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-widest text-[#9B8CFF] block mb-3">
                Insights
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight">
                See the progress you couldn't see before.
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#858585] leading-relaxed max-w-md">
              PULSE maps daily actions into longitudinal momentum. Identify your most resilient days, completion speed, and drop-off risks.
            </p>

            {/* Inline Stats */}
            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-[#1c1c1c]">
              <div>
                <span className="text-2xl font-bold font-mono text-white">94%</span>
                <span className="text-[11px] text-[#707070] block mt-0.5">Adherence rate</span>
              </div>
              <div>
                <span className="text-2xl font-bold font-mono text-[#C7F36B]">3.4x</span>
                <span className="text-[11px] text-[#707070] block mt-0.5">Pod multiplier</span>
              </div>
              <div>
                <span className="text-2xl font-bold font-mono text-[#9B8CFF]">0%</span>
                <span className="text-[11px] text-[#707070] block mt-0.5">Vanity bias</span>
              </div>
            </div>
          </div>

          {/* Right: Clean 365-Day Matrix (Frameless, integrated directly into canvas) */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="flex justify-between items-center text-[11px] font-mono text-[#707070]">
              <span>365-Day Activity Density</span>
              <span className="text-[#C7F36B]">92% Consistency</span>
            </div>

            <div className="p-4 rounded-xl bg-[#101010]/90 border border-[#202020]">
              <div className="grid grid-cols-12 gap-1.5">
                {Array.from({ length: 96 }).map((_, i) => (
                  <div
                    key={i}
                    className={`h-2.5 rounded-xs transition-colors ${
                      i % 7 === 0
                        ? 'bg-[#181818]'
                        : i % 4 === 0
                        ? 'bg-[#C7F36B]/30'
                        : i % 2 === 0
                        ? 'bg-[#C7F36B]/70'
                        : 'bg-[#C7F36B]'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex justify-between text-[10px] font-mono text-[#606060]">
              <span>Jan</span>
              <span>Apr</span>
              <span>Jul</span>
              <span>Oct</span>
              <span>Dec</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default InsightsSection
