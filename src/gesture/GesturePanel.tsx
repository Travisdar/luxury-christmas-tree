import { useEffect, useRef, useState } from 'react'
import { motion } from '../motion'
import { appStore, useApp, type GestureKind } from '../store'
import { HandTracker, type HandPoint } from './HandTracker'

/** 手部骨架连线 */
const CONNECTIONS: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
]
const FINGERTIPS = [4, 8, 12, 16, 20]
/** 指尖到手腕平均距离 / 掌长：实测张开约 2.1，握拳约 0.8 */
const OPEN_THRESHOLD = 1.7
const FIST_THRESHOLD = 1.25
const DETECT_INTERVAL_MS = 33
const HAND_LOST_MS = 900

/** 虚拟/屏幕摄像头常见名称，需排除，否则会连到黑屏或占位画面 */
const VIRTUAL_CAMERA_RE = /虚拟|virtual|screen|屏幕|obs|ndi|截图|capture|loopback/i
/** 物理摄像头常见名称，优先选择 */
const PHYSICAL_CAMERA_RE = /integrated|webcam|内置|camera|摄像头/i

/**
 * 在已授权的前提下，优先选择真实（物理）摄像头，排除虚拟/屏幕摄像头。
 * 设备标签在未授权时为空字符串，此时无法区分，返回 null 走默认约束。
 */
async function pickCameraDeviceId(): Promise<string | null> {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices()
    const cams = devices.filter((d) => d.kind === 'videoinput')
    if (cams.length <= 1) return null
    const labeled = cams.filter((c) => c.label)
    if (labeled.length === 0) return null
    const physical = labeled.filter((c) => !VIRTUAL_CAMERA_RE.test(c.label))
    const chosen = physical.find((c) => PHYSICAL_CAMERA_RE.test(c.label)) || physical[0]
    return chosen?.deviceId ?? null
  } catch {
    return null
  }
}

const GESTURE_LABEL: Record<GestureKind, string> = {
  none: '未检测到手 · 请把手举到镜头前',
  tracking: '已捕捉到手 · 张开或握拳',
  open: '张开手掌 · 粒子散开',
  fist: '握拳 · 聚合成树',
}

