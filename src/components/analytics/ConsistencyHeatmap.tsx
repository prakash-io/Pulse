import React, { useMemo, useRef, useState, useCallback, useEffect } from 'react'
import { Card } from '@/components/ui/Card'
import { Habit, HabitCompletion } from '@/lib/types'
import { cn } from '@/lib/utils'

interface ConsistencyHeatmapProps {
  habits: Habit[]
  completions: HabitCompletion[]
  isHabitScheduledForDate: (habit: Habit, date: string) => boolean
  isHabitCompletedForDate: (habit: Habit, date: string) => boolean
}

interface DayCellData {
  date: string
  index: number
  weekday: number
  scheduledCount: number
  completedCount: number
  completedHabitNames: Array<{ id: string; name: string; icon: string }>
  score: number // 0 to 1
  level: 0 | 1 | 2 | 3 | 4
  isToday: boolean
}

interface MonthBlock {
  key: string
  label: string
  weeks: Array<Array<DayCellData | null>>
}

interface TooltipState {
  cell: DayCellData
  x: number
  y: number
  placeBelow: boolean
  containerWidth: number
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAY_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', '']

/**
 * Maps a 0..1 daily adherence ratio to a 5-step intensity level.
 * Level 0 = no colour (0% or no scheduled habits)
 * Level 1 = lightest tint (low score) -> Level 4 = darkest rich green (high score)
 */
function getHeatmapLevel(scheduledCount: number, completedCount: number, score: number): 0 | 1 | 2 | 3 | 4 {
  if (scheduledCount === 0 || completedCount === 0 || score <= 0) return 0
  if (score <= 0.25) return 1
  if (score <= 0.5) return 2
  if (score <= 0.75) return 3
  return 4
}

/**
 * Returns tile styling following:
 * - Level 0: transparent / no colour with subtle structural border
 * - Level 1 -> Level 4: smooth fade from light pale green (low score) to deep dark green (high score)
 */
function getLevelClasses(level: 0 | 1 | 2 | 3 | 4): string {
  switch (level) {
    case 0:
      return 'bg-transparent border border-[#242424] hover:border-[#404040]'
    case 1:
      return 'bg-[#E4F9BD] border border-[#E4F9BD]/90'
    case 2:
      return 'bg-[#9ED447] border border-[#9ED447]/80'
    case 3:
      return 'bg-[#4A8622] border border-[#5B9D2E]/80'
    case 4:
      return 'bg-[#1D4B16] border border-[#2F6E24]'
  }
}

function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function ConsistencyHeatmap({
  habits,
  completions,
  isHabitScheduledForDate,
  isHabitCompletedForDate,
}: ConsistencyHeatmapProps) {
  const [selectedHabitId, setSelectedHabitId] = useState<string>('all')
  const [tooltip, setTooltip] = useState<TooltipState | null>(null)
  const [activeDate, setActiveDate] = useState<string | null>(null)
  const [rovingDate, setRovingDate] = useState<string | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const cellRefs = useRef<Map<string, HTMLButtonElement>>(new Map())

  const filteredHabits = useMemo(
    () => (selectedHabitId === 'all' ? habits : habits.filter((h) => h.id === selectedHabitId)),
    [habits, selectedHabitId]
  )

  // Fast lookup set: `${habitId}__${dateStr}` -> whether at least one positive log exists
  const completionPresence = useMemo(() => {
    const set = new Set<string>()
    for (const c of completions) {
      if (c.value > 0) {
        set.add(`${c.habitId}__${c.date}`)
      }
    }
    return set
  }, [completions])

  const { allDays, monthBlocks, stats, todayIso } = useMemo(() => {
    const now = new Date()
    const currentTodayIso = now.toISOString().split('T')[0]
    const anchorUtcNoon = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      12,
      0,
      0
    )

    const days: DayCellData[] = []
    let totalCompletedLogs = 0
    let totalScheduledOpportunities = 0
    let activeDays = 0
    let currentRun = 0
    let maxStreak = 0
    let missedScheduledDays = 0
    let recoveredNextDay = 0
    let previousDayMissed = false

    for (let i = 364; i >= 0; i--) {
      const d = new Date(anchorUtcNoon - i * 86400000)
      const dateStr = d.toISOString().split('T')[0]
      const weekday = new Date(dateStr + 'T00:00:00').getDay()

      const scheduledHabits = filteredHabits.filter((h) => isHabitScheduledForDate(h, dateStr))
      const completedHabits = scheduledHabits.filter((h) => {
        if (!completionPresence.has(`${h.id}__${dateStr}`)) return false
        return isHabitCompletedForDate(h, dateStr)
      })

      const scheduledCount = scheduledHabits.length
      const completedCount = completedHabits.length
      const score = scheduledCount > 0 ? Math.min(1, completedCount / scheduledCount) : 0
      const level = getHeatmapLevel(scheduledCount, completedCount, score)

      if (scheduledCount > 0) {
        totalScheduledOpportunities += scheduledCount
        totalCompletedLogs += completedCount

        if (completedCount > 0) {
          activeDays += 1
          currentRun += 1
          maxStreak = Math.max(maxStreak, currentRun)
          if (previousDayMissed) {
            recoveredNextDay += 1
          }
          previousDayMissed = false
        } else {
          currentRun = 0
          missedScheduledDays += 1
          previousDayMissed = true
        }
      }

      days.push({
        date: dateStr,
        index: days.length,
        weekday,
        scheduledCount,
        completedCount,
        completedHabitNames: completedHabits.map((h) => ({ id: h.id, name: h.name, icon: h.icon })),
        score,
        level,
        isToday: dateStr === currentTodayIso,
      })
    }

    // Group trailing 365 days into LeetCode-style calendar month blocks
    const blockMap = new Map<string, { label: string; days: DayCellData[] }>()
    for (const day of days) {
      const ym = day.date.slice(0, 7)
      if (!blockMap.has(ym)) {
        const monthIdx = Number(day.date.slice(5, 7)) - 1
        blockMap.set(ym, { label: MONTH_SHORT[monthIdx], days: [] })
      }
      blockMap.get(ym)!.days.push(day)
    }

    const blocks: MonthBlock[] = []
    for (const [ym, { label, days: monthDays }] of blockMap.entries()) {
      const weeks: Array<Array<DayCellData | null>> = []
      let currentWeek: Array<DayCellData | null> = Array(7).fill(null)

      for (let idx = 0; idx < monthDays.length; idx++) {
        const day = monthDays[idx]
        if (idx > 0 && day.weekday === 0) {
          weeks.push(currentWeek)
          currentWeek = Array(7).fill(null)
        }
        currentWeek[day.weekday] = day
      }
      weeks.push(currentWeek)

      blocks.push({ key: ym, label, weeks })
    }

    const adherencePct =
      totalScheduledOpportunities > 0
        ? Math.round((totalCompletedLogs / totalScheduledOpportunities) * 100)
        : 0

    const resiliencePct =
      missedScheduledDays > 0
        ? Math.round((recoveredNextDay / missedScheduledDays) * 100)
        : activeDays > 0
        ? 100
        : 0

    return {
      allDays: days,
      monthBlocks: blocks,
      todayIso: currentTodayIso,
      stats: {
        totalCompletedLogs,
        activeDays,
        maxStreak,
        adherencePct,
        resiliencePct,
      },
    }
  }, [filteredHabits, completionPresence, isHabitScheduledForDate, isHabitCompletedForDate])

