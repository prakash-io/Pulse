import React from 'react'
import { cn } from '@/lib/utils'

export interface SelectOption {
  label: string
  value: string | number
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  options: SelectOption[]
  error?: string
  helper?: string
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, options, error, helper, ...props }, ref) => {
    return (
      <div className="w-full flex flex-col gap-1.5 text-left">
        {label && (
          <label className="text-xs font-medium uppercase tracking-wider text-[#858585]">
            {label}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            className={cn(
              'w-full bg-[#171717] text-[#F5F5F2] text-sm rounded-xl px-4 py-2.5 border border-[#303030] appearance-none pr-10 focus:outline-none focus:border-[#C7F36B] focus:ring-1 focus:ring-[#C7F36B] cursor-pointer transition-all',
              error && 'border-[#FF806B] focus:border-[#FF806B]',
              className
            )}
            {...props}
          >
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#171717] text-[#F5F5F2]">
                {opt.label}
              </option>
            ))}
          </select>
          <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#858585]">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>
        {error && <span className="text-xs text-[#FF806B]">{error}</span>}
        {!error && helper && <span className="text-xs text-[#858585]">{helper}</span>}
      </div>
    )
  }
)

Select.displayName = 'Select'
export default Select
