// ═══════════════════════════════════════════════════════════════════════════════
//  Expressive Expressions — reload-based theming
//
//  Instead of making every StyleSheet dynamic (a 24-file refactor), the chosen
//  accent + font are read ONCE here at module load and baked into the exported
//  tokens below. Changing them persists the choice to MMKV and relaunches the JS
//  bundle (Updates.reloadAsync) so these tokens recompute. Every existing
//  StyleSheet keeps importing `Colors`/`FontFamily` unchanged.
//
//  The default green/Syne selection reproduces the original literal values exactly,
//  so a fresh install looks identical to before.
// ═══════════════════════════════════════════════════════════════════════════════
import { liveAccent } from '@/utils/liveAccent'
import { storage } from '@/utils/cache'
import { readWallpaper, type WallpaperPalette } from '@/utils/wallpaper'

export interface AccentOption { id: string; label: string; hex: string }
export const ACCENTS: AccentOption[] = [
  { id: 'green',    label: 'Neon Green', hex: '#53e076' }, // default — original accent
  { id: 'lavender', label: 'Lavender',   hex: '#CCBDFF' },
  { id: 'pink',     label: 'Hot Pink',   hex: '#FF70A5' },
  { id: 'sky',      label: 'Sky',        hex: '#4FC3F7' },
  { id: 'amber',    label: 'Amber',      hex: '#FFB347' },
  { id: 'coral',    label: 'Coral',      hex: '#FF7A5C' },
]
export const DEFAULT_ACCENT_ID = 'green'
/** Material You: the accent (and a faint tint on the background) from the phone's wallpaper. */
export const WALLPAPER_ACCENT_ID = 'wallpaper'

export interface FontFamilySet {
  mono: string; monoMedium: string; syne: string; syneBold: string; display: string
}
// BRAND identity — the Syne display face is FIXED and never themed, so the
// "playlist.lens" wordmark and every screen header (Your Lenses, Compare, Wrapped,
// Swipe, and any future ones) stay on-brand regardless of the user's font choice.
// Syne stays the brand face in 2.0 (wordmark, titles, big numbers); Manrope is the
// new default body face (see FONTS).
const BRAND = { syne: 'Syne_700Bold', syneBold: 'Syne_800ExtraBold', display: 'Syne_700Bold' } as const

// The font picker swaps ONLY the mono/body face (labels, meta, data, body copy) —
// which is the bulk of the UI text. Headlines stay Syne.
export interface FontOption { id: string; label: string; mono: string; monoMedium: string }
export const FONTS: FontOption[] = [
  { id: 'manrope',   label: 'Manrope',       mono: 'Manrope_500Medium',      monoMedium: 'Manrope_700Bold'   }, // 2.0 default
  { id: 'dmmono',    label: 'DM Mono',       mono: 'DMMono_400Regular',      monoMedium: 'DMMono_500Medium'  }, // 1.x default
  { id: 'spacemono', label: 'Space Mono',    mono: 'SpaceMono_400Regular',   monoMedium: 'SpaceMono_700Bold' },
  { id: 'plexmono',  label: 'IBM Plex Mono', mono: 'IBMPlexMono_400Regular', monoMedium: 'IBMPlexMono_500Medium' },
]
export const DEFAULT_FONT_ID = 'manrope'

function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim()
  if (h.length === 3) h = h.split('').map(c => c + c).join('')
  const n = parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
