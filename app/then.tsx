import React, { useEffect, useMemo, useState } from 'react'
import { View, Text, StyleSheet, ActivityIndicator, Pressable } from 'react-native'
import { router } from 'expo-router'
import { Colors, FontFamily, FontSize, Radius, Spacing, Type } from '@/constants/theme'
import { haptic } from '@/constants/animation'
import { Screen, ScreenHeader, EmptyState, ArtTile, ArtThumb, Card, Chip, TrackRow } from '@/components/ui'
import { RollingNumber } from '@/components/motion'
import { AddToQueueButton } from '@/components/queue/AddToQueueButton'
import { baseBack, thenNowAsync, thenYearsAsync, type Moved, type Side, type ThenKind } from '@/utils/thenNow'
import { useCachedStat } from '@/utils/sqlJob'
import { fmtListen } from '@/utils/story'
import { ensureReadable } from '@/utils/color'
import { artistHref } from '@/utils/itemStats'
import { useAccent, liveStyles } from '@/utils/liveAccent'

const KINDS: { id: ThenKind; label: string }[] = [{ id: 'month', label: 'Month' }, { id: 'year', label: 'Year' }]
// Readable on every theme's background (the light one needs them darker).
const C_THEN = ensureReadable(Colors.compareA, 4.5), C_NOW = ensureReadable(Colors.compareB, 4.5)

/** Then vs now (2.0.60): this month (or year) next to the same one in an earlier year. */
export default function ThenScreen() {
  useAccent()
  const now = useMemo(() => new Date(), [])
  const [kind, setKind] = useState<ThenKind>('month')
  const years = useCachedStat(`thenYears.${kind}`, () => thenYearsAsync(kind, now), [kind, now], { peek: false })
  const [back, setBack] = useState<number | null>(null)
  useEffect(() => { setBack(null) }, [kind])
  const y = back ?? years.value?.[0] ?? null
  const res = useCachedStat(`then.${kind}.${y}`, () => thenNowAsync(kind, y!, now), [kind, y, now], { enabled: y !== null, peek: false })
  const d = res.value
  // The period "now" stands for (last month in a month's first week).
  const thisYear = useMemo(() => {
    const b = baseBack(kind, now)
    return kind === 'month' ? new Date(now.getFullYear(), now.getMonth() - b, 1).getFullYear() : now.getFullYear() - b
  }, [kind, now])
  const name = (s: Side) => new Date(s.start * 1000 + 43_200_000).toLocaleDateString(undefined, kind === 'month' ? { month: 'short', year: 'numeric' } : { year: 'numeric' })

  return (
    <Screen>
      <ScreenHeader title="then vs now" subtitle="How much has your music changed?" />
      <View style={styles.chips}>
        {KINDS.map(k => <Chip key={k.id} label={k.label} selected={k.id === kind} onPress={() => setKind(k.id)} />)}
        {(years.value?.length ?? 0) > 1 && <View style={styles.divide} />}
        {(years.value?.length ?? 0) > 1 && years.value!.map(v => <Chip key={v} label={String(thisYear - v)} selected={v === y} onPress={() => setBack(v)} />)}
      </View>

      {!years.loading && years.value && !years.value.length ? (
        <EmptyState icon="git-compare-outline" title="Nothing to look back on yet"
          body={`This needs plays from the same ${kind} in an earlier year. Import your Spotify history in Rewind to get years of them.`}
          actionLabel="Go to Rewind" onAction={() => router.push('/wrapped')} />
      ) : !d ? (
        years.loading || res.loading ? <View style={styles.wait}><ActivityIndicator color={Colors.greenPrimary} /><Text style={Type.caption}>Looking back…</Text></View>
          : <EmptyState icon="alert-circle-outline" title="Couldn’t add that up" body="Go back and open this page again." />
      ) : (
        <>
          <View style={styles.hero}>
            <View style={styles.covers}>
              <Face s={d.then} color={C_THEN} side="a" />
              <Face s={d.now} color={C_NOW} side="b" />
            </View>
            <View style={styles.names}>
              <SideName label={name(d.then)} s={d.then} color={C_THEN} />
              <SideName label={name(d.now)} s={d.now} color={C_NOW} right />
            </View>
            {d.now.plays > 0 && (
              <View style={styles.score} accessible accessibilityLabel={`${d.score} percent the same. ${d.label}`}>
                <RollingNumber value={`${d.score}%`} style={styles.scoreNum} />
                <Text style={styles.scoreLabel}>{d.label}</Text>
                <Text style={styles.hint}>How much of your listening goes to the same artists{d.soFar ? '. Both sides count up to the same day' : ''}</Text>
              </View>
            )}
          </View>

          <Card padded>
            <Row label="Listened" a={fmtListen(d.then.ms)} b={fmtListen(d.now.ms)} />
            <Row label="Plays" a={d.then.plays.toLocaleString()} b={d.now.plays.toLocaleString()} />
            <Row label="Artists" a={d.then.artists.toLocaleString()} b={d.now.artists.toLocaleString()} />
          </Card>

          <Movers title="Still here" sub="Up there then and now" list={d.stayed} right={m => m.now! < m.then! ? `#${m.then} → #${m.now}` : m.now === m.then ? `#${m.now} both times` : `#${m.then} → #${m.now}`} up={m => m.now! <= m.then!} />
          <Movers title="New faces" sub="Big now, nowhere near your top back then" list={d.fresh} right={m => `#${m.now} now`} up={() => true} />
          <Movers title="Faded away" sub="Big then, gone from your top now" list={d.faded} right={m => `#${m.then} then`} up={() => false} />

          {d.then.topTracks.length > 0 && (
            <Card padded>
              <Text style={styles.title}>What you had on in {name(d.then)}</Text>
              <View style={{ height: Spacing.sm }} />
              {d.then.topTracks.map(t => (
                <TrackRow key={t.name + t.sub} title={t.name} sub={`${t.sub ? `${t.sub} · ` : ''}${t.plays}×`} leading={<ArtThumb kind="track" name={t.name} artist={t.sub} />}
                  trailing={t.uri?.startsWith('spotify:track:') ? <AddToQueueButton item={{ uri: t.uri, name: t.name, artist: t.sub ?? '' }} /> : undefined} />
              ))}
            </Card>
          )}
        </>
      )}
    </Screen>
  )
}

