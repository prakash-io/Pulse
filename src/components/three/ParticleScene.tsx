import React, { useEffect, useState, Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import ParticleSystem from './ParticleSystem'
import { setScrollProgress } from './useScrollProgress'

function ScrollObserver() {
  useEffect(() => {
    const handleScroll = () => {
      const totalScrollable = document.documentElement.scrollHeight - window.innerHeight
      if (totalScrollable <= 0) return
      const progress = window.scrollY / totalScrollable
      setScrollProgress(progress)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    handleScroll()
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return null
}

function WebGLFallback() {
  return (
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#171717] via-[#080808] to-[#000000] opacity-80" />
  )
}

export function ParticleScene() {
  const [hasWebGL, setHasWebGL] = useState(true)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false)

  useEffect(() => {
    // Check WebGL availability
    try {
      const canvas = document.createElement('canvas')
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl')
      if (!gl) setHasWebGL(false)
    } catch {
      setHasWebGL(false)
    }

    // Check prefers-reduced-motion
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    setPrefersReducedMotion(media.matches)
    const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches)
    media.addEventListener('change', listener)
    return () => media.removeEventListener('change', listener)
  }, [])

  if (!hasWebGL || prefersReducedMotion) {
    return <WebGLFallback />
  }

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
      <ScrollObserver />
      <Suspense fallback={<WebGLFallback />}>
        <Canvas
          camera={{ position: [0, 0, 5], fov: 55 }}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance'
          }}
          dpr={[1, 2]}
          className="w-full h-full"
        >
          <ParticleSystem />
        </Canvas>
      </Suspense>
    </div>
  )
}

export default React.memo(ParticleScene)