/** rgba() string from a hex + alpha — derives accent tints. */
export function alpha(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex)
  return `rgba(${r},${g},${b},${a})`
}
/** Scale a hex toward black by factor `f` (0..1) — darkens an accent for light mode. */
function darken(hex: string, f: number): string {
  const [r, g, b] = hexToRgb(hex)
  const c = (x: number) => Math.round(x * f).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

/** 'black' (2.0.57) is dark with a true-black (#000000) background, so OLED pixels switch off; it glows only while a song plays (LiquidBackground). */
export type ThemeMode = 'dark' | 'black' | 'light'
export const DEFAULT_THEME_MODE: ThemeMode = 'dark'

// ── Read the persisted selection ONCE at startup (sync MMKV read) ──
const _accentId = storage.getString('settings.accentId') ?? DEFAULT_ACCENT_ID
const _fontId   = storage.getString('settings.fontId')   ?? DEFAULT_FONT_ID
const _mode     = (storage.getString('settings.themeMode') as ThemeMode) ?? DEFAULT_THEME_MODE
const _isLight  = _mode === 'light'
const _isBlack  = _mode === 'black'
// Read at every launch, so a new wallpaper shows the next time the app starts.
const _wall: WallpaperPalette | null = readWallpaper()
/** The accent on dark and on light. Wallpaper without colours to read → the default. */
function accentPair(id: string): { dark: string; light: string } {
  if (id === WALLPAPER_ACCENT_ID && _wall) return { dark: _wall.accentDark, light: _wall.accentLight }
  const hex = (ACCENTS.find(a => a.id === id) ?? ACCENTS[0]).hex
  return { dark: hex, light: darken(hex, 0.62) }
}
const _accentHex = accentPair(_accentId).dark
/** The choices to offer: the wallpaper's first, when this phone and APK can read it. */
export function accentChoices(): AccentOption[] {
  return _wall ? [{ id: WALLPAPER_ACCENT_ID, label: 'Your wallpaper', hex: _wall.accentDark }, ...ACCENTS] : ACCENTS
}
/** The wallpaper's colours changed since launch, and the app is wearing them. */
export function wallpaperMoved(): boolean {
  if (_accentId !== WALLPAPER_ACCENT_ID) return false
  const now = readWallpaper()
  return !!now && now.accentDark !== _wall?.accentDark
}
const _fontOpt  = FONTS.find(f => f.id === _fontId) ?? FONTS[0]

// On a light background the raw neon accent is too pale for foreground text/active
// states, so the UI accent is darkened in light mode (swatches still show the true
// hue). On dark it's the accent as-is.
const _accent = _isLight ? accentPair(_accentId).light : _accentHex

/** The accent you chose, whatever is playing. */
export const OwnAccent = { ui: _accent, onDark: _accentHex } as const
const accentNow = () => liveAccent()?.ui ?? _accent

/** The selections actually in effect this launch (for the Settings UI). */
export function activeAccentId(): string { return _accentId }
export function activeFontId():   string { return _fontId }
export function activeThemeMode(): ThemeMode { return _mode }
/** True black in effect: backgrounds are flat #000000 (see LiquidBackground, Aurora). */
export const isBlackTheme: boolean = _isBlack

// ─── Color Palette ────────────────────────────────────────────────────────────
// Neutral tokens (surfaces, text, scrims) swap with the theme mode. Accent-derived
// tokens come from `_accent` (already darkened for light mode above). Vibe/brand
// colours (violet, compare, Spotify greens) are mode-independent.
// The light palette is a first pass — tune contrasts/glows from on-device screenshots.
function neutralsFor(mode: ThemeMode, accentId: string) {
  const wall = accentId === WALLPAPER_ACCENT_ID ? _wall : null
  return mode === 'light' ? {
  background:     wall?.bgLight ?? '#F6F5F8',                 // soft near-white, faint cool tint
  sheet:          '#FFFFFF',                 // bottom sheets lift to pure white
  glass:          'rgba(22,20,32,0.04)',
  glassBorder:    'rgba(22,20,32,0.12)',
  glassHighlight: 'rgba(255,255,255,0.75)',  // specular top edge (light)
  card:           'rgba(22,20,32,0.035)',
  cardHover:      'rgba(22,20,32,0.07)',
  border:         'rgba(22,20,32,0.12)',
  text:           '#191820',
  textSecondary:  '#4A4853',
  textMuted:      '#6E6B78',
  textDim:        '#A7A3B0',
  auroraBot:      'rgba(246,245,248,0.00)',
  overlay:        'rgba(22,20,32,0.45)',     // scrim stays dark to dim modals
  overlayLight:   'rgba(22,20,32,0.25)',
  error:          '#B3261E',
  // The accents are pastel for dark; on white they need the same hue, darker.
  pink:           '#C02660',
  lavender:       '#6A4FCF',
  warning:        '#9A5B00',
  violetGlow:     'rgba(78,3,208,0.05)',     // ambient blobs much softer on white
  pinkGlow:       'rgba(255,112,165,0.045)',
} : {
  background:     wall?.bgDark ?? '#131315',
  sheet:          '#17171b',                 // slightly lifted off the bg
  glass:          'rgba(255,255,255,0.075)',  // 2.0 Liquid: frosted glass over the aurora
  glassBorder:    'rgba(255,255,255,0.15)',
  glassHighlight: 'rgba(255,255,255,0.13)',
  card:           'rgba(255,255,255,0.07)',
  cardHover:      'rgba(255,255,255,0.08)',
  border:         'rgba(255,255,255,0.10)',
  text:           '#E5E1E4',
  textSecondary:  '#C6C4CC',                 // neutral: any accent sits on it
  textMuted:      '#94929C',
  textDim:        '#4A4852',
  auroraBot:      'rgba(19,19,21,0.00)',
  overlay:        'rgba(19,19,21,0.75)',
  overlayLight:   'rgba(19,19,21,0.4)',
  error:          '#ffb4ab',
  pink:           '#FF70A5',
  lavender:       '#CCBDFF',
  warning:        '#FFB347',
  violetGlow:     'rgba(78,3,208,0.14)',
  pinkGlow:       'rgba(255,112,165,0.09)',
  // True black: the same dark palette on #000000. Glass sits a touch brighter (there's
  // no glow behind it to lift it) and sheets are the one lifted surface.
  ...(mode === 'black' ? {
    background:   '#000000',
    sheet:        '#0E0E10',
    glass:        'rgba(255,255,255,0.085)',
    glassBorder:  'rgba(255,255,255,0.16)',
    auroraBot:    'rgba(0,0,0,0.00)',
    overlay:      'rgba(0,0,0,0.78)',
    overlayLight: 'rgba(0,0,0,0.45)',
    violetGlow:   'rgba(0,0,0,0)',
    pinkGlow:     'rgba(0,0,0,0)',
  } : {}),
} }
const NEUTRALS = neutralsFor(_mode, _accentId)

/** What a look would be like, without restarting (Settings › Appearance's live preview). */
export function previewLook(mode: ThemeMode, accentId: string, fontId: string) {
  const pair = accentPair(accentId)
  const font = FONTS.find(f => f.id === fontId) ?? FONTS[0]
  return { ...neutralsFor(mode, accentId), accent: mode === 'light' ? pair.light : pair.dark, mono: font.mono, monoMedium: font.monoMedium }
}

// Read live: a playing song's colour stands in for the accent (utils/liveAccent).
// `accentOnDark` is for always-dark surfaces (photo cards): never darkened for light mode.
const LIVE = {
  get borderActive(): string { return alpha(accentNow(), 0.4) },
  get greenPrimary(): string { return accentNow() },    // design primary — the chosen accent (darkened in light)
  get greenNeon():   string { return accentNow() },
  get greenGlow():   string { return alpha(accentNow(), 0.15) },
  get greenSubtle(): string { return alpha(accentNow(), 0.08) },
  get accentOnDark(): string { return liveAccent()?.onDark ?? _accentHex },
  get auroraTop(): string { return alpha(accentNow(), 0.06) },
}

const FIXED = {
  ...NEUTRALS,

  // ── Brand greens ──
  green:        '#1DB954',  // Spotify brand (login button) — NOT themed
  green2:       '#1ed760',  // Spotify brand variant — NOT themed

  // ── Violet / pink / lavender accents (pink, lavender, warning + glows: per mode, in NEUTRALS) ──
  violet:      '#4E03D0',

  // ── Compare palette ──
  compareA:    '#4FC3F7',
  compareB:    '#F06292',

  // ── Semantic ──
  errorSubtle: 'rgba(255,80,80,0.08)',
} as const

// Assigned onto LIVE, not spread together: a spread would read the getters once and freeze them.
export const Colors: Readonly<typeof LIVE & typeof FIXED> = Object.assign(LIVE, FIXED)

// Text colours for surfaces that are ALWAYS dark regardless of theme mode —
// playlist-card cover gradients and the detail-sheet hero. Using the themed text
// there would flip to dark in light mode and vanish on the dark artwork. These are
// fixed to the dark-theme values, so dark mode is unchanged.
export const OnDark = { text: '#E5E1E4', textMuted: '#94929C', textDim: '#4A4852' } as const

// Floating chrome — the tab bar, now-playing bar and queue pill share one surface
// so they always match: a dark glass pill on dark, a frosted white pill on light.
export const Floating = _isLight ? {
  bg:            'rgba(255,255,255,0.93)',
  text:          NEUTRALS.text,
  textMuted:     NEUTRALS.textSecondary,
  inactive:      NEUTRALS.textSecondary,
  track:         'rgba(22,20,32,0.10)',
  shadowOpacity: 0.16,
} : {
  bg:            _isBlack ? 'rgba(10,10,12,0.9)' : 'rgba(18,18,22,0.82)',
  text:          OnDark.text,
  textMuted:     'rgba(255,255,255,0.75)',   // the bars are coloured (2.0.63): grey text would sink in
  inactive:      'rgba(255,255,255,0.75)',
  track:         'rgba(255,255,255,0.12)',
  shadowOpacity: 0.45,
}

// ─── Typography ───────────────────────────────────────────────────────────────
export const FontSize = {
  xs:    12,   // the smallest text in the app
  sm:    12,
  base:  13,
  md:    15,
  lg:    18,
  xl:    22,
  '2xl': 28,
  '3xl': 36,
  '4xl': 48,
} as const

// The chosen font pairing (defaults to Syne · DM Mono — identical to before).
// `display` is the alias used across the app as the headline font.
// Body/mono face follows the picker; syne/syneBold/display are the fixed brand face.
export const FontFamily: FontFamilySet = {
  mono:       _fontOpt.mono,
  monoMedium: _fontOpt.monoMedium,
  ...BRAND,
}

/**
 * Cap for OS text scaling inside fixed-height chrome (tab bar, now-playing bar,
 * queue pill, tips strip) — big enough to help, small enough not to clip. Body
 * copy elsewhere keeps scaling freely.
 */
export const CHROME_FONT_MAX = 1.3

// ─── Type scale — the design system's text styles ───────────────────────────────
// Use these instead of ad-hoc fontFamily/fontSize pairs. Syne (brand, fixed) for
// display/title/heading/stat; the chosen mono face for everything you read.
export const Type = {
  display:  { fontFamily: FontFamily.syneBold,   fontSize: FontSize['3xl'], letterSpacing: -1.5, color: Colors.text },
  title:    { fontFamily: FontFamily.syneBold,   fontSize: FontSize['2xl'], letterSpacing: -1,   color: Colors.text },
  heading:  { fontFamily: FontFamily.syneBold,   fontSize: FontSize.lg,     letterSpacing: -0.5, color: Colors.text },
  stat:     { fontFamily: FontFamily.syneBold,   fontSize: FontSize.xl,     letterSpacing: -0.5, color: Colors.text },
  body:     { fontFamily: FontFamily.mono,       fontSize: FontSize.base,   lineHeight: FontSize.base * 1.5, color: Colors.text },
  label:    { fontFamily: FontFamily.monoMedium, fontSize: FontSize.base,   color: Colors.text },
  caption:  { fontFamily: FontFamily.mono,       fontSize: FontSize.xs,     lineHeight: FontSize.xs * 1.45, color: Colors.textMuted },
  overline: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.xs,     letterSpacing: 1.5, textTransform: 'uppercase' as const, color: Colors.textMuted },
} as const

export const LineHeight = {
  tight:   1.1,
  normal:  1.5,
  relaxed: 1.7,
} as const

// ─── Spacing ──────────────────────────────────────────────────────────────────
export const Spacing = {
  xs:    4,
  sm:    8,
  md:    12,
  lg:    16,
  xl:    20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 40,
  '5xl': 56,
} as const

// ─── Border Radius ────────────────────────────────────────────────────────────
export const Radius = {
  sm:    8,
  md:    14,
  lg:    20,
  xl:    28,
  '2xl': 36,
  full:  9999,
} as const

// ─── Glows ────────────────────────────────────────────────────────────────────
export const GreenGlow = {
  get shadowColor(): string { return accentNow() },   // tracks the chosen accent
  shadowOffset:  { width: 0, height: 0 },
  shadowOpacity: 0.55,
  shadowRadius:  24,
  elevation:     12,
} as const

export const VioletGlow = {
  shadowColor:   '#4E03D0',
  shadowOffset:  { width: 0, height: 0 },
  shadowOpacity: 0.35,
  shadowRadius:  40,
  elevation:     8,
} as const
