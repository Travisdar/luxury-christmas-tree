import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { motion } from '../motion'
import { FLOOR_Y, treeY } from './morph'
import { GOLD_GLOW_STOPS, SHADOW_STOPS, SOFT_GLOW_STOPS, makeGlowTexture } from './textures'

/** 树顶金星：聚合态位于树尖，散落态成为混沌核心 */
export function Star() {
  const group = useRef<THREE.Group>(null)
  const mesh = useRef<THREE.Mesh>(null)
  const light = useRef<THREE.PointLight>(null)
  const glow = useMemo(() => makeGlowTexture(SOFT_GLOW_STOPS, 256), [])
  const parentQuat = useMemo(() => new THREE.Quaternion(), [])

  const geometry = useMemo(() => {
    const shape = new THREE.Shape()
    const points = 5
    const outer = 0.34
    const inner = 0.15
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outer : inner
      const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2
      const x = Math.cos(a) * r
      const y = Math.sin(a) * r
      if (i === 0) shape.moveTo(x, y)
      else shape.lineTo(x, y)
    }
    shape.closePath()
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.035,
      bevelSegments: 3,
      curveSegments: 8,
    })
    geo.center()
    return geo
  }, [])

  useFrame((state) => {
    const time = state.clock.elapsedTime
    const m = motion.morph
    const e = m * m * (3 - 2 * m)
    if (group.current) {
      const topY = treeY(1) + 0.28
      group.current.position.set(0, THREE.MathUtils.lerp(0.4, topY, e), 0)
      group.current.scale.setScalar(THREE.MathUtils.lerp(1.9, 1, e) * (1 + Math.sin(time * 1.6) * 0.03))
    }
    if (mesh.current && group.current) {
      // 抵消父级旋转，让星始终正面朝向镜头，并轻微摆动
      group.current.getWorldQuaternion(parentQuat)
      mesh.current.quaternion.copy(parentQuat).invert()
      mesh.current.rotateZ(Math.sin(time * 0.7) * 0.2)
    }
    if (light.current) light.current.intensity = THREE.MathUtils.lerp(16, 30, e)
  })

  return (
    <group ref={group}>
      <mesh ref={mesh} geometry={geometry}>
        <meshStandardMaterial
          color="#ffd76a"
          emissive="#ffb21e"
          emissiveIntensity={2.6}
          metalness={1}
          roughness={0.18}
          envMapIntensity={1.6}
          toneMapped={false}
        />
      </mesh>
      <sprite scale={[1.8, 1.8, 1]}>
        <spriteMaterial
          map={glow}
          color="#ffcf7a"
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          transparent
          toneMapped={false}
        />
      </sprite>
      {/* 光源放在星的下方，避免近距离高光溢出 */}
      <pointLight ref={light} position={[0, -0.9, 0.6]} color="#ffd68a" intensity={30} distance={16} decay={2} />
    </group>
  )
}

/** 背景光晕：电影感的金色逆光 */
export function Backdrop() {
  const texture = useMemo(() => makeGlowTexture(GOLD_GLOW_STOPS, 512), [])
  const ref = useRef<THREE.Mesh>(null)

  useFrame((state) => {
    if (!ref.current) return
    const pulse = 1 + Math.sin(state.clock.elapsedTime * 0.4) * 0.03
    ref.current.scale.set(34 * pulse, 34 * pulse, 1)
  })

  return (
    <mesh ref={ref} position={[0, 1.2, -9]} scale={[34, 34, 1]}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={0.5}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        side={THREE.DoubleSide}
        toneMapped={false}
        fog={false}
      />
    </mesh>
  )
}

/** 镜面地面 + 树下金色光池 */
export function Floor() {
  const texture = useMemo(() => makeGlowTexture(GOLD_GLOW_STOPS, 256), [])
  const shadow = useMemo(() => makeGlowTexture(SHADOW_STOPS, 256), [])
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, 0]}>
        <circleGeometry args={[16, 72]} />
        <meshStandardMaterial color="#04100b" metalness={0.5} roughness={0.72} envMapIntensity={0.4} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y + 0.012, 0]} scale={[13, 13, 1]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          map={texture}
          transparent
          opacity={0.55}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* 树根处的暗影，让树“落”在地面上 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y + 0.02, 0]} scale={[5.4, 5.4, 1]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={shadow} transparent depthWrite={false} />
      </mesh>
    </group>
  )
}
