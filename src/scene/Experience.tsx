import { useEffect, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { motion } from '../motion'
import { Backdrop, Floor, Star } from './Decor'
import { Effects } from './Effects'
import { EnvironmentRig, Lights } from './Environment'
import { SnowDust, TreeParticles } from './Particles'
import { Polaroids } from './Polaroids'
import { Tree } from './Tree'

/** 驱动变形进度：指数阻尼，过渡丝滑且无过冲 */
function MotionDriver() {
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const diff = motion.targetMorph - motion.morph
    if (Math.abs(diff) < 0.0004) motion.morph = motion.targetMorph
    else motion.morph += diff * (1 - Math.exp(-dt * 2.3))
  })
  return null
}

/** 视角控制：手势 / 拖拽 / 滚轮 / 自动环绕 */
function Rig({ target }: { target: RefObject<THREE.Group | null> }) {
  const { camera, gl } = useThree()
  const s = useRef({ yaw: 0, pitch: 0, dist: 13.2, auto: 0, handBlend: 0 })

  useEffect(() => {
    const el = gl.domElement
    let dragging = false
    let lastX = 0
    let lastY = 0

    const down = (e: PointerEvent) => {
      dragging = true
      lastX = e.clientX
      lastY = e.clientY
      el.setPointerCapture?.(e.pointerId)
    }
    const move = (e: PointerEvent) => {
      if (!dragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      lastX = e.clientX
      lastY = e.clientY
      motion.dragYaw += dx * 0.006
      motion.dragPitch = THREE.MathUtils.clamp(motion.dragPitch + dy * 0.004, -0.45, 0.45)
    }
    const up = (e: PointerEvent) => {
      dragging = false
      if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId)
    }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      motion.zoom = THREE.MathUtils.clamp(motion.zoom * Math.exp(e.deltaY * 0.001), 0.62, 1.5)
    }

    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [gl])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const st = s.current
    st.auto += dt * 0.11
    st.handBlend = THREE.MathUtils.damp(st.handBlend, motion.handPresent ? 1 : 0, 4, dt)

    const targetYaw = st.auto + motion.dragYaw + motion.handYaw * st.handBlend
    const targetPitch = motion.dragPitch + motion.handPitch * st.handBlend
    st.yaw = THREE.MathUtils.damp(st.yaw, targetYaw, 5, dt)
    st.pitch = THREE.MathUtils.damp(st.pitch, targetPitch, 5, dt)

    const m = motion.morph
    const e = m * m * (3 - 2 * m)
    // 散落时镜头后撤，容纳整个粒子云
    st.dist = THREE.MathUtils.damp(st.dist, THREE.MathUtils.lerp(18.5, 13.2, e) * motion.zoom, 3.5, dt)

    if (target.current) {
      target.current.rotation.y = st.yaw
      target.current.rotation.x = st.pitch
    }
    camera.position.set(0, THREE.MathUtils.lerp(0.25, 0.55, e), st.dist)
    camera.lookAt(0, THREE.MathUtils.lerp(0.25, 0.3, e), 0)
  })

  return null
}

export function Experience({ onReady }: { onReady: () => void }) {
  const rig = useRef<THREE.Group>(null)

  useEffect(() => {
    onReady()
  }, [onReady])

  return (
    <>
      <MotionDriver />
      <color attach="background" args={['#020806']} />
      <fog attach="fog" args={['#020806', 17, 46]} />
      <EnvironmentRig />
      <Lights />
      {/* 背景光晕不随树旋转，始终位于镜头正后方 */}
      <Backdrop />
      {/* 空气中的微尘独立于树的旋转，像雪一样缓慢飘落 */}
      <SnowDust />
      <group ref={rig}>
        <TreeParticles />
        <Tree />
        <Star />
        <Polaroids />
        <Floor />
      </group>
      <Rig target={rig} />
      <Effects />
    </>
  )
}
