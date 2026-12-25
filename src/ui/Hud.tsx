import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { GesturePanel } from '../gesture/GesturePanel'
import { makeSamplePhoto } from '../scene/polaroidTexture'
import { MAX_PHOTOS, appStore, useApp, type PhotoItem } from '../store'

function IconOpenHand() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <path d="M8 12V5.5M11 12V4M14 12V4.8M17 12.5V7" />
      <path d="M5.5 11.5V14c0 3.6 2.6 6 6 6s6-2.4 6-6v-2.2" />
      <path d="M5.5 11.5c0-1 .6-1.6 1.3-1.6" />
    </svg>
  )
}

function IconFist() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
      <path d="M7 10.5V9a1.5 1.5 0 0 1 3 0v1M10 10.5V8.6a1.5 1.5 0 0 1 3 0v1.9M13 10.5V9a1.5 1.5 0 0 1 3 0v1.5M16 10.5v-.6a1.5 1.5 0 0 1 3 0V14c0 3.3-2.5 6-6 6h-1c-3 0-5-2-5-4.6V12a1.5 1.5 0 0 1 3 0" />
    </svg>
  )
}

function IconMove() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v18M3 12h18" />
      <path d="M9.5 5.5 12 3l2.5 2.5M9.5 18.5 12 21l2.5-2.5M5.5 9.5 3 12l2.5 2.5M18.5 9.5 21 12l-2.5 2.5" />
    </svg>
  )
}

function IconSparkle() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3.5 13.9 10l6.6 2-6.6 2-1.9 6.5L10.1 14l-6.6-2 6.6-2z" />
    </svg>
  )
}

