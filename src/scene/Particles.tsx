import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { motion } from '../motion'
import { mulberry32, scatterPosition, treeRadius, treeY } from './morph'

/**
 * 树体粒子：数万颗微小光粒子，在 GPU 顶点着色器里完成“混沌散落 ⇄ 聚合成树”的变形。
 * 粒子本体是加色混合的光点（不写深度），装饰物仍由 Tree.tsx 里的 InstancedMesh 负责。
 */
const PARTICLE_COUNT = 80000
const STAGGER = 0.6

const vertexShader = /* glsl */ `
uniform float uMorph;
uniform float uTime;
uniform float uScale;
uniform float uStagger;
attribute vec3 aScatter;
attribute vec3 aColor;
attribute vec4 aParams; // x: 延迟, y: 尺寸, z: 相位
varying vec3 vColor;

void main() {
  float p = clamp(uMorph * (1.0 + uStagger) - aParams.x * uStagger, 0.0, 1.0);
  p = p * p * p * (p * (p * 6.0 - 15.0) + 10.0);
  float inv = 1.0 - p;
  float ph = aParams.z;

  // 散落态：像被风吹起的雪，缓慢、无规则地游走
  vec3 drift = vec3(
    sin(uTime * 0.17 + ph) * 0.55 + sin(uTime * 0.071 + ph * 1.7) * 0.45,
    sin(uTime * 0.13 + ph * 2.3) * 0.4 + cos(uTime * 0.057 + ph) * 0.3,
    cos(uTime * 0.15 + ph * 1.3) * 0.55 + sin(uTime * 0.063 + ph * 2.1) * 0.45
  );
  vec3 pos = mix(aScatter + drift, position, p);

  // 聚合途中绕 Y 轴旋入树身
  float ang = inv * p * (1.4 + fract(ph * 0.37) * 2.2);
  float ca = cos(ang);
  float sa = sin(ang);
  pos.xz = vec2(pos.x * ca - pos.z * sa, pos.x * sa + pos.z * ca) * (1.0 + 0.2 * sin(3.14159265 * p));

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;

  float twinkle = 0.55 + 0.9 * pow(0.5 + 0.5 * sin(uTime * (0.7 + fract(ph * 3.1) * 1.8) + ph * 5.0), 3.0);
  float size = aParams.y * (1.0 + 0.6 * sin(3.14159265 * p));
  gl_PointSize = max(size * uScale / -mv.z, 1.0);
  float fade = 1.0 - smoothstep(22.0, 48.0, -mv.z);
  vColor = aColor * twinkle * fade * mix(2.6, 1.0, p);
}
`

const fragmentShader = /* glsl */ `
varying vec3 vColor;

void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = pow(max(1.0 - d, 0.0), 1.8);
  gl_FragColor = vec4(vColor, a);
}
`

function buildTreeGeometry(): THREE.BufferGeometry {
  const rnd = mulberry32(2025)
  const tree = new Float32Array(PARTICLE_COUNT * 3)
  const scatter = new Float32Array(PARTICLE_COUNT * 3)
  const color = new Float32Array(PARTICLE_COUNT * 3)
  const params = new Float32Array(PARTICLE_COUNT * 4)

  // 线性空间的祖母绿与金色
  const emeralds = [
    [0.0, 0.16, 0.07],
    [0.0, 0.26, 0.11],
    [0.01, 0.4, 0.17],
  ]

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3
    const i4 = i * 4
    const kind = rnd()
    let x = 0
    let y = 0
    let z = 0
    let r = 0
    let g = 0
    let b = 0
    let size = 0.04
    let delay = 0

    if (kind < 0.9) {
      // 树冠：面积加权，贴近分层表面
      const t = 0.02 + (1 - Math.sqrt(rnd())) * 0.965
      const a = rnd() * Math.PI * 2
      const rad = treeRadius(t) * Math.pow(rnd(), 0.25)
      x = Math.cos(a) * rad
      y = treeY(t) + (rnd() - 0.5) * 0.16
      z = Math.sin(a) * rad
      const e = emeralds[Math.floor(rnd() * emeralds.length) % emeralds.length]
      const k = 0.1 + rnd() * 0.12
      r = e[0] * k
      g = e[1] * k
      b = e[2] * k
      size = 0.03 + rnd() * 0.028
      delay = t * 0.7 + rnd() * 0.3
    } else if (kind < 0.97) {
      // 金色螺旋丝带
      const strand = i % 3
      const s = rnd()
      const t = 0.04 + s * 0.9
      const a = s * Math.PI * 2 * 4.2 + (strand * Math.PI * 2) / 3 + (rnd() - 0.5) * 0.28
      const rad = treeRadius(t) + 0.03 + rnd() * 0.05
      x = Math.cos(a) * rad
      y = treeY(t) + (rnd() - 0.5) * 0.07
      z = Math.sin(a) * rad
      const k = 0.5 + rnd() * 0.5
      r = 1.0 * k
      g = 0.6 * k
      b = 0.15 * k
      size = 0.036 + rnd() * 0.03
      delay = t * 0.6 + rnd() * 0.4
    } else {
      // 香槟色星点
      const t = 0.03 + rnd() * 0.93
      const a = rnd() * Math.PI * 2
      const rad = treeRadius(t) + 0.03
      x = Math.cos(a) * rad
      y = treeY(t)
      z = Math.sin(a) * rad
      const k = 0.8 + rnd() * 0.7
      r = 1.0 * k
      g = 0.85 * k
      b = 0.55 * k
      size = 0.03 + rnd() * 0.03
      delay = t * 0.5 + rnd() * 0.5
    }

    tree[i3] = x
    tree[i3 + 1] = y
    tree[i3 + 2] = z
    const sp = scatterPosition(rnd)
    scatter[i3] = sp[0]
    scatter[i3 + 1] = sp[1]
    scatter[i3 + 2] = sp[2]
    color[i3] = r
    color[i3 + 1] = g
    color[i3 + 2] = b
    params[i4] = delay
    params[i4 + 1] = size
    params[i4 + 2] = rnd() * Math.PI * 2
    params[i4 + 3] = 0
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(tree, 3))
  geometry.setAttribute('aScatter', new THREE.BufferAttribute(scatter, 3))
  geometry.setAttribute('aColor', new THREE.BufferAttribute(color, 3))
  geometry.setAttribute('aParams', new THREE.BufferAttribute(params, 4))
  return geometry
}

