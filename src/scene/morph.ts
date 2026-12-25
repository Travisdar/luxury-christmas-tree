import * as THREE from 'three'

/** 树体几何参数（世界坐标） */
export const TREE = {
  height: 5.7,
  baseY: -2.55,
  tiers: 9,
  baseRadius: 2.35,
}

export const FLOOR_Y = -3.0

export type Vec3 = [number, number, number]

/** 可复现的伪随机数 */
export function mulberry32(seed: number) {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function treeY(t: number): number {
  return TREE.baseY + t * TREE.height
}

/** 分层宝塔形树冠在高度比例 t (0 底 → 1 顶) 处的半径 */
export function treeRadius(t: number): number {
  const { tiers, baseRadius } = TREE
  const s = Math.min(Math.max(t, 0), 1) * tiers
  const tier = Math.min(Math.floor(s), tiers - 1)
  const u = s - tier
  const taper = 1 - (tier + u) / tiers
  return baseRadius * taper * (1 - 0.42 * u) + 0.02
}

export function randomVec(rnd: () => number, spread: number): THREE.Vector3 {
  return new THREE.Vector3((rnd() - 0.5) * 2 * spread, (rnd() - 0.5) * 2 * spread, (rnd() - 0.5) * 2 * spread)
}

export function randomQuat(rnd: () => number): THREE.Quaternion {
  const u1 = rnd()
  const u2 = rnd() * Math.PI * 2
  const u3 = rnd() * Math.PI * 2
  const a = Math.sqrt(1 - u1)
  const b = Math.sqrt(u1)
  return new THREE.Quaternion(a * Math.sin(u2), a * Math.cos(u2), b * Math.sin(u3), b * Math.cos(u3))
}

/** 混沌态位置：球壳体积内的随机点，压扁并避开地面 */
export function scatterPosition(rnd: () => number): Vec3 {
  const r = 2.4 + 5.4 * Math.cbrt(rnd())
  const u = rnd() * 2 - 1
  const a = rnd() * Math.PI * 2
  const s = Math.sqrt(1 - u * u)
  let y = u * r * 0.66
  const minY = FLOOR_Y + 0.35
  if (y < minY) y = minY - (minY - y) * 0.08
  return [Math.cos(a) * s * r, y, Math.sin(a) * s * r]
}

export interface MorphInstance {
  treePos: Vec3
  treeQuat: THREE.Quaternion
  treeScale: Vec3
  scatterPos: Vec3
  scatterQuat: THREE.Quaternion
  scatterScale: Vec3
  /** 0~1，越大越晚开始变形 */
  delay?: number
}

export interface MorphSet {
  count: number
  /** 错峰幅度：越大越有层次感 */
  stagger: number
  treePos: Float32Array
  treeQuat: Float32Array
  treeScale: Float32Array
  scatterPos: Float32Array
  scatterQuat: Float32Array
  scatterScale: Float32Array
  delay: Float32Array
  phase: Float32Array
  swirl: Float32Array
  drift: Float32Array
}

export function buildMorphSet(
  count: number,
  stagger: number,
  seed: number,
  make: (index: number, rnd: () => number) => MorphInstance,
): MorphSet {
  const rnd = mulberry32(seed)
  const set: MorphSet = {
    count,
    stagger,
    treePos: new Float32Array(count * 3),
    treeQuat: new Float32Array(count * 4),
    treeScale: new Float32Array(count * 3),
    scatterPos: new Float32Array(count * 3),
    scatterQuat: new Float32Array(count * 4),
    scatterScale: new Float32Array(count * 3),
    delay: new Float32Array(count),
    phase: new Float32Array(count),
    swirl: new Float32Array(count),
    drift: new Float32Array(count),
  }

  const qa = new THREE.Quaternion()
  const qb = new THREE.Quaternion()

  for (let i = 0; i < count; i++) {
    const inst = make(i, rnd)
    const i3 = i * 3
    const i4 = i * 4
    set.treePos.set(inst.treePos, i3)
    set.treeScale.set(inst.treeScale, i3)
    set.scatterPos.set(inst.scatterPos, i3)
    set.scatterScale.set(inst.scatterScale, i3)

    qa.copy(inst.treeQuat).normalize()
    qb.copy(inst.scatterQuat).normalize()
    // 保证两姿态四元数同号，避免插值走远路
    if (qa.dot(qb) < 0) qb.set(-qb.x, -qb.y, -qb.z, -qb.w)
    set.treeQuat.set([qa.x, qa.y, qa.z, qa.w], i4)
    set.scatterQuat.set([qb.x, qb.y, qb.z, qb.w], i4)

    set.delay[i] = Math.min(Math.max(inst.delay ?? rnd(), 0), 1)
    set.phase[i] = rnd() * Math.PI * 2
    set.swirl[i] = 1.6 + rnd() * 2.2
    set.drift[i] = (rnd() - 0.5) * 0.14
  }
  return set
}

/** 带错峰的 smootherstep 进度 */
export function morphProgress(m: number, delay: number, stagger: number): number {
  let p = m * (1 + stagger) - delay * stagger
  p = p <= 0 ? 0 : p >= 1 ? 1 : p
  return p * p * p * (p * (p * 6 - 15) + 10)
}

/**
 * 把当前变形状态直接写进一个或多个共享同一组变换的 InstancedMesh。
 * 纯数值实现，不产生临时对象，14000 实例每帧开销约 1ms。
 */
export function applyMorph(meshes: THREE.InstancedMesh[], set: MorphSet, m: number, time: number): void {
  const n = set.count
  const K = set.stagger
  const tp = set.treePos
  const sp = set.scatterPos
  const tq = set.treeQuat
  const sq = set.scatterQuat
  const ts = set.treeScale
  const ss = set.scatterScale
  const delay = set.delay
  const phase = set.phase
  const swirl = set.swirl

  const first = meshes[0].instanceMatrix.array as Float32Array
  const buffers = meshes.map((mesh) => mesh.instanceMatrix.array as Float32Array)
  const pulseBase = m * (1 + K)

  for (let i = 0; i < n; i++) {
    const i3 = i * 3
    const i4 = i * 4
    const i16 = i * 16

    let p = pulseBase - delay[i] * K
    p = p <= 0 ? 0 : p >= 1 ? 1 : p
    p = p * p * p * (p * (p * 6 - 15) + 10)
    const inv = 1 - p

    // 位置插值 + 过渡期旋入 + 散落态随风游走（不做整体旋转，避免螺旋感）
    const ph = phase[i]
    const angle = inv * p * swirl[i]
    const ca = Math.cos(angle)
    const sa = Math.sin(angle)
    const arc = Math.sin(Math.PI * p)
    const bulge = 1 + 0.2 * arc

    const x =
      sp[i3] * inv +
      tp[i3] * p +
      inv * (Math.sin(time * 0.17 + ph) * 0.55 + Math.sin(time * 0.071 + ph * 1.7) * 0.45)
    const y =
      sp[i3 + 1] * inv +
      tp[i3 + 1] * p +
      inv * (Math.sin(time * 0.13 + ph * 2.3) * 0.4 + Math.cos(time * 0.057 + ph) * 0.3)
    const z =
      sp[i3 + 2] * inv +
      tp[i3 + 2] * p +
      inv * (Math.cos(time * 0.15 + ph * 1.3) * 0.55 + Math.sin(time * 0.063 + ph * 2.1) * 0.45)

    const px = (x * ca - z * sa) * bulge
    const pz = (x * sa + z * ca) * bulge

    // 姿态 nlerp
    const qx = sq[i4] * inv + tq[i4] * p
    const qy = sq[i4 + 1] * inv + tq[i4 + 1] * p
    const qz = sq[i4 + 2] * inv + tq[i4 + 2] * p
    const qw = sq[i4 + 3] * inv + tq[i4 + 3] * p
    const qn = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw)
    const ax = qx * qn
    const ay = qy * qn
    const az = qz * qn
    const aw = qw * qn

    // 缩放插值 + 飞行途中轻微膨胀
    const pop = 1 + 0.32 * arc
    const sx = (ss[i3] * inv + ts[i3] * p) * pop
    const sy = (ss[i3 + 1] * inv + ts[i3 + 1] * p) * pop
    const sz = (ss[i3 + 2] * inv + ts[i3 + 2] * p) * pop

    const x2 = ax + ax
    const y2 = ay + ay
    const z2 = az + az
    const xx = ax * x2
    const xy = ax * y2
    const xz = ax * z2
    const yy = ay * y2
    const yz = ay * z2
    const zz = az * z2
    const wx = aw * x2
    const wy = aw * y2
    const wz = aw * z2

    const m0 = (1 - (yy + zz)) * sx
    const m1 = (xy + wz) * sx
    const m2 = (xz - wy) * sx
    const m4 = (xy - wz) * sy
    const m5 = (1 - (xx + zz)) * sy
    const m6 = (yz + wx) * sy
    const m8 = (xz + wy) * sz
    const m9 = (yz - wx) * sz
    const m10 = (1 - (xx + yy)) * sz

    for (let b = 0; b < buffers.length; b++) {
      const arr = b === 0 ? first : buffers[b]
      arr[i16] = m0
      arr[i16 + 1] = m1
      arr[i16 + 2] = m2
      arr[i16 + 3] = 0
      arr[i16 + 4] = m4
      arr[i16 + 5] = m5
      arr[i16 + 6] = m6
      arr[i16 + 7] = 0
      arr[i16 + 8] = m8
      arr[i16 + 9] = m9
      arr[i16 + 10] = m10
      arr[i16 + 11] = 0
      arr[i16 + 12] = px
      arr[i16 + 13] = y
      arr[i16 + 14] = pz
      arr[i16 + 15] = 1
    }
  }

  for (let b = 0; b < meshes.length; b++) meshes[b].instanceMatrix.needsUpdate = true
}