function IconPhoto() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4.5" y="3.5" width="15" height="17" rx="1.6" />
      <rect x="7" y="6" width="10" height="8.5" />
      <path d="M8.5 17.5h7" />
    </svg>
  )
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export function Hud() {
  const scattered = useApp((s) => s.scattered)
  const photos = useApp((s) => s.photos)
  const fileRef = useRef<HTMLInputElement>(null)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  const addPhotos = (items: PhotoItem[]) => {
    const remain = MAX_PHOTOS - appStore.get().photos.length
    if (remain <= 0) {
      setToast(`最多挂 ${MAX_PHOTOS} 张照片，先取下几张吧`)
      return
    }
    const next = items.slice(0, remain)
    appStore.set({ photos: [...appStore.get().photos, ...next] })
    if (items.length > remain) setToast(`已挂上 ${remain} 张，照片数量已达上限`)
  }

  const onFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    const images = files.filter((file) => file.type.startsWith('image/'))
    if (images.length === 0) {
      if (files.length > 0) setToast('请选择图片文件')
      return
    }
    addPhotos(
      images.map((file) => ({
        id: uid(),
        name: file.name,
        src: URL.createObjectURL(file),
      })),
    )
  }

  const addSamples = () => {
    const names = ['金色圣诞夜', '星夜与树', '红丝绒祝福']
    addPhotos(names.map((name, i) => ({ id: uid(), name, src: makeSamplePhoto(i) })))
  }

  const removePhoto = (id: string) => {
    const target = appStore.get().photos.find((photo) => photo.id === id)
    if (target?.src.startsWith('blob:')) URL.revokeObjectURL(target.src)
    appStore.set({ photos: appStore.get().photos.filter((photo) => photo.id !== id) })
  }

  const clearPhotos = () => {
    appStore.get().photos.forEach((photo) => {
      if (photo.src.startsWith('blob:')) URL.revokeObjectURL(photo.src)
    })
    appStore.set({ photos: [] })
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-4 sm:p-7">
      {/* 顶部：标题 + 手势面板 */}
      <div className="flex items-start justify-between gap-4">
        <div className="select-none">
          <p className="text-[10px] tracking-[0.5em] text-[#d4af37]/80 uppercase sm:text-xs">
            Luxury Christmas Tree
          </p>
          <h1 className="font-serif-lux gold-text mt-1 text-3xl leading-tight font-light tracking-[0.14em] sm:text-5xl md:text-6xl">
            圣诞快乐
          </h1>
          <div className="mt-2 h-px w-36 bg-gradient-to-r from-[#d4af37] via-[#f6dc9b]/60 to-transparent sm:w-52" />
          <p className="mt-2 text-[11px] tracking-[0.24em] text-[#f3e3b5]/70 sm:text-sm">
            Merry Christmas · 2026
          </p>
        </div>
        <GesturePanel />
      </div>

      {/* 中部提示 */}
      {toast && (
        <div className="pointer-events-none mx-auto rounded-full border border-[#d4af37]/40 bg-[#03130d]/85 px-4 py-1.5 text-xs text-[#f6e3ae] shadow-lg backdrop-blur">
          {toast}
        </div>
      )}

      {/* 底部：手势说明 + 控制条 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="glass-panel hidden rounded-2xl px-4 py-3 lg:block">
          <p className="mb-2 text-[10px] tracking-[0.3em] text-[#d4af37]/80 uppercase">手势指南</p>
          <ul className="space-y-1.5 text-xs text-[#f3e3b5]/85">
            <li className="flex items-center gap-2.5">
              <span className="text-[#f6dc9b]">
                <IconOpenHand />
              </span>
              张开手掌 · 粒子散开
            </li>
            <li className="flex items-center gap-2.5">
              <span className="text-[#f6dc9b]">
                <IconFist />
              </span>
              握拳 · 聚合成圣诞树
            </li>
            <li className="flex items-center gap-2.5">
              <span className="text-[#f6dc9b]">
                <IconMove />
              </span>
              移动手掌 · 调整视角
            </li>
          </ul>
          <p className="mt-2 border-t border-[#d4af37]/20 pt-2 text-[11px] text-[#f3e3b5]/55">
            无摄像头时：拖拽旋转 · 滚轮缩放
          </p>
        </div>

        <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-2 sm:w-auto">
          {/* 已上传照片 */}
          {photos.length > 0 && (
            <div className="glass-panel pointer-events-auto flex max-w-full items-center gap-2 rounded-2xl px-3 py-2">
              <div className="flex max-w-[70vw] gap-2 overflow-x-auto pr-1 sm:max-w-[30rem]">
                {photos.map((photo) => (
                  <button
                    key={photo.id}
                    type="button"
                    title={`取下 ${photo.name}`}
                    onClick={() => removePhoto(photo.id)}
                    className="group relative h-12 w-12 shrink-0 cursor-pointer overflow-hidden rounded-md border border-[#d4af37]/40 bg-white/90 p-0.5 transition hover:-translate-y-0.5 hover:border-[#f6dc9b]"
                  >
                    <img src={photo.src} alt={photo.name} className="h-full w-full object-cover" />
                    <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-sm text-[#fff3cf] opacity-0 transition group-hover:opacity-100">
                      ×
                    </span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={clearPhotos}
                className="shrink-0 cursor-pointer text-[11px] text-[#f3e3b5]/60 underline-offset-2 transition hover:text-[#f6dc9b] hover:underline"
              >
                全部取下
              </button>
            </div>
          )}

          <div className="glass-panel pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-full px-3 py-2 sm:gap-3 sm:px-4">
            <button
              type="button"
              onClick={() => appStore.set({ scattered: !scattered })}
              className="gold-btn-primary flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-medium tracking-[0.12em] sm:px-5 sm:text-sm"
            >
              <IconSparkle />
              {scattered ? '聚合成树' : '混沌散落'}
            </button>

            <span className="hidden h-5 w-px bg-[#d4af37]/30 sm:block" />

            <input ref={fileRef} type="file" accept="image/*" multiple onChange={onFiles} className="hidden" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="gold-btn flex cursor-pointer items-center gap-2 rounded-full px-3.5 py-2 text-xs tracking-[0.08em] sm:px-4 sm:text-sm"
            >
              <IconPhoto />
              上传拍立得
              <span className="rounded-full bg-[#d4af37]/25 px-1.5 py-0.5 text-[10px] text-[#f6dc9b]">
                {photos.length}/{MAX_PHOTOS}
              </span>
            </button>

            <button
              type="button"
              onClick={addSamples}
              className="cursor-pointer rounded-full px-3 py-2 text-xs text-[#f3e3b5]/70 transition hover:text-[#fff3cf] sm:text-sm"
            >
              示例照片
            </button>
          </div>

          <p className="text-center text-[11px] tracking-[0.14em] text-[#f3e3b5]/45">
            {scattered ? '当前形态 · 混沌散落' : '当前形态 · 聚合成树'}
          </p>
        </div>

        <div className="hidden w-52 lg:block" />
      </div>
    </div>
  )
}