export function TreeParticles() {
  const geometry = useMemo(() => buildTreeGeometry(), [])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        uniforms: {
          uMorph: { value: 1 },
          uTime: { value: 0 },
          uScale: { value: 1000 },
          uStagger: { value: STAGGER },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )

  useFrame((state) => {
    const cam = state.camera as THREE.PerspectiveCamera
    material.uniforms.uMorph.value = motion.morph
    material.uniforms.uTime.value = state.clock.elapsedTime
    material.uniforms.uScale.value =
      (state.size.height * state.viewport.dpr * 0.5) / Math.tan(THREE.MathUtils.degToRad(cam.fov) * 0.5)
  })

  return <points geometry={geometry} material={material} frustumCulled={false} />
}

const DUST_COUNT = 1200

const dustVertexShader = /* glsl */ `
uniform float uTime;
uniform float uScale;
uniform vec3 uColor;
attribute vec4 aParams; // x: 下落速度, y: 尺寸, z: 相位, w: 亮度
varying vec3 vColor;

void main() {
  float ph = aParams.z;
  vec3 p = position;

  // 缓慢下落并循环回到顶部
  p.y = mod(p.y - uTime * aParams.x + 3.2, 12.4) - 3.2;
  // 阵风 + 左右摇曳，整体随风向一侧极慢漂移
  float gust = sin(uTime * 0.08 + p.y * 0.35 + ph * 0.5) * 0.9;
  p.x += sin(uTime * 0.21 + ph * 6.283) * 0.5 + gust + uTime * 0.03;
  p.x = mod(p.x + 13.0, 26.0) - 13.0;
  p.z += cos(uTime * 0.17 + ph * 4.1) * 0.5;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(aParams.y * uScale / -mv.z, 1.0);

  float twinkle = 0.6 + 0.6 * sin(uTime * (0.5 + fract(ph * 7.0)) + ph * 20.0);
  float fade = 1.0 - smoothstep(24.0, 46.0, -mv.z);
  vColor = uColor * aParams.w * twinkle * fade;
}
`

/** 空气中的金色微尘：像被风吹起的雪花，缓慢、随意地飘散 */
export function SnowDust() {
  const geometry = useMemo(() => {
    const rnd = mulberry32(77)
    const position = new Float32Array(DUST_COUNT * 3)
    const params = new Float32Array(DUST_COUNT * 4)
    for (let i = 0; i < DUST_COUNT; i++) {
      position[i * 3] = (rnd() * 2 - 1) * 13
      position[i * 3 + 1] = -3.2 + rnd() * 12.4
      position[i * 3 + 2] = (rnd() * 2 - 1) * 9
      params[i * 4] = 0.1 + rnd() * 0.28
      params[i * 4 + 1] = 0.035 + rnd() * 0.055
      params[i * 4 + 2] = rnd()
      params[i * 4 + 3] = rnd() < 0.1 ? 2.4 : 0.5 + rnd() * 1.1
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(position, 3))
    g.setAttribute('aParams', new THREE.BufferAttribute(params, 4))
    return g
  }, [])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: dustVertexShader,
        fragmentShader,
        uniforms: {
          uTime: { value: 0 },
          uScale: { value: 1000 },
          uColor: { value: new THREE.Color(1.0, 0.86, 0.6) },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )

  useFrame((state) => {
    const cam = state.camera as THREE.PerspectiveCamera
    material.uniforms.uTime.value = state.clock.elapsedTime
    material.uniforms.uScale.value =
      (state.size.height * state.viewport.dpr * 0.5) / Math.tan(THREE.MathUtils.degToRad(cam.fov) * 0.5)
  })

  return <points geometry={geometry} material={material} frustumCulled={false} />
}
