import React from 'react'

export function FeaturesSection() {
  const features = [
    {
      num: '01',
      tag: 'PROTOCOL',
      title: 'Atomic Tracking Engine',
      desc: 'Track by reps, duration, volume, or reduction caps. Fast optimistic check-ins in under 200ms.',
      accent: 'text-[#C7F36B]',
      chip: '5 tracking modes',
    },
    {
      num: '02',
      tag: 'NETWORK',
      title: 'Accountability Pods',
      desc: 'Small cohorts of 3–6 trusted peers. Peer visibility multiplies habit adherence by 3.4x.',
      accent: 'text-[#9B8CFF]',
      chip: '3.4x multiplier',
    },
    {
      num: '03',
      tag: 'SOVEREIGNTY',
      title: 'Recovery & Ghost Mode',
      desc: 'Smart restarts after missed days without shame. Ghost Mode hides public feeds while keeping personal records.',
      accent: 'text-[#66BFFF]',
      chip: 'Zero shame restart',
    },
  ]

  return (
    <section id="features" className="relative py-28 px-6 z-10">
      <div className="max-w-6xl mx-auto">
        {/* Centered Heading */}
        <div className="flex flex-col items-center text-center mb-20">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#161616] border border-[#262626] mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B]" />
            <span className="text-[11px] font-mono tracking-wider uppercase text-[#909090]">
              The Protocol
            </span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#FFFFFF] max-w-2xl leading-tight">
            Consistency engineered at every layer.
          </h2>
          <p className="text-sm sm:text-base text-[#808080] max-w-lg mt-3">
            Built on behavioral momentum psychology to turn daily effort into permanent habits.
          </p>
        </div>

        {/* 3 Clean Editorial Columns — Modern SaaS layout without heavy boxes */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-10 border-t border-[#1e1e1e]">
          {features.map((f) => (
            <div key={f.num} className="flex flex-col justify-between group">
              <div>
                <div className="flex items-center justify-between mb-6">
                  <span className={`text-2xl font-mono font-bold ${f.accent}`}>
                    {f.num}
                  </span>
                  <span className="text-[10px] font-mono uppercase px-2.5 py-1 rounded-full bg-[#161616] text-[#808080] border border-[#242424]">
                    {f.tag}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white mb-2.5">
                  {f.title}
                </h3>
                <p className="text-sm text-[#808080] leading-relaxed mb-6">
                  {f.desc}
                </p>
              </div>

              <div className="pt-4 border-t border-[#181818] flex items-center justify-between text-xs font-mono text-[#666666]">
                <span>{f.chip}</span>
                <span className="text-[#C7F36B] transition-transform group-hover:translate-x-1">&rarr;</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export default FeaturesSection
