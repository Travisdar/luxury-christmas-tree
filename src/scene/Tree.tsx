import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { motion } from '../motion'
import {
  applyMorph,
  buildMorphSet,
  FLOOR_Y,
  mulberry32,
  randomQuat,
  scatterPosition,
  treeRadius,
  treeY,
  type Vec3,
} from './morph'

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

const LIGHT_COUNT = 320
const BAUBLE_COUNT = 64
const GIFT_COUNT = 18

const BAUBLE_COLORS = ['#d9a938', '#e8c466', '#f1e3b6', '#8e1422', '#0f7a52', '#f8f4ea']
const GIFT_COLORS = ['#0b4a33', '#c79a2b', '#efe5cf', '#7c1321', '#14553b', '#d4af37']
const LIGHT_COLORS = ['#ffcf7a', '#ffe2a6', '#ffb44d', '#fff4d6']

/** 彩灯：五条灯串螺旋而下 */
function useLights() {
  return useMemo(
    () =>
      buildMorphSet(LIGHT_COUNT, 0.8, 37, (i, rnd) => {
        const strand = i % 5
        const s = (i / LIGHT_COUNT + rnd() * 0.02) % 1
        const t = 0.05 + s * 0.88
        const a = s * Math.PI * 2 * 6.5 + (strand * Math.PI * 2) / 5 + (rnd() - 0.5) * 0.12
        const r = treeRadius(t) + 0.05
        const size = 0.035 + rnd() * 0.028

        return {
          treePos: [Math.cos(a) * r, treeY(t), Math.sin(a) * r] as Vec3,
          treeQuat: new THREE.Quaternion(),
          treeScale: [size, size, size] as Vec3,
          scatterPos: scatterPosition(rnd),
          scatterQuat: randomQuat(rnd),
          scatterScale: [size * 1.8, size * 1.8, size * 1.8] as Vec3,
          delay: t * 0.55 + rnd() * 0.45,
        }
      }),
    [],
  )
}

/** 彩球：黄金角分布在树冠表面 */
function useBaubles() {
  return useMemo(
    () =>
      buildMorphSet(BAUBLE_COUNT, 0.6, 51, (i, rnd) => {
        const t = 0.06 + rnd() * 0.84
        const a = i * GOLDEN_ANGLE * 3 + rnd() * 0.3
        const size = 0.14 + rnd() * 0.1
        const r = treeRadius(t) + size * 0.25
        const k = 1.5 + rnd() * 0.5

        return {
          treePos: [Math.cos(a) * r, treeY(t) - size * 0.3, Math.sin(a) * r] as Vec3,
          treeQuat: new THREE.Quaternion(),
          treeScale: [size, size, size] as Vec3,
          scatterPos: scatterPosition(rnd),
          scatterQuat: randomQuat(rnd),
          scatterScale: [size * k, size * k, size * k] as Vec3,
          delay: t * 0.5 + rnd() * 0.5,
        }
      }),
    [],
  )
}

/** 礼物盒：一部分挂在枝头，一部分堆在树下 */
function useGifts() {
  return useMemo(
    () =>
      buildMorphSet(GIFT_COUNT, 0.5, 67, (i, rnd) => {
        const hanging = i < 8
        const size = hanging ? 0.26 + rnd() * 0.1 : 0.5 + rnd() * 0.42
        const h = size * (0.75 + rnd() * 0.45)
        let pos: Vec3
        let yaw: number
        let tilt = 0

        if (hanging) {
          const t = 0.1 + rnd() * 0.5
          const a = i * GOLDEN_ANGLE * 2 + rnd() * 0.4
          const r = treeRadius(t) * 0.95
          pos = [Math.cos(a) * r, treeY(t) - h * 0.4, Math.sin(a) * r]
          yaw = rnd() * Math.PI * 2
          tilt = (rnd() - 0.5) * 0.5
        } else {
          const n = GIFT_COUNT - 8
          const j = i - 8
          const a = (j / n) * Math.PI * 2 + (rnd() - 0.5) * 0.5
          const r = 1.25 + rnd() * 2.1
          pos = [Math.cos(a) * r, FLOOR_Y + h / 2, Math.sin(a) * r]
          yaw = rnd() * Math.PI * 2
        }

        const treeQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, tilt * 0.6))
        const k = 1.35 + rnd() * 0.4

        return {
          treePos: pos,
          treeQuat,
          treeScale: [size, h, size] as Vec3,
          scatterPos: scatterPosition(rnd),
          scatterQuat: randomQuat(rnd),
          scatterScale: [size * k, h * k, size * k] as Vec3,
          delay: rnd(),
        }
      }),
    [],
  )
}

