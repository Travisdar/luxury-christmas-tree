/**
 * 每帧可变的运动状态（不触发 React 重渲染）。
 * 由手势识别、鼠标拖拽和场景动画共同读写。
 */
export const motion = {
  /** 当前变形进度：0 = 混沌散落，1 = 聚合成树 */
  morph: 1,
  /** 目标变形进度 */
  targetMorph: 1,

  /** 手势驱动：手是否在画面中 */
  handPresent: false,
  /** 手在画面中的水平偏移映射出的偏航角（弧度） */
  handYaw: 0,
  /** 手在画面中的垂直偏移映射出的俯仰角（弧度） */
  handPitch: 0,

  /** 鼠标 / 触摸拖拽累积的角度 */
  dragYaw: 0,
  dragPitch: 0,
  /** 滚轮缩放倍率 */
  zoom: 1,
}
