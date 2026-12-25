import { useEffect, useState } from 'react'

/** 首屏加载遮罩：资源就绪后淡出 */
export function LoadingOverlay({ ready }: { ready: boolean }) {
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    if (!ready) return
    const timer = window.setTimeout(() => setHidden(true), 900)
    return () => window.clearTimeout(timer)
  }, [ready])

  if (hidden) return null

  return (
    <div
      className={`pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#020806] transition-opacity duration-700 ${
        ready ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div className="relative flex h-20 w-20 items-center justify-center">
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-[#d4af37]/20 border-t-[#f6dc9b]" />
        <span className="animate-pulse-gold font-serif-lux gold-text text-2xl">✦</span>
      </div>
      <p className="font-serif-lux gold-text mt-5 text-lg tracking-[0.3em]">正在点亮圣诞树</p>
      <p className="mt-2 text-[11px] tracking-[0.3em] text-[#f3e3b5]/50 uppercase">Loading the tree</p>
    </div>
  )
}
