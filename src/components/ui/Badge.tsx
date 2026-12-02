import React from 'react'
import { cn } from '@/lib/utils'

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'lime' | 'violet' | 'sky' | 'coral' | 'outline'
  size?: 'sm' | 'md'
}

export function Badge({
  className,
  variant = 'default',
  size = 'sm',
  children,
  ...props
}: BadgeProps) {
  const variants = {
    default: 'bg-[#202020] text-[#858585] border border-[#303030]',
    lime: 'bg-[#C7F36B]/10 text-[#C7F36B] border border-[#C7F36B]/20',
    violet: 'bg-[#9B8CFF]/10 text-[#9B8CFF] border border-[#9B8CFF]/20',
    sky: 'bg-[#66BFFF]/10 text-[#66BFFF] border border-[#66BFFF]/20',
    coral: 'bg-[#FF806B]/10 text-[#FF806B] border border-[#FF806B]/20',
    outline: 'bg-transparent text-[#F5F5F2] border border-[#303030]'
  }

  const sizes = {
    sm: 'text-[11px] px-2 py-0.5 rounded-full font-medium tracking-wide',
    md: 'text-xs px-2.5 py-1 rounded-full font-medium'
  }

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap transition-colors',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </span>
  )
}

export default Badge
