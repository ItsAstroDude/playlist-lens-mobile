import React from 'react'
import { View, Text, StyleSheet, Pressable, ActivityIndicator } from 'react-native'
import { router } from 'expo-router'
import { LinearGradient } from 'expo-linear-gradient'
import { Colors, FontFamily, FontSize, Radius, Spacing, Type, activeThemeMode } from '@/constants/theme'
import { haptic } from '@/constants/animation'
import { Screen, ScreenHeader, EmptyState, ArtTile, Icon } from '@/components/ui'
import { AddToQueueButton } from '@/components/queue/AddToQueueButton'
import { erasAsync, eraRange, type Era } from '@/utils/eras'
import { useCachedStat } from '@/utils/sqlJob'
import { fmtHours } from '@/utils/wrapped'
import { artistHref } from '@/utils/itemStats'
import { useAccent, liveStyles } from '@/utils/liveAccent'

/** Eras (2.0.60): the phases in your listening, newest first, down one line. */
export default function ErasScreen() {
  useAccent()
  const { value: eras, loading } = useCachedStat('eras', () => erasAsync(), [])
  let year = 0
  return (
    <Screen>
      <ScreenHeader title="eras" subtitle="The artists you went through a phase with" />
      {!eras && loading ? (
        <View style={styles.wait}><ActivityIndicator color={Colors.greenPrimary} /><Text style={Type.caption}>Looking for your phases…</Text></View>
      ) : !eras?.length ? (
        <EmptyState icon="hourglass-outline" title="No eras yet"
          body="An era is three weeks or more of one artist taking over. Keep listening, or import your Spotify history in Rewind to find the old ones."
          actionLabel="Go to Rewind" onAction={() => router.push('/wrapped')} />
      ) : (
        <View>
          <View style={styles.line} />
          {eras.map(e => {
            const y = new Date((e.end - 1) * 1000).getFullYear()
            const head = y !== year
            year = y
            return (
              <React.Fragment key={`${e.artist}-${e.start}`}>
                {head && <Text style={styles.year} accessibilityRole="header">{y}</Text>}
                <EraCard e={e} />
              </React.Fragment>
            )
          })}
        </View>
      )}
    </Screen>
  )
}

function EraCard({ e }: { e: Era }) {
  useAccent()
  return (
    <View style={styles.item}>
      <View style={[styles.dot, e.now && styles.dotNow]} />
      <Pressable style={({ pressed }) => [styles.card, { height: Math.min(196, 124 + e.weeks * 4) }, pressed && { opacity: 0.85 }]}
        onPress={() => { haptic.light(); router.push(artistHref(e.artist)) }}
        accessibilityRole="button" accessibilityLabel={`Your ${e.artist} era, ${eraRange(e)}, ${fmtHours(e.ms)}`}>
        <ArtTile kind="artist" name={e.artist} size={180} letter={false} style={StyleSheet.absoluteFill} />
        <LinearGradient colors={['rgba(8,6,14,0.25)', 'rgba(8,6,14,0.9)']} style={StyleSheet.absoluteFill} />
        <View style={styles.top}>
          <Text style={styles.range}>{eraRange(e)}</Text>
          {e.now && <Text style={styles.now}>now</Text>}
        </View>
        <View>
          <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>Your {e.artist} era</Text>
          <Text style={styles.meta} numberOfLines={1}>{fmtHours(e.ms)} · {Math.round(e.share * 100)}% of what you played</Text>
          {e.track && (
            <View style={styles.song}>
              <Icon name="musical-note" size={12} color={Colors.accentOnDark} />
              <Text style={styles.songName} numberOfLines={1}>{e.track.name}</Text>
              {e.track.uri?.startsWith('spotify:track:') && <View style={styles.add}><AddToQueueButton item={{ uri: e.track.uri, name: e.track.name, artist: e.artist }} /></View>}
            </View>
          )}
        </View>
      </Pressable>
    </View>
  )
}

const styles = liveStyles(() => StyleSheet.create({
  wait:   { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing['3xl'] },
  line:   { position: 'absolute', left: 5, top: 14, bottom: 60, width: 2, backgroundColor: Colors.glassBorder },
  year:   { fontFamily: FontFamily.syneBold, fontSize: FontSize.lg, color: Colors.text, marginLeft: 28, marginBottom: Spacing.sm, marginTop: Spacing.xs },
  item:   { flexDirection: 'row', gap: Spacing.lg, marginBottom: Spacing.md },
  dot:    { width: 12, height: 12, borderRadius: 6, marginTop: 18, backgroundColor: Colors.textMuted },
  dotNow: { backgroundColor: Colors.greenPrimary },
  card:   { flex: 1, borderRadius: Radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: Colors.glassBorder, backgroundColor: '#131315', padding: Spacing.md, justifyContent: 'space-between' },
  top:    { flexDirection: 'row', justifyContent: 'space-between' },
  range:  { fontFamily: FontFamily.monoMedium, fontSize: FontSize.sm, color: '#fff' },
  now:    { fontFamily: FontFamily.monoMedium, fontSize: FontSize.xs, color: '#0d0b14', backgroundColor: Colors.accentOnDark, borderRadius: Radius.full, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  name:   { fontFamily: FontFamily.syneBold, fontSize: 20, color: '#fff', letterSpacing: -0.7 },
  meta:   { fontFamily: FontFamily.mono, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.82)' },
  song:   { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  // The button takes the theme's colours; in the light theme it needs a light ground here.
  add:    { borderRadius: Radius.full, backgroundColor: activeThemeMode() === 'light' ? 'rgba(255,255,255,0.9)' : 'transparent' },
  songName: { flex: 1, minWidth: 0, fontFamily: FontFamily.monoMedium, fontSize: FontSize.sm, color: '#fff' },
}))
