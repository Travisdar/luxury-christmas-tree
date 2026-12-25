import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision'

export interface HandPoint {
  x: number
  y: number
  z: number
}

const BASE = import.meta.env.BASE_URL
const LOCAL_WASM = `${BASE}mediapipe/wasm`
const LOCAL_MODEL = `${BASE}models/hand_landmarker.task`
const REMOTE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

/** MediaPipe 手部关键点检测封装（wasm 与模型均优先走本地资源） */
export class HandTracker {
  private landmarker: HandLandmarker | null = null
  private lastVideoTime = -1

  async init(): Promise<void> {
    const vision = await FilesetResolver.forVisionTasks(LOCAL_WASM)
    const attempts: Array<[string, 'GPU' | 'CPU']> = [
      [LOCAL_MODEL, 'GPU'],
      [LOCAL_MODEL, 'CPU'],
      [REMOTE_MODEL, 'GPU'],
      [REMOTE_MODEL, 'CPU'],
    ]
    let lastError: unknown = null
    for (const [modelAssetPath, delegate] of attempts) {
      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath, delegate },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        })
        return
      } catch (error) {
        lastError = error
      }
    }
    throw lastError instanceof Error ? lastError : new Error('手部模型初始化失败')
  }

  /**
   * 返回值：
   * - undefined：视频没有新帧，无需重复检测
   * - null：未检测到手
   * - HandPoint[]：21 个归一化关键点
   */
  detect(video: HTMLVideoElement, timestampMs: number): HandPoint[] | null | undefined {
    if (!this.landmarker || video.readyState < 2 || video.videoWidth === 0) return undefined
    if (video.currentTime === this.lastVideoTime) return undefined
    this.lastVideoTime = video.currentTime
    const result = this.landmarker.detectForVideo(video, timestampMs)
    return result.landmarks?.[0] ?? null
  }

  dispose() {
    this.landmarker?.close()
    this.landmarker = null
  }
}
