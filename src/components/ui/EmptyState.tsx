import React from 'react'
import { cn } from '@/lib/utils'
import Button from './Button'

export interface EmptyStateProps {
  icon?: React.ReactNode
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  className?: string
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  className
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center p-12 border border-dashed border-[#252525] rounded-2xl bg-[#0e0e0e]/50 my-4',
        className
      )}
    >
      {icon && (
        <div className="w-12 h-12 rounded-2xl bg-[#171717] border border-[#303030] flex items-center justify-center text-2xl text-[#C7F36B] mb-4">
          {icon}
        </div>
      )}
      <h3 className="text-base font-semibold text-[#F5F5F2] mb-1">{title}</h3>
      <p className="text-sm text-[#858585] max-w-sm mb-6">{description}</p>
      {actionLabel && onAction && (
        <Button variant="primary" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  )
}

export default EmptyState
