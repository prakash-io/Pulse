import React from 'react'
import { cn } from '@/lib/utils'

export interface TabItem {
  id: string
  label: string
  count?: number
  icon?: React.ReactNode
}

export interface TabsProps {
  tabs: TabItem[]
  activeTab: string
  onChange: (id: string) => void
  className?: string
}

export function Tabs({ tabs, activeTab, onChange, className }: TabsProps) {
  return (
    <div className={cn('flex items-center gap-1 border-b border-[#252525] w-full overflow-x-auto no-scrollbar', className)}>
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id
        return (
          <button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            className={cn(
              'relative py-3 px-4 text-sm font-medium transition-all duration-150 flex items-center gap-2 whitespace-nowrap cursor-pointer',
              isActive ? 'text-[#F5F5F2]' : 'text-[#858585] hover:text-[#b0b0b0]'
            )}
          >
            {tab.icon && <span>{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span
                className={cn(
                  'text-[10px] px-1.5 py-0.5 rounded-full font-mono',
                  isActive ? 'bg-[#C7F36B]/20 text-[#C7F36B]' : 'bg-[#202020] text-[#858585]'
                )}
              >
                {tab.count}
              </span>
            )}
            {isActive && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#C7F36B] rounded-full shadow-[0_0_8px_#C7F36B]" />
            )}
          </button>
        )
      })}
    </div>
  )
}

export default Tabs
