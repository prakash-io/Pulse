import React from 'react'

export function AnalyticsPreview() {
  return (
    <section id="system" className="relative py-28 px-6 z-10">
      <div className="max-w-6xl mx-auto">
        {/* Centered Heading */}
        <div className="flex flex-col items-center text-center mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#161616] border border-[#262626] mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-[#9B8CFF]" />
            <span className="text-[11px] font-mono tracking-wider uppercase text-[#909090]">
              Behavioral Intelligence
            </span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#FFFFFF] max-w-2xl leading-tight">
            See the patterns shaping your progress.
          </h2>
          <p className="text-sm sm:text-base text-[#808080] max-w-lg mt-3">
            Longitudinal telemetry that isolates your highest friction days, completion speed, and bounceback resilience.
          </p>
        </div>

        {/* 2-Column Balanced Matrix */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center rounded-2xl bg-[#0d0d0d] border border-[#222222] p-8 sm:p-10 shadow-xl">
          {/* Left: Key Metrics */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <div>
              <span className="text-xs font-mono text-[#C7F36B] uppercase tracking-wider block mb-2">
                Consistency DNA
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white mb-2">
                High Adherence Profile
              </h3>
              <p className="text-xs sm:text-sm text-[#808080] leading-relaxed">
                Calculated strictly on-device. Zero external profiling or third-party tracking.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[#1c1c1c]">
              <div>
                <span className="text-2xl font-bold font-mono text-white block">94%</span>
                <span className="text-[11px] text-[#707070] font-mono">Adherence</span>
              </div>
              <div>
                <span className="text-2xl font-bold font-mono text-[#C7F36B] block">28d</span>
                <span className="text-[11px] text-[#707070] font-mono">Peak Streak</span>
              </div>
              <div>
                <span className="text-2xl font-bold font-mono text-[#9B8CFF] block">96%</span>
                <span className="text-[11px] text-[#707070] font-mono">Resilience</span>
              </div>
            </div>
          </div>

          {/* Right: 365-Day Matrix */}
          <div className="lg:col-span-7 flex flex-col gap-3">
            <div className="flex justify-between items-center text-xs font-mono text-[#707070]">
              <span>365-Day Longitudinal Matrix</span>
              <span className="text-[#C7F36B] font-semibold">92% Average</span>
            </div>

            <div className="p-4 rounded-xl bg-[#090909] border border-[#1c1c1c]">
              <div className="grid grid-cols-12 gap-1.5">
                {Array.from({ length: 96 }).map((_, i) => (
                  <div
                    key={i}
                    className={`h-3 rounded-xs ${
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

            <div className="flex justify-between text-[11px] font-mono text-[#606060]">
              <span>Jan</span>
              <span>Mar</span>
              <span>Jun</span>
              <span>Sep</span>
              <span>Dec</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default AnalyticsPreview
