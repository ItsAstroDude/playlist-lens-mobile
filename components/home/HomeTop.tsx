import React, { useCallback, useEffect, useRef, useState } from 'react'
import { View, Text, StyleSheet, Pressable, InteractionManager } from 'react-native'
import { router, useFocusEffect } from 'expo-router'
import { Colors, FontFamily, FontSize, Radius, Spacing, CHROME_FONT_MAX } from '@/constants/theme'
import { haptic } from '@/constants/animation'
import { HeroCard } from '@/components/stats/HeroCard'
import { RotatingStrip } from '@/components/ui/RotatingStrip'
import { Tile, type Tint } from '@/components/ui/ListRow'
import { ArtThumb } from '@/components/ui/ArtThumb'
import type { IconName } from '@/components/ui/Icon'
import { aggregate, readCachedAnalyses } from '@/hooks/useTasteProfile'
import { loadCachedWrapped } from '@/hooks/useWrapped'
import { useTastePreview } from '@/utils/tastePreview'
import { allTimeAsync } from '@/utils/stats'
import { erasAsync } from '@/utils/eras'
import { readMoment } from '@/utils/homeMoment'
import { FestiveLights } from '@/components/home/FestiveLights'

/**
 * The top of Home (2.0.61): the one thing worth opening right now, a line about you, and
 * the four places that used to be hard to find. Your playlists follow.
 */
export const HomeTop = React.memo(function HomeTop() {
  const [m, setM] = useState(readMoment)
  // New numbers whenever Home comes back to the front (a sync, a story just played).
  const first = useRef(true)
  useFocusEffect(useCallback(() => {
    if (first.current) { first.current = false; return }
    setM(readMoment())
  }, []))
  // The year's total and the era come from saved answers; refresh them once settled.
  useEffect(() => {
    let alive = true
    const task = InteractionManager.runAfterInteractions(() => {
      allTimeAsync(loadCachedWrapped()).then(() => erasAsync()).then(() => { if (alive) setM(readMoment()) }, () => {})
    })
    return () => { alive = false; task.cancel() }
  }, [])

  return (
    <View style={styles.wrap}>
      <FestiveLights />
      <View style={styles.card}>
      <HeroCard kicker={m.kicker} value={m.value} words={m.words} line={m.line} artist={m.photo} top={m.top}
        button={m.button} icon={m.icon} onPress={m.href ? () => { haptic.medium(); router.push(m.href as never) } : undefined}
        height={248} style={styles.hero} />
      <RotatingStrip hide={m.covers} />
      </View>
      <Shortcuts />
    </View>
  )
})

function Shortcuts() {
  // Taste wears your top artist's face once there's one to show.
  const build = useCallback(() => {
    const a = readCachedAnalyses()
    return a.length ? aggregate(a) : null
  }, [])
  const face = useTastePreview(build)?.topArtists[0]
  return (
    <View style={styles.row}>
      <Shortcut icon="stats-chart-outline" tint="violet" label="Rewind" path="/wrapped" />
      <Shortcut icon="list-outline" tint="accent" label={'Smart\nplaylists'} path="/smart" />
      <Shortcut icon="sparkles-outline" tint="pink" label="Your taste" path="/taste" face={face} />
      <Shortcut icon="git-compare-outline" tint="sky" label="Compare" path="/compare" />
    </View>
  )
}

function Shortcut({ icon, tint, label, path, face }: { icon: IconName; tint: Tint; label: string; path: '/wrapped' | '/smart' | '/taste' | '/compare'; face?: string }) {
  return (
    <Pressable onPress={() => { haptic.light(); router.push(path) }} accessibilityRole="button" accessibilityLabel={label.replace('\n', ' ')}
      style={({ pressed }) => [styles.shortcut, pressed && { opacity: 0.8 }]}>
      {face ? <ArtThumb kind="artist" name={face} size={34} /> : <Tile icon={icon} tint={tint} size={34} />}
      <Text style={styles.label} numberOfLines={2} maxFontSizeMultiplier={CHROME_FONT_MAX}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  wrap:     { marginBottom: Spacing.lg },
  // One card: the big part, and the line about you as its bottom row.
  card:     { marginHorizontal: Spacing.lg, marginBottom: Spacing.md, borderRadius: Radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: Colors.glassBorder, backgroundColor: Colors.glass },
  hero:     { marginBottom: 0, borderWidth: 0, borderRadius: 0 },
  row:      { flexDirection: 'row', gap: Spacing.sm, marginHorizontal: Spacing.lg },
  shortcut: {
    flex: 1, minWidth: 0, alignItems: 'center', gap: 6, paddingVertical: Spacing.md, paddingHorizontal: 4,
    borderRadius: Radius.lg, backgroundColor: Colors.glass, borderWidth: 1, borderColor: Colors.glassBorder,
  },
  label:    { fontFamily: FontFamily.monoMedium, fontSize: FontSize.xs, lineHeight: 14, color: Colors.text, textAlign: 'center' },
})
