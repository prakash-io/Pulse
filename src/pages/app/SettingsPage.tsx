import React, { useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Toggle } from '@/components/ui/Toggle'
import { Select } from '@/components/ui/Select'

export default function SettingsPage() {
  const { user, updateUser, logout } = useAuth()

  const [displayName, setDisplayName] = useState(user?.displayName || '')
  const [timezone, setTimezone] = useState(user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone)
  const [ghostMode, setGhostMode] = useState(false)
  const [dailyReminders, setDailyReminders] = useState(true)
  const [savedSuccess, setSavedSuccess] = useState(false)

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    updateUser({
      displayName,
      timezone,
    })
    setSavedSuccess(true)
    setTimeout(() => setSavedSuccess(false), 3000)
  }

  return (
    <div className="flex flex-col gap-8 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#FFFFFF] tracking-tight">
          System Preferences
        </h1>
        <p className="text-xs text-[#858585] mt-1">
          Manage your personal profile, Ghost Mode privacy sovereignty, and workspace options.
        </p>
      </div>

      {savedSuccess && (
        <div className="p-3 rounded-xl bg-[#C7F36B]/15 border border-[#C7F36B]/30 text-xs font-mono text-[#C7F36B]">
          Preferences successfully saved to local vault &bull; Changes applied
        </div>
      )}

      <form onSubmit={handleSave} className="flex flex-col gap-6">
        {/* Profile Details */}
        <Card className="p-6 bg-[#121212]/90 border-[#262626] flex flex-col gap-4">
          <h2 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase">
            Profile Settings
          </h2>

          <Input
            label="Display Name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />

          <Input
            label="Email Address"
            value={user?.email || ''}
            disabled
            helper="Your email is strictly used for authentication."
          />

          <Select
            label="Timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            options={[
              { label: 'UTC (Universal Coordinated Time)', value: 'UTC' },
              { label: 'America/New_York (Eastern)', value: 'America/New_York' },
              { label: 'America/Los_Angeles (Pacific)', value: 'America/Los_Angeles' },
              { label: 'Europe/London (GMT)', value: 'Europe/London' },
              { label: 'Europe/Berlin (CET)', value: 'Europe/Berlin' },
              { label: 'Asia/Kolkata (IST)', value: 'Asia/Kolkata' },
              { label: 'Asia/Tokyo (JST)', value: 'Asia/Tokyo' },
            ]}
          />
        </Card>

        {/* Privacy & Ghost Mode */}
        <Card className="p-6 bg-[#121212]/90 border-[#262626] flex flex-col gap-4">
          <h2 className="text-sm font-bold text-[#FFFFFF] font-mono uppercase">
            Privacy & Ghost Mode
          </h2>

          <Toggle
            label="Ghost Mode"
            description="Hide your streak milestones and active pods from public feeds without losing your personal historical data."
            checked={ghostMode}
            onChange={setGhostMode}
          />

          <Toggle
            label="Daily Smart Prompts"
            description="Receive unobtrusive behavioral check-in prompts before midnight."
            checked={dailyReminders}
            onChange={setDailyReminders}
          />
        </Card>

        {/* Action Buttons */}
        <div className="flex justify-between items-center pt-2">
          <Button type="button" variant="danger" onClick={logout}>
            Log Out of Workspace
          </Button>

          <Button type="submit" variant="primary">
            Save Preferences
          </Button>
        </div>
      </form>
    </div>
  )
}
