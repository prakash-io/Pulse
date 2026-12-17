import React from 'react'
import { cn } from '@/lib/utils'

export interface ToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: string
  description?: string
  disabled?: boolean
  className?: string
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  className
}: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={cn(
        'w-full flex items-center justify-between gap-4 cursor-pointer select-none py-1.5 rounded-xl text-left transition-transform duration-150 active:scale-[0.995]',
        disabled && 'opacity-40 cursor-not-allowed',
        className
      )}
    >
      {(label || description) && (
        <div className="flex flex-col text-left">
          {label && <span className="text-sm font-medium text-[#F5F5F2]">{label}</span>}
          {description && <span className="text-xs text-[#858585]">{description}</span>}
        </div>
      )}
      <div
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 rounded-full border border-transparent transition-colors duration-200 ease-in-out',
          checked ? 'bg-[#C7F36B]' : 'bg-[#252525] border-[#353535]'
        )}
      >
        <span
          className={cn(
            'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-[#080808] shadow ring-0 transition duration-200 ease-in-out mt-[1px] ml-[1px]',
            checked ? 'translate-x-5 bg-[#080808]' : 'translate-x-0 bg-[#858585]'
          )}
        />
      </div>
    </button>
  )
}

export default Toggle
