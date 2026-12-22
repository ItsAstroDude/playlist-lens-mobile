/**
 * The floating bars' colours (2.0.63): the playing song's, deepened on dark and softened
 * on light until the bars' icons and text stay readable on them. A grey cover gives grey bars.
 */
import type { Tint } from '@/utils/liquidTint'
import { atLuminance, chroma, hue, luminanceOf } from '@/utils/hsl'

export { luminanceOf }

export interface ChromeTint {
  /** The bar, left to right. */
  from: string
  to: string
  /** The song's colour as an accent: bright on dark, deep on light. Null for a grey cover. */
  accent: string | null
}

/** Luminance limits. Bars: at most / at least this. Accent: the other way round. */
export const LIMITS = { dark: { bar: 0.05, accent: 0.5 }, light: { bar: 0.74, accent: 0.1 } }

const GREY = 24
const angle = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d }

export function chromeTint(tint: Tint, light: boolean): ChromeTint {
  const colourful = tint.filter(c => chroma(c) >= GREY)
  // The cover's main colour, unless that one is grey; then the most colourful of the rest.
  const main = chroma(tint[0]) >= GREY ? tint[0] : [...colourful].sort((a, b) => chroma(b) - chroma(a))[0]
  const h1 = main ? hue(main) : 0
  // The far end: the cover's most different other colour.
  const other = [...colourful].sort((a, b) => angle(hue(b), h1) - angle(hue(a), h1))[0]
  const h2 = other ? hue(other) : h1
  const s = main ? (light ? 0.75 : 0.6) : 0
  const lim = light ? LIMITS.light : LIMITS.dark
  return {
    from: atLuminance(h1, s, lim.bar, light),
    to:   atLuminance(h2, s, lim.bar, light),
    accent: main ? atLuminance(h1, light ? 0.6 : 0.8, lim.accent, !light) : null,
  }
}
