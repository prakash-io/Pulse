import React, { useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { useHabits } from '@/lib/store'
import { getDaysInMonth } from '@/lib/utils'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Select } from '@/components/ui/Select'

export default function CalendarPage() {
  const { user } = useAuth()
  const userId = user?.id || 'guest'
  const { habits, isHabitScheduledForDate, isHabitCompletedForDate, completeHabit } = useHabits(userId)

  const [currentYear, setCurrentYear] = useState(new Date().getFullYear())
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth()) // 0 to 11
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0])
  const [viewMode, setViewMode] = useState<'month' | 'year'>('month')
  const [filterHabitId, setFilterHabitId] = useState<string>('all')

  const daysInMonth = getDaysInMonth(currentYear, currentMonth)
  const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay()

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ]

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11)
      setCurrentYear((y) => y - 1)
    } else {
      setCurrentMonth((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0)
      setCurrentYear((y) => y + 1)
    } else {
      setCurrentMonth((m) => m + 1)
    }
  }

  // Calculate day completion ratio for coloring
  const getDayCompletion = (dateStr: string) => {
    const targetHabits = filterHabitId === 'all'
      ? habits
      : habits.filter((h) => h.id === filterHabitId)

    const scheduled = targetHabits.filter((h) => isHabitScheduledForDate(h, dateStr))
    if (scheduled.length === 0) return { scheduled: 0, completed: 0, ratio: 0 }

    const completed = scheduled.filter((h) => isHabitCompletedForDate(h, dateStr))
    return {
      scheduled: scheduled.length,
      completed: completed.length,
      ratio: completed.length / scheduled.length
    }
  }

  // Generate Year Heatmap Data (52 weeks x 7 days)
  const generateYearData = () => {
    const days = []
    const today = new Date()
    for (let i = 364; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000)
      const dateStr = d.toISOString().split('T')[0]
      const { scheduled, completed, ratio } = getDayCompletion(dateStr)
      days.push({ date: dateStr, scheduled, completed, ratio })
    }
    return days
  }

  const yearDays = generateYearData()

  return (
    <div className="flex flex-col gap-6">
      {/* Top Header & Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#FFFFFF] tracking-tight">
            Consistency Matrix
          </h1>
          <p className="text-xs text-[#858585] mt-1">
            Visual activity heatmap mapping every scheduled opportunity and rest day.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-44">
            <Select
              options={[
                { label: 'All Habits', value: 'all' },
                ...habits.map((h) => ({ label: `${h.icon} ${h.name}`, value: h.id }))
              ]}
              value={filterHabitId}
              onChange={(e) => setFilterHabitId(e.target.value)}
            />
          </div>

          <div className="flex rounded-xl bg-[#141414] border border-[#2b2b2b] p-1">
            <button
              onClick={() => setViewMode('month')}
              className={`px-3 py-1.5 text-xs font-mono rounded-lg transition-colors ${
                viewMode === 'month' ? 'bg-[#222222] text-[#FFFFFF] font-bold' : 'text-[#858585]'
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => setViewMode('year')}
              className={`px-3 py-1.5 text-xs font-mono rounded-lg transition-colors ${
                viewMode === 'year' ? 'bg-[#222222] text-[#FFFFFF] font-bold' : 'text-[#858585]'
              }`}
            >
              Yearly 365
            </button>
          </div>
        </div>
      </div>

      {/* ── View 1: Monthly Interactive Calendar ── */}
      {viewMode === 'month' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-8 p-6 bg-[#121212]/90 border-[#262626]">
            {/* Month Nav */}
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-[#FFFFFF] font-mono">
                {monthNames[currentMonth]} {currentYear}
              </h2>
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={handlePrevMonth}>
                  &larr; Prev
                </Button>
                <Button variant="secondary" size="sm" onClick={handleNextMonth}>
                  Next &rarr;
                </Button>
              </div>
            </div>

            {/* Weekday Labels */}
            <div className="grid grid-cols-7 gap-2 text-center text-xs font-mono text-[#666666] mb-3">
              <span>SUN</span>
              <span>MON</span>
              <span>TUE</span>
              <span>WED</span>
              <span>THU</span>
              <span>FRI</span>
              <span>SAT</span>
            </div>

            {/* Month Grid */}
            <div className="grid grid-cols-7 gap-2">
              {/* Empty padding for first day */}
              {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                <div key={`empty-${i}`} className="h-16 rounded-xl bg-transparent" />
              ))}

              {/* Days of current month */}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1
                const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`
                const { scheduled, completed, ratio } = getDayCompletion(dateStr)
                const isSelected = selectedDate === dateStr
                const isToday = dateStr === new Date().toISOString().split('T')[0]

                return (
                  <button
                    key={dayNum}
                    onClick={() => setSelectedDate(dateStr)}
                    className={`h-16 p-2 rounded-xl border flex flex-col justify-between text-left transition-all relative ${
                      isSelected
                        ? 'border-[#C7F36B] bg-[#1a2215]'
                        : isToday
                        ? 'border-[#444444] bg-[#161616]'
                        : 'border-[#222222] bg-[#131313] hover:border-[#333333]'
                    }`}
                  >
                    <div className="flex justify-between items-center w-full">
                      <span className={`text-xs font-mono font-bold ${isToday ? 'text-[#C7F36B]' : 'text-[#FFFFFF]'}`}>
                        {dayNum}
                      </span>
                      {scheduled > 0 && (
                        <span className="text-[10px] font-mono text-[#777777]">
                          {completed}/{scheduled}
                        </span>
                      )}
                    </div>

                    {/* Intensity Indicator */}
                    {scheduled > 0 ? (
                      <div className="w-full bg-[#202020] h-1.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${
                            ratio === 1 ? 'bg-[#C7F36B]' : ratio > 0.5 ? 'bg-[#C7F36B]/70' : 'bg-[#9B8CFF]/60'
                          }`}
                          style={{ width: `${ratio * 100}%` }}
                        />
                      </div>
                    ) : (
                      <span className="text-[10px] text-[#444444] font-mono">Rest</span>
                    )}
                  </button>
                )
              })}
            </div>
          </Card>

          {/* Right Selected Date Panel */}
          <Card className="lg:col-span-4 p-6 bg-[#121212]/90 border-[#262626] flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-[#202020] pb-3">
              <div>
                <span className="text-xs font-mono uppercase text-[#858585]">Selected Date</span>
                <h3 className="text-base font-bold text-[#FFFFFF]">{selectedDate}</h3>
              </div>
              <Badge variant="lime">{getDayCompletion(selectedDate).completed} Done</Badge>
            </div>

            <div className="flex flex-col gap-3">
              {habits.map((h) => {
                const scheduled = isHabitScheduledForDate(h, selectedDate)
                const completed = isHabitCompletedForDate(h, selectedDate)

                if (!scheduled) {
                  return (
                    <div key={h.id} className="p-3 rounded-xl bg-[#141414] border border-[#1e1e1e] flex justify-between items-center text-xs text-[#555555]">
                      <span>{h.icon} {h.name}</span>
                      <span className="font-mono">Rest day</span>
                    </div>
                  )
                }

                return (
                  <div
                    key={h.id}
                    className={`p-3 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                      completed ? 'bg-[#131a10] border-[#C7F36B]/20 text-[#FFFFFF]' : 'bg-[#151515] border-[#252525] text-[#858585]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span>{h.icon}</span>
                      <span className="font-semibold">{h.name}</span>
                    </div>
                    <button
                      onClick={() => completeHabit(h.id, selectedDate, completed ? 0 : h.targetValue)}
                      className={`px-2.5 py-1 rounded font-mono text-[11px] font-bold ${
                        completed ? 'bg-[#C7F36B] text-black' : 'bg-[#222222] text-[#858585] hover:text-white'
                      }`}
                    >
                      {completed ? '✓ Completed' : '+ Check in'}
                    </button>
                  </div>
                )
              })}
            </div>
          </Card>
        </div>
      ) : (
        /* ── View 2: 365-Day Longitudinal Heatmap ── */
        <Card className="p-6 bg-[#121212]/90 border-[#262626]">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-lg font-bold text-[#FFFFFF]">365-Day Contribution Density</h2>
            <div className="flex items-center gap-2 text-xs font-mono text-[#858585]">
              <span>Less</span>
              <span className="w-3 h-3 rounded-sm bg-[#1e1e1e]" />
              <span className="w-3 h-3 rounded-sm bg-[#C7F36B]/30" />
              <span className="w-3 h-3 rounded-sm bg-[#C7F36B]/70" />
              <span className="w-3 h-3 rounded-sm bg-[#C7F36B]" />
              <span>More</span>
            </div>
          </div>

          <div className="overflow-x-auto pb-4">
            <div className="grid grid-flow-col grid-rows-7 gap-1.5 w-max">
              {yearDays.map((d) => (
                <div
                  key={d.date}
                  title={`${d.date}: ${d.completed}/${d.scheduled} completed`}
                  onClick={() => {
                    setSelectedDate(d.date)
                    setViewMode('month')
                  }}
                  className={`w-3.5 h-3.5 rounded-sm cursor-pointer transition-transform hover:scale-125 ${
                    d.scheduled === 0
                      ? 'bg-[#181818]'
                      : d.ratio === 1
                      ? 'bg-[#C7F36B]'
                      : d.ratio > 0.5
                      ? 'bg-[#C7F36B]/70'
                      : d.ratio > 0
                      ? 'bg-[#C7F36B]/30'
                      : 'bg-[#222222]'
                  }`}
                />
              ))}
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}
