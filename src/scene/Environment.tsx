import { Component, type ReactNode } from 'react'
import { Environment, Lightformer } from '@react-three/drei'

const HDR_LOCAL = `${import.meta.env.BASE_URL}hdr/lobby.hdr`

interface BoundaryProps {
  fallback: ReactNode
  children: ReactNode
}

/** 资源加载失败时逐级降级，避免整棵 Suspense 树崩溃 */
class Boundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/**
 * Lobby HDRI 环境光：
 * 1) 本地 public/hdr/lobby.hdr（离线可用）
 * 2) drei 预设 lobby（CDN）
 * 3) 程序化灯光舞台（完全离线兜底）
 */
export function EnvironmentRig() {
  return (
    <Boundary
      fallback={
        <Boundary fallback={<StudioEnvironment />}>
          <Environment preset="lobby" environmentIntensity={0.85} />
        </Boundary>
      }
    >
      <Environment files={HDR_LOCAL} environmentIntensity={0.85} />
    </Boundary>
  )
}

function StudioEnvironment() {
  return (
    <Environment resolution={256} frames={1}>
      <color attach="background" args={['#03100b']} />
      <Lightformer form="ring" intensity={5} color="#ffd27a" scale={7} position={[0, 6, 1]} rotation-x={Math.PI / 2} />
      <Lightformer form="rect" intensity={4} color="#ffe7b8" scale={[6, 3, 1]} position={[6, 2, 5]} rotation-y={-Math.PI / 3} />
      <Lightformer form="rect" intensity={2.4} color="#3fbf8c" scale={[6, 4, 1]} position={[-7, 1, 2]} rotation-y={Math.PI / 2.4} />
      <Lightformer form="rect" intensity={3} color="#ffcf7a" scale={[10, 2, 1]} position={[0, -3, -6]} />
      <Lightformer form="circle" intensity={2} color="#fff3d6" scale={3} position={[0, 3, 8]} />
    </Environment>
  )
}

/** 场景灯光：暖金主光 + 祖母绿轮廓光 */
export function Lights() {
  return (
    <>
      <ambientLight intensity={0.22} color="#0f3d2b" />
      <directionalLight position={[4, 7, 6]} intensity={1.8} color="#fff0cf" />
      <pointLight position={[5, 1.6, 6]} color="#ffe2a8" intensity={48} distance={28} decay={2} />
      <pointLight position={[-6, 0.4, 4]} color="#1f9d6b" intensity={32} distance={26} decay={2} />
      <pointLight position={[0, -1.2, -6.5]} color="#d4af37" intensity={36} distance={22} decay={2} />
    </>
  )
}
