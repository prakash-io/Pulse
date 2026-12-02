import React from 'react'
import { Card } from '@/components/ui/Card'

export function SocialSection() {
  const cards = [
    {
      icon: '👥',
      title: 'Accountability Pods',
      desc: 'Small cohorts of 3–6 peers who check in daily and share streak visibility.',
      metric: '3.4x retention multiplier',
      accent: 'text-[#C7F36B]',
    },
    {
      icon: '🏆',
      title: 'Fair Leaderboards',
      desc: 'Scored purely on opportunities completed vs eligible days. Rest days are honored.',
      metric: 'Zero spam bias',
      accent: 'text-[#9B8CFF]',
    },
    {
      icon: '🎯',
      title: 'Cohort Challenges',
      desc: 'Join 7, 14, or 30-day community sprints with live participant progress.',
      metric: 'Shared milestones',
      accent: 'text-[#66BFFF]',
    },
  ]

  return (
    <section id="community" className="relative py-28 px-6 z-10">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col items-center text-center mb-16">
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C7F36B] mb-2">
            Social Physics
          </span>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#FFFFFF]">
            Consistency is better together.
          </h2>
          <p className="text-xs sm:text-sm text-[#858585] max-w-md mt-2">
            Private by default, collaborative by design. Share progress without vanity pressure.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {cards.map((c) => (
            <Card key={c.title} className="p-6 bg-[#121212] border-[#222222] flex flex-col justify-between">
              <div>
                <span className="text-2xl mb-4 block">{c.icon}</span>
                <h3 className="text-sm font-semibold text-white mb-1.5">{c.title}</h3>
                <p className="text-xs text-[#858585] leading-relaxed mb-6">{c.desc}</p>
              </div>
              <div className="pt-3 border-t border-[#1c1c1c] text-[11px] font-mono text-[#707070]">
                {c.metric}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}

export default SocialSection
