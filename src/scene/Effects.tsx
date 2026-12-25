import { useMemo } from 'react'
import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing'
import { Effect, ToneMappingMode } from 'postprocessing'

/**
 * HDR 保护：把 Inf / NaN 像素清零并限制亮度上限。
 * 高光溢出到半浮点缓冲会变成 Inf，经 Bloom 的 mipmap 模糊后扩散成整屏 NaN（表现为黑屏）。
 */
const hdrGuardShader = /* glsl */ `
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  if (isnan(c.r) || isnan(c.g) || isnan(c.b)) c = vec3(0.0);
  outputColor = vec4(clamp(c, 0.0, 48.0), inputColor.a);
}
`

class HdrGuardEffect extends Effect {
  constructor() {
    super('HdrGuardEffect', hdrGuardShader)
  }
}

/** 电影感后期：HDR 保护 + 金色辉光 + 暗角 + ACES 色调映射 */
export function Effects() {
  const hdrGuard = useMemo(() => new HdrGuardEffect(), [])

  return (
    <EffectComposer multisampling={4} enableNormalPass={false}>
      <primitive object={hdrGuard} />
      <Bloom
        mipmapBlur
        intensity={0.9}
        luminanceThreshold={0.85}
        luminanceSmoothing={0.28}
        radius={0.86}
        levels={8}
      />
      <Vignette offset={0.2} darkness={0.82} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}
