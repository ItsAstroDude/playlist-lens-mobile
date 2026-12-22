import { useIsCover } from '@/hooks/useScreen'
import { useFlexSplit } from '@/hooks/useFlex'
import React, { useEffect, useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { BlurView } from 'expo-blur'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Animated, {
  Easing, cancelAnimation, useAnimatedStyle, useSharedValue,
  withRepeat, withSequence, withSpring, withTiming,
} from 'react-native-reanimated'
import { ACCENTS, Colors, FontFamily, Floating, activeAccentId, activeThemeMode, alpha, CHROME_FONT_MAX, FontSize } from '@/constants/theme'
import { Spring, haptic } from '@/constants/animation'
import { tabBarHidden } from '@/utils/tabBar'
import { ProgressFill } from './ProgressFill'
import {
  getNowPlayingPos, onNowPlayingPos, reduceMotionEnabled, type NavbarStyle,
} from '@/utils/settings'
import { useNowPlaying } from '@/hooks/useNowPlaying'
import { useAuth } from '@/hooks/useAuth'
import { onOpenNowPlaying } from '@/utils/overlayEvents'
import { NowPlayingSheet } from './NowPlayingSheet'
import { forgetDropped, isDropped } from '@/utils/upNext'
import { skipNext } from '@/utils/playback'

// ─── Live now-playing bar (v1.3 "Pulse") ─────────────────────────────────────
// Slim glass pill docked just above the floating tab bar, on every tab. Shows
// the track playing on the user's Spotify account right now; tap → personal
// stats sheet. When the token predates the v1.3 scopes it becomes the inline
// "Reconnect Spotify" prompt instead (dismissible for the session).
//
// Unlike the (deliberately always-dark) tab bar, this pill FOLLOWS the theme —
// white in light mode to match the sheets (Astro 2026-06-12). Dark mode keeps
// OnDark text + the RAW accent hue; light mode uses themed text + the darkened
// accent so everything reads on white.

const BAR_H = 48

const IS_LIGHT   = activeThemeMode() === 'light'
const RAW_ACCENT = (ACCENTS.find(a => a.id === activeAccentId()) ?? ACCENTS[0]).hex
// Surface-aware tokens for the pill.
const ACCENT    = IS_LIGHT ? Colors.greenPrimary : RAW_ACCENT
const TXT       = Floating.text
const TXT_MUTED = Floating.textMuted
const PILL_BG   = Floating.bg
const BLUR_TINT = Floating.blur
const TRACK_BG  = Floating.track

// ── Animated 3-bar equalizer — the "this is live" signal ──
function Equalizer({ playing }: { playing: boolean }) {
  const h1 = useSharedValue(5)
  const h2 = useSharedValue(11)
  const h3 = useSharedValue(7)

  useEffect(() => {
    const bars: Array<[typeof h1, number, number, number]> = [
      [h1, 13, 5, 460], [h2, 15, 7, 380], [h3, 11, 4, 540],
    ]
    if (playing && !reduceMotionEnabled()) {
      bars.forEach(([v, hi, lo, dur]) => {
        v.value = withRepeat(
          withSequence(
            withTiming(hi, { duration: dur, easing: Easing.inOut(Easing.quad) }),
            withTiming(lo, { duration: dur, easing: Easing.inOut(Easing.quad) }),
          ),
          -1, true,
        )
      })
    } else {
      bars.forEach(([v]) => { cancelAnimation(v); v.value = withTiming(4, { duration: 200 }) })
    }
    return () => { cancelAnimation(h1); cancelAnimation(h2); cancelAnimation(h3) }
  }, [playing])

  const s1 = useAnimatedStyle(() => ({ height: h1.value }))
  const s2 = useAnimatedStyle(() => ({ height: h2.value }))
  const s3 = useAnimatedStyle(() => ({ height: h3.value }))

  return (
    <View style={eq.row}>
      <Animated.View style={[eq.bar, s1]} />
      <Animated.View style={[eq.bar, s2]} />
      <Animated.View style={[eq.bar, s3]} />
    </View>
  )
}

export function NowPlayingBar({ navStyle }: { navStyle: NavbarStyle }) {
  const insets = useSafeAreaInsets()
  const { np, needsReconnect } = useNowPlaying()
  const { login, isLoading } = useAuth()
  const [dismissed, setDismissed] = useState(false)   // reconnect pill only, per session
  const [sheetOpen, setSheetOpen] = useState(false)

  // User-selectable placement (Settings → Appearance) — applies live. When the
  // user puts now-playing in the Lenses header (drop card), this bottom pill stands down.
  const [pos, setPos] = useState(getNowPlayingPos)
  useEffect(() => onNowPlayingPos(setPos), [])

  // The stats sheet lives HERE (always mounted at the layout level) no matter
  // the placement — the cover-screen ring opens it via this event.
  useEffect(() => onOpenNowPlaying(() => setSheetOpen(true)), [])

  // A song dropped from up next (half-folded deck) is skipped the moment it starts:
  // Spotify's API can't take songs out of the queue, so this is how "drop" works.
  const songId = np?.item?.id ?? null
  useEffect(() => {
    if (!songId || !isDropped(songId) || !np?.is_playing) return
    forgetDropped(songId)
    skipNext().catch(() => {})
  }, [songId, np?.is_playing])

  const isTrack = !!np?.item && np.type === 'track'
  const showReconnect = needsReconnect && !dismissed
  // On the Flip cover screen the camera ring shows progress and a tap on the cameras
  // opens the sheet, so the pill stays out of the way (its sheet still lives here).
  const cover = useIsCover()
  // Folded with the Flex panel: the panel is the remote, so the pill stands down too.
  const flex = useFlexSplit()
  const visible = !cover && !flex && pos === 'bottom' && (showReconnect || isTrack)

  // Sits just above whichever navbar variant is active.
  const bottom = useMemo(() => {
    if (navStyle === 'gestures') return Math.max(insets.bottom, 10) + 34
    const navH = navStyle === 'minimal' ? 50 : 60
    return Math.max(insets.bottom, 8) + 10 + navH + 8
  }, [navStyle, insets.bottom])

  // ── Entrance/exit + follow the tab bar's auto-hide ──
  const vis = useSharedValue(0)
  useEffect(() => {
    vis.value = visible
      ? withSpring(1, Spring.default)
      : withTiming(0, { duration: 180 })
  }, [visible])

  const wrapStyle = useAnimatedStyle(() => ({
    opacity: vis.value * (1 - tabBarHidden.value * 0.25),
    transform: [
      { translateY: (1 - vis.value) * 14 + tabBarHidden.value * (BAR_H + bottom + 40) },
    ],
  }))

  // ── Progress line: snap to the polled position, then glide linearly toward
  // the track's end — so it tracks real time between polls. Each poll re-syncs.
  const progress = useSharedValue(0)
  useEffect(() => {
    const dur = np?.item?.duration_ms ?? 0
    if (!isTrack || !dur) { progress.value = 0; return }
    const at = Math.min((np?.progress_ms ?? 0) / dur, 1)
    // Hidden (strip placement, or no track): park at the polled spot, no glide.
    if (np?.is_playing && visible) {
      progress.value = withSequence(
        withTiming(at, { duration: 250 }),
        withTiming(1, { duration: Math.max(dur - (np?.progress_ms ?? 0), 0), easing: Easing.linear }),
      )
    } else {
      progress.value = withTiming(at, { duration: 250 })
    }
  }, [np, isTrack, visible])

  const onReconnect = async () => {
    if (isLoading) return
    haptic.medium()
    await login()   // success → finalizeAuth sets scopeStatus 'ok' → poll resumes
  }

  const onOpen = () => { haptic.light(); setSheetOpen(true) }

  const art = np?.item?.album?.images?.[0]?.url ?? null

  return (
    <>
      <Animated.View
        pointerEvents={visible ? 'box-none' : 'none'}
        style={[styles.wrap, { bottom }, wrapStyle]}
      >
        <View style={styles.pill}>
          <BlurView intensity={30} tint={BLUR_TINT} style={StyleSheet.absoluteFill} />

          {showReconnect ? (
            <Pressable style={styles.inner} onPress={onReconnect} disabled={isLoading}>
              <View style={styles.reconnectIcon}>
                <Ionicons name="sync" size={15} color={ACCENT} />
              </View>
              <View style={styles.textCol}>
                <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={CHROME_FONT_MAX}>
                  {isLoading ? 'Opening Spotify…' : 'Reconnect Spotify'}
                </Text>
                <Text style={styles.subtitle} numberOfLines={1} maxFontSizeMultiplier={CHROME_FONT_MAX}>
                  New features need a quick re-auth
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={14} color={TXT_MUTED} />
              <TouchableOpacity
                onPress={() => { haptic.light(); setDismissed(true) }}
                hitSlop={10}
                style={styles.dismiss}
                accessibilityRole="button"
                accessibilityLabel="Dismiss reconnect prompt"
              >
                <Ionicons name="close" size={14} color={TXT_MUTED} />
              </TouchableOpacity>
            </Pressable>
          ) : (
            <Pressable
              style={styles.inner}
              onPress={onOpen}
              accessibilityRole="button"
              accessibilityLabel={`Now playing: ${np?.item?.name ?? 'track'}${np?.item?.artists?.length ? ` by ${np.item.artists.join(', ')}` : ''}`}
              accessibilityHint="Opens playback controls"
            >
              {art ? (
                <Image source={{ uri: art }} style={styles.art} contentFit="cover" transition={150} />
              ) : (
                <View style={[styles.art, styles.artFallback]}>
                  <Ionicons name="musical-note" size={14} color={ACCENT} />
                </View>
              )}
              <View style={styles.textCol}>
                <Text style={styles.title} numberOfLines={1} maxFontSizeMultiplier={CHROME_FONT_MAX}>{np?.item?.name}</Text>
                <Text style={styles.subtitle} numberOfLines={1} maxFontSizeMultiplier={CHROME_FONT_MAX}>
                  {np?.item?.artists?.join(', ')}
                </Text>
              </View>
              {/* stays mounted while hidden (opacity 0), so only bounce while it can be seen */}
              <Equalizer playing={!!np?.is_playing && visible} />
            </Pressable>
          )}

          {/* progress underline — only meaningful in playing mode */}
          {!showReconnect && (
            <View style={styles.progressTrack}>
              <ProgressFill progress={progress} style={styles.progressFill} />
            </View>
          )}
        </View>
      </Animated.View>

      <NowPlayingSheet np={sheetOpen ? np : null} onClose={() => setSheetOpen(false)} />
    </>
  )
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute', left: 18, right: 18, height: BAR_H, zIndex: 10,
  },
  pill: {
    flex: 1,
    borderRadius: BAR_H / 2,
    borderWidth: 1,
    borderColor: Colors.glassBorder,
    backgroundColor: PILL_BG, // follows the theme — white pill in light mode
    overflow: 'hidden',
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
  },
  inner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    gap: 10,
  },
  art: {
    width: 32, height: 32, borderRadius: 16,
  },
  artFallback: {
    backgroundColor: alpha(ACCENT, 0.12),
    alignItems: 'center', justifyContent: 'center',
  },
  reconnectIcon: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: alpha(ACCENT, 0.12),
    alignItems: 'center', justifyContent: 'center',
  },
  textCol: { flex: 1, gap: 1 },
  title: {
    fontFamily: FontFamily.monoMedium, fontSize: 12, color: TXT,
  },
  subtitle: {
    fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: TXT_MUTED,
  },
  dismiss: {
    width: 26, height: 26, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
  },
  // On the pill's bottom edge, clear of the artist name; inset past the rounded caps.
  progressTrack: {
    position: 'absolute', left: BAR_H / 2, right: BAR_H / 2, bottom: 0,
    height: 2, borderRadius: 1,
    backgroundColor: TRACK_BG,
    overflow: 'hidden',
  },
  progressFill: {
    height: 2, borderRadius: 1, backgroundColor: ACCENT,
  },
})

const eq = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 2.5,
    height: 16, marginRight: 6,
  },
  bar: { width: 3, borderRadius: 1.5, backgroundColor: ACCENT },
})
