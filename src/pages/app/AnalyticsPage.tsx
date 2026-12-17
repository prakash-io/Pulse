import React, { useMemo, useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { useHabits } from '@/lib/store'
import { Card } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { ConsistencyHeatmap } from '@/components/analytics/ConsistencyHeatmap'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid
} from 'recharts'

export default function AnalyticsPage() {
  const { user } = useAuth()
  const userId = user?.id || 'guest'
  const {
    habits,
    completions,
    getStreak,
    getHabitValueForDate,
    isHabitScheduledForDate,
    isHabitCompletedForDate,
  } = useHabits(userId)
  const [timeRange, setTimeRange] = useState<'7d' | '30d' | '90d'>('30d')

  const daysCount = timeRange === '7d' ? 7 : timeRange === '30d' ? 30 : 90

  // Helper: check whether habit is completed on dateStr with explicit log requirement for reduction
  const isHabitDoneOnDate = (habit: (typeof habits)[number], dateStr: string) => {
    const hasLog = completions.some((c) => c.habitId === habit.id && c.date === dateStr && c.value > 0)
    if (!hasLog) return false
    if (habit.type === 'reduction') return getHabitValueForDate(habit.id, dateStr) <= habit.targetValue
    return isHabitCompletedForDate(habit, dateStr)
  }

  // 1. Generate Trendline Data
  const { trendData, trendAverage } = useMemo(() => {
    const today = new Date()
    const rows: Array<{ date: string; rate: number }> = []
    let sumRates = 0

    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000)
      const dateStr = d.toISOString().split('T')[0]
      const scheduled = habits.filter((h) => isHabitScheduledForDate(h, dateStr))
      const completed = scheduled.filter((h) => isHabitDoneOnDate(h, dateStr)).length

      const rate = scheduled.length > 0 ? Math.min(100, Math.round((completed / scheduled.length) * 100)) : 0
      sumRates += rate
      rows.push({
        date: dateStr.slice(5),
        rate,
      })
    }

    const avg = rows.length > 0 ? Math.round(sumRates / rows.length) : 0
    return { trendData: rows, trendAverage: avg }
  }, [daysCount, habits, completions, isHabitScheduledForDate, isHabitCompletedForDate, getHabitValueForDate])

  // 2. Weekly Day-of-Week Consistency (Sun-Sat)
  const weekdayStats = useMemo(() => {
    const today = new Date()
    const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const fullNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

    return daysOfWeek.map((day, idx) => {
      let scheduledTotal = 0
      let completedTotal = 0

      for (let i = 0; i < 60; i++) {
        const d = new Date(today.getTime() - i * 86400000)
        if (d.getDay() === idx) {
          const dateStr = d.toISOString().split('T')[0]
          const scheduled = habits.filter((h) => isHabitScheduledForDate(h, dateStr))
          scheduledTotal += scheduled.length
          completedTotal += scheduled.filter((h) => isHabitDoneOnDate(h, dateStr)).length
        }
      }

      const avg = scheduledTotal > 0 ? Math.min(100, Math.round((completedTotal / scheduledTotal) * 100)) : 0
      return { day, fullDay: fullNames[idx], consistency: avg }
    })
  }, [habits, completions, isHabitScheduledForDate, isHabitCompletedForDate, getHabitValueForDate])

  // 3. Diagnostic Summary Metrics derived from real data
  const diagnostics = useMemo(() => {
    if (habits.length === 0) {
      return {
        strongestDay: '—',
        strongestRate: 0,
        weakestDay: '—',
        weakestRate: 0,
        bouncebackRate: 0,
        profileLabel: 'Awaiting Protocol Data',
      }
    }

    const sortedDays = [...weekdayStats].sort((a, b) => b.consistency - a.consistency)
    const best = sortedDays[0]
    const weakest = sortedDays[sortedDays.length - 1]

    // Calculate real bounceback resilience across last 60 days
    const today = new Date()
    let missedDays = 0
    let recoveredNextDay = 0
    let prevMissed = false

    for (let i = 59; i >= 0; i--) {
      const dateStr = new Date(today.getTime() - i * 86400000).toISOString().split('T')[0]
      const scheduled = habits.filter((h) => isHabitScheduledForDate(h, dateStr))
      if (scheduled.length === 0) continue

      const completed = scheduled.filter((h) => isHabitDoneOnDate(h, dateStr)).length
      if (completed > 0) {
        if (prevMissed) recoveredNextDay += 1
        prevMissed = false
      } else {
        missedDays += 1
        prevMissed = true
      }
    }

    const bounceback =
      missedDays > 0 ? Math.round((recoveredNextDay / missedDays) * 100) : completions.length > 0 ? 100 : 0

    const profileLabel =
      trendAverage >= 80
        ? 'High Adherence Profile'
        : trendAverage >= 50
        ? 'Building Momentum'
        : 'Calibration Phase'

    return {
      strongestDay: best?.fullDay || '—',
      strongestRate: best?.consistency ?? 0,
      weakestDay: weakest?.fullDay || '—',
      weakestRate: weakest?.consistency ?? 0,
      bouncebackRate: bounceback,
      profileLabel,
    }
  }, [habits, completions, weekdayStats, trendAverage, isHabitScheduledForDate, isHabitCompletedForDate, getHabitValueForDate])

  // 4. Per-Habit Streaks & Performance
  const habitPerformances = habits.map((h) => {
    const streak = getStreak(h.id)
    const hComps = completions.filter((c) => c.habitId === h.id && c.value > 0).length
    const status =
      streak.current >= 3 || hComps >= 10
        ? 'OPTIMAL'
        : hComps > 0
        ? 'BUILDING'
        : 'STANDBY'
    return {
      name: h.name,
      icon: h.icon,
      currentStreak: streak.current,
      longestStreak: streak.longest,
      totalLogs: hComps,
      status,
    }
  })

  return (
    <div className="flex flex-col gap-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#FFFFFF] tracking-tight">
            Behavioral Analytics & Velocity
          </h1>
          <p className="text-xs text-[#858585] mt-1">
            Quantitative diagnostic metrics modeling habit stickiness, completion velocity, and drop-off risks.
          </p>
        </div>

        <div className="flex rounded-xl bg-[#141414] border border-[#2b2b2b] p-1">
          {(['7d', '30d', '90d'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setTimeRange(r)}
              className={`px-3 py-1.5 text-xs font-mono rounded-lg transition-colors ${
                timeRange === r ? 'bg-[#222222] text-[#C7F36B] font-bold' : 'text-[#858585]'
              }`}
            >
              {r.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Consistency DNA Profile Card */}
      <Card className="p-6 bg-[#121212]/90 border-[#262626]">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="text-xl">🧬</span>
            <h2 className="text-base font-bold text-[#FFFFFF]">Consistency DNA Diagnostic</h2>
          </div>
          <Badge variant="lime">{diagnostics.profileLabel}</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
          <div className="p-4 rounded-xl bg-[#161616] border border-[#222222]">
            <span className="text-xs text-[#858585] font-mono uppercase">Strongest Day</span>
            <div className="text-2xl font-bold font-mono text-[#C7F36B] mt-1">{diagnostics.strongestDay}</div>
            <p className="text-[11px] text-[#707070] mt-1">
              {diagnostics.strongestRate}% historical completion velocity
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#161616] border border-[#222222]">
            <span className="text-xs text-[#858585] font-mono uppercase">Friction Alert</span>
            <div className="text-2xl font-bold font-mono text-[#FF806B] mt-1">{diagnostics.weakestDay}</div>
            <p className="text-[11px] text-[#707070] mt-1">
              {diagnostics.weakestRate}% avg adherence &bull; shift earlier
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#161616] border border-[#222222]">
            <span className="text-xs text-[#858585] font-mono uppercase">Recovery Resilience</span>
            <div className="text-2xl font-bold font-mono text-[#9B8CFF] mt-1">
              {diagnostics.bouncebackRate}% Bounceback
            </div>
            <p className="text-[11px] text-[#707070] mt-1">Next-day recovery after missed protocols</p>
          </div>
        </div>
      </Card>

      {/* Main Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Trend Area Chart (8 cols) */}
        <Card className="lg:col-span-8 p-6 bg-[#121212]/90 border-[#262626]">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase">
              Momentum Trendline ({timeRange.toUpperCase()})
            </h3>
            <span className="text-xs font-mono text-[#C7F36B]">{trendAverage}% AVG</span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <defs>
                  <linearGradient id="limeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#C7F36B" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#C7F36B" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#222222" />
                <XAxis dataKey="date" stroke="#666666" fontSize={11} tickLine={false} />
                <YAxis stroke="#666666" fontSize={11} domain={[0, 100]} tickLine={false} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#171717',
                    border: '1px solid #303030',
                    borderRadius: '8px',
                    color: '#F5F5F2',
                    fontSize: '12px'
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="rate"
                  stroke="#C7F36B"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#limeGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Day of Week Consistency (4 cols) */}
        <Card className="lg:col-span-4 p-6 bg-[#121212]/90 border-[#262626]">
          <h3 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase mb-6">
            Day-of-Week Distribution
          </h3>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekdayStats}>
                <CartesianGrid strokeDasharray="3 3" stroke="#222222" vertical={false} />
                <XAxis dataKey="day" stroke="#666666" fontSize={11} tickLine={false} />
                <YAxis stroke="#666666" fontSize={11} domain={[0, 100]} tickLine={false} unit="%" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#171717',
                    border: '1px solid #303030',
                    borderRadius: '8px',
                    color: '#F5F5F2',
                    fontSize: '12px'
                  }}
                />
                <Bar dataKey="consistency" fill="#9B8CFF" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Referenced 365-Day LeetCode-style Consistency Heatmap */}
      <ConsistencyHeatmap
        habits={habits}
        completions={completions}
        isHabitScheduledForDate={isHabitScheduledForDate}
        isHabitCompletedForDate={isHabitCompletedForDate}
      />

      {/* Protocol Performance Table */}
      <Card className="p-6 bg-[#121212]/90 border-[#262626]">
        <h3 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase mb-4">
          Protocol Scorecard
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#222222] text-[#707070] font-mono">
                <th className="pb-3">HABIT</th>
                <th className="pb-3">CURRENT STREAK</th>
                <th className="pb-3">LONGEST RECORD</th>
                <th className="pb-3">TOTAL CHECK-INS</th>
                <th className="pb-3 text-right">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1e1e]">
              {habitPerformances.map((hp) => (
                <tr key={hp.name} className="hover:bg-[#151515]">
                  <td className="py-3 flex items-center gap-2 font-semibold text-[#FFFFFF]">
                    <span>{hp.icon}</span>
                    <span>{hp.name}</span>
                  </td>
                  <td className="py-3 font-mono text-[#C7F36B]">{hp.currentStreak} days 🔥</td>
                  <td className="py-3 font-mono text-[#858585]">{hp.longestStreak} days</td>
                  <td className="py-3 font-mono text-[#FFFFFF]">{hp.totalLogs} logs</td>
                  <td className="py-3 text-right">
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono text-[10px] ${
                        hp.status === 'OPTIMAL'
                          ? 'bg-[#C7F36B]/15 text-[#C7F36B]'
                          : hp.status === 'BUILDING'
                          ? 'bg-[#9B8CFF]/15 text-[#9B8CFF]'
                          : 'bg-[#202020] text-[#858585]'
                      }`}
                    >
                      {hp.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
