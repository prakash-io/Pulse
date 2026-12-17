import React, { useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { useChallenges } from '@/lib/store'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Progress } from '@/components/ui/Progress'
import { Tabs } from '@/components/ui/Tabs'

export default function ChallengesPage() {
  const { user } = useAuth()
  const userId = user?.id || 'guest'
  const { challenges, createChallenge, joinChallenge, logChallengeProgress } = useChallenges(userId)

  const [activeTab, setActiveTab] = useState('active')
  const [modalOpen, setModalOpen] = useState(false)
  const [statusNotice, setStatusNotice] = useState<string | null>(null)

  // Create Form State
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [durationDays, setDurationDays] = useState(30)
  const [unit, setUnit] = useState('mins')
  const [targetPerDay, setTargetPerDay] = useState(45)

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return

    const today = new Date()
    const endDate = new Date(today.getTime() + durationDays * 86400000)

    await createChallenge({
      title,
      description,
      habitType: 'duration',
      targetPerDay,
      unit,
      durationDays,
      startDate: today.toISOString().split('T')[0],
      endDate: endDate.toISOString().split('T')[0],
      creatorId: userId,
      privacy: 'public',
      participants: [
        {
          userId,
          username: user?.username || 'you',
          displayName: user?.displayName || 'You',
          progress: 0,
          daysCompleted: 0,
          currentStreak: 0
        }
      ]
    })

    setTitle('')
    setDescription('')
    setModalOpen(false)
  }

  const activeList = challenges.filter((c) => {
    const myPart = c.participants.find((p) => p.userId === userId)
    return c.status !== 'completed' && (myPart?.progress ?? 0) < 100
  })

  const completedList = challenges.filter((c) => {
    const myPart = c.participants.find((p) => p.userId === userId)
    return c.status === 'completed' || (myPart?.progress ?? 0) >= 100
  })

  const displayedChallenges = activeTab === 'active' ? activeList : completedList

  const handleLogProgress = async (challengeId: string) => {
    const res = await logChallengeProgress(challengeId)
    if (res.alreadyLoggedToday) {
      setStatusNotice('Progress already logged for today on this sprint.')
    } else {
      setStatusNotice(`Sprint logged! ${res.daysCompleted} days completed (${res.progress}%).`)
    }
    setTimeout(() => setStatusNotice(null), 3000)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#FFFFFF] tracking-tight">
            Cohort Challenges
          </h1>
          <p className="text-xs text-[#858585] mt-1">
            Test your discipline in 7, 14, and 30-day shared endurance sprints.
          </p>
        </div>

        <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
          + Launch Challenge
        </Button>
      </div>

      <Tabs
        tabs={[
          { id: 'active', label: 'Active Sprints', count: activeList.length },
          { id: 'completed', label: 'Hall of Fame', count: completedList.length }
        ]}
        activeTab={activeTab}
        onChange={setActiveTab}
      />

      {statusNotice && (
        <div className="p-3 rounded-xl bg-[#C7F36B]/15 border border-[#C7F36B]/30 text-xs font-mono text-[#C7F36B]">
          {statusNotice}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {displayedChallenges.map((c) => {
          const isParticipant = c.participants.some((p) => p.userId === userId)
          return (
            <Card key={c.id} className="p-6 bg-[#121212]/90 border-[#262626] flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="px-3 py-1 rounded-full bg-[#C7F36B]/15 text-[#C7F36B] font-mono text-xs font-bold border border-[#C7F36B]/30">
                    {c.durationDays}-DAY SPRINT
                  </span>
                  <span className="text-xs font-mono text-[#858585]">
                    Ends: {c.endDate}
                  </span>
                </div>

                <h3 className="text-lg font-bold text-[#FFFFFF] mb-2">{c.title}</h3>
                <p className="text-xs text-[#858585] leading-relaxed mb-6">{c.description}</p>

                {/* Leaderboard Roster Preview */}
                <div className="flex flex-col gap-3 pt-2">
                  <span className="text-xs font-mono uppercase text-[#606060]">Live Leaderboard</span>
                  {c.participants.map((p, idx) => (
                    <div key={p.userId} className="flex items-center justify-between text-xs p-2 rounded-lg bg-[#161616]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[#858585]">#{idx + 1}</span>
                        <span className="font-semibold text-white">{p.displayName}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[#C7F36B]">{p.currentStreak}d streak</span>
                        <span className="font-mono text-[#858585]">{p.progress}%</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#1e1e1e] flex justify-between items-center">
                <span className="text-xs font-mono text-[#858585]">
                  Target: {c.targetPerDay} {c.unit}/day
                </span>
                {isParticipant ? (
                  <Button variant="primary" size="sm" onClick={() => handleLogProgress(c.id)}>
                    Log Progress
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" onClick={() => joinChallenge(c.id)}>
                    Join Sprint
                  </Button>
                )}
              </div>
            </Card>
          )
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Architect a Cohort Challenge"
        description="Set the target threshold, daily duration, and invite friends to compete."
      >
        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          <Input
            label="Challenge Title"
            placeholder="e.g. 30-Day Zero Sugar & Hydration"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <div className="flex flex-col gap-1.5 text-left">
            <label className="text-xs font-medium uppercase tracking-wider text-[#858585]">
              Description
            </label>
            <textarea
              className="w-full bg-[#171717] text-[#F5F5F2] text-sm rounded-xl p-3 border border-[#303030] focus:outline-none focus:border-[#C7F36B]"
              rows={2}
              placeholder="What are the strict rules for this cohort?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Select
              label="Sprint Length"
              value={durationDays}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              options={[
                { label: '7-Day Kickstart', value: 7 },
                { label: '14-Day Momentum', value: 14 },
                { label: '30-Day Identity Shift', value: 30 },
              ]}
            />

            <Input
              type="number"
              label="Daily Quota"
              value={targetPerDay}
              onChange={(e) => setTargetPerDay(Number(e.target.value))}
            />
          </div>

          <div className="pt-3 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Launch Cohort Sprint
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
