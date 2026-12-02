import React from 'react'
import { cn } from '@/lib/utils'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helper?: string
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, helper, leftIcon, rightIcon, ...props }, ref) => {
    return (
      <div className="w-full flex flex-col gap-1.5 text-left">
        {label && (
          <label className="text-xs font-medium uppercase tracking-wider text-[#858585]">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <div className="absolute left-3.5 text-[#858585] pointer-events-none flex items-center">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            className={cn(
              'w-full bg-[#171717] text-[#F5F5F2] placeholder-[#505050] text-sm rounded-xl px-4 py-2.5 border border-[#303030] transition-all duration-200 focus:outline-none focus:border-[#C7F36B] focus:ring-1 focus:ring-[#C7F36B]',
              leftIcon && 'pl-10',
              rightIcon && 'pr-10',
              error && 'border-[#FF806B] focus:border-[#FF806B] focus:ring-[#FF806B]',
              className
            )}
            {...props}
          />
          {rightIcon && (
            <div className="absolute right-3.5 text-[#858585] flex items-center">
              {rightIcon}
            </div>
          )}
        </div>
        {error && <span className="text-xs text-[#FF806B] font-medium">{error}</span>}
        {!error && helper && <span className="text-xs text-[#858585]">{helper}</span>}
      </div>
    )
  }
)

Input.displayName = 'Input'
export default Input
