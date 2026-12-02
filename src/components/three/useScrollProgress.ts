import { useSyncExternalStore } from 'react'

let currentProgress = 0
const listeners = new Set<() => void>()

export function setScrollProgress(val: number) {
  const clamped = Math.max(0, Math.min(1, val))
  if (Math.abs(currentProgress - clamped) > 0.0001) {
    currentProgress = clamped
    listeners.forEach((l) => l())
  }
}

export function getScrollProgress() {
  return currentProgress
}

function subscribe(callback: () => void) {
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}

export function useScrollProgress() {
  return useSyncExternalStore(subscribe, getScrollProgress, () => 0)
}
