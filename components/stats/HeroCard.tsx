import React from 'react'
import { View, Text, StyleSheet, Pressable, type StyleProp, type ViewStyle } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { router } from 'expo-router'
import { useIsCover } from '@/hooks/useScreen'
import { Colors, FontFamily, FontSize, Radius, Spacing, Type } from '@/constants/theme'
import { haptic } from '@/constants/animation'
import { ArtTile } from '@/components/ui/ArtTile'
import { Icon, type IconName } from '@/components/ui/Icon'
import { RollingNumber } from '@/components/motion'
import { useLiveWindow } from '@/utils/liveWindow'
import { artistHref } from '@/utils/itemStats'
import { useAccent, liveStyles } from '@/utils/liveAccent'

/**
 * The one big card (Rewind 2.0.58, Home 2.0.61): a number (or a name) over an artist's
 * photo, with one thing to open. Words over a photo: fixed colours, dark in every theme.
 */
export function HeroCard({ kicker, value, words, line, artist, top = true, button, icon = 'play', onPress, height, style }: {
  kicker: string; value: string; line: string
  /** `value` is words, not a number: smaller, up to two lines. */
  words?: boolean
  /** Whose photo is behind it. */
  artist?: string
  /** Name them as #1 in the corner (a tap opens their page). */
  top?: boolean
  button?: string; icon?: IconName; onPress?: () => void
  height?: number; style?: StyleProp<ViewStyle>
}) {
  useAccent()
  const cover = useIsCover()
  const h = height ?? 280
  // "12h 42m" is twice as long as "207h": size it to the card (the font runs ~1 em a character).
  const { width } = useLiveWindow()
  const size = Math.min(60, Math.floor((width - Spacing.lg * 4) / (value.length * 1.0)))
  return (
    <View style={[styles.hero, { height: cover ? 210 : h }, !artist && styles.heroPlain, style]}>
      {artist ? (
        <>
          <ArtTile kind="artist" name={artist} size={280} letter={false} style={StyleSheet.absoluteFill} />
          <LinearGradient colors={['rgba(8,6,14,0.45)', 'rgba(8,6,14,0.1)', 'rgba(8,6,14,0.9)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
        </>
      ) : null}
      <View style={styles.heroTop}>
        <Text style={styles.heroKicker}>{kicker}</Text>
        {artist && top ? (
          <Pressable onPress={() => { haptic.light(); router.push(artistHref(artist)) }} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Your top artist: ${artist}`}>
            <Text style={styles.heroArtist} numberOfLines={1}>#1 {artist}</Text>
          </Pressable>
        ) : null}
      </View>
      <View>
        {words
          ? <Text style={styles.heroWords} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>{value}</Text>
          : <RollingNumber value={value} style={[styles.heroValue, { fontSize: size, lineHeight: Math.round(size * 1.1) }]} />}
        <Text style={styles.heroLine}>{line}</Text>
        {button && onPress && (
          <Pressable onPress={onPress} style={({ pressed }) => [styles.storyBtn, pressed && { opacity: 0.8 }]} accessibilityRole="button">
            <Icon name={icon} size={15} color="#0d0b14" />
            <Text style={styles.storyText}>{button}</Text>
          </Pressable>
        )}
      </View>
    </View>
  )
}

const styles = liveStyles(() => StyleSheet.create({
  hero: {
    borderRadius: Radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: Colors.glassBorder, backgroundColor: '#131315',
    padding: Spacing.lg, justifyContent: 'space-between', marginBottom: Spacing.lg,
  },
  heroPlain:  { height: undefined, minHeight: 150, gap: Spacing.lg, backgroundColor: '#17171b' },
  heroTop:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.md },
  heroKicker: { ...Type.overline, color: '#fff' },
  heroArtist: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.base, color: '#fff', maxWidth: 170, textAlign: 'right' },
  heroValue:  { fontFamily: FontFamily.syneBold, fontSize: 60, lineHeight: 66, color: Colors.accentOnDark, letterSpacing: -2.5 },
  heroWords:  { fontFamily: FontFamily.syneBold, fontSize: 34, lineHeight: 40, color: Colors.accentOnDark, letterSpacing: -1.4 },
  heroLine:   { fontFamily: FontFamily.mono, fontSize: FontSize.base, color: 'rgba(255,255,255,0.85)' },
  storyBtn: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: Spacing.sm, marginTop: Spacing.md,
    backgroundColor: '#fff', borderRadius: Radius.full, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm + 2,
  },
  storyText:  { fontFamily: FontFamily.monoMedium, fontSize: FontSize.base, color: '#0d0b14' },
}))
