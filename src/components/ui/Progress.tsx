import React from 'react'
import { cn } from '@/lib/utils'

export interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  value: number // 0 to 100
  color?: 'lime' | 'violet' | 'sky' | 'coral'
  showLabel?: boolean
  size?: 'sm' | 'md' | 'lg'
}

export function Progress({
  value,
  color = 'lime',
  showLabel = false,
  size = 'md',
  className,
  ...props
}: ProgressProps) {
  const clamped = Math.min(100, Math.max(0, Math.round(value)))

  const colors = {
    lime: 'bg-[#C7F36B]',
    violet: 'bg-[#9B8CFF]',
    sky: 'bg-[#66BFFF]',
    coral: 'bg-[#FF806B]'
  }

  const heights = {
    sm: 'h-1.5',
    md: 'h-2.5',
    lg: 'h-4'
  }

  return (
    <div className={cn('w-full flex flex-col gap-1.5', className)} {...props}>
      {showLabel && (
        <div className="flex justify-between items-center text-xs">
          <span className="text-[#858585]">Progress</span>
          <span className="font-mono text-[#F5F5F2]">{clamped}%</span>
        </div>
      )}
      <div className={cn('w-full bg-[#202020] rounded-full overflow-hidden border border-[#303030]/50', heights[size])}>
        <div
          className={cn('h-full transition-all duration-500 ease-out rounded-full', colors[color])}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  )
}

export default Progress