function pick<T>(list: T[], rnd: () => number): T {
  return list[Math.floor(rnd() * list.length) % list.length]
}

/** 树上装饰：彩灯、彩球、礼物盒（InstancedMesh），树体本身由 Particles.tsx 的光粒子构成 */
export function Tree() {
  const lightRef = useRef<THREE.InstancedMesh>(null)
  const baubleRef = useRef<THREE.InstancedMesh>(null)
  const giftRef = useRef<THREE.InstancedMesh>(null)
  const ribbonRef = useRef<THREE.InstancedMesh>(null)
  const lastMorph = useRef(-1)

  const lights = useLights()
  const baubles = useBaubles()
  const gifts = useGifts()

  const geometry = useMemo(() => {
    const light = new THREE.IcosahedronGeometry(0.5, 1)
    const bauble = new THREE.SphereGeometry(0.5, 28, 20)
    const gift = new THREE.BoxGeometry(1, 1, 1)

    // 丝带：十字缠绕 + 顶部蝴蝶结
    const bandA = new THREE.BoxGeometry(1.05, 1.05, 0.2)
    const bandB = new THREE.BoxGeometry(0.2, 1.05, 1.05)
    const knot = new THREE.BoxGeometry(0.24, 0.14, 0.24)
    knot.translate(0, 0.57, 0)
    const bowA = new THREE.SphereGeometry(0.17, 12, 8)
    bowA.scale(1.35, 0.55, 0.7)
    bowA.translate(0.21, 0.64, 0)
    const bowB = new THREE.SphereGeometry(0.17, 12, 8)
    bowB.scale(1.35, 0.55, 0.7)
    bowB.translate(-0.21, 0.64, 0)
    const ribbon = mergeGeometries([bandA, bandB, knot, bowA, bowB])

    return { light, bauble, gift, ribbon }
  }, [])

  const material = useMemo(() => {
    return {
      light: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
      bauble: new THREE.MeshStandardMaterial({
        color: '#ffffff',
        metalness: 1,
        roughness: 0.18,
        envMapIntensity: 1.7,
      }),
      gift: new THREE.MeshStandardMaterial({
        color: '#ffffff',
        metalness: 0.4,
        roughness: 0.42,
        envMapIntensity: 1.1,
      }),
      ribbon: new THREE.MeshStandardMaterial({
        color: '#f5cf6b',
        metalness: 1,
        roughness: 0.24,
        emissive: '#6b4a10',
        emissiveIntensity: 0.35,
        envMapIntensity: 1.6,
      }),
    }
  }, [])

  /** 灯光闪烁参数 */
  const lightData = useMemo(() => {
    const rnd = mulberry32(7)
    const base = new Float32Array(LIGHT_COUNT * 3)
    const phase = new Float32Array(LIGHT_COUNT)
    const speed = new Float32Array(LIGHT_COUNT)
    const c = new THREE.Color()
    for (let i = 0; i < LIGHT_COUNT; i++) {
      c.set(pick(LIGHT_COLORS, rnd))
      base[i * 3] = c.r
      base[i * 3 + 1] = c.g
      base[i * 3 + 2] = c.b
      phase[i] = rnd() * Math.PI * 2
      speed[i] = 0.9 + rnd() * 2.4
    }
    return { base, phase, speed }
  }, [])

  useLayoutEffect(() => {
    const rnd = mulberry32(99)
    const c = new THREE.Color()

    if (lightRef.current) {
      for (let i = 0; i < LIGHT_COUNT; i++) {
        c.setRGB(lightData.base[i * 3], lightData.base[i * 3 + 1], lightData.base[i * 3 + 2])
        lightRef.current.setColorAt(i, c)
      }
      lightRef.current.instanceColor!.needsUpdate = true
    }

    if (baubleRef.current) {
      for (let i = 0; i < BAUBLE_COUNT; i++) {
        const r = rnd()
        // 金色为主，辅以香槟、宝石红、祖母绿与珍珠白
        const color = r < 0.55 ? BAUBLE_COLORS[Math.floor(rnd() * 2)] : pick(BAUBLE_COLORS.slice(2), rnd)
        c.set(color).multiplyScalar(0.9 + rnd() * 0.2)
        baubleRef.current.setColorAt(i, c)
      }
      baubleRef.current.instanceColor!.needsUpdate = true
    }

    if (giftRef.current) {
      for (let i = 0; i < GIFT_COUNT; i++) {
        c.set(pick(GIFT_COLORS, rnd)).multiplyScalar(0.9 + rnd() * 0.2)
        giftRef.current.setColorAt(i, c)
      }
      giftRef.current.instanceColor!.needsUpdate = true
    }
  }, [lightData])

  useFrame((state) => {
    const time = state.clock.elapsedTime
    const m = motion.morph
    const mesh = (ref: RefObject<THREE.InstancedMesh | null>) => ref.current

    // 聚合态且进度未变化时无需重算矩阵
    if (m !== lastMorph.current || m < 1) {
      const l = mesh(lightRef)
      const b = mesh(baubleRef)
      const g = mesh(giftRef)
      const r = mesh(ribbonRef)
      if (l) applyMorph([l], lights, m, time)
      if (b) applyMorph([b], baubles, m, time)
      if (g && r) applyMorph([g, r], gifts, m, time)
      lastMorph.current = m
    }

    // 灯光闪烁：直接改写实例颜色，HDR 亮度交给 Bloom
    const lightMesh = mesh(lightRef)
    if (lightMesh?.instanceColor) {
      const arr = lightMesh.instanceColor.array as Float32Array
      const { base, phase, speed } = lightData
      for (let i = 0; i < LIGHT_COUNT; i++) {
        const wave = 0.5 + 0.5 * Math.sin(time * speed[i] + phase[i])
        const v = 0.45 + 2.8 * wave * wave * wave
        arr[i * 3] = base[i * 3] * v
        arr[i * 3 + 1] = base[i * 3 + 1] * v
        arr[i * 3 + 2] = base[i * 3 + 2] * v
      }
      lightMesh.instanceColor.needsUpdate = true
    }
  })

  return (
    <group>
      <instancedMesh
        ref={lightRef}
        args={[geometry.light, material.light, LIGHT_COUNT]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={baubleRef}
        args={[geometry.bauble, material.bauble, BAUBLE_COUNT]}
        frustumCulled={false}
      />
      <instancedMesh ref={giftRef} args={[geometry.gift, material.gift, GIFT_COUNT]} frustumCulled={false} />
      <instancedMesh
        ref={ribbonRef}
        args={[geometry.ribbon, material.ribbon, GIFT_COUNT]}
        frustumCulled={false}
      />
      <Trunk />
    </group>
  )
}

/** 金色底座与树干：随聚合进度缩放出现 */
function Trunk() {
  const ref = useRef<THREE.Group>(null)
  useFrame(() => {
    if (!ref.current) return
    const m = motion.morph
    const e = m * m * (3 - 2 * m)
    ref.current.scale.setScalar(Math.max(e, 0.0001))
    ref.current.visible = e > 0.002
  })

  return (
    <group ref={ref}>
      <mesh position={[0, FLOOR_Y + 0.3, 0]}>
        <cylinderGeometry args={[0.46, 0.32, 0.6, 40, 1, false]} />
        <meshStandardMaterial color="#d4af37" metalness={1} roughness={0.24} envMapIntensity={1.6} />
      </mesh>
      <mesh position={[0, FLOOR_Y + 0.6, 0]}>
        <torusGeometry args={[0.47, 0.035, 12, 48]} />
        <meshStandardMaterial color="#f7dc98" metalness={1} roughness={0.18} envMapIntensity={1.8} />
      </mesh>
      <mesh position={[0, FLOOR_Y + 0.95, 0]}>
        <cylinderGeometry args={[0.16, 0.22, 0.8, 20]} />
        <meshStandardMaterial color="#5a3a12" metalness={0.6} roughness={0.55} />
      </mesh>
      <mesh position={[0, FLOOR_Y + 0.035, 0]}>
        <cylinderGeometry args={[0.62, 0.66, 0.07, 40]} />
        <meshStandardMaterial color="#b8892a" metalness={1} roughness={0.3} />
      </mesh>
    </group>
  )
}
