/**
 * The colour extractor hands back Spotify green for any swatch a cover doesn't have, and
 * grey covers have no vivid ones: they turned the bars and glows green (2.0.65). Those gaps
 * are filled from the cover itself. Also corrects palettes saved before the fix.
 */
import type { PlaylistPalette } from '@/types'

/** What the extractor is told to answer when it has nothing. */
export const NO_SWATCH = '#1DB954'
const OLD_SECONDARY = '#0a4023'
const HEX = /^#[0-9a-f]{6}$/i

const missing = (c: string | undefined | null) => !c || [NO_SWATCH, OLD_SECONDARY].some(m => m.toLowerCase() === c.toLowerCase())

/** Toward black (amount < 0) or white (amount > 0). */
export function shade(hex: string, amount: number): string {
  if (!HEX.test(hex)) return hex
  const to = amount < 0 ? 0 : 255, k = Math.abs(amount)
  return '#' + [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (to - v) * k).toString(16).padStart(2, '0') }).join('')
}

/** `accent` stands in only when nothing at all could be read from the cover. */
export function fillGaps(p: PlaylistPalette, accent: string): PlaylistPalette {
  const own = [p.primary, p.secondary].find(c => !missing(c)) ?? [p.detail, p.background].find(c => !missing(c)) ?? accent
  const average = missing(p.secondary) ? own : p.secondary
  return {
    primary:    missing(p.primary) ? own : p.primary,
    secondary:  average,
    detail:     missing(p.detail) ? shade(average, 0.45) : p.detail,          // a light swatch
    background: missing(p.background) ? shade(average, -0.65) : p.background, // a dark one
  }
}
