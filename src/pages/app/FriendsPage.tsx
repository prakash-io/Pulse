import React, { useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { useFriends, useActivityFeed } from '@/lib/store'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Tabs } from '@/components/ui/Tabs'
import { EmptyState } from '@/components/ui/EmptyState'

export default function FriendsPage() {
  const { user } = useAuth()
  const userId = user?.id || 'guest'
  const { acceptedFriends, pendingReceived, addFriend, removeFriend, updateFriend } = useFriends(userId)
  const { feed } = useActivityFeed(userId)

  const [activeTab, setActiveTab] = useState('feed')
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [searchUsername, setSearchUsername] = useState('')
  const [friendError, setFriendError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!searchUsername.trim()) return
    setFriendError('')
    setSubmitting(true)

    try {
      await addFriend(searchUsername)
      setSearchUsername('')
      setAddModalOpen(false)
    } catch (err: any) {
      setFriendError(err.message || 'Unable to connect friend')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#FFFFFF] tracking-tight">
            Accountability Network
          </h1>
          <p className="text-xs text-[#858585] mt-1">
            Build consistency with trusted peers. Review real-time milestones and pod streaks.
          </p>
        </div>

        <Button variant="primary" size="sm" onClick={() => setAddModalOpen(true)}>
          + Connect Friend
        </Button>
      </div>

      <Tabs
        tabs={[
          { id: 'feed', label: 'Activity Feed' },
          { id: 'friends', label: 'My Friends', count: acceptedFriends.length },
          { id: 'requests', label: 'Requests', count: pendingReceived.length }
        ]}
        activeTab={activeTab}
        onChange={setActiveTab}
      />

      {/* ── Tab 1: Activity Feed ── */}
      {activeTab === 'feed' && (
        <div className="flex flex-col gap-4 max-w-2xl">
          {feed.length === 0 ? (
            <EmptyState
              icon="👥"
              title="No friend activity yet"
              description="Connect with friends or accountability pods to see live streak milestones."
              actionLabel="Add Friend"
              onAction={() => setAddModalOpen(true)}
            />
          ) : (
            feed.map((item) => (
              <Card key={item.id} className="p-4 bg-[#121212]/90 border-[#242424] flex items-start gap-3.5">
                <Avatar name={item.displayName || item.username} size="sm" />
                <div className="flex flex-col flex-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#FFFFFF]">
                      {item.displayName || item.username}{' '}
                      <span className="text-[#858585] font-normal font-mono">@{item.username}</span>
                    </span>
                    <span className="text-[10px] text-[#606060] font-mono">
                      {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <p className="text-xs text-[#d0d0d0] mt-1">{item.message}</p>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* ── Tab 2: Friends List ── */}
      {activeTab === 'friends' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {acceptedFriends.length === 0 ? (
            <div className="col-span-full">
              <EmptyState
                icon="🤝"
                title="Your circle is empty"
                description="Habit formation has a 3.4x higher success rate when shared with peers."
                actionLabel="Connect a Friend"
                onAction={() => setAddModalOpen(true)}
              />
            </div>
          ) : (
            acceptedFriends.map((f) => (
              <Card key={f.id} className="p-4 bg-[#121212]/90 border-[#242424] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Avatar name={f.displayName} src={f.avatarUrl} size="md" status="online" />
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold text-[#FFFFFF]">{f.displayName}</span>
                    <span className="text-xs text-[#858585] font-mono">@{f.username}</span>
                  </div>
                </div>
                <button
                  onClick={() => removeFriend(f.id)}
                  className="text-xs text-[#707070] hover:text-[#FF806B] px-2 py-1 rounded hover:bg-[#1a1a1a]"
                >
                  Disconnect
                </button>
              </Card>
            ))
          )}
        </div>
      )}

      {/* ── Tab 3: Requests ── */}
      {activeTab === 'requests' && (
        <div className="flex flex-col gap-3 max-w-xl">
          {pendingReceived.length === 0 ? (
            <EmptyState
              icon="📬"
              title="No pending requests"
              description="You're all caught up on friend invites."
            />
          ) : (
            pendingReceived.map((req) => (
              <Card key={req.id} className="p-4 bg-[#121212]/90 border-[#242424] flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Avatar name={req.displayName} size="sm" />
                  <div>
                    <span className="text-sm font-semibold text-[#FFFFFF]">{req.displayName}</span>
                    <span className="text-xs text-[#858585] font-mono block">@{req.username}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => updateFriend(req.id, { status: 'accepted' })}
                  >
                    Accept
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => removeFriend(req.id)}
                  >
                    Decline
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Add Friend Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => {
          setAddModalOpen(false)
          setFriendError('')
        }}
        title="Connect Accountability Partner"
        description="Enter a registered user handle (e.g. alex_builder) to send a connection request."
      >
        <form onSubmit={handleAddFriend} className="flex flex-col gap-4">
          {friendError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-[#FF806B]">
              {friendError}
            </div>
          )}
          <Input
            label="Peer Username"
            placeholder="e.g. jordan_runner"
            value={searchUsername}
            onChange={(e) => setSearchUsername(e.target.value)}
            required
            autoFocus
          />

          <div className="pt-2 flex justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setAddModalOpen(false)
                setFriendError('')
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Send Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
