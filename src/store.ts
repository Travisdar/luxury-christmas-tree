import { useSyncExternalStore } from 'react'

export interface PhotoItem {
  id: string
  name: string
  src: string
}

export type CameraStatus = 'idle' | 'loading' | 'ready' | 'denied' | 'error'
export type GestureKind = 'none' | 'tracking' | 'open' | 'fist'

export interface AppState {
  /** 目标形态：true = 混沌散落，false = 聚合成树 */
  scattered: boolean
  cameraStatus: CameraStatus
  cameraMessage: string
  handPresent: boolean
  gesture: GestureKind
  photos: PhotoItem[]
}

const state: AppState = {
  scattered: false,
  cameraStatus: 'idle',
  cameraMessage: '',
  handPresent: false,
  gesture: 'none',
  photos: [],
}

type Listener = () => void
const listeners = new Set<Listener>()

export const appStore = {
  get: () => state,
  set(patch: Partial<AppState>) {
    let changed = false
    for (const key of Object.keys(patch) as (keyof AppState)[]) {
      if (state[key] !== patch[key]) {
        changed = true
        break
      }
    }
    if (!changed) return
    Object.assign(state, patch)
    listeners.forEach((listener) => listener())
  },
  subscribe(listener: Listener) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}

/** 选择器必须返回原始值或稳定引用，避免无限重渲染 */
export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(
    appStore.subscribe,
    () => selector(state),
    () => selector(state),
  )
}

export const MAX_PHOTOS = 14
