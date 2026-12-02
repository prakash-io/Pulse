import React, { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useScrollProgress } from './useScrollProgress'

// Custom GLSL shaders for soft antialiased glowing particles
const vertexShader = `
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aOpacity;
  attribute float aPhase;

  varying vec3 vColor;
  varying float vOpacity;

  uniform float uTime;
  uniform float uScroll;

  void main() {
    vColor = aColor;
    vOpacity = aOpacity;

    // Organic subtle floating breathing effect
    vec3 pos = position;
    float breathe = sin(uTime * 1.2 + aPhase) * 0.04;
    pos += normal * breathe;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Size attenuation based on depth
    gl_PointSize = aSize * (350.0 / -mvPosition.z);
  }
`

const fragmentShader = `
  varying vec3 vColor;
  varying float vOpacity;

  void main() {
    // Soft circular particle with smooth radial falloff
    vec2 center = gl_PointCoord - vec2(0.5);
    float dist = length(center);

    if (dist > 0.5) {
      discard;
    }

    float softAlpha = smoothstep(0.5, 0.05, dist) * vOpacity;
    gl_FragColor = vec4(vColor, softAlpha);
  }
`

export function ParticleSystem() {
  const pointsRef = useRef<THREE.Points>(null)
  const shaderMatRef = useRef<THREE.ShaderMaterial>(null)
  const scroll = useScrollProgress()

  // Determine particle count based on device width
  const count = typeof window !== 'undefined' && window.innerWidth < 768 ? 1400 : 2800

  // Generate 5 distinct spatial states:
  // 1: Organic Torus Knot / Living Sculpture
  // 2: 7x52 Contribution Calendar Grid
  // 3: Analytics Progress Bars & Trend Curves
  // 4: Social Graph Network Nodes
  // 5: Final Expansive Calm Horizon
  const { initialPositions, state1, state2, state3, state4, state5, colors, sizes, opacities, phases } = useMemo(() => {
    const p1 = new Float32Array(count * 3)
    const p2 = new Float32Array(count * 3)
    const p3 = new Float32Array(count * 3)
    const p4 = new Float32Array(count * 3)
    const p5 = new Float32Array(count * 3)

    const cols = new Float32Array(count * 3)
    const szs = new Float32Array(count)
    const ops = new Float32Array(count)
    const phs = new Float32Array(count)

    // Lime: #C7F36B -> rgb(0.78, 0.95, 0.42)
    // Violet: #9B8CFF -> rgb(0.61, 0.55, 1.0)
    // Pure White: #FFFFFF -> rgb(1.0, 1.0, 1.0)
    // Muted Grey: #858585 -> rgb(0.52, 0.52, 0.52)
    const lime = new THREE.Color('#C7F36B')
    const violet = new THREE.Color('#9B8CFF')
    const white = new THREE.Color('#FFFFFF')
    const grey = new THREE.Color('#858585')
    const darkGrey = new THREE.Color('#222222')

    // State 4 Predefined social cluster centers (10 pods/nodes)
    const clusterCenters = [
      new THREE.Vector3(-1.8, 0.8, 0),
      new THREE.Vector3(1.9, 0.9, -0.2),
      new THREE.Vector3(0, 1.5, 0.3),
      new THREE.Vector3(-1.2, -0.9, -0.3),
      new THREE.Vector3(1.4, -0.8, 0.2),
      new THREE.Vector3(0, -1.4, 0),
      new THREE.Vector3(0, 0, 0.4), // Central pulse
      new THREE.Vector3(-2.2, -0.1, -0.4),
      new THREE.Vector3(2.3, 0.1, -0.3),
      new THREE.Vector3(0.8, 1.8, -0.2)
    ]

    for (let i = 0; i < count; i++) {
      const i3 = i * 3
      const phase = Math.random() * Math.PI * 2
      phs[i] = phase

      // Color scheme distribution:
      // ~8% Lime highlights, ~5% Violet accents, ~65% White/Ivory, ~22% Muted Grey
      const r = Math.random()
      let c = white
      if (r < 0.08) c = lime
      else if (r < 0.13) c = violet
      else if (r < 0.35) c = grey
      else if (r < 0.45) c = darkGrey

      cols[i3] = c.r
      cols[i3 + 1] = c.g
      cols[i3 + 2] = c.b

      szs[i] = r < 0.08 ? 0.045 : 0.025 + Math.random() * 0.018
      ops[i] = r < 0.08 ? 1.0 : 0.45 + Math.random() * 0.5

      // ─────────────────────────────────────────────────────────────
      // STATE 1: Torus Knot / Organic Living sculpture
      // ─────────────────────────────────────────────────────────────
      const u = (i / count) * Math.PI * 2 * 3
      const v = (i / count) * Math.PI * 2 * 2
      const R = 1.6 + (Math.sin(v) * 0.3)
      const rInner = 0.55 + Math.cos(u * 2) * 0.15
      const jitter = (Math.random() - 0.5) * 0.35

      p1[i3] = (R + rInner * Math.cos(v)) * Math.cos(u) + jitter
      p1[i3 + 1] = (R + rInner * Math.cos(v)) * Math.sin(u) + jitter
      p1[i3 + 2] = rInner * Math.sin(v) * 2.2 + jitter

      // ─────────────────────────────────────────────────────────────
      // STATE 2: 7 Rows x 52 Cols Contribution Calendar Heatmap
      // ─────────────────────────────────────────────────────────────
      const week = i % 52
      const day = Math.floor(i / 52) % 7
      const layer = Math.floor(i / (52 * 7)) // Multiple layers for depth

      const calX = (week - 26) * 0.085 + (Math.random() - 0.5) * 0.02
      const calY = (3 - day) * 0.14 + (Math.random() - 0.5) * 0.02
      const calZ = (layer - 2) * 0.08 + (Math.random() - 0.5) * 0.04

      p2[i3] = calX
      p2[i3 + 1] = calY
      p2[i3 + 2] = calZ

      // ─────────────────────────────────────────────────────────────
      // STATE 3: Personal Analytics (Progress Bars + Upward Momentum Curves)
      // ─────────────────────────────────────────────────────────────
      if (i < count * 0.6) {
        // Bar chart columns (7 distinct bars)
        const barIndex = Math.floor(Math.random() * 7)
        const barX = (barIndex - 3) * 0.65
        const barHeights = [1.2, 1.8, 1.5, 2.4, 2.1, 2.8, 3.2]
        const h = barHeights[barIndex]
        const barY = -1.6 + Math.random() * h
        const barZ = (Math.random() - 0.5) * 0.5

        p3[i3] = barX + (Math.random() - 0.5) * 0.25
        p3[i3 + 1] = barY
        p3[i3 + 2] = barZ
      } else {
        // Upward parabolic momentum trendline
        const t = (i - count * 0.6) / (count * 0.4) // 0 to 1
        const lineX = (t - 0.5) * 5.2
        const lineY = -1.2 + Math.pow(t, 1.6) * 2.8 + (Math.random() - 0.5) * 0.2
        const lineZ = (Math.random() - 0.5) * 0.4

        p3[i3] = lineX
        p3[i3 + 1] = lineY
        p3[i3 + 2] = lineZ
      }

      // ─────────────────────────────────────────────────────────────
      // STATE 4: Social Graph Network (Nodes + Interconnecting Bridges)
      // ─────────────────────────────────────────────────────────────
      if (i < count * 0.7) {
        // Clustered around the 10 community nodes
        const clusterIdx = Math.floor(Math.random() * clusterCenters.length)
        const center = clusterCenters[clusterIdx]
        const rad = Math.pow(Math.random(), 2) * 0.55

        const theta = Math.random() * Math.PI * 2
        const phi = Math.acos(2 * Math.random() - 1)

        p4[i3] = center.x + rad * Math.sin(phi) * Math.cos(theta)
        p4[i3 + 1] = center.y + rad * Math.sin(phi) * Math.sin(theta)
        p4[i3 + 2] = center.z + rad * Math.cos(phi)
      } else {
        // Connecting filament pathways between nodes
        const nA = clusterCenters[Math.floor(Math.random() * clusterCenters.length)]
        const nB = clusterCenters[Math.floor(Math.random() * clusterCenters.length)]
        const alpha = Math.random()
        const spread = (Math.random() - 0.5) * 0.08

        p4[i3] = THREE.MathUtils.lerp(nA.x, nB.x, alpha) + spread
        p4[i3 + 1] = THREE.MathUtils.lerp(nA.y, nB.y, alpha) + spread
        p4[i3 + 2] = THREE.MathUtils.lerp(nA.z, nB.z, alpha) + spread
      }

      // ─────────────────────────────────────────────────────────────
      // STATE 5: Final Calm / Expansive Horizon
      // ─────────────────────────────────────────────────────────────
      const phi = Math.acos(2 * Math.random() - 1)
      const theta = Math.random() * Math.PI * 2
      const radius = 3.5 + Math.random() * 2.5

      p5[i3] = radius * Math.sin(phi) * Math.cos(theta)
      p5[i3 + 1] = (radius * Math.sin(phi) * Math.sin(theta)) * 0.3 // Flat disk
      p5[i3 + 2] = radius * Math.cos(phi)
    }

    return {
      initialPositions: new Float32Array(p1),
      state1: p1,
      state2: p2,
      state3: p3,
      state4: p4,
      state5: p5,
      colors: cols,
      sizes: szs,
      opacities: ops,
      phases: phs
    }
  }, [count])

  // Mouse tracking for subtle parallax response
  const mouse = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 })

  React.useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      mouse.current.targetX = (e.clientX / window.innerWidth) * 2 - 1
      mouse.current.targetY = -(e.clientY / window.innerHeight) * 2 + 1
    }
    window.addEventListener('mousemove', onMouseMove, { passive: true })
    return () => window.removeEventListener('mousemove', onMouseMove)
  }, [])

  // Animation frame loop with smooth state interpolation
  useFrame((state, delta) => {
    if (!pointsRef.current || !shaderMatRef.current) return

    // Update shader uniforms
    shaderMatRef.current.uniforms.uTime.value = state.clock.getElapsedTime()
    shaderMatRef.current.uniforms.uScroll.value = scroll

    // Smooth mouse damping
    mouse.current.x += (mouse.current.targetX - mouse.current.x) * 0.05
    mouse.current.y += (mouse.current.targetY - mouse.current.y) * 0.05

    // System slow rotation + mouse tilt
    pointsRef.current.rotation.y = state.clock.getElapsedTime() * 0.04 + mouse.current.x * 0.2
    pointsRef.current.rotation.x = mouse.current.y * 0.15

    // Multi-state continuous morph based on scroll position (0 to 1)
    // 0.00 - 0.20 : Scene 1 (Organic Sculpture) -> Scene 2 (Contribution Calendar)
    // 0.25 - 0.45 : Scene 2 -> Scene 3 (Analytics Progress Bars)
    // 0.50 - 0.70 : Scene 3 -> Scene 4 (Social Network Graph)
    // 0.75 - 1.00 : Scene 4 -> Scene 5 (Calm Horizon)
    const posAttr = pointsRef.current.geometry.attributes.position as THREE.BufferAttribute
    const currentArray = posAttr.array as Float32Array

    let fromArr = state1
    let toArr = state1
    let factor = 0

    if (scroll < 0.22) {
      fromArr = state1
      toArr = state2
      factor = Math.min(1, Math.max(0, (scroll - 0.03) / 0.18))
    } else if (scroll < 0.48) {
      fromArr = state2
      toArr = state3
      factor = Math.min(1, Math.max(0, (scroll - 0.24) / 0.20))
    } else if (scroll < 0.74) {
      fromArr = state3
      toArr = state4
      factor = Math.min(1, Math.max(0, (scroll - 0.50) / 0.20))
    } else {
      fromArr = state4
      toArr = state5
      factor = Math.min(1, Math.max(0, (scroll - 0.75) / 0.22))
    }

    // Smooth cubic easing for transitions
    const easedFactor = factor * factor * (3 - 2 * factor)

    for (let i = 0; i < count * 3; i++) {
      const target = fromArr[i] + (toArr[i] - fromArr[i]) * easedFactor
      // Smooth position interpolation to eliminate sudden jumps
      currentArray[i] += (target - currentArray[i]) * 0.1
    }

    posAttr.needsUpdate = true
  })

  // Uniforms setup
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uScroll: { value: 0 }
    }),
    []
  )

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[initialPositions, 3]}
        />
        <bufferAttribute
          attach="attributes-aColor"
          args={[colors, 3]}
        />
        <bufferAttribute
          attach="attributes-aSize"
          args={[sizes, 1]}
        />
        <bufferAttribute
          attach="attributes-aOpacity"
          args={[opacities, 1]}
        />
        <bufferAttribute
          attach="attributes-aPhase"
          args={[phases, 1]}
        />
      </bufferGeometry>
      <shaderMaterial
        ref={shaderMatRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent={true}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  )
}

export default ParticleSystem
