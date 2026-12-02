import React from 'react'
import { Card } from '@/components/ui/Card'

export function PhilosophySection() {
  const pillars = [
    {
      code: '01',
      title: 'Atomic Tracking',
      desc: 'Log reps, minutes, volume, or thresholds with one tap in under 200 milliseconds.',
      accent: 'text-[#C7F36B]',
    },
    {
      code: '02',
      title: 'Recovery Mode',
      desc: 'Missed a day? Smart restarts and target adjustments keep momentum without shame.',
      accent: 'text-[#9B8CFF]',
    },
    {
      code: '03',
      title: 'Accountability Pods',
      desc: '3 to 6 peers sharing live progress. Social presence multiplies habit retention.',
      accent: 'text-[#66BFFF]',
    },
    {
      code: '04',
      title: 'Ghost Mode',
      desc: 'Full privacy sovereignty. Share fitness milestones while keeping personal logs private.',
      accent: 'text-[#FF806B]',
    },
  ]

  return (
    <section id="philosophy" className="relative py-28 px-6 z-10">
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Left Column: Heading & Premise */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <span className="text-[11px] font-mono uppercase tracking-widest text-[#C7F36B]">
              The Core Philosophy
            </span>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#FFFFFF] leading-tight">
              Consistency isn't a personality trait. <br />
              <span className="text-[#858585]">It's an engineered system.</span>
            </h2>
            <p className="text-xs sm:text-sm text-[#858585] leading-relaxed mt-1">
              Checklists create fatigue. PULSE builds positive feedback loops through instant confirmation, streak visualization, and peer accountability.
            </p>
          </div>

          {/* Right Column: 4 Minimal Pillars */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {pillars.map((p) => (
              <Card key={p.code} className="p-5 bg-[#121212] border-[#222222] flex flex-col justify-between">
                <div>
                  <span className={`text-xs font-mono font-bold ${p.accent} block mb-2`}>
                    {p.code}
                  </span>
                  <h3 className="text-sm font-semibold text-white mb-1.5">{p.title}</h3>
                  <p className="text-xs text-[#858585] leading-relaxed">{p.desc}</p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

export default PhilosophySection
