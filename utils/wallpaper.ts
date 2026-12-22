/**
 * Material You (2.0.59, APK versionCode 6+): the colours Android takes from your
 * wallpaper (Samsung: Wallpaper and style › Colour palette), read from the DisplayInfo
 * module. Null on older APKs, Android 11 and below, or anything odd: the app then
 * behaves as if the choice weren't there. Imports nothing of ours (theme.ts reads it).
 */
import { requireOptionalNativeModule } from 'expo-modules-core'

export interface WallpaperPalette {
  /** The accent on dark (tone 80) and on light (tone 40) surfaces. */
  accentDark:  string
  accentLight: string
  /** Page backgrounds, faintly tinted. Black mode stays #000000. */
  bgDark:  string
  bgLight: string
}

const HEX = /^#[0-9a-f]{6}$/i

/** The module's tones ("accent1_200": "#rrggbb", …) → what the theme needs, or null. */
export function paletteFrom(raw: unknown): WallpaperPalette | null {
  const r = raw as Record<string, unknown> | null
  if (!r || typeof r !== 'object') return null
  const at = (k: string) => (typeof r[k] === 'string' && HEX.test(r[k] as string) ? (r[k] as string).toLowerCase() : null)
  const accentDark = at('accent1_200'), accentLight = at('accent1_600'), deep = at('neutral1_900'), bgLight = at('neutral1_10')
  if (!accentDark || !accentLight || !deep || !bgLight) return null
  // Android's own dark surface sits between its two darkest tones: neutral 900, a third darker.
  const bgDark = '#' + [1, 3, 5].map(i => Math.round(parseInt(deep.slice(i, i + 2), 16) * 0.68).toString(16).padStart(2, '0')).join('')
  return { accentDark, accentLight, bgDark, bgLight }
}

/** The colours right now (a synchronous native read; cheap). */
export function readWallpaper(): WallpaperPalette | null {
  try {
    const m = requireOptionalNativeModule<{ getDynamicColors?(): unknown }>('DisplayInfo')
    return typeof m?.getDynamicColors === 'function' ? paletteFrom(m.getDynamicColors()) : null
  } catch { return null }
}
