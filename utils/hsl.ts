/** Hue, saturation and luminance for #rrggbb colours. Imports nothing (the theme reads it at launch). */
type RGB = [number, number, number]
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as RGB
export const chroma = (hex: string) => { const c = rgb(hex); return Math.max(...c) - Math.min(...c) }

export function luminanceOf(hex: string): number {
  const [r, g, b] = rgb(hex).map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function hue(hex: string): number {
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
export function atLuminance(h: number, s: number, lum: number, over: boolean): string {
  let lo = 0, hi = 1
  for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (luminanceOf(hsl(h, s, m)) > lum) hi = m; else lo = m }
  const nudge = 0.004
  return hsl(h, s, over ? Math.min(1, hi + nudge) : Math.max(0, lo - nudge))
}
