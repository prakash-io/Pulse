import React, { useEffect } from 'react'
import { useAuth } from '@/lib/auth-context'
import { useHabits, useAchievements, useFocusSessions } from '@/lib/store'
import { Card } from '@/components/ui/Card'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Link } from 'react-router-dom'

export default function ProfilePage() {
  const { user } = useAuth()
  const userId = user?.id || 'guest'
  const { habits, completions, getStreak } = useHabits(userId)
  const { achievements, initAchievements } = useAchievements(userId)
  const { sessions } = useFocusSessions(userId)

  useEffect(() => {
    initAchievements()
  }, [initAchievements])

  const streaks = habits.map((h) => getStreak(h.id))
  const longestStreak = streaks.reduce((max, s) => Math.max(max, s.longest), 0)
  const totalFocusMins = sessions.reduce((sum, s) => sum + Math.round(s.elapsed / 60), 0)

  return (
    <div className="flex flex-col gap-8 max-w-5xl mx-auto">
      {/* Profile Header Card */}
      <Card className="p-8 bg-[#121212]/95 border-[#262626] flex flex-col sm:flex-row items-center sm:items-start justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
          <Avatar
            name={user?.displayName || user?.username || 'User'}
            size="xl"
            status="online"
            className="ring-4 ring-[#C7F36B]/20"
          />
          <div>
            <div className="flex items-center gap-2 justify-center sm:justify-start">
              <h1 className="text-2xl font-extrabold text-[#FFFFFF]">
                {user?.displayName || user?.username}
              </h1>
              <Badge variant="lime" size="sm">VERIFIED</Badge>
            </div>
            <span className="text-xs text-[#858585] font-mono">@{user?.username}</span>
            <p className="text-xs text-[#707070] mt-2">
              Member since {new Date(user?.createdAt || Date.now()).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </p>
          </div>
        </div>

        <Link to="/app/settings">
          <Button variant="secondary" size="sm">
            Edit Settings
          </Button>
        </Link>
      </Card>

      {/* Lifetime Stats Matrix */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="p-5 bg-[#121212]/90 border-[#242424]">
          <span className="text-xs font-mono uppercase text-[#858585]">Total Protocols</span>
          <div className="text-3xl font-bold font-mono text-[#FFFFFF] mt-1">{habits.length}</div>
        </Card>

        <Card className="p-5 bg-[#121212]/90 border-[#242424]">
          <span className="text-xs font-mono uppercase text-[#858585]">Verified Check-ins</span>
          <div className="text-3xl font-bold font-mono text-[#C7F36B] mt-1">{completions.length}</div>
        </Card>

        <Card className="p-5 bg-[#121212]/90 border-[#242424]">
          <span className="text-xs font-mono uppercase text-[#858585]">Peak Record Streak</span>
          <div className="text-3xl font-bold font-mono text-[#9B8CFF] mt-1">{longestStreak}d</div>
        </Card>

        <Card className="p-5 bg-[#121212]/90 border-[#242424]">
          <span className="text-xs font-mono uppercase text-[#858585]">Deep Focus Time</span>
          <div className="text-3xl font-bold font-mono text-[#66BFFF] mt-1">{totalFocusMins}m</div>
        </Card>
      </div>

      {/* Achievements Showcase */}
      <Card className="p-6 bg-[#121212]/90 border-[#262626]">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-base font-bold text-[#FFFFFF]">Milestones & Badges</h2>
            <p className="text-xs text-[#858585]">Earned through rigorous daily execution.</p>
          </div>
          <span className="text-xs font-mono text-[#C7F36B]">
            {achievements.filter((a) => a.earnedAt).length} / {achievements.length} Unlocked
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {achievements.map((ach) => {
            const unlocked = Boolean(ach.earnedAt)
            return (
              <div
                key={ach.id}
                className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${
                  unlocked
                    ? 'bg-[#151912] border-[#C7F36B]/30'
                    : 'bg-[#141414] border-[#222222] opacity-40'
                }`}
              >
                <div>
                  <span className="text-3xl mb-3 block">{ach.icon}</span>
                  <h3 className="text-sm font-bold text-white mb-1">{ach.name}</h3>
                  <p className="text-[11px] text-[#858585]">{ach.description}</p>
                </div>

                <div className="mt-4 pt-2 border-t border-[#202020] text-[10px] font-mono">
                  {unlocked ? (
                    <span className="text-[#C7F36B]">UNLOCKED ✓</span>
                  ) : (
                    <span className="text-[#606060]">LOCKED</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </Card>
    </div>
  )
}
