import * as THREE from 'three'

const W = 512
const H = 624

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片加载失败'))
    img.src = src
  })
}

/** 生成一张拍立得相纸贴图：米白相纸 + 方形照片 + 手写体签名 */
export async function createPolaroidTexture(src: string, caption: string): Promise<THREE.CanvasTexture> {
  const img = await loadImage(src)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  // 相纸
  ctx.fillStyle = '#f7f2e7'
  ctx.fillRect(0, 0, W, H)
  const paper = ctx.createLinearGradient(0, 0, W, H)
  paper.addColorStop(0, 'rgba(255, 255, 255, 0.55)')
  paper.addColorStop(1, 'rgba(206, 190, 160, 0.4)')
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, W, H)

  const margin = 32
  const size = W - margin * 2

  // 居中裁切铺满
  const scale = Math.max(size / img.width, size / img.height)
  const dw = img.width * scale
  const dh = img.height * scale
  ctx.save()
  ctx.beginPath()
  ctx.rect(margin, margin, size, size)
  ctx.clip()
  ctx.drawImage(img, margin + (size - dw) / 2, margin + (size - dh) / 2, dw, dh)
  // 暖调胶片感
  ctx.fillStyle = 'rgba(255, 196, 120, 0.1)'
  ctx.fillRect(margin, margin, size, size)
  const vignette = ctx.createRadialGradient(W / 2, margin + size / 2, size * 0.3, W / 2, margin + size / 2, size * 0.78)
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.34)')
  ctx.fillStyle = vignette
  ctx.fillRect(margin, margin, size, size)
  ctx.restore()

  ctx.strokeStyle = 'rgba(120, 100, 60, 0.38)'
  ctx.lineWidth = 2
  ctx.strokeRect(margin, margin, size, size)

  // 签名
  ctx.fillStyle = '#7b5d22'
  ctx.font = 'italic 30px Georgia, "Times New Roman", "Songti SC", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(caption, W / 2, H - (H - margin - size) / 2 - 2, size)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export function captionOf(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').trim()
  if (!base || base.length > 16 || /^(img|dsc|image|photo|screenshot|wechat|mmexport|pxl)[_\-\s\d]*$/i.test(base)) {
    return 'Merry Christmas'
  }
  return base
}

/** 三张程序生成的示例照片，方便没有照片时体验挂照片效果 */
export function makeSamplePhoto(kind: number): string {
  const size = 480
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rnd = (() => {
    let s = 1234 + kind * 77
    return () => {
      s = (s * 16807) % 2147483647
      return s / 2147483647
    }
  })()

  const palettes = [
    ['#140d05', '#6b4712', '#f1c668'],
    ['#02241a', '#0b5a3c', '#f6dc9b'],
    ['#33060d', '#8e1422', '#f6dc9b'],
  ]
  const [dark, mid, accent] = palettes[kind % palettes.length]

  const bg = ctx.createLinearGradient(0, 0, size, size)
  bg.addColorStop(0, dark)
  bg.addColorStop(1, mid)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, size, size)

  if (kind % 3 === 0) {
    // 金色散景
    for (let i = 0; i < 46; i++) {
      const x = rnd() * size
      const y = rnd() * size
      const r = 14 + rnd() * 46
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, `rgba(255, 220, 150, ${0.25 + rnd() * 0.4})`)
      g.addColorStop(0.7, `rgba(255, 200, 110, ${0.08 + rnd() * 0.12})`)
      g.addColorStop(1, 'rgba(255, 200, 110, 0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  } else if (kind % 3 === 1) {
    // 星夜与圣诞树剪影
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(255, 240, 200, ${0.3 + rnd() * 0.7})`
      ctx.beginPath()
      ctx.arc(rnd() * size, rnd() * size * 0.7, 0.6 + rnd() * 1.6, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = accent
    for (let i = 0; i < 4; i++) {
      const top = 110 + i * 62
      const half = 46 + i * 34
      ctx.beginPath()
      ctx.moveTo(size / 2, top)
      ctx.lineTo(size / 2 + half, top + 96)
      ctx.lineTo(size / 2 - half, top + 96)
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillRect(size / 2 - 10, 420, 20, 34)
    ctx.beginPath()
    ctx.arc(size / 2, 98, 13, 0, Math.PI * 2)
    ctx.fillStyle = '#fff3cf'
    ctx.fill()
  } else {
    // 宝石红与金色雪花
    ctx.strokeStyle = accent
    ctx.lineCap = 'round'
    for (let i = 0; i < 16; i++) {
      const x = 40 + rnd() * (size - 80)
      const y = 40 + rnd() * (size - 80)
      const r = 10 + rnd() * 18
      ctx.lineWidth = 2
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
        ctx.stroke()
      }
    }
    ctx.fillStyle = '#fff3cf'
    ctx.font = 'italic 44px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.fillText('Merry Christmas', size / 2, size / 2 + 14)
  }

  return canvas.toDataURL('image/jpeg', 0.9)
}
