import React from 'react'
import { cn } from '@/lib/utils'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  icon?: React.ReactNode
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', loading, disabled, children, icon, ...props }, ref) => {
    const baseStyles = 'inline-flex items-center justify-center font-medium transition-all duration-200 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C7F36B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080808] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-[0.98]'
    
    const variants = {
      primary: 'bg-[#C7F36B] text-[#080808] font-semibold hover:bg-[#d6ff85] hover:shadow-[0_0_20px_rgba(199,243,107,0.3)]',
      secondary: 'bg-[#171717] text-[#F5F5F2] border border-[#303030] hover:bg-[#202020] hover:border-[#404040]',
      outline: 'bg-transparent text-[#F5F5F2] border border-[#303030] hover:bg-[#171717] hover:border-[#505050]',
      ghost: 'bg-transparent text-[#858585] hover:text-[#FFFFFF] hover:bg-[#171717]',
      danger: 'bg-red-500/10 text-[#FF806B] border border-red-500/20 hover:bg-red-500/20'
    }

    const sizes = {
      sm: 'text-xs px-3 py-1.5 rounded-lg gap-1.5',
      md: 'text-sm px-4 py-2.5 rounded-xl gap-2',
      lg: 'text-base px-6 py-3.5 rounded-xl gap-2.5 font-semibold'
    }

    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(baseStyles, variants[variant], sizes[size], className)}
        {...props}
      >
        {loading && (
          <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        )}
        {!loading && icon && <span className="shrink-0">{icon}</span>}
        {children}
      </button>
    )
  }
)

Button.displayName = 'Button'
export default Button
