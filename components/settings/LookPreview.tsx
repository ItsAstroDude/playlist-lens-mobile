import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { FontFamily, FontSize, Radius, Spacing, alpha, previewLook, type ThemeMode } from '@/constants/theme'
import { Icon, type IconName } from '@/components/ui/Icon'
import type { NavbarStyle, NowPlayingPos } from '@/utils/settings'

const TABS: IconName[] = ['aperture', 'list', 'game-controller-outline', 'layers-outline']

/**
 * A small Lenses screen wearing the chosen look, before any restart: background, card,
 * text, accent, font, tab bar and where Now playing sits. Drawn with its own colours
 * (previewLook), never the running theme's.
 */
export function LookPreview({ mode, accentId, fontId, navbar, nowPlaying }: {
  mode: ThemeMode; accentId: string; fontId: string; navbar: NavbarStyle; nowPlaying: NowPlayingPos
}) {
  const c = previewLook(mode, accentId, fontId)
  const pill = mode === 'light' ? 'rgba(255,255,255,0.93)' : mode === 'black' ? '#0a0a0c' : '#1b1b20'
  const glow = mode === 'black' ? null : mode === 'light' ? 0.16 : 0.3
  return (
    <View style={[styles.frame, { backgroundColor: c.background, borderColor: c.glassBorder }]}
      accessible accessibilityLabel="Preview of your look" accessibilityRole="image">
      {glow !== null && (
        <LinearGradient colors={[alpha(c.accent, glow), alpha('#6a2bd9', glow * 0.8), alpha('#6a2bd9', 0)]} start={{ x: 0, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      )}
      <View style={styles.row}>
        <Text style={[styles.title, { color: c.text }]} allowFontScaling={false}>Your lenses</Text>
        <View style={styles.buttons}>
          {nowPlaying === 'top' && <LinearGradient colors={[c.accent, '#6a2bd9']} style={styles.button} />}
          <View style={[styles.button, { backgroundColor: c.glass, borderWidth: 1, borderColor: c.glassBorder }]}><Icon name="settings-outline" size={12} color={c.textMuted} /></View>
        </View>
      </View>
      <View style={[styles.card, { backgroundColor: c.glass, borderColor: c.glassBorder }]}>
        <LinearGradient colors={[c.accent, '#4E03D0']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.art} />
        <View style={styles.text}>
          <Text style={[styles.name, { color: c.text, fontFamily: c.monoMedium }]} numberOfLines={1} allowFontScaling={false}>Late night drive</Text>
          <Text style={[styles.meta, { color: c.textMuted, fontFamily: c.mono }]} numberOfLines={1} allowFontScaling={false}>84 tracks · 4h 59m</Text>
        </View>
        <View style={[styles.play, { backgroundColor: c.accent }]}><Icon name="play" size={12} color={c.background} /></View>
      </View>
      <View style={styles.chrome}>
        {nowPlaying === 'bottom' && (
          <View style={[styles.now, { backgroundColor: pill, borderColor: c.glassBorder }]}>
            <View style={[styles.nowArt, { backgroundColor: c.accent }]} />
            <Text style={[styles.meta, { color: c.text, fontFamily: c.monoMedium }]} allowFontScaling={false}>Now playing</Text>
          </View>
        )}
        {navbar !== 'gestures' && (
          <View style={[styles.nav, navbar === 'minimal' && styles.navMinimal, { backgroundColor: pill, borderColor: c.glassBorder }]}>
            {TABS.map((t, i) => (
              <View key={t} style={[styles.tab, i === 0 && { backgroundColor: c.accent }]}><Icon name={t} size={12} color={i === 0 ? c.background : c.textMuted} /></View>
            ))}
          </View>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  frame:   { height: 196, borderRadius: Radius.lg, borderWidth: 1, overflow: 'hidden', padding: Spacing.md, gap: Spacing.sm },
  row:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title:   { fontFamily: FontFamily.syneBold, fontSize: FontSize.lg, letterSpacing: -0.6 },
  buttons: { flexDirection: 'row', gap: 6 },
  button:  { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  card:    { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.sm },
  art:     { width: 44, height: 44, borderRadius: Radius.sm },
  text:    { flex: 1, minWidth: 0, gap: 2 },
  name:    { fontSize: FontSize.base },
  meta:    { fontSize: FontSize.xs },
  play:    { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  chrome:  { position: 'absolute', left: Spacing.md, right: Spacing.md, bottom: Spacing.sm + 2, gap: 6, alignItems: 'center' },
  now:     { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, height: 26, borderRadius: 13, borderWidth: 1, paddingHorizontal: 5 },
  nowArt:  { width: 16, height: 16, borderRadius: 8 },
  nav:     { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', height: 30, borderRadius: 15, borderWidth: 1 },
  navMinimal: { alignSelf: 'center', width: 170 },
  tab:     { width: 32, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
})
