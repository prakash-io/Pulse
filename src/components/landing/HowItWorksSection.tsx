import React from 'react'

export function HowItWorksSection() {
  const steps = [
    {
      num: '01',
      title: 'Architect',
      desc: 'Create custom habits by reps, duration, or volume. Set frequency schedules and legitimate rest days.',
      accent: 'text-[#C7F36B]',
    },
    {
      num: '02',
      title: 'Execute',
      desc: 'One-tap daily check-ins with instant feedback. Launch integrated Focus Sprints for deep work.',
      accent: 'text-[#9B8CFF]',
    },
    {
      num: '03',
      title: 'Synchronize',
      desc: 'Join cohorts, review peer progress, and compete on fair consistency-based leaderboards.',
      accent: 'text-[#66BFFF]',
    },
  ]

  return (
    <section id="how-it-works" className="relative py-28 px-6 z-10">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col items-center text-center mb-16">
          <span className="text-[11px] font-mono uppercase tracking-widest text-[#C7F36B] mb-2">
            System Mechanics
          </span>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#FFFFFF]">
            How PULSE works.
          </h2>
          <p className="text-xs sm:text-sm text-[#858585] max-w-sm mt-2">
            Three simple phases to convert daily effort into long-term compounding.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {steps.map((step) => (
            <div
              key={step.num}
              className="p-6 rounded-2xl bg-[#121212] border border-[#222222] flex flex-col justify-between"
            >
              <div>
                <span className={`text-2xl font-mono font-bold ${step.accent} block mb-4`}>
                  {step.num}
                </span>
                <h3 className="text-base font-semibold text-[#FFFFFF] mb-2">
                  {step.title}
                </h3>
                <p className="text-xs text-[#858585] leading-relaxed">
                  {step.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export default HowItWorksSection
