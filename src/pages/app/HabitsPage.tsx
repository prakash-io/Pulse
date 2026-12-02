import React, { useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { useHabits } from '@/lib/store'
import { Habit, HabitType, HabitCategory, HabitFrequency, PrivacyLevel } from '@/lib/types'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { Badge } from '@/components/ui/Badge'
import { Tabs } from '@/components/ui/Tabs'
import { EmptyState } from '@/components/ui/EmptyState'

export default function HabitsPage() {
  const { user } = useAuth()
  const userId = user?.id || 'guest'
  const { habits, archivedHabits, createHabit, updateHabit, archiveHabit, deleteHabit, getStreak } = useHabits(userId)

  const [activeTab, setActiveTab] = useState('active')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null)

  // Form State
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<HabitCategory>('productivity')
  const [icon, setIcon] = useState('⚡')
  const [accentColor, setAccentColor] = useState('#C7F36B')
  const [type, setType] = useState<HabitType>('boolean')
  const [targetValue, setTargetValue] = useState(1)
  const [unit, setUnit] = useState('times')
  const [frequency, setFrequency] = useState<HabitFrequency>('daily')
  const [selectedDays, setSelectedDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6])
  const [privacy, setPrivacy] = useState<PrivacyLevel>('friends')

  const emojis = ['⚡', '📚', '🏃', '💧', '💻', '🧘', '✍️', '🥦', '🎯', '💤', '🧠', '🎧', '🔋', '🔥', '🎨', '🛡️']
  const colors = ['#C7F36B', '#9B8CFF', '#66BFFF', '#FF806B']
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

  const openCreateModal = () => {
    setEditingHabit(null)
    setName('')
    setDescription('')
    setCategory('productivity')
    setIcon('⚡')
    setAccentColor('#C7F36B')
    setType('boolean')
    setTargetValue(1)
    setUnit('times')
    setFrequency('daily')
    setSelectedDays([0, 1, 2, 3, 4, 5, 6])
    setPrivacy('friends')
    setModalOpen(true)
  }

  const openEditModal = (habit: Habit) => {
    setEditingHabit(habit)
    setName(habit.name)
    setDescription(habit.description || '')
    setCategory(habit.category)
    setIcon(habit.icon)
    setAccentColor(habit.accentColor)
    setType(habit.type)
    setTargetValue(habit.targetValue)
    setUnit(habit.unit)
    setFrequency(habit.frequency)
    setSelectedDays(habit.selectedDays)
    setPrivacy(habit.privacy)
    setModalOpen(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    if (editingHabit) {
      updateHabit(editingHabit.id, {
        name,
        description,
        category,
        icon,
        accentColor,
        type,
        targetValue,
        unit,
        frequency,
        selectedDays,
        privacy,
      })
    } else {
      createHabit({
        userId,
        name,
        description,
        category,
        icon,
        accentColor,
        type,
        targetValue,
        unit,
        frequency,
        selectedDays,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        startDate: new Date().toISOString().split('T')[0],
        restDays: [],
        privacy,
        tags: [category],
      })
    }
    setModalOpen(false)
  }

  const toggleDay = (idx: number) => {
    if (selectedDays.includes(idx)) {
      if (selectedDays.length > 1) {
        setSelectedDays(selectedDays.filter((d) => d !== idx))
      }
    } else {
      setSelectedDays([...selectedDays, idx].sort())
    }
  }

  const displayedHabits = activeTab === 'active' ? habits : archivedHabits

  return (
    <div className="flex flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#FFFFFF] tracking-tight">
            My Habit Protocols
          </h1>
          <p className="text-xs text-[#858585] mt-1">
            Architect custom tracking modes, frequency constraints, and recovery thresholds.
          </p>
        </div>

        <Button variant="primary" size="sm" onClick={openCreateModal}>
          + Create New Habit
        </Button>
      </div>

      {/* Tabs */}
      <Tabs
        tabs={[
          { id: 'active', label: 'Active Protocols', count: habits.length },
          { id: 'archived', label: 'Archived', count: archivedHabits.length },
        ]}
        activeTab={activeTab}
        onChange={setActiveTab}
      />

      {/* Habits Grid */}
      {displayedHabits.length === 0 ? (
        <EmptyState
          icon="🎯"
          title={activeTab === 'active' ? 'No active habits yet' : 'No archived habits'}
          description={
            activeTab === 'active'
              ? 'Build your first habit protocol with measurable targets.'
              : 'Archived habits will be stored here for future reactivation.'
          }
          actionLabel={activeTab === 'active' ? 'Create Habit' : undefined}
          onAction={activeTab === 'active' ? openCreateModal : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {displayedHabits.map((habit) => {
            const streak = getStreak(habit.id)
            return (
              <Card
                key={habit.id}
                className="p-5 bg-[#121212]/90 border-[#262626] flex flex-col justify-between hover:border-[#383838] transition-all"
              >
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-2xl p-2 rounded-xl bg-[#1a1a1a] border border-[#2b2b2b]">
                      {habit.icon}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" size="sm" className="font-mono text-[10px]">
                        {habit.type.toUpperCase()}
                      </Badge>
                      <Badge variant="lime" size="sm">
                        {streak.current}d 🔥
                      </Badge>
                    </div>
                  </div>

                  <h3 className="text-base font-bold text-[#FFFFFF] mb-1">{habit.name}</h3>
                  <p className="text-xs text-[#858585] line-clamp-2 mb-4">
                    {habit.description || 'No description added.'}
                  </p>

                  <div className="flex flex-wrap gap-1.5 mb-4">
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1a1a1a] text-[#858585] border border-[#282828]">
                      {habit.targetValue} {habit.unit}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1a1a1a] text-[#858585] border border-[#282828]">
                      {habit.frequency}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1a1a1a] text-[#858585] border border-[#282828]">
                      {habit.privacy}
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#1e1e1e] flex items-center justify-between">
                  <span className="text-[11px] font-mono text-[#606060]">
                    Best: {streak.longest}d
                  </span>
                  <div className="flex items-center gap-2">
                    {activeTab === 'active' ? (
                      <>
                        <button
                          onClick={() => openEditModal(habit)}
                          className="text-xs text-[#858585] hover:text-white px-2 py-1 rounded hover:bg-[#1f1f1f]"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => archiveHabit(habit.id)}
                          className="text-xs text-[#858585] hover:text-[#FF806B] px-2 py-1 rounded hover:bg-[#1f1f1f]"
                        >
                          Archive
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => updateHabit(habit.id, { archived: false })}
                          className="text-xs text-[#C7F36B] hover:underline"
                        >
                          Restore
                        </button>
                        <button
                          onClick={() => deleteHabit(habit.id)}
                          className="text-xs text-[#FF806B] hover:underline"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* ── Create / Edit Habit Modal ── */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingHabit ? 'Edit Habit Protocol' : 'Architect New Habit'}
        description="Configure target mechanics, measurement units, and scheduling frequency."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <Input
            label="Habit Name"
            placeholder="e.g. Zone 2 Aerobic Training"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div className="flex flex-col gap-1.5 text-left">
            <label className="text-xs font-medium uppercase tracking-wider text-[#858585]">
              Description (Optional)
            </label>
            <textarea
              className="w-full bg-[#171717] text-[#F5F5F2] text-sm rounded-xl p-3 border border-[#303030] focus:outline-none focus:border-[#C7F36B]"
              rows={2}
              placeholder="Why does this habit matter for your momentum?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {/* Icon & Accent Color Selectors */}
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium uppercase tracking-wider text-[#858585]">
                Emoji Icon
              </label>
              <div className="flex flex-wrap gap-1.5 p-2 bg-[#141414] rounded-xl border border-[#2b2b2b]">
                {emojis.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => setIcon(e)}
                    className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center ${
                      icon === e ? 'bg-[#C7F36B]/20 border border-[#C7F36B]' : 'hover:bg-[#202020]'
                    }`}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-xs font-medium uppercase tracking-wider text-[#858585]">
                Accent Highlight
              </label>
              <div className="flex items-center gap-3 p-3 bg-[#141414] rounded-xl border border-[#2b2b2b] h-[52px]">
                {colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAccentColor(c)}
                    className={`w-6 h-6 rounded-full border-2 ${
                      accentColor === c ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Type & Target */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Tracking Type"
              value={type}
              onChange={(e) => setType(e.target.value as HabitType)}
              options={[
                { label: 'Boolean (Yes/No)', value: 'boolean' },
                { label: 'Count (e.g. 5 problems)', value: 'count' },
                { label: 'Duration (Minutes)', value: 'duration' },
                { label: 'Quantity (e.g. 3 Litres)', value: 'quantity' },
                { label: 'Reduction (Stay below)', value: 'reduction' },
              ]}
            />

            <Input
              type="number"
              label="Target Goal"
              value={targetValue}
              onChange={(e) => setTargetValue(Number(e.target.value))}
              disabled={type === 'boolean'}
              min={1}
            />

            <Input
              label="Unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="e.g. pages, mins"
            />
          </div>

          {/* Frequency & Custom Days */}
          <div className="flex flex-col gap-2">
            <Select
              label="Schedule Frequency"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as HabitFrequency)}
              options={[
                { label: 'Every Day (Daily)', value: 'daily' },
                { label: 'Weekdays Only (Mon-Fri)', value: 'weekdays' },
                { label: 'Custom Selected Days', value: 'custom' },
              ]}
            />

            {frequency === 'custom' && (
              <div className="flex items-center gap-2 mt-2">
                {weekdays.map((day, idx) => {
                  const active = selectedDays.includes(idx)
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(idx)}
                      className={`flex-1 py-1.5 text-xs font-mono rounded-lg border ${
                        active
                          ? 'bg-[#C7F36B] text-black font-bold border-[#C7F36B]'
                          : 'bg-[#181818] text-[#858585] border-[#2d2d2d]'
                      }`}
                    >
                      {day}
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <Select
            label="Privacy Level"
            value={privacy}
            onChange={(e) => setPrivacy(e.target.value as PrivacyLevel)}
            options={[
              { label: 'Friends & Pod Members', value: 'friends' },
              { label: '100% Private (Ghost Mode)', value: 'private' },
              { label: 'Public (Community Leaderboards)', value: 'public' },
            ]}
          />

          <div className="pt-4 border-t border-[#252525] flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              {editingHabit ? 'Save Changes' : 'Create Protocol'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
