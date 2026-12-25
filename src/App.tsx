import { Component, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { Canvas } from '@react-three/fiber'
import { motion } from './motion'
import { Experience } from './scene/Experience'
import { useApp } from './store'
import { Hud } from './ui/Hud'
import { LoadingOverlay } from './ui/LoadingOverlay'

class CanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
          <p className="font-serif-lux gold-text text-2xl tracking-[0.2em]">无法启动 3D 渲染</p>
          <p className="max-w-md text-xs leading-relaxed text-[#f3e3b5]/70">
            当前浏览器或显卡不支持 WebGL 2，请换用最新版 Chrome / Edge，并确认已开启硬件加速。
          </p>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  const [ready, setReady] = useState(false)
  const scattered = useApp((s) => s.scattered)
  const handleReady = useCallback(() => setReady(true), [])

  // 形态目标同步到每帧运动状态
  useEffect(() => {
    motion.targetMorph = scattered ? 0 : 1
  }, [scattered])

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#020806]">
      <CanvasBoundary>
        <Canvas
          flat
          dpr={[1, 1.75]}
          camera={{ position: [0, 0.55, 13.2], fov: 40, near: 0.1, far: 90 }}
          gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
        >
          <Suspense fallback={null}>
            <Experience onReady={handleReady} />
          </Suspense>
        </Canvas>
      </CanvasBoundary>
      <Hud />
      <LoadingOverlay ready={ready} />
    </div>
  )
}
