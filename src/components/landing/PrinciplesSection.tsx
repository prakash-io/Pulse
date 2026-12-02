import React from 'react'

export function PrinciplesSection() {
  const items = [
    {
      num: '01',
      title: 'Atomic Tracking',
      desc: 'Track by reps, duration, or volume. Fast optimistic check-ins in under 200ms.',
    },
    {
      num: '02',
      title: 'Recovery Mode',
      desc: 'Missed a day? Smart restarts and target adjustments keep momentum without shame.',
    },
    {
      num: '03',
      title: 'Accountability Pods',
      desc: 'Small circles of 3–6 peers. Research shows peer presence multiplies consistency 3.4x.',
    },
    {
      num: '04',
      title: 'Ghost Mode',
      desc: 'Full privacy sovereignty. Keep sensitive habits private while sharing athletic milestones.',
    },
  ]

  return (
    <section id="philosophy" className="relative py-28 px-6 z-10">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="mb-16">
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C7F36B] block mb-3">
            Principles
          </span>
          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-white max-w-xl leading-tight">
            Consistency is a system, <br />
            <span className="text-[#858585]">not willpower.</span>
          </h2>
        </div>

        {/* 4 Clean Editorial Columns — No Cards / No Heavy Boxes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 pt-8 border-t border-[#1f1f1f]">
          {items.map((item) => (
            <div key={item.num} className="flex flex-col gap-2">
              <span className="text-xs font-mono text-[#C7F36B] font-semibold">
                {item.num}
              </span>
              <h3 className="text-sm font-semibold text-white tracking-tight">
                {item.title}
              </h3>
              <p className="text-xs text-[#858585] leading-relaxed">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export default PrinciplesSection