export function GesturePanel() {
  const [enabled, setEnabled] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const status = useApp((s) => s.cameraStatus)
  const message = useApp((s) => s.cameraMessage)
  const gesture = useApp((s) => s.gesture)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!enabled) {
      motion.handPresent = false
      appStore.set({ cameraStatus: 'idle', cameraMessage: '', handPresent: false, gesture: 'none' })
      return
    }

    let cancelled = false
    let stream: MediaStream | null = null
    let tracker: HandTracker | null = null
    let raf = 0
    let lastDetect = 0
    let lastSeen = 0
    let openness = 0
    let current: GestureKind = 'tracking'
    let streak = 0
    let px = 0.5
    let py = 0.5

    const draw = (landmarks: HandPoint[] | null) => {
      const canvas = canvasRef.current
      const video = videoRef.current
      const ctx = canvas?.getContext('2d')
      if (!canvas || !video || !ctx) return
      const w = canvas.width
      const h = canvas.height

      // 镜像绘制画面，符合照镜子的直觉
      ctx.save()
      ctx.translate(w, 0)
      ctx.scale(-1, 1)
      ctx.drawImage(video, 0, 0, w, h)
      ctx.restore()
      ctx.fillStyle = 'rgba(2, 12, 9, 0.38)'
      ctx.fillRect(0, 0, w, h)
      if (!landmarks) return

      ctx.lineWidth = 2
      ctx.strokeStyle = 'rgba(246, 220, 155, 0.92)'
      ctx.shadowColor = '#d4af37'
      ctx.shadowBlur = 8
      ctx.beginPath()
      for (const [a, b] of CONNECTIONS) {
        ctx.moveTo((1 - landmarks[a].x) * w, landmarks[a].y * h)
        ctx.lineTo((1 - landmarks[b].x) * w, landmarks[b].y * h)
      }
      ctx.stroke()
      ctx.shadowBlur = 0
      for (let i = 0; i < landmarks.length; i++) {
        const tip = FINGERTIPS.includes(i)
        ctx.fillStyle = tip ? '#fff3cf' : '#d4af37'
        ctx.beginPath()
        ctx.arc((1 - landmarks[i].x) * w, landmarks[i].y * h, tip ? 4 : 2.4, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const analyze = (lm: HandPoint[], now: number) => {
      const wrist = lm[0]
      const middleMcp = lm[9]
      const palm = Math.hypot(wrist.x - middleMcp.x, wrist.y - middleMcp.y) || 1e-3
      let sum = 0
      for (const tip of [8, 12, 16, 20]) {
        sum += Math.hypot(lm[tip].x - wrist.x, lm[tip].y - wrist.y) / palm
      }
      const raw = sum / 4
      openness = openness === 0 ? raw : openness * 0.6 + raw * 0.4

      // 带迟滞的判定 + 连续 4 帧确认，避免抖动误触
      let candidate: GestureKind | null = null
      if (openness > OPEN_THRESHOLD) candidate = 'open'
      else if (openness < FIST_THRESHOLD) candidate = 'fist'

      if (candidate && candidate !== current) {
        streak += 1
        if (streak >= 4) {
          current = candidate
          streak = 0
          appStore.set({ gesture: candidate, scattered: candidate === 'open' })
        }
      } else {
        streak = 0
      }

      // 手掌中心 → 视角
      const cx = (lm[0].x + lm[5].x + lm[17].x) / 3
      const cy = (lm[0].y + lm[5].y + lm[17].y) / 3
      px += (1 - cx - px) * 0.3
      py += (cy - py) * 0.3
      motion.handYaw = (px - 0.5) * 2.6
      motion.handPitch = (0.5 - py) * 0.5
      motion.handPresent = true
      lastSeen = now

      const patch: Partial<ReturnType<typeof appStore.get>> = {}
      if (!appStore.get().handPresent) patch.handPresent = true
      if (current === 'tracking' && appStore.get().gesture !== 'tracking') patch.gesture = 'tracking'
      if (Object.keys(patch).length > 0) appStore.set(patch)
    }

    const loop = () => {
      raf = requestAnimationFrame(loop)
      const video = videoRef.current
      if (!video || !tracker) return
      const now = performance.now()
      if (now - lastDetect < DETECT_INTERVAL_MS) return
      lastDetect = now

      let landmarks: HandPoint[] | null | undefined
      try {
        landmarks = tracker.detect(video, now)
      } catch {
        return
      }
      if (landmarks === undefined) return

      draw(landmarks)
      if (landmarks) {
        analyze(landmarks, now)
      } else if (motion.handPresent && now - lastSeen > HAND_LOST_MS) {
        motion.handPresent = false
        current = 'tracking'
        streak = 0
        appStore.set({ handPresent: false, gesture: 'none' })
      }
    }

    const start = async () => {
      try {
        appStore.set({ cameraStatus: 'loading', cameraMessage: '' })
        if (!navigator.mediaDevices?.getUserMedia) {
          throw Object.assign(new Error('当前浏览器环境不支持摄像头调用'), { name: 'NotSupportedError' })
        }
        const buildVideo = (id: string | null): MediaTrackConstraints =>
          id
            ? { deviceId: { exact: id }, width: { ideal: 640 }, height: { ideal: 480 } }
            : { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }

        // 优先直接选中物理摄像头；若尚未授权（此时读不到设备名称），先走默认，授权后再纠正一次
        let cameraId = await pickCameraDeviceId()
        stream = await navigator.mediaDevices.getUserMedia({ video: buildVideo(cameraId), audio: false })
        if (!cameraId) {
          const betterId = await pickCameraDeviceId()
          const active = stream.getVideoTracks()[0]
          if (betterId && active && active.getSettings().deviceId !== betterId) {
            stream.getTracks().forEach((track) => track.stop())
            stream = await navigator.mediaDevices.getUserMedia({ video: buildVideo(betterId), audio: false })
          }
        }
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        const video = videoRef.current
        if (!video) throw new Error('视频组件未就绪')
        video.srcObject = stream
        await video.play()

        tracker = new HandTracker()
        await tracker.init()
        if (cancelled) {
          tracker.dispose()
          return
        }

        appStore.set({ cameraStatus: 'ready' })
        raf = requestAnimationFrame(loop)
      } catch (error) {
        if (cancelled) return
        const name = (error as DOMException | undefined)?.name
        const denied = name === 'NotAllowedError' || name === 'SecurityError'
        const text = denied
          ? '摄像头权限被拒绝，请在浏览器地址栏允许访问后重试'
          : name === 'NotFoundError'
            ? '未检测到摄像头设备，可改用鼠标拖拽与按钮'
            : (error as Error)?.message || '摄像头启动失败'
        motion.handPresent = false
        appStore.set({
          cameraStatus: denied ? 'denied' : 'error',
          cameraMessage: text,
          handPresent: false,
          gesture: 'none',
        })
      }
    }

    void start()

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      tracker?.dispose()
      stream?.getTracks().forEach((track) => track.stop())
      if (videoRef.current) videoRef.current.srcObject = null
      motion.handPresent = false
    }
  }, [enabled, attempt])

  const retry = () => {
    setEnabled(true)
    setAttempt((n) => n + 1)
  }

  return (
    <div className="glass-panel pointer-events-auto w-48 rounded-2xl p-3 sm:w-60">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[10px] tracking-[0.28em] text-[#d4af37]/85 uppercase">手势控制</span>
        <button
          type="button"
          onClick={() => setEnabled((v) => !v)}
          className="cursor-pointer rounded-full border border-[#d4af37]/40 px-2.5 py-0.5 text-[11px] text-[#f3e3b5]/80 transition hover:border-[#f6dc9b] hover:text-[#fff3cf]"
        >
          {enabled ? '关闭摄像头' : '开启摄像头'}
        </button>
      </div>

      <div className="relative aspect-4/3 overflow-hidden rounded-xl border border-[#d4af37]/30 bg-black/60">
        <video ref={videoRef} playsInline muted className="pointer-events-none absolute h-px w-px opacity-0" />
        <canvas ref={canvasRef} width={320} height={240} className="h-full w-full object-cover" />

        {status !== 'ready' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-3 text-center">
            {status === 'loading' && (
              <>
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-[#d4af37]/30 border-t-[#f6dc9b]" />
                <p className="text-[11px] text-[#f3e3b5]/80">正在启动摄像头与手势模型…</p>
              </>
            )}
            {status === 'idle' && <p className="text-[11px] text-[#f3e3b5]/70">摄像头已关闭</p>}
            {(status === 'denied' || status === 'error') && (
              <>
                <p className="text-[11px] leading-relaxed text-[#f3e3b5]/85">{message}</p>
                <button
                  type="button"
                  onClick={retry}
                  className="gold-btn cursor-pointer rounded-full px-3 py-1 text-[11px]"
                >
                  重试
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="mt-2 flex items-center gap-2 text-[11px] text-[#f3e3b5]/85">
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            gesture === 'open' || gesture === 'fist'
              ? 'bg-[#f6dc9b] shadow-[0_0_8px_#f6dc9b]'
              : gesture === 'tracking'
                ? 'bg-[#3fbf8c]'
                : 'bg-[#d4af37]/40'
          }`}
        />
        <span className="truncate">{status === 'ready' ? GESTURE_LABEL[gesture] : '可用鼠标拖拽旋转视角'}</span>
      </div>
    </div>
  )
}
