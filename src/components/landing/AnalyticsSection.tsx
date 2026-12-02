import React from 'react'
import { Card } from '@/components/ui/Card'

export function AnalyticsSection() {
  return (
    <section id="analytics" className="relative py-28 px-6 z-10">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col items-center text-center mb-16">
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#9B8CFF] mb-2">
            Behavioral Insight
          </span>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#FFFFFF]">
            Understand your patterns.
          </h2>
          <p className="text-xs sm:text-sm text-[#858585] max-w-md mt-2">
            Turn daily actions into visual feedback: heatmaps, streak longevity, and peak performance days.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
          {/* Consistency DNA */}
          <Card className="md:col-span-7 p-6 bg-[#121212] border-[#222222] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="text-[11px] font-mono text-[#C7F36B] uppercase">
                  Diagnostic Profile
                </span>
                <span className="text-[11px] font-mono text-[#707070]">Local Telemetry</span>
              </div>
              <h3 className="text-base font-bold text-white mb-1.5">Consistency DNA</h3>
              <p className="text-xs text-[#858585] leading-relaxed mb-6">
                Identifies optimal execution windows, high-friction days, and recovery resilience.
              </p>

              {/* Minimal Metric Bars */}
              <div className="flex flex-col gap-3 font-mono text-xs">
                <div>
                  <div className="flex justify-between text-[#858585] mb-1 text-[11px]">
                    <span>Morning Completion</span>
                    <span className="text-[#C7F36B]">94%</span>
                  </div>
                  <div className="w-full bg-[#1c1c1c] h-1.5 rounded-full overflow-hidden">
                    <div className="bg-[#C7F36B] h-full w-[94%]" />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[#858585] mb-1 text-[11px]">
                    <span>Midweek Retention</span>
                    <span className="text-[#9B8CFF]">89%</span>
                  </div>
                  <div className="w-full bg-[#1c1c1c] h-1.5 rounded-full overflow-hidden">
                    <div className="bg-[#9B8CFF] h-full w-[89%]" />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-[#858585] mb-1 text-[11px]">
                    <span>Post-miss Recovery</span>
                    <span className="text-[#66BFFF]">96%</span>
                  </div>
                  <div className="w-full bg-[#1c1c1c] h-1.5 rounded-full overflow-hidden">
                    <div className="bg-[#66BFFF] h-full w-[96%]" />
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-3 border-t border-[#1c1c1c] text-[10px] font-mono text-[#606060]">
              Calculated on-device &bull; Zero external profiling
            </div>
          </Card>

          {/* Longitudinal Matrix */}
          <Card className="md:col-span-5 p-6 bg-[#121212] border-[#222222] flex flex-col justify-between">
            <div>
              <span className="text-[11px] font-mono text-[#9B8CFF] uppercase block mb-4">
                Yearly View
              </span>
              <h3 className="text-base font-bold text-white mb-1.5">365-Day Heatmap</h3>
              <p className="text-xs text-[#858585] leading-relaxed mb-6">
                Inspect year-long adherence density at a single glance.
              </p>

              {/* Heatmap Preview Grid */}
              <div className="grid grid-cols-8 gap-1.5 p-3 rounded-xl bg-[#0e0e0e] border border-[#1e1e1e]">
                {Array.from({ length: 32 }).map((_, i) => (
                  <div
                    key={i}
                    className={`h-3 rounded-xs ${
                      i % 7 === 0
                        ? 'bg-[#1c1c1c]'
                        : i % 4 === 0
                        ? 'bg-[#C7F36B]/40'
                        : i % 2 === 0
                        ? 'bg-[#C7F36B]/80'
                        : 'bg-[#C7F36B]'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="mt-6 pt-3 border-t border-[#1c1c1c] flex items-center justify-between text-[11px] font-mono text-[#707070]">
              <span>Active Streak</span>
              <span className="text-white font-bold">28 Consecutive Days</span>
            </div>
          </Card>
        </div>
      </div>
    </section>
  )
}

export default AnalyticsSection