function Face({ s, color, side }: { s: Side; color: string; side: 'a' | 'b' }) {
  const a = s.topArtists[0]
  return (
    <Pressable disabled={!a} onPress={() => { haptic.light(); router.push(artistHref(a!.name)) }}
      accessibilityRole="button" accessibilityLabel={a ? `Top artist: ${a.name}` : 'Nothing played'}
      style={({ pressed }) => [styles.face, side === 'a' ? styles.faceA : styles.faceB, { borderColor: color }, pressed && { opacity: 0.85 }]}>
      {a ? <ArtTile kind="artist" name={a.name} size={150} style={StyleSheet.absoluteFill} /> : null}
    </Pressable>
  )
}
function SideName({ label, s, color, right }: { label: string; s: Side; color: string; right?: boolean }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={[styles.sideLabel, { color }, right && styles.right]} numberOfLines={1}>{label}</Text>
      <Text style={[styles.sideArtist, right && styles.right]} numberOfLines={1}>{s.topArtists[0]?.name ?? 'Nothing played yet'}</Text>
    </View>
  )
}
function Row({ label, a, b }: { label: string; a: string; b: string }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${a} then, ${b} now`}>
      <Text style={[styles.rowVal, { color: C_THEN }]}>{a}</Text>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowVal, styles.right, { color: C_NOW }]}>{b}</Text>
    </View>
  )
}
function Movers({ title, sub, list, right, up }: { title: string; sub: string; list: Moved[]; right: (m: Moved) => string; up: (m: Moved) => boolean }) {
  useAccent()
  if (!list.length) return null
  return (
    <Card padded>
      <Text style={styles.title}>{title}</Text>
      <Text style={[Type.caption, { marginBottom: Spacing.sm }]}>{sub}</Text>
      {list.map(m => (
        <Pressable key={m.name} style={({ pressed }) => [styles.mover, pressed && { opacity: 0.6 }]} onPress={() => { haptic.light(); router.push(artistHref(m.name)) }} accessibilityRole="button">
          <ArtThumb kind="artist" name={m.name} size={40} />
          <Text style={styles.moverName} numberOfLines={1}>{m.name}</Text>
          <Text style={[styles.moverRank, up(m) && { color: Colors.greenPrimary }]}>{right(m)}</Text>
        </Pressable>
      ))}
    </Card>
  )
}

const COVER = 146
const styles = liveStyles(() => StyleSheet.create({
  chips:   { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, alignItems: 'center' },
  divide:  { width: 1, height: 20, backgroundColor: Colors.glassBorder, marginHorizontal: 2 },
  wait:    { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing['3xl'] },
  hero:    { gap: Spacing.md },
  covers:  { flexDirection: 'row', justifyContent: 'center', paddingVertical: Spacing.sm },
  face:    { width: COVER, height: COVER, borderRadius: Radius.xl, borderWidth: 2, overflow: 'hidden', backgroundColor: '#131315' },
  faceA:   { transform: [{ rotate: '-6deg' }], marginRight: -14 },
  faceB:   { transform: [{ rotate: '6deg' }], marginLeft: -14 },
  names:   { flexDirection: 'row', gap: Spacing.lg },
  sideLabel:  { fontFamily: FontFamily.syneBold, fontSize: FontSize.md, letterSpacing: -0.4 },
  sideArtist: { fontFamily: FontFamily.mono, fontSize: FontSize.sm, color: Colors.textSecondary },
  right:   { textAlign: 'right' },
  score:   { alignItems: 'center', gap: 2 },
  scoreNum:   { fontFamily: FontFamily.syneBold, fontSize: 60, lineHeight: 66, color: Colors.greenPrimary, letterSpacing: -2.5 },
  scoreLabel: { fontFamily: FontFamily.syneBold, fontSize: FontSize.lg, color: Colors.text, letterSpacing: -0.5, textAlign: 'center' },
  hint:    { ...Type.caption, textAlign: 'center' },
  title:   { fontFamily: FontFamily.syneBold, fontSize: FontSize.lg, color: Colors.text, letterSpacing: -0.5 },
  row:     { flexDirection: 'row', alignItems: 'center', paddingVertical: Spacing.sm },
  rowVal:  { flex: 1, fontFamily: FontFamily.syneBold, fontSize: FontSize.md },
  rowLabel: { fontFamily: FontFamily.mono, fontSize: FontSize.sm, color: Colors.textMuted },
  mover:   { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: 6 },
  moverName: { flex: 1, minWidth: 0, fontFamily: FontFamily.monoMedium, fontSize: FontSize.base, color: Colors.text },
  moverRank: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.sm, color: Colors.textMuted },
}))
