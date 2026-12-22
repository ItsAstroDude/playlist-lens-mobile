/**
 * The floating bars' colours (2.0.63): the playing song's, deepened on dark and softened
 * on light until the bars' icons and text stay readable on them. A grey cover gives grey bars.
 */
import type { Tint } from '@/utils/liquidTint'

export interface ChromeTint {
  /** The bar, left to right. */
  from: string
  to: string
  /** The tab bar's highlight: the same colour, bright on dark and deep on light. */
  highlight: string
}

/** Luminance limits. Bars: at most / at least this. Highlight: the other way round. */
export const LIMITS = { dark: { bar: 0.05, highlight: 0.5 }, light: { bar: 0.74, highlight: 0.1 } }

type RGB = [number, number, number]
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as RGB
const chroma = (hex: string) => { const c = rgb(hex); return Math.max(...c) - Math.min(...c) }

export function luminanceOf(hex: string): number {
  const [r, g, b] = rgb(hex).map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function hue(hex: string): number {
  const [r, g, b] = rgb(hex), max = Math.max(r, g, b), d = max - Math.min(r, g, b)
  if (!d) return 0
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}

function hsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0') }
  return `#${f(0)}${f(8)}${f(4)}`
}

/** This hue and saturation, at the lightness whose luminance is `lum` (never past it on the bar's side). */
function atLuminance(h: number, s: number, lum: number, over: boolean): string {
  let lo = 0, hi = 1
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (luminanceOf(hsl(h, s, m)) > lum) hi = m; else lo = m }
  const nudge = 0.004
  return hsl(h, s, over ? Math.min(1, hi + nudge) : Math.max(0, lo - nudge))
}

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
    highlight: atLuminance(h1, main ? (light ? 0.6 : 0.8) : 0, lim.highlight, !light),
  }
}
