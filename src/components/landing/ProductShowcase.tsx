import React from 'react'

export function ProductShowcase() {
  return (
    <section id="product" className="relative py-20 px-6 z-10">
      <div className="max-w-6xl mx-auto">
        {/* Centered Heading */}
        <div className="flex flex-col items-center text-center mb-14">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#161616] border border-[#262626] mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B]" />
            <span className="text-[11px] font-mono tracking-wider uppercase text-[#909090]">
              Unified Interface
            </span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#FFFFFF] max-w-2xl leading-tight">
            Your habits, unified in one powerful operating system.
          </h2>
          <p className="text-sm sm:text-base text-[#808080] max-w-lg mt-3">
            Realtime optimistic tracking, fair consistency scoring, and collaborative peer feeds.
          </p>
        </div>

        {/* Mockup Frame with Ambient Halo */}
        <div className="relative rounded-2xl bg-[#0c0c0c] border border-[#242424] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden">
          {/* Window Chrome Header */}
          <div className="bg-[#141414] px-5 py-3 border-b border-[#202020] flex items-center justify-between text-xs text-[#707070]">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-[#242424]" />
              <span className="w-3 h-3 rounded-full bg-[#242424]" />
              <span className="w-3 h-3 rounded-full bg-[#242424]" />
              <span className="ml-4 font-mono text-[11px] text-[#555555]">app.pulse.io/overview</span>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span className="w-2 h-2 rounded-full bg-[#C7F36B] shadow-[0_0_6px_#C7F36B]" />
              <span className="text-[#a0a0a0]">Realtime Synced</span>
            </div>
          </div>

          {/* Interior Dashboard */}
          <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 bg-[#090909]">
            {/* Left 8 Cols: Today's Protocol Flow */}
            <div className="lg:col-span-8 flex flex-col gap-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#1c1c1c]">
                <div>
                  <h3 className="text-base font-bold text-white">Today's Protocol Queue</h3>
                  <span className="text-xs text-[#707070]">4 of 5 habits verified &bull; 80% daily momentum</span>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#C7F36B]/15 text-[#C7F36B] font-mono text-xs font-bold border border-[#C7F36B]/30">
                  28D STREAK 🔥
                </span>
              </div>

              {/* Rows */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#121212] border border-[#202020]">
                  <div className="flex items-center gap-3">
                    <span className="text-lg">📚</span>
                    <div>
                      <div className="text-sm font-semibold text-white">Deep Reading</div>
                      <div className="text-xs text-[#707070] font-mono">Target: 20 pages</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs text-[#C7F36B]">
                    <span>24 / 20 pgs</span>
                    <span className="w-5 h-5 rounded-full bg-[#C7F36B] flex items-center justify-center text-black text-xs font-bold">✓</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#121212] border border-[#202020]">
                  <div className="flex items-center gap-3">
                    <span className="text-lg">⚡</span>
                    <div>
                      <div className="text-sm font-semibold text-white">Zone 2 Aerobic Base</div>
                      <div className="text-xs text-[#707070] font-mono">Target: 45 mins</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs text-[#9B8CFF]">
                    <span>45 / 45 mins</span>
                    <span className="w-5 h-5 rounded-full bg-[#9B8CFF] flex items-center justify-center text-black text-xs font-bold">✓</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#121212] border border-[#202020]">
                  <div className="flex items-center gap-3">
                    <span className="text-lg">💧</span>
                    <div>
                      <div className="text-sm font-semibold text-white">Daily Hydration</div>
                      <div className="text-xs text-[#707070] font-mono">Target: 3.0 Litres</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs text-[#66BFFF]">
                    <span>3.2 / 3.0 L</span>
                    <span className="w-5 h-5 rounded-full bg-[#66BFFF] flex items-center justify-center text-black text-xs font-bold">✓</span>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#121212] border border-[#202020]">
                  <div className="flex items-center gap-3">
                    <span className="text-lg">💻</span>
                    <div>
                      <div className="text-sm font-semibold text-white">Deep Code Sprint</div>
                      <div className="text-xs text-[#707070] font-mono">Target: 90 mins</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs text-[#808080]">
                    <span>60 / 90 mins</span>
                    <span className="w-5 h-5 rounded-full border border-[#333333] flex items-center justify-center text-xs text-[#707070]">...</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right 4 Cols: Matrix & Pod */}
            <div className="lg:col-span-4 flex flex-col justify-between gap-6 py-1">
              {/* Mini Matrix */}
              <div className="p-4 rounded-xl bg-[#121212] border border-[#202020]">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-xs font-mono uppercase text-[#707070]">Consistency Matrix</span>
                  <span className="text-xs font-mono text-[#C7F36B] font-semibold">92% AVG</span>
                </div>
                <div className="grid grid-cols-12 gap-1.5">
                  {Array.from({ length: 48 }).map((_, i) => (
                    <div
                      key={i}
                      className={`h-2.5 rounded-xs ${
                        i % 5 === 0
                          ? 'bg-[#1c1c1c]'
                          : i % 3 === 0
                          ? 'bg-[#C7F36B]/40'
                          : i % 2 === 0
                          ? 'bg-[#C7F36B]/80'
                          : 'bg-[#C7F36B]'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Accountability Pod */}
              <div className="p-4 rounded-xl bg-[#121212] border border-[#202020] flex flex-col gap-3">
                <span className="text-xs font-mono uppercase text-[#707070]">Accountability Pod</span>
                <div className="flex items-center gap-3 text-xs">
                  <span className="w-6 h-6 rounded-full bg-[#9B8CFF]/20 text-[#9B8CFF] flex items-center justify-center text-xs font-bold shrink-0">E</span>
                  <span className="text-[#d0d0d0]">Elena V. reached 21-day streak</span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="w-6 h-6 rounded-full bg-[#C7F36B]/20 text-[#C7F36B] flex items-center justify-center text-xs font-bold shrink-0">M</span>
                  <span className="text-[#d0d0d0]">Marcus finished 10k tempo run</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

export default ProductShowcase
