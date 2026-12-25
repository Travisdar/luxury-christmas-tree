import * as THREE from 'three'

/** 径向渐变光斑贴图（用于背景光晕、地面光池、星芒） */
export function makeGlowTexture(stops: Array<[number, string]>, size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (const [offset, color] of stops) g.addColorStop(offset, color)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

export const GOLD_GLOW_STOPS: Array<[number, string]> = [
  [0, 'rgba(14, 84, 56, 0.7)'],
  [0.2, 'rgba(24, 96, 62, 0.5)'],
  [0.42, 'rgba(176, 138, 58, 0.3)'],
  [0.7, 'rgba(120, 96, 40, 0.1)'],
  [1, 'rgba(0, 0, 0, 0)'],
]

export const SOFT_GLOW_STOPS: Array<[number, string]> = [
  [0, 'rgba(255, 255, 255, 1)'],
  [0.18, 'rgba(255, 236, 190, 0.75)'],
  [0.45, 'rgba(255, 200, 110, 0.22)'],
  [1, 'rgba(0, 0, 0, 0)'],
]

export const SHADOW_STOPS: Array<[number, string]> = [
  [0, 'rgba(0, 0, 0, 0.62)'],
  [0.45, 'rgba(0, 0, 0, 0.34)'],
  [1, 'rgba(0, 0, 0, 0)'],
]
