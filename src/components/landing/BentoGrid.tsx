import React from 'react'

export function BentoGrid() {
  return (
    <section id="features" className="relative py-24 px-6 z-10">
      <div className="max-w-6xl mx-auto">
        {/* Centered Section Header */}
        <div className="flex flex-col items-center text-center mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#161616] border border-[#262626] mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-[#9B8CFF]" />
            <span className="text-[11px] font-mono tracking-wider uppercase text-[#909090]">
              System Architecture
            </span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#FFFFFF] max-w-2xl leading-tight">
            Engineered for compounding momentum.
          </h2>
          <p className="text-sm sm:text-base text-[#808080] max-w-lg mt-3">
            Every feature is designed from behavioral psychology to turn daily effort into permanent habits.
          </p>
        </div>

        {/* Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Card 1 (Span 7) - Atomic Tracking Engine */}
          <div className="md:col-span-7 rounded-2xl bg-gradient-to-b from-[#141414] to-[#0d0d0d] border border-[#222222] p-8 flex flex-col justify-between hover:border-[#333333] transition-all">
            <div className="mb-8">
              <span className="text-xs font-mono font-semibold text-[#C7F36B] uppercase tracking-wider block mb-2">
                01 &bull; Execution Protocol
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white mb-2">
                Atomic Tracking Engine
              </h3>
              <p className="text-xs sm:text-sm text-[#808080] leading-relaxed max-w-md">
                5 customizable tracking modes tailored to how you actually live: Boolean, Count, Duration, Quantity, and Reduction thresholds.
              </p>
            </div>

            {/* Visual Micro-Widget */}
            <div className="flex flex-wrap gap-2 pt-4 border-t border-[#1a1a1a]">
              <span className="px-3 py-1 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] text-xs font-mono text-[#C7F36B]">
                ✓ Boolean
              </span>
              <span className="px-3 py-1 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] text-xs font-mono text-[#9B8CFF]">
                ⏱ Duration (mins)
              </span>
              <span className="px-3 py-1 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] text-xs font-mono text-[#66BFFF]">
                📊 Count (reps)
              </span>
              <span className="px-3 py-1 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] text-xs font-mono text-[#FF806B]">
                💧 Quantity (litres)
              </span>
              <span className="px-3 py-1 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] text-xs font-mono text-white">
                📉 Reduction (cap)
              </span>
            </div>
          </div>

          {/* Card 2 (Span 5) - Accountability Pods */}
          <div className="md:col-span-5 rounded-2xl bg-gradient-to-b from-[#141414] to-[#0d0d0d] border border-[#222222] p-8 flex flex-col justify-between hover:border-[#333333] transition-all">
            <div className="mb-6">
              <span className="text-xs font-mono font-semibold text-[#9B8CFF] uppercase tracking-wider block mb-2">
                02 &bull; Social Physics
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white mb-2">
                Accountability Pods
              </h3>
              <p className="text-xs sm:text-sm text-[#808080] leading-relaxed">
                Small circles of 3–6 trusted peers. Peer visibility multiplies habit adherence by 3.4x without toxic vanity metrics.
              </p>
            </div>

            {/* Visual Pod Badge */}
            <div className="p-4 rounded-xl bg-[#121212] border border-[#202020] flex items-center justify-between">
              <div className="flex -space-x-2">
                <span className="w-8 h-8 rounded-full bg-[#C7F36B] text-black font-bold flex items-center justify-center text-xs ring-2 ring-[#0c0c0c]">
                  Y
                </span>
                <span className="w-8 h-8 rounded-full bg-[#9B8CFF] text-black font-bold flex items-center justify-center text-xs ring-2 ring-[#0c0c0c]">
                  E
                </span>
                <span className="w-8 h-8 rounded-full bg-[#66BFFF] text-black font-bold flex items-center justify-center text-xs ring-2 ring-[#0c0c0c]">
                  M
                </span>
              </div>
              <span className="text-xs font-mono text-[#C7F36B] font-semibold">
                3.4x Multiplier 🔥
              </span>
            </div>
          </div>

          {/* Card 3 (Span 5) - Recovery Mode & Ghost Mode */}
          <div className="md:col-span-5 rounded-2xl bg-gradient-to-b from-[#141414] to-[#0d0d0d] border border-[#222222] p-8 flex flex-col justify-between hover:border-[#333333] transition-all">
            <div className="mb-6">
              <span className="text-xs font-mono font-semibold text-[#66BFFF] uppercase tracking-wider block mb-2">
                03 &bull; Behavioral Psychology
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white mb-2">
                Recovery & Ghost Mode
              </h3>
              <p className="text-xs sm:text-sm text-[#808080] leading-relaxed">
                Missed days trigger a gentle calibrated restart. Ghost Mode lets you mute public feeds while preserving verified personal records.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#121212] border border-[#202020] flex items-center justify-between font-mono text-xs">
              <span className="text-[#a0a0a0]">Bounceback Resilience</span>
              <span className="text-[#66BFFF] font-bold">96% Retained</span>
            </div>
          </div>

          {/* Card 4 (Span 7) - Consistency DNA & 365-Day Density */}
          <div className="md:col-span-7 rounded-2xl bg-gradient-to-b from-[#141414] to-[#0d0d0d] border border-[#222222] p-8 flex flex-col justify-between hover:border-[#333333] transition-all">
            <div className="mb-6">
              <span className="text-xs font-mono font-semibold text-[#FF806B] uppercase tracking-wider block mb-2">
                04 &bull; Longitudinal Insights
              </span>
              <h3 className="text-xl sm:text-2xl font-bold text-white mb-2">
                Consistency DNA & Heatmaps
              </h3>
              <p className="text-xs sm:text-sm text-[#808080] leading-relaxed max-w-md">
                Continuous telemetry isolates your peak momentum windows, highest friction days, and multi-month momentum waves.
              </p>
            </div>

            {/* Visual Heatmap Grid */}
            <div className="p-4 rounded-xl bg-[#121212] border border-[#202020]">
              <div className="flex justify-between items-center mb-2.5 text-xs font-mono text-[#707070]">
                <span>365-Day Longitudinal Matrix</span>
                <span className="text-[#C7F36B]">92% Consistency</span>
              </div>
              <div className="grid grid-cols-12 gap-1.5">
                {Array.from({ length: 84 }).map((_, i) => (
                  <div
                    key={i}
                    className={`h-2.5 rounded-xs ${
                      i % 7 === 0
                        ? 'bg-[#1c1c1c]'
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
          </div>
        </div>
      </div>
    </section>
  )
}

export default BentoGrid
