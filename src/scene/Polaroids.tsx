import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { motion } from '../motion'
import { useApp, type PhotoItem } from '../store'
import { FLOOR_Y, morphProgress, mulberry32, treeRadius, treeY } from './morph'
import { captionOf, createPolaroidTexture } from './polaroidTexture'

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
const CARD_W = 0.5
const CARD_H = 0.61
const CARD_D = 0.014
const STAGGER = 0.6

interface Transform {
  treePos: THREE.Vector3
  treeQuat: THREE.Quaternion
  treeScale: number
  scatterPos: THREE.Vector3
  scatterQuat: THREE.Quaternion
  scatterScale: number
  delay: number
  phase: number
  swirl: number
}

function makeTransform(index: number, total: number): Transform {
  const rnd = mulberry32(1000 + index * 97 + total * 13)
  const t = total === 1 ? 0.42 : 0.1 + ((index + 0.5) / total) * 0.66
  const a = index * GOLDEN_ANGLE + 0.6
  const r = treeRadius(t) + 0.46

  const treePos = new THREE.Vector3(Math.cos(a) * r, treeY(t), Math.sin(a) * r)
  const treeQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(-0.1, Math.PI / 2 - a, (rnd() - 0.5) * 0.24),
  )

  // 散落态位置（世界坐标）：固定在镜头前方的粒子云外侧，保证照片始终可见
  const sx = (rnd() * 2 - 1) * 5.2
  const sy = Math.max(FLOOR_Y + 1.1, (rnd() * 2 - 1) * 2.6)
  const sz = 6.4 + rnd() * 2.2
  const scatterPos = new THREE.Vector3(sx, sy, sz)
  // 散落态下朝向镜头的小幅随机偏转，方便看清照片
  const scatterQuat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler((rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.4),
  )

  return {
    treePos,
    treeQuat,
    treeScale: 1.3 + rnd() * 0.2,
    scatterPos,
    scatterQuat,
    scatterScale: 2.3 + rnd() * 0.6,
    delay: rnd() * 0.6,
    phase: rnd() * Math.PI * 2,
    swirl: 1.6 + rnd() * 2.2,
  }
}

function Polaroid({ photo, index, total }: { photo: PhotoItem; index: number; total: number }) {
  const group = useRef<THREE.Group>(null)
  const [texture, setTexture] = useState<THREE.Texture | null>(null)
  const transform = useMemo(() => makeTransform(index, total), [index, total])
  const tempQuat = useMemo(() => new THREE.Quaternion(), [])
  const parentQuat = useMemo(() => new THREE.Quaternion(), [])
  const invQuat = useMemo(() => new THREE.Quaternion(), [])
  const scatterQuat = useMemo(() => new THREE.Quaternion(), [])
  const localScatter = useMemo(() => new THREE.Vector3(), [])

  useEffect(() => {
    let alive = true
    createPolaroidTexture(photo.src, captionOf(photo.name))
      .then((tex) => {
        if (alive) setTexture(tex)
        else tex.dispose()
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [photo.src, photo.name])

  const materials = useMemo(() => {
    const paper = new THREE.MeshStandardMaterial({
      color: '#cfc8b8',
      roughness: 0.7,
      metalness: 0.02,
      envMapIntensity: 0.5,
    })
    const front = new THREE.MeshStandardMaterial({
      color: texture ? '#d9d2c4' : '#cfc8b8',
      map: texture,
      roughness: 0.62,
      metalness: 0.02,
      envMapIntensity: 0.55,
    })
    // BoxGeometry 面序：+x, -x, +y, -y, +z(正面), -z
    return [paper, paper, paper, paper, front, paper]
  }, [texture])

  useEffect(() => {
    return () => {
      materials.forEach((m) => m.dispose())
    }
  }, [materials])

  useEffect(() => {
    return () => {
      texture?.dispose()
    }
  }, [texture])

  useFrame((state) => {
    const g = group.current
    if (!g) return
    const time = state.clock.elapsedTime
    const p = morphProgress(motion.morph, transform.delay, STAGGER)
    const inv = 1 - p

    // 抵消父级旋转：散落态位置与朝向都固定在世界空间（镜头前方）
    if (g.parent) g.parent.getWorldQuaternion(parentQuat)
    invQuat.copy(parentQuat).invert()
    localScatter.copy(transform.scatterPos).applyQuaternion(invQuat)
    scatterQuat.copy(invQuat).multiply(transform.scatterQuat)

    // 过渡途中绕 Y 轴旋入树身
    const angle = inv * p * transform.swirl
    const ca = Math.cos(angle)
    const sa = Math.sin(angle)
    const x = THREE.MathUtils.lerp(localScatter.x, transform.treePos.x, p)
    const y =
      THREE.MathUtils.lerp(localScatter.y, transform.treePos.y, p) +
      inv * Math.sin(time * 0.55 + transform.phase) * 0.3
    const z = THREE.MathUtils.lerp(localScatter.z, transform.treePos.z, p)
    const bulge = 1 + 0.2 * Math.sin(Math.PI * p)

    g.position.set((x * ca - z * sa) * bulge, y, (x * sa + z * ca) * bulge)
    tempQuat.slerpQuaternions(scatterQuat, transform.treeQuat, p)
    g.quaternion.copy(tempQuat)
    if (inv > 0.001) g.rotateY(Math.sin(time * 0.4 + transform.phase) * 0.4 * inv)
    g.scale.setScalar(
      THREE.MathUtils.lerp(transform.scatterScale, transform.treeScale, p) * (1 + 0.25 * Math.sin(Math.PI * p)),
    )
  })

  return (
    <group ref={group}>
      <mesh material={materials}>
        <boxGeometry args={[CARD_W, CARD_H, CARD_D]} />
      </mesh>
      {/* 顶部的小金钉 */}
      <mesh position={[0, CARD_H / 2 + 0.012, 0.01]}>
        <sphereGeometry args={[0.02, 12, 8]} />
        <meshStandardMaterial
          color="#f5cf6b"
          metalness={1}
          roughness={0.2}
          emissive="#8a6418"
          emissiveIntensity={0.8}
        />
      </mesh>
    </group>
  )
}

export function Polaroids() {
  const photos = useApp((s) => s.photos)
  return (
    <>
      {photos.map((photo, index) => (
        <Polaroid key={photo.id} photo={photo} index={index} total={photos.length} />
      ))}
    </>
  )
}

