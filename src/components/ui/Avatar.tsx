import React, { useState, useEffect } from 'react'
import { cn } from '@/lib/utils'

export const AVATAR_PRESET_STYLES: Record<string, { bg: string; glyph: string; label: string }> = {
  'preset:lime-orbit': {
    bg: 'bg-gradient-to-br from-[#C7F36B] via-[#7DC832] to-[#1D330A] text-[#080808]',
    glyph: '◎',
    label: 'Lime Orbit',
  },
  'preset:violet-pulse': {
    bg: 'bg-gradient-to-br from-[#9B8CFF] via-[#6752E6] to-[#1A1438] text-white',
    glyph: '◈',
    label: 'Violet Pulse',
  },
  'preset:sky-horizon': {
    bg: 'bg-gradient-to-br from-[#66BFFF] via-[#2782D8] to-[#0E243B] text-white',
    glyph: '◇',
    label: 'Sky Horizon',
  },
  'preset:coral-spark': {
    bg: 'bg-gradient-to-br from-[#FF806B] via-[#D94E3B] to-[#36140F] text-white',
    glyph: '✦',
    label: 'Coral Spark',
  },
  'preset:emerald-grid': {
    bg: 'bg-gradient-to-br from-[#34D399] via-[#059669] to-[#0B2E22] text-white',
    glyph: '⬡',
    label: 'Emerald Grid',
  },
  'preset:obsidian-core': {
    bg: 'bg-gradient-to-br from-[#3A3A3A] via-[#1C1C1C] to-[#080808] text-[#C7F36B]',
    glyph: '●',
    label: 'Obsidian Core',
  },
}

export interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string
  name: string
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  status?: 'online' | 'offline' | 'busy'
}

export function Avatar({
  src,
  name,
  size = 'md',
  status,
  className,
  ...props
}: AvatarProps) {
  const [imgError, setImgError] = useState(false)

  useEffect(() => {
    setImgError(false)
  }, [src])

  const getInitials = (n: string) => {
    return n
      .split(' ')
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'P'
  }

  const sizes = {
    xs: 'w-6 h-6 text-[10px]',
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-14 h-14 text-base font-semibold',
    xl: 'w-20 h-20 text-xl font-bold'
  }

  const preset = src && src in AVATAR_PRESET_STYLES ? AVATAR_PRESET_STYLES[src] : null

  return (
    <div className={cn('relative inline-flex shrink-0 select-none', className)} {...props}>
      <div
        className={cn(
          'rounded-full overflow-hidden bg-[#202020] border border-[#303030] flex items-center justify-center font-medium text-[#F5F5F2]',
          sizes[size],
          preset?.bg
        )}
      >
        {preset ? (
          <span aria-hidden="true">{preset.glyph}</span>
        ) : src && !imgError ? (
          <img
            src={src}
            alt={name}
            className="w-full h-full object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
      {status && (
        <span
          className={cn(
            'absolute bottom-0 right-0 block rounded-full ring-2 ring-[#080808]',
            size === 'xs' || size === 'sm' ? 'w-2 h-2' : 'w-3 h-3',
            status === 'online' && 'bg-[#C7F36B]',
            status === 'busy' && 'bg-[#FF806B]',
            status === 'offline' && 'bg-[#858585]'
          )}
        />
      )}
    </div>
  )
}

export default Avatar