  const effectiveRovingDate = rovingDate ?? todayIso

  const showTooltipForCell = useCallback((el: HTMLElement, cell: DayCellData) => {
    const container = containerRef.current
    if (!container) return

    const containerRect = container.getBoundingClientRect()
    const cellRect = el.getBoundingClientRect()

    const centerX = cellRect.left - containerRect.left + cellRect.width / 2
    const topY = cellRect.top - containerRect.top
    const bottomY = cellRect.bottom - containerRect.top
    const placeBelow = topY < 104

    setActiveDate(cell.date)
    setRovingDate(cell.date)
    setTooltip({
      cell,
      x: centerX,
      y: placeBelow ? bottomY + 10 : topY - 10,
      placeBelow,
      containerWidth: containerRect.width,
    })
  }, [])

  const clearTooltip = useCallback(() => {
    setTooltip(null)
    setActiveDate(null)
  }, [])

  // Dismiss pinned touch tooltip when tapping outside the heatmap card
  useEffect(() => {
    if (!tooltip) return
    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        clearTooltip()
      }
    }
    document.addEventListener('pointerdown', handleOutsidePointerDown)
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown)
  }, [tooltip, clearTooltip])

  const handleCellKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>, cell: DayCellData) => {
      let nextIdx: number | null = null
      if (e.key === 'ArrowRight') nextIdx = Math.min(allDays.length - 1, cell.index + 7)
      else if (e.key === 'ArrowLeft') nextIdx = Math.max(0, cell.index - 7)
      else if (e.key === 'ArrowDown') nextIdx = Math.min(allDays.length - 1, cell.index + 1)
      else if (e.key === 'ArrowUp') nextIdx = Math.max(0, cell.index - 1)
      else if (e.key === 'Home') nextIdx = 0
      else if (e.key === 'End') nextIdx = allDays.length - 1
      else if (e.key === 'Escape') {
        clearTooltip()
        return
      }

      if (nextIdx !== null && nextIdx !== cell.index) {
        e.preventDefault()
        const target = allDays[nextIdx]
        if (target) {
          setRovingDate(target.date)
          const btn = cellRefs.current.get(target.date)
          if (btn) {
            btn.focus()
            showTooltipForCell(btn, target)
          }
        }
      }
    },
    [allDays, clearTooltip, showTooltipForCell]
  )

  const tooltipLeft = useMemo(() => {
    if (!tooltip) return 0
    const halfWidth = 112
    return Math.max(halfWidth + 8, Math.min(tooltip.containerWidth - halfWidth - 8, tooltip.x))
  }, [tooltip])

  return (
    <div ref={containerRef} className="relative">
      <Card className="p-6 bg-[#121212]/90 border-[#262626]">
        {/* Top LeetCode-style Summary Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-mono text-[#C7F36B] uppercase tracking-wider">
              Consistency DNA &bull; 365-Day Matrix
            </span>
            <div className="flex flex-wrap items-baseline gap-2">
              <h3 className="text-lg sm:text-xl font-bold text-[#FFFFFF] tracking-tight">
                {stats.totalCompletedLogs} habit check-ins
              </h3>
              <span className="text-xs text-[#858585] font-mono">in the past 365 days</span>
            </div>
          </div>

          {/* Right Stats + Habit Filter */}
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div className="flex items-center gap-5 text-xs font-mono">
              <div className="flex items-center gap-1.5">
                <span className="text-[#707070]">Active days:</span>
                <span className="text-[#F5F5F2] font-semibold">{stats.activeDays}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[#707070]">Max streak:</span>
                <span className="text-[#C7F36B] font-semibold">{stats.maxStreak}d</span>
              </div>
              <div className="hidden sm:flex items-center gap-1.5">
                <span className="text-[#707070]">Adherence:</span>
                <span className="text-[#F5F5F2] font-semibold">{stats.adherencePct}%</span>
              </div>
              <div className="hidden md:flex items-center gap-1.5">
                <span className="text-[#707070]">Resilience:</span>
                <span className="text-[#9B8CFF] font-semibold">{stats.resiliencePct}%</span>
              </div>
            </div>

            <select
              aria-label="Filter heatmap by habit"
              value={selectedHabitId}
              onChange={(e) => {
                setSelectedHabitId(e.target.value)
                clearTooltip()
              }}
              className="bg-[#161616] border border-[#2b2b2b] hover:border-[#404040] rounded-lg px-2.5 py-1.5 text-xs font-mono text-[#F5F5F2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C7F36B] transition-colors cursor-pointer"
            >
              <option value="all">All Habits</option>
              {habits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.icon} {h.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Heatmap Matrix Container */}
        <div
          className="rounded-xl bg-[#090909] border border-[#1c1c1c] p-4 sm:p-5"
          onPointerLeave={clearTooltip}
        >
          <div className="overflow-x-auto pb-1">
            <div
              role="grid"
              aria-label="365-day habit completion heatmap"
              className="inline-flex items-start gap-2.5 min-w-full justify-between"
            >
              {/* Weekday Axis Labels */}
              <div className="grid grid-rows-7 gap-[3px] pt-[1px] pr-1 select-none shrink-0" aria-hidden="true">
                {WEEKDAY_LABELS.map((label, idx) => (
                  <span
                    key={idx}
                    className="h-[11px] text-[10px] leading-[11px] font-mono text-[#5c5c5c] text-right"
                  >
                    {label}
                  </span>
                ))}
              </div>

              {/* Monthly Week-Column Blocks (LeetCode style) */}
              <div className="flex items-start gap-2 sm:gap-2.5 flex-1 justify-between">
                {monthBlocks.map((block) => (
                  <div key={block.key} className="flex flex-col items-center gap-2 shrink-0">
                    <div className="flex gap-[3px]">
                      {block.weeks.map((week, wIdx) => (
                        <div key={`${block.key}-w-${wIdx}`} className="grid grid-rows-7 gap-[3px]">
                          {week.map((cell, dIdx) => {
                            if (!cell) {
                              return <div key={`empty-${wIdx}-${dIdx}`} className="w-[11px] h-[11px]" />
                            }

                            const isActive = activeDate === cell.date
                            return (
                              <button
                                key={cell.date}
                                ref={(el) => {
                                  if (el) cellRefs.current.set(cell.date, el)
                                  else cellRefs.current.delete(cell.date)
                                }}
                                type="button"
                                tabIndex={effectiveRovingDate === cell.date ? 0 : -1}
                                aria-label={`${formatReadableDate(cell.date)}: ${cell.completedCount} of ${cell.scheduledCount} habits completed`}
                                onPointerEnter={(e) => showTooltipForCell(e.currentTarget, cell)}
                                onPointerDown={(e) => showTooltipForCell(e.currentTarget, cell)}
                                onFocus={(e) => showTooltipForCell(e.currentTarget, cell)}
                                onBlur={clearTooltip}
                                onKeyDown={(e) => handleCellKeyDown(e, cell)}
                                className={cn(
                                  'w-[11px] h-[11px] rounded-[2.5px] transition-transform duration-100 ease-out focus:outline-none motion-reduce:transition-opacity motion-reduce:transform-none cursor-pointer',
                                  getLevelClasses(cell.level),
                                  cell.isToday && 'ring-1 ring-[#F5F5F2]/50',
                                  isActive && 'scale-[1.35] ring-1 ring-[#FFFFFF] z-10'
                                )}
                              />
                            )
                          })}
                        </div>
                      ))}
                    </div>

                    <span className="text-[11px] font-mono text-[#686868] select-none">
                      {block.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Legend & Live Readout */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-4 text-[11px] font-mono text-[#707070]">
          <div className="min-h-[18px] flex items-center gap-2">
            {tooltip ? (
              <span className="text-[#B5B5B5]">
                <strong className="text-[#FFFFFF] font-semibold">
                  {tooltip.cell.completedCount}{' '}
                  {tooltip.cell.completedCount === 1 ? 'habit' : 'habits'} completed
                </strong>{' '}
                on {formatReadableDate(tooltip.cell.date)}
                {tooltip.cell.scheduledCount > 0 && (
                  <span className="text-[#787878]">
                    {' '}
                    ({tooltip.cell.completedCount}/{tooltip.cell.scheduledCount} &bull;{' '}
                    {Math.round(tooltip.cell.score * 100)}%)
                  </span>
                )}
              </span>
            ) : (
              <span>Hover or focus any day tile to inspect completed habits</span>
            )}
          </div>

          {/* Scale Legend: No colour -> Light (Low) -> Dark (High) */}
          <div className="flex items-center gap-2 shrink-0 select-none">
            <span>None</span>
            <div className="flex items-center gap-1" aria-label="Heatmap intensity scale from no colour to dark high score">
              <span
                title="0% (No colour)"
                className="w-[11px] h-[11px] rounded-[2.5px] bg-transparent border border-[#242424]"
              />
              <span
                title="1–25% (Low score)"
                className="w-[11px] h-[11px] rounded-[2.5px] bg-[#E4F9BD] border border-[#E4F9BD]/90"
              />
              <span
                title="26–50%"
                className="w-[11px] h-[11px] rounded-[2.5px] bg-[#9ED447] border border-[#9ED447]/80"
              />
              <span
                title="51–75%"
                className="w-[11px] h-[11px] rounded-[2.5px] bg-[#4A8622] border border-[#5B9D2E]/80"
              />
              <span
                title="76–100% (High score)"
                className="w-[11px] h-[11px] rounded-[2.5px] bg-[#1D4B16] border border-[#2F6E24]"
              />
            </div>
            <span>High</span>
          </div>
        </div>
      </Card>

      {/* Floating Anchored Translucent Hover Popover */}
      {tooltip && (
        <div
          role="tooltip"
          style={{
            left: `${tooltipLeft}px`,
            top: `${tooltip.y}px`,
            transformOrigin: tooltip.placeBelow ? 'top center' : 'bottom center',
          }}
          className={cn(
            'pointer-events-none absolute z-30 w-56 -translate-x-1/2 rounded-xl px-3.5 py-2.5',
            'bg-[#161616]/90 backdrop-blur-xl border border-[#323232] shadow-[0_12px_32px_rgba(0,0,0,0.65)]',
            '[@media(prefers-reduced-transparency:reduce)]:bg-[#161616] [@media(prefers-reduced-transparency:reduce)]:backdrop-blur-none',
            '[@media(prefers-contrast:more)]:bg-[#121212] [@media(prefers-contrast:more)]:border-[#666666]',
            'transition-[opacity,transform] duration-100 ease-out motion-reduce:transition-opacity motion-reduce:transform-none',
            tooltip.placeBelow ? 'translate-y-0' : '-translate-y-full'
          )}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[11px] font-mono text-[#9A9A9A]">
              {formatReadableDate(tooltip.cell.date)}
            </span>
            {tooltip.cell.scheduledCount > 0 && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#222222] text-[#C7F36B]">
                {Math.round(tooltip.cell.score * 100)}%
              </span>
            )}
          </div>

          <div className="text-xs font-semibold text-[#FFFFFF]">
            {tooltip.cell.scheduledCount === 0
              ? 'No habits scheduled'
              : `${tooltip.cell.completedCount} ${
                  tooltip.cell.completedCount === 1 ? 'habit' : 'habits'
                } completed`}
            {tooltip.cell.scheduledCount > 0 && (
              <span className="text-[#858585] font-normal font-mono">
                {' '}
                of {tooltip.cell.scheduledCount}
              </span>
            )}
          </div>

          {tooltip.cell.completedHabitNames.length > 0 && (
            <div className="mt-2 pt-1.5 border-t border-[#262626] flex flex-wrap gap-1">
              {tooltip.cell.completedHabitNames.slice(0, 3).map((h) => (
                <span
                  key={h.id}
                  className="inline-flex items-center gap-1 text-[10px] text-[#D4D4D4] bg-[#202020] px-1.5 py-0.5 rounded"
                >
                  <span>{h.icon}</span>
                  <span className="truncate max-w-[92px]">{h.name}</span>
                </span>
              ))}
              {tooltip.cell.completedHabitNames.length > 3 && (
                <span className="text-[10px] font-mono text-[#858585] px-1 py-0.5">
                  +{tooltip.cell.completedHabitNames.length - 3} more
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default ConsistencyHeatmap
