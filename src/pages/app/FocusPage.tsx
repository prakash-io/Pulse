import React, { useState, useEffect, useRef } from 'react'
import { useAuth } from '@/lib/auth-context'
import { useFocusSessions, useHabits } from '@/lib/store'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { Badge } from '@/components/ui/Badge'

export default function FocusPage() {
  const { user } = useAuth()
  const userId = user?.id || 'guest'
  const { sessions, startSession, completeSession } = useFocusSessions(userId)
  const { habits, completeHabit } = useHabits(userId)

  // Timer configuration
  const [selectedDuration, setSelectedDuration] = useState(25 * 60) // in seconds
  const [timeLeft, setTimeLeft] = useState(selectedDuration)
  const [isRunning, setIsRunning] = useState(false)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [linkedHabitId, setLinkedHabitId] = useState<string>('')
  const [sessionTitle] = useState('Deep Work Session')

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const activeSessionIdRef = useRef<string | null>(null)
  const linkedHabitIdRef = useRef<string>('')
  const selectedDurationRef = useRef<number>(selectedDuration)

  useEffect(() => {
    linkedHabitIdRef.current = linkedHabitId
  }, [linkedHabitId])

  useEffect(() => {
    selectedDurationRef.current = selectedDuration
  }, [selectedDuration])

  const finalizeSprint = async () => {
    setIsRunning(false)
    const duration = selectedDurationRef.current
    const elapsedMins = Math.round(duration / 60)
    const sessionId = activeSessionIdRef.current || activeSessionId
    const habitId = linkedHabitIdRef.current

    if (sessionId) {
      await completeSession(sessionId, duration)
    }

    if (habitId) {
      const todayStr = new Date().toISOString().split('T')[0]
      await completeHabit(habitId, todayStr, elapsedMins, `Logged via Focus Sprint: ${sessionTitle}`)
    }

    setTimeLeft(duration)
    setActiveSessionId(null)
    activeSessionIdRef.current = null
  }

  useEffect(() => {
    if (isRunning) {
      timerRef.current = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            if (timerRef.current) clearInterval(timerRef.current)
            void finalizeSprint()
            return 0
          }
          return prev - 1
        })
      }, 1000)
    } else {
      if (timerRef.current) clearInterval(timerRef.current)
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [isRunning])

  const handleStart = async () => {
    setIsRunning(true)
    const s = await startSession(sessionTitle, selectedDuration, linkedHabitId || undefined)
    setActiveSessionId(s.id)
    activeSessionIdRef.current = s.id
  }

  const handlePause = () => {
    setIsRunning(false)
  }

  const handleReset = () => {
    setIsRunning(false)
    setTimeLeft(selectedDuration)
    setActiveSessionId(null)
    activeSessionIdRef.current = null
  }

  const handleComplete = () => {
    void finalizeSprint()
  }

  const setPreset = (mins: number) => {
    if (isRunning) return
    const secs = mins * 60
    setSelectedDuration(secs)
    setTimeLeft(secs)
  }

  const formatTimer = (totalSeconds: number) => {
    const m = Math.floor(totalSeconds / 60)
    const s = totalSeconds % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  const progressPct = ((selectedDuration - timeLeft) / selectedDuration) * 100

  return (
    <div className="flex flex-col gap-8 max-w-4xl mx-auto">
      <div className="text-center">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-[#FFFFFF] tracking-tight">
          Focus Sprint Protocol
        </h1>
        <p className="text-xs text-[#858585] mt-2 max-w-md mx-auto">
          Single-task deep work sprints synchronized directly with your duration habits.
        </p>
      </div>

      {/* Main Focus Dial Card */}
      <Card className="p-8 sm:p-12 bg-[#121212]/95 border-[#262626] flex flex-col items-center text-center relative overflow-hidden">
        {/* Glow backdrop during active sprint */}
        {isRunning && (
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-[#C7F36B]/5 via-transparent to-transparent pointer-events-none animate-pulse" />
        )}

        {/* Preset Selectors */}
        <div className="flex flex-wrap justify-center gap-2 mb-10 z-10">
          {[15, 25, 45, 60, 90].map((m) => (
            <button
              key={m}
              onClick={() => setPreset(m)}
              disabled={isRunning}
              className={`px-3.5 py-1.5 rounded-xl font-mono text-xs font-semibold border transition-all ${
                selectedDuration === m * 60
                  ? 'bg-[#C7F36B] text-black border-[#C7F36B]'
                  : 'bg-[#181818] text-[#858585] border-[#2c2c2c] hover:border-[#444444]'
              }`}
            >
              {m}m
            </button>
          ))}
        </div>

        {/* Oversized Digital Countdown */}
        <div className="my-4 font-mono font-bold text-7xl sm:text-9xl text-[#FFFFFF] tracking-tighter select-none z-10">
          {formatTimer(timeLeft)}
        </div>

        {/* Session Progress Bar */}
        <div className="w-full max-w-md bg-[#1e1e1e] h-2 rounded-full overflow-hidden my-6 z-10">
          <div
            className="bg-[#C7F36B] h-full transition-all duration-1000 ease-linear shadow-[0_0_12px_#C7F36B]"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Controls */}
        <div className="flex items-center gap-4 mt-4 z-10">
          {!isRunning ? (
            <Button variant="primary" size="lg" className="px-10" onClick={handleStart}>
              Start Focus Sprint
            </Button>
          ) : (
            <>
              <Button variant="secondary" size="lg" onClick={handlePause}>
                Pause
              </Button>
              <Button variant="primary" size="lg" onClick={handleComplete}>
                Complete Sprint
              </Button>
            </>
          )}
          <Button variant="ghost" size="md" onClick={handleReset}>
            Reset
          </Button>
        </div>

        {/* Habit Link Dropdown */}
        <div className="mt-8 pt-6 border-t border-[#1e1e1e] w-full max-w-sm text-left z-10">
          <Select
            label="Synchronize Session to Habit"
            value={linkedHabitId}
            onChange={(e) => setLinkedHabitId(e.target.value)}
            options={[
              { label: 'Unlinked Sprint', value: '' },
              ...habits.map((h) => ({ label: `${h.icon} ${h.name}`, value: h.id }))
            ]}
          />
        </div>
      </Card>

      {/* Focus History Logs */}
      <Card className="p-6 bg-[#121212]/90 border-[#262626]">
        <h3 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase mb-4">
          Recent Focus Sprints
        </h3>

        {sessions.length === 0 ? (
          <p className="text-xs text-[#858585]">Complete your first sprint to establish your record.</p>
        ) : (
          <div className="divide-y divide-[#1e1e1e]">
            {sessions.slice(0, 5).map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-3">
                  <span className="text-base">⏱️</span>
                  <div>
                    <span className="font-semibold text-white">{s.title}</span>
                    <span className="text-[10px] text-[#707070] font-mono block">
                      {new Date(s.startedAt).toLocaleDateString()} &bull; {Math.round(s.duration / 60)} mins
                    </span>
                  </div>
                </div>
                <Badge variant="lime" size="sm">COMPLETED</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
