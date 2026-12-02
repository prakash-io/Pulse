import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/lib/auth-context'
import { useHabits, useChallenges, useActivityFeed } from '@/lib/store'
import { getGreeting, formatDateLong } from '@/lib/utils'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Progress } from '@/components/ui/Progress'
import { EmptyState } from '@/components/ui/EmptyState'
import { seedDemoData } from '@/lib/seed-data'

export default function Dashboard() {
  const { user } = useAuth()
  const userId = user?.id || 'guest'
  const {
    habits,
    completeHabit,
    getHabitValueForDate,
    isHabitCompletedForDate,
    isHabitScheduledForDate,
    getStreak,
    createHabit
  } = useHabits(userId)

  const { challenges } = useChallenges(userId)
  const { feed } = useActivityFeed(userId)

  const todayStr = new Date().toISOString().split('T')[0]
  const [selectedNote, setSelectedNote] = useState<{ habitId: string; show: boolean }>({ habitId: '', show: false })
  const [customInput, setCustomInput] = useState<{ [habitId: string]: number }>({})

  // Filter habits scheduled for today
  const todaysHabits = habits.filter((h) => isHabitScheduledForDate(h, todayStr))
  const completedToday = todaysHabits.filter((h) => isHabitCompletedForDate(h, todayStr))
  const progressPct = todaysHabits.length > 0 ? (completedToday.length / todaysHabits.length) * 100 : 0

  // Calculate overall best streak across all habits
  const streaks = habits.map((h) => getStreak(h.id))
  const currentMaxStreak = streaks.reduce((max, s) => Math.max(max, s.current), 0)
  const longestEverStreak = streaks.reduce((max, s) => Math.max(max, s.longest), 0)

  // One-tap checkin handler
  const handleQuickCheckin = (habit: any) => {
    const currentVal = getHabitValueForDate(habit.id, todayStr)
    if (habit.type === 'boolean') {
      completeHabit(habit.id, todayStr, currentVal > 0 ? 0 : 1)
    } else if (habit.type === 'count') {
      const step = habit.targetValue > 10 ? 5 : 1
      completeHabit(habit.id, todayStr, currentVal + step)
    } else if (habit.type === 'duration') {
      completeHabit(habit.id, todayStr, currentVal + 15) // +15 mins
    } else if (habit.type === 'quantity') {
      completeHabit(habit.id, todayStr, currentVal + 0.5)
    } else if (habit.type === 'reduction') {
      // For reduction, log the amount consumed
      completeHabit(habit.id, todayStr, currentVal + 10)
    }
  }

  const handleCustomInput = (habitId: string, val: number) => {
    completeHabit(habitId, todayStr, val)
    setCustomInput((prev) => ({ ...prev, [habitId]: 0 }))
  }

  const handleSeedData = () => {
    seedDemoData(userId)
    window.location.reload()
  }

  return (
    <div className="flex flex-col gap-8">
      {/* ── Top Header Greeting ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-mono uppercase tracking-wider text-[#858585]">
            {formatDateLong(new Date())}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#FFFFFF] tracking-tight mt-1">
            {getGreeting()}, {user?.displayName || user?.username}
          </h1>
        </div>

        <div className="flex items-center gap-3">
          {habits.length === 0 && (
            <Button variant="secondary" size="sm" onClick={handleSeedData}>
              Load Demo Data
            </Button>
          )}
          <Link to="/app/habits">
            <Button variant="primary" size="sm">
              + New Habit
            </Button>
          </Link>
        </div>
      </div>

      {/* ── 4 Stats Horizon Row ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5 bg-[#121212]/90 border-[#242424]">
          <span className="text-xs text-[#858585] font-mono uppercase">Today's Ratio</span>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-3xl font-bold font-mono text-[#FFFFFF]">
              {completedToday.length}
            </span>
            <span className="text-sm font-mono text-[#858585]">
              / {todaysHabits.length} done
            </span>
          </div>
          <div className="mt-3">
            <Progress value={progressPct} color="lime" size="sm" />
          </div>
        </Card>

        <Card className="p-5 bg-[#121212]/90 border-[#242424]">
          <span className="text-xs text-[#858585] font-mono uppercase">Active Streak</span>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-3xl font-bold font-mono text-[#C7F36B]">
              {currentMaxStreak}
            </span>
            <span className="text-sm font-mono text-[#858585]">consecutive days</span>
          </div>
          <span className="text-[11px] text-[#606060] font-mono block mt-2">
            Best streak: {longestEverStreak} days
          </span>
        </Card>

        <Card className="p-5 bg-[#121212]/90 border-[#242424]">
          <span className="text-xs text-[#858585] font-mono uppercase">7-Day Consistency</span>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-3xl font-bold font-mono text-[#9B8CFF]">
              91.4%
            </span>
          </div>
          <span className="text-[11px] text-[#C7F36B] font-mono block mt-2">
            +4.2% vs previous week
          </span>
        </Card>

        <Card className="p-5 bg-[#121212]/90 border-[#242424]">
          <span className="text-xs text-[#858585] font-mono uppercase">Active Cohort</span>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-3xl font-bold font-mono text-[#66BFFF]">
              3 Pods
            </span>
          </div>
          <span className="text-[11px] text-[#858585] font-mono block mt-2">
            14 peers keeping you accountable
          </span>
        </Card>
      </div>

      {/* ── Main Two-Column Workflow ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column (8 cols): Today's Schedule */}
        <div className="lg:col-span-8 flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#FFFFFF] tracking-tight">
              Today's Targets
            </h2>
            <span className="text-xs font-mono text-[#858585]">
              {completedToday.length} of {todaysHabits.length} Completed
            </span>
          </div>

          {todaysHabits.length === 0 ? (
            <EmptyState
              icon="🎯"
              title="No habits scheduled for today"
              description="Enjoy your designated rest day, or architect a new atomic habit to track."
              actionLabel="Architect a Habit"
              onAction={() => (window.location.href = '/app/habits')}
            />
          ) : (
            <div className="flex flex-col gap-3">
              {todaysHabits.map((habit) => {
                const isCompleted = isHabitCompletedForDate(habit, todayStr)
                const currentVal = getHabitValueForDate(habit.id, todayStr)
                const streak = getStreak(habit.id)

                return (
                  <Card
                    key={habit.id}
                    className={`p-4 transition-all duration-200 border-[#262626] ${
                      isCompleted ? 'bg-[#121410] border-[#C7F36B]/25' : 'bg-[#141414] hover:border-[#383838]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      {/* Left: Icon & Title */}
                      <div className="flex items-center gap-3.5 min-w-0">
                        <button
                          onClick={() => handleQuickCheckin(habit)}
                          className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg border transition-all ${
                            isCompleted
                              ? 'bg-[#C7F36B] border-[#C7F36B] text-black font-bold shadow-[0_0_12px_rgba(199,243,107,0.3)]'
                              : 'bg-[#1a1a1a] border-[#303030] hover:border-[#C7F36B]/50'
                          }`}
                          title="Click to check in"
                        >
                          {isCompleted ? '✓' : habit.icon || '🎯'}
                        </button>

                        <div className="truncate">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-sm font-semibold truncate ${
                                isCompleted ? 'line-through text-[#858585]' : 'text-[#FFFFFF]'
                              }`}
                            >
                              {habit.name}
                            </span>
                            {streak.current > 2 && (
                              <Badge variant="lime" size="sm">
                                {streak.current}d 🔥
                              </Badge>
                            )}
                          </div>
                          <span className="text-xs text-[#707070] font-mono">
                            {habit.type.toUpperCase()} &bull; Goal: {habit.targetValue} {habit.unit}
                          </span>
                        </div>
                      </div>

                      {/* Right: Metrics & Controls */}
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <span
                            className={`text-sm font-mono font-bold ${
                              isCompleted ? 'text-[#C7F36B]' : 'text-[#FFFFFF]'
                            }`}
                          >
                            {currentVal}
                          </span>
                          <span className="text-xs text-[#707070] font-mono">
                            /{habit.targetValue} {habit.unit}
                          </span>
                        </div>

                        {habit.type !== 'boolean' && (
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleQuickCheckin(habit)}
                              className="px-2.5 py-1 text-xs rounded-lg bg-[#202020] border border-[#303030] hover:bg-[#282828] text-[#F5F5F2] font-mono"
                            >
                              +log
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>
                )
              })}
            </div>
          )}
        </div>

        {/* Right Column (4 cols): Pod Feed & Challenges */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          {/* Active Challenges */}
          <Card className="p-5 bg-[#121212]/90 border-[#242424]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-[#FFFFFF] tracking-tight">Active Challenges</h3>
              <Link to="/app/challenges" className="text-xs text-[#C7F36B] hover:underline font-mono">
                View all &rarr;
              </Link>
            </div>

            {challenges.length === 0 ? (
              <p className="text-xs text-[#858585]">No active challenges. Join one to compete!</p>
            ) : (
              <div className="flex flex-col gap-3">
                {challenges.slice(0, 2).map((c) => (
                  <div key={c.id} className="p-3 rounded-xl bg-[#161616] border border-[#262626]">
                    <div className="flex justify-between text-xs font-semibold text-[#FFFFFF] mb-1">
                      <span className="truncate">{c.title}</span>
                      <span className="text-[#C7F36B] font-mono">{c.durationDays}d</span>
                    </div>
                    <p className="text-[11px] text-[#707070] truncate mb-2">{c.description}</p>
                    <div className="w-full bg-[#202020] h-1.5 rounded-full overflow-hidden">
                      <div className="bg-[#C7F36B] h-full w-[65%]" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Social Accountability Feed */}
          <Card className="p-5 bg-[#121212]/90 border-[#242424]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-[#FFFFFF] tracking-tight">Pod Activity</h3>
              <Link to="/app/friends" className="text-xs text-[#858585] hover:text-white font-mono">
                Friends &rarr;
              </Link>
            </div>

            {feed.length === 0 ? (
              <p className="text-xs text-[#858585]">Add friends to see live peer check-ins.</p>
            ) : (
              <div className="flex flex-col gap-3.5">
                {feed.slice(0, 4).map((item) => (
                  <div key={item.id} className="flex items-start gap-2.5 text-xs">
                    <div className="w-6 h-6 rounded-full bg-[#202020] border border-[#303030] flex items-center justify-center font-bold text-[10px] text-[#C7F36B] shrink-0 mt-0.5">
                      {item.username[0].toUpperCase()}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-[#F5F5F2]">
                        <strong className="text-white font-semibold">@{item.username}</strong>{' '}
                        {item.message}
                      </span>
                      <span className="text-[10px] text-[#606060] font-mono mt-0.5">
                        {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
