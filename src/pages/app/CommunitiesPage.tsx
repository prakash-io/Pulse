import React, { useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { useCommunities } from '@/lib/store'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { EmptyState } from '@/components/ui/EmptyState'

export default function CommunitiesPage() {
  const { user } = useAuth()
  const userId = user?.id || 'guest'
  const { communities, createCommunity, toggleCommunity } = useCommunities(userId)

  const [modalOpen, setModalOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    await createCommunity({
      name,
      description,
      creatorId: userId,
      privacy: 'open'
    })

    setName('')
    setDescription('')
    setModalOpen(false)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#FFFFFF] tracking-tight">
            Communities & Guilds
          </h1>
          <p className="text-xs text-[#858585] mt-1">
            Join campus cohorts, builder collectives, and athletic training guilds.
          </p>
        </div>

        <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
          + Create Community
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {communities.map((comm) => (
          <Card key={comm.id} className="p-6 bg-[#121212]/90 border-[#262626] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <span className="w-10 h-10 rounded-xl bg-[#1c1c1c] border border-[#2c2c2c] flex items-center justify-center text-lg">
                  🌐
                </span>
                <Badge variant="lime" size="sm">
                  {comm.memberCount} Members
                </Badge>
              </div>

              <h3 className="text-lg font-bold text-[#FFFFFF] mb-2">{comm.name}</h3>
              <p className="text-xs text-[#858585] leading-relaxed mb-6">{comm.description}</p>
            </div>

            <div className="pt-4 border-t border-[#1e1e1e] flex items-center justify-between">
              <span className="text-[11px] font-mono text-[#606060]">{comm.privacy.toUpperCase()}</span>
              <Button
                variant={comm.joined ? 'secondary' : 'primary'}
                size="sm"
                onClick={() => toggleCommunity(comm.id)}
              >
                {comm.joined ? 'Joined ✓' : 'Join Pod'}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Form a New Community"
        description="Create an open or invite-only community for your team, university, or cohort."
      >
        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          <Input
            label="Community Name"
            placeholder="e.g. Berkeley CS & AI Builders"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />

          <div className="flex flex-col gap-1.5 text-left">
            <label className="text-xs font-medium uppercase tracking-wider text-[#858585]">
              Description
            </label>
            <textarea
              className="w-full bg-[#171717] text-[#F5F5F2] text-sm rounded-xl p-3 border border-[#303030] focus:outline-none focus:border-[#C7F36B]"
              rows={3}
              placeholder="What habits, goals, and standards define this community?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          <div className="pt-3 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              Establish Community
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
