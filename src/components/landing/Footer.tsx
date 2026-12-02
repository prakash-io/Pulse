import React from 'react'
import { Link } from 'react-router-dom'

export function Footer() {
  return (
    <footer className="relative bg-[#060606] border-t border-[#1c1c1c] pt-16 pb-12 px-6 z-10 text-xs text-[#858585]">
      <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-5 gap-10 mb-14">
        {/* Brand */}
        <div className="col-span-2 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded bg-[#171717] border border-[#303030] flex items-center justify-center">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C7F36B]" />
            </div>
            <span className="font-bold tracking-tight text-sm text-[#FFFFFF]">PULSE</span>
          </div>
          <p className="max-w-xs text-xs text-[#606060] leading-relaxed">
            The social habit-building protocol. Your progress is personal. Your consistency is powerful.
          </p>
          <div className="text-[11px] font-mono text-[#444444]">
            v2.4.0 &bull; WebGL Particle Engine &bull; Zero Ad Tracking
          </div>
        </div>

        {/* Links */}
        <div className="flex flex-col gap-2.5">
          <span className="font-mono uppercase text-[#F5F5F2] font-semibold text-[11px] tracking-wider mb-1">
            Product
          </span>
          <Link to="/app" className="hover:text-white transition-colors">Overview</Link>
          <Link to="/app/habits" className="hover:text-white transition-colors">Habits Engine</Link>
          <Link to="/app/calendar" className="hover:text-white transition-colors">Calendar Heatmap</Link>
          <Link to="/app/analytics" className="hover:text-white transition-colors">Consistency DNA</Link>
        </div>

        <div className="flex flex-col gap-2.5">
          <span className="font-mono uppercase text-[#F5F5F2] font-semibold text-[11px] tracking-wider mb-1">
            Community
          </span>
          <Link to="/app/friends" className="hover:text-white transition-colors">Friends Feed</Link>
          <Link to="/app/communities" className="hover:text-white transition-colors">Campus Guilds</Link>
          <Link to="/app/challenges" className="hover:text-white transition-colors">Sprints</Link>
        </div>

        <div className="flex flex-col gap-2.5">
          <span className="font-mono uppercase text-[#F5F5F2] font-semibold text-[11px] tracking-wider mb-1">
            Protocol
          </span>
          <span className="hover:text-white cursor-pointer">Ghost Mode Specs</span>
          <span className="hover:text-white cursor-pointer">Row-Level Security</span>
          <span className="hover:text-white cursor-pointer">Terms of Service</span>
        </div>
      </div>

      <div className="max-w-6xl mx-auto pt-6 border-t border-[#141414] flex flex-col sm:flex-row items-center justify-between gap-4 font-mono text-[11px] text-[#505050]">
        <div>&copy; {new Date().getFullYear()} PULSE Technologies Inc. All rights reserved.</div>
        <div className="flex items-center gap-6">
          <span>Obsidian &bull; #080808</span>
          <span>Electric Lime &bull; #C7F36B</span>
        </div>
      </div>
    </footer>
  )
}

export default Footer
