import type { PulseDb } from '../db'
import { habitCompletions, habits } from '../db/schema'
import { and, eq } from 'drizzle-orm'

export function isHabitScheduledForDate(
  habit: {
    startDate: string
    endDate: string | null
    restDays: number[]
    frequency: string
    selectedDays: number[]
  },
  dateStr: string
): boolean {
  const d = new Date(dateStr + 'T00:00:00')
  const dayOfWeek = d.getDay()

  if (habit.startDate > dateStr) return false
  if (habit.endDate && habit.endDate < dateStr) return false
  if (habit.restDays.includes(dayOfWeek)) return false

  if (habit.frequency === 'daily') return true
  if (habit.frequency === 'weekdays') return dayOfWeek >= 1 && dayOfWeek <= 5
  if (habit.frequency === 'custom') return habit.selectedDays.includes(dayOfWeek)
  return true
}

export async function calculateMaxStreakForUser(db: PulseDb, userId: string): Promise<number> {
  const [userHabits, userCompletions] = await Promise.all([
    db.select().from(habits).where(and(eq(habits.userId, userId), eq(habits.archived, false))),
    db.select().from(habitCompletions).where(eq(habitCompletions.userId, userId)),
  ])

  if (userHabits.length === 0) return 0

  const valueByHabitDate = new Map<string, number>()
  for (const c of userCompletions) {
    const key = `${c.habitId}__${c.date}`
    valueByHabitDate.set(key, (valueByHabitDate.get(key) ?? 0) + c.value)
  }

  let maxStreak = 0
  const today = new Date()

  for (const h of userHabits) {
    const selectedDays = JSON.parse(h.selectedDays) as number[]
    const restDays = JSON.parse(h.restDays) as number[]
    let longest = 0
    let temp = 0
    const checkDate = new Date(today)

    for (let i = 0; i < 365; i++) {
      const dateStr = checkDate.toISOString().split('T')[0]
      const scheduled = isHabitScheduledForDate(
        {
          startDate: h.startDate,
          endDate: h.endDate,
          restDays,
          frequency: h.frequency,
          selectedDays,
        },
        dateStr
      )

      if (!scheduled) {
        checkDate.setDate(checkDate.getDate() - 1)
        continue
      }

      const val = valueByHabitDate.get(`${h.id}__${dateStr}`) ?? 0
      const hasLog = valueByHabitDate.has(`${h.id}__${dateStr}`)
      const completed =
        h.type === 'boolean'
          ? val >= 1
          : h.type === 'reduction'
          ? hasLog && val <= h.targetValue
          : val >= h.targetValue

      if (completed) {
        temp += 1
        longest = Math.max(longest, temp)
      } else {
        temp = 0
      }

      checkDate.setDate(checkDate.getDate() - 1)
    }

    maxStreak = Math.max(maxStreak, longest)
  }

  return maxStreak
}
