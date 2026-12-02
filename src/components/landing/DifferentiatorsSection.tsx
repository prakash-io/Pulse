import React from 'react'
import { Card } from '@/components/ui/Card'

export function DifferentiatorsSection() {
  const diffs = [
    {
      title: 'Consistency DNA',
      desc: 'Isolate optimal days, completion speed, and drop-off risks.',
      icon: '🧬',
    },
    {
      title: 'Recovery Mode',
      desc: 'Gentle calibrated restart targets after misses with zero shame.',
      icon: '🛡️',
    },
    {
      title: 'Accountability Pods',
      desc: '3–6 peers sharing live streaks for quiet peer accountability.',
      icon: '🤝',
    },
    {
      title: 'Habit Experiments',
      desc: 'A/B test different schedules and measure empirical retention.',
      icon: '🧪',
    },
    {
      title: 'Focus Sprints',
      desc: 'Built-in timer logging directly to duration-based goals.',
      icon: '⏱️',
    },
    {
      title: 'Ghost Mode',
      desc: 'Conceal public activity while preserving personal streak verification.',
      icon: '👻',
    },
  ]

  return (
    <section className="relative py-28 px-6 z-10">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col items-center text-center mb-16">
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C7F36B] mb-2">
            Capabilities
          </span>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#FFFFFF]">
            The PULSE difference.
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {diffs.map((d) => (
            <Card
              key={d.title}
              className="p-5 bg-[#121212] border border-[#222222] hover:border-[#303030] transition-colors"
            >
              <div className="text-xl mb-3">{d.icon}</div>
              <h3 className="text-sm font-semibold text-white mb-1">{d.title}</h3>
              <p className="text-xs text-[#858585] leading-relaxed">{d.desc}</p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}

export default DifferentiatorsSection
