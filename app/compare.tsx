import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react'
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, FlatList, Image, Pressable, ActivityIndicator,
} from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import Animated, {
  useSharedValue, useAnimatedStyle, withSpring, FadeIn,
} from 'react-native-reanimated'
import { Colors, FontFamily, FontSize, Spacing, Radius } from '@/constants/theme'
import { Screen, ScreenHeader, EmptyState, ArtThumb, TrackRow, Icon } from '@/components/ui'
import { RollingNumber } from '@/components/motion'
import { AddToQueueButton } from '@/components/queue/AddToQueueButton'
import { WrappedItemSheet, openSelection, type WrappedSelection } from '@/components/wrapped/WrappedItemSheet'
import { matchPlaylists } from '@/utils/compare'
import { useAnalysis } from '@/hooks/useAnalysis'
import { readCache, CacheKeys } from '@/utils/cache'
import { isPlaylistAnalysis } from '@/utils/analyze'
import { showToast } from '@/utils/dialog'
import { usePlaylists } from '@/hooks/useSpotify'
import { usePalette } from '@/hooks/usePalette'
import { ensureReadable, vibeColor } from '@/utils/color'
import type { SpotifyPlaylist, PlaylistAnalysis } from '@/types'
import { useAccent, liveStyles } from '@/utils/liveAccent'

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtMs(ms: number) {
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

function pct(n: number) { return `${Math.round(n * 100)}%` }

// ─── Playlist picker modal ────────────────────────────────────────────────────
function PlaylistPicker({
  playlists, onSelect, onClose, exclude,
}: {
  playlists: SpotifyPlaylist[]
  onSelect:  (pl: SpotifyPlaylist) => void
  onClose:   () => void
  exclude?:  string
}) {
  const items = playlists.filter(p => p.id !== exclude)
  return (
    <Modal animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose} />
      <View style={styles.modalSheet}>
        <View style={styles.modalHandle} />
        <Text style={styles.modalTitle}>Choose a playlist</Text>
        <FlatList
          data={items}
          keyExtractor={p => p.id}
          contentContainerStyle={{ paddingBottom: 40 }}
          renderItem={({ item }) => {
            const thumb = item.images?.[0]?.url
            return (
              <TouchableOpacity style={styles.pickerRow} onPress={() => { onSelect(item); onClose() }}>
                {thumb
                  ? <Image source={{ uri: thumb }} style={styles.pickerThumb} />
                  : <View style={[styles.pickerThumb, { backgroundColor: Colors.glass }]} />
                }
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.pickerName} numberOfLines={1}>{item.name}</Text>
                  <Text style={styles.pickerCount}>{item.tracks.total} tracks</Text>
                </View>
              </TouchableOpacity>
            )
          }}
        />
      </View>
    </Modal>
  )
}

// ─── Hero: the two covers overlapping, the match score under them ─────────────
function HeroCover({ playlist, color, side, onPress, loading }: {
  playlist?: SpotifyPlaylist; color: string; side: 'a' | 'b'; onPress: () => void; loading?: boolean
}) {
  const thumb = playlist?.images?.[0]?.url
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.cover, side === 'a' ? styles.coverA : styles.coverB, { borderColor: playlist ? color : Colors.glassBorder }, !playlist && styles.coverEmpty, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={playlist ? `${playlist.name}, ${playlist.tracks.total} tracks${loading ? ', analysing' : ''}` : `Choose the ${side === 'a' ? 'first' : 'second'} playlist`}
      accessibilityHint={playlist ? 'Pick another playlist' : undefined}
    >
      {thumb ? <Image source={{ uri: thumb }} style={styles.coverImg} />
        : <Icon name={playlist ? 'musical-notes' : 'add'} size={30} color={Colors.textSecondary} />}
      {loading && <View style={styles.coverBusy}><ActivityIndicator color="#fff" /></View>}
    </Pressable>
  )
}

function HeroName({ playlist, color, right, loading }: { playlist?: SpotifyPlaylist; color: string; right?: boolean; loading?: boolean }) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text style={[styles.heroName, { color: playlist ? color : Colors.textMuted }, right && styles.right]} numberOfLines={2}>{playlist ? playlist.name : 'Tap to choose'}</Text>
      {playlist && <Text style={[styles.heroCount, right && styles.right]}>{loading ? 'Analysing…' : `${playlist.tracks.total} tracks`}</Text>}
    </View>
  )
}

const SONGS_SHOWN = 5

// ─── Stat row ─────────────────────────────────────────────────────────────────
function StatRow({
  label, a, b, colorA, colorB, winner,
}: {
  label:   string
  a:       string
  b:       string
  colorA:  string
  colorB:  string
  winner?: 'a' | 'b' | 'tie'
}) {
  return (
    <View style={styles.statRow}>
      <Text style={[styles.statVal, { color: colorA, fontWeight: winner === 'a' ? '700' : '400' }]}>
        {a}
      </Text>
      <View style={styles.statMid}>
        <Text style={styles.statLabel}>{label}</Text>
        {winner === 'tie' && <Text style={styles.tieChip}>tie</Text>}
      </View>
      <Text style={[styles.statVal, { color: colorB, fontWeight: winner === 'b' ? '700' : '400', textAlign: 'right' }]}>
        {b}
      </Text>
    </View>
  )
}

// ─── Audio bar ────────────────────────────────────────────────────────────────
// NOTE: Reanimated cannot animate string values like '50%'. We measure the bar
// track's pixel width via onLayout, then animate absolute pixel values instead.
function AudioBar({ label, valA, valB, colorA, colorB }: {
  label: string; valA: number; valB: number; colorA: string; colorB: string
}) {
  const wA   = useSharedValue(0)
  const wB   = useSharedValue(0)
  const [barW, setBarW] = useState(0)

  React.useEffect(() => {
    if (barW === 0) return
    wA.value = withSpring(valA * barW, { mass: 1, damping: 18, stiffness: 110 })
    wB.value = withSpring(valB * barW, { mass: 1, damping: 18, stiffness: 110 })
  }, [valA, valB, barW])

  const styleA = useAnimatedStyle(() => ({ width: wA.value }))
  const styleB = useAnimatedStyle(() => ({ width: wB.value }))

  return (
    <View style={styles.audioRow}>
      <Text style={[styles.audioLabel, { textAlign: 'right', color: colorA }]}>{pct(valA)}</Text>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={styles.barTrack} onLayout={e => setBarW(e.nativeEvent.layout.width)}>
          <Animated.View style={[styles.barFill, { backgroundColor: colorA }, styleA]} />
        </View>
        <Text style={styles.audioBarLabel}>{label}</Text>
        <View style={[styles.barTrack, { flexDirection: 'row-reverse' }]}>
          <Animated.View style={[styles.barFill, { backgroundColor: colorB }, styleB]} />
        </View>
      </View>
      <Text style={[styles.audioLabel, { color: colorB }]}>{pct(valB)}</Text>
    </View>
  )
}

// ─── Main screen (pushed route — opened from a playlist's "Compare with…") ──────
export default function CompareScreen() {
  useAccent()
  const { from } = useLocalSearchParams<{ from?: string }>()
  const { fetch: fetchPlaylists, ...plState } = usePlaylists()
  const { analyze }                           = useAnalysis()
  const { palettes, extract }                 = usePalette()

  const [plA,      setPlA]      = useState<SpotifyPlaylist | undefined>()
  const [plB,      setPlB]      = useState<SpotifyPlaylist | undefined>()
  const [dataA,    setDataA]    = useState<PlaylistAnalysis | null>(null)
  const [dataB,    setDataB]    = useState<PlaylistAnalysis | null>(null)
  const [loadingA, setLoadingA] = useState(false)
  const [loadingB, setLoadingB] = useState(false)
  // Why a side has no result: it couldn't load (try again), or it's gone from Spotify.
  const [errA,     setErrA]     = useState<'failed' | 'gone' | null>(null)
  const [errB,     setErrB]     = useState<'failed' | 'gone' | null>(null)
  const latest = useRef({ a: 0, b: 0 })   // only a side's newest pick may fill it
  const [picker,   setPicker]   = useState<'a' | 'b' | null>(null)

  const playlists = plState.data ?? []

  // Keep each playlist's cover hue, but lift any that's too dark to read on the
  // app's background (e.g. a near-black maroon cover → a legible rose).
  const colorA = ensureReadable((plA ? palettes[plA.id]?.primary : null) ?? Colors.compareA)
  const colorB = ensureReadable((plB ? palettes[plB.id]?.primary : null) ?? Colors.compareB)

  const openPicker = useCallback(async (slot: 'a' | 'b') => {
    if (!playlists.length) {
      const got = await fetchPlaylists()
      if (!got?.length) {
        showToast(got ? 'No playlists to compare yet' : 'Couldn’t load your playlists. Try again in a moment.', 'alert-circle-outline')
        return
      }
    }
    setPicker(slot)
  }, [playlists, fetchPlaylists])

  const onSelect = useCallback(async (slot: 'a' | 'b', pl: SpotifyPlaylist) => {
    const mine = ++latest.current[slot]
    const [setPl, setData, setLoading, setErr] = slot === 'a'
      ? [setPlA, setDataA, setLoadingA, setErrA] as const
      : [setPlB, setDataB, setLoadingB, setErrB] as const
    // A saved analysis shows at once, however old; a failed refresh behind it keeps it.
    const old = readCache<PlaylistAnalysis>(CacheKeys.playlistAnalysis(pl.id))?.data
    const saved = old && isPlaylistAnalysis(old) ? old : null
    setPl(pl); setData(saved); setLoading(!saved); setErr(null)

    // Kick off palette extraction alongside analysis
    const url = pl.images?.[0]?.url ?? ''
    if (url && !palettes[pl.id]) extract(pl.id, url)

    let gone = false
    const result = await analyze(pl.id, pl.name, url, null, { onGone: () => { gone = true } })
    if (latest.current[slot] !== mine) return
    setLoading(false)
    if (result) setData(result)
    else if (!saved) setErr(gone ? 'gone' : 'failed')
  }, [analyze, palettes, extract])

  // Pre-seed slot A from the playlist we were opened on ("Compare with…").
  const seededRef = useRef(false)
  useEffect(() => { if (from && !playlists.length) fetchPlaylists() }, [from])
  useEffect(() => {
    if (seededRef.current || !from || !playlists.length) return
    const pl = playlists.find(p => p.id === from)
    if (pl) { seededRef.current = true; onSelect('a', pl) }
  }, [from, playlists, onSelect])

  const sharedGenres = useMemo(() => {
    if (!dataA || !dataB) return []
    const setB = new Set(dataB.topGenres.map(g => g.genre))
    return dataA.topGenres.filter(g => setB.has(g.genre)).slice(0, 8)
  }, [dataA, dataB])

  const hasResult = dataA && dataB
  const match = useMemo(() => (dataA && dataB ? matchPlaylists(dataA, dataB) : null), [dataA, dataB])
  const [allSongs, setAllSongs] = useState(false)
  useEffect(() => { setAllSongs(false) }, [plA?.id, plB?.id])
  const [sel, setSel] = useState<WrappedSelection | null>(null)
  const problem = errA && plA ? { err: errA, name: plA.name } : errB && plB ? { err: errB, name: plB.name } : null
  const retry = () => {
    if (errA === 'failed' && plA) onSelect('a', plA)
    if (errB === 'failed' && plB) onSelect('b', plB)
  }

  return (
    <Screen
      overlay={<>{picker !== null && playlists.length > 0 ? (
        <PlaylistPicker
          playlists={playlists}
          exclude={picker === 'a' ? plB?.id : plA?.id}
          onSelect={pl => onSelect(picker, pl)}
          onClose={() => setPicker(null)}
        />
      ) : null}
      <WrappedItemSheet selection={sel} onClose={() => setSel(null)} />
      </>}
    >
        <ScreenHeader title="compare" subtitle="How alike are two of your playlists?" />

        {/* ── The two covers (tap one to change it) and how well they match ── */}
        <View style={styles.hero}>
          <View style={styles.covers}>
            <HeroCover side="a" playlist={plA} color={colorA} loading={loadingA} onPress={() => openPicker('a')} />
            <HeroCover side="b" playlist={plB} color={colorB} loading={loadingB} onPress={() => openPicker('b')} />
          </View>
          <View style={styles.heroNames}>
            <HeroName playlist={plA} color={colorA} loading={loadingA} />
            <HeroName playlist={plB} color={colorB} loading={loadingB} right />
          </View>
          {match && (
            <View style={styles.score} accessible accessibilityLabel={`${match.score} percent match. ${match.label}`}>
              <RollingNumber value={`${match.score}%`} style={styles.scoreNum} />
              <Text style={styles.scoreLabel}>{match.label}</Text>
              <Text style={styles.scoreHint}>From the artists, genres and songs they share</Text>
            </View>
          )}
        </View>

        {/* ── Results ── */}
        {hasResult && (
          <Animated.View entering={FadeIn.duration(300)} style={styles.results}>

            {/* Shared artists */}
            {match && match.artists.length > 0 && (
              <View style={styles.card}>
                <View style={styles.cardSpecular} />
                <View style={styles.labelRow}>
                  <Text style={styles.sectionLabel}>artists in both</Text>
                  <Text style={styles.count}>{match.artists.length}</Text>
                </View>
                {match.artists.slice(0, 6).map(x => (
                  <Pressable key={x.id} style={({ pressed }) => [styles.sharedRow, pressed && { opacity: 0.6 }]} onPress={() => openSelection({ kind: 'artist', name: x.name, tracks: x.a + x.b, accent: Colors.greenPrimary }, setSel)}
                    accessibilityRole="button" accessibilityLabel={`${x.name}: ${x.a} in ${dataA.playlistName}, ${x.b} in ${dataB.playlistName}`}>
                    <ArtThumb kind="artist" name={x.name} size={40} />
                    <Text style={styles.sharedName} numberOfLines={1}>{x.name}</Text>
                    <Text style={styles.sharedN}><Text style={{ color: colorA }}>{x.a}</Text> · <Text style={{ color: colorB }}>{x.b}</Text></Text>
                  </Pressable>
                ))}
              </View>
            )}

            {/* Shared songs */}
            {match && (
              <View style={styles.card}>
                <View style={styles.cardSpecular} />
                <View style={styles.labelRow}>
                  <Text style={styles.sectionLabel}>songs in both</Text>
                  {match.songs.length > 0 && <Text style={styles.count}>{match.songs.length}</Text>}
                </View>
                {match.songs.length === 0 && <Text style={styles.none}>Not one song in common.</Text>}
                {(allSongs ? match.songs : match.songs.slice(0, SONGS_SHOWN)).map(t => (
                  <TrackRow key={t.id} title={t.name} sub={t.artists.map(x => x.name).join(', ')} image={t.album?.images?.[0]?.url}
                    trailing={t.uri?.startsWith('spotify:track:') ? <AddToQueueButton item={{ uri: t.uri, name: t.name, artist: t.artists.map(x => x.name).join(', '), image: t.album?.images?.[0]?.url }} /> : undefined} />
                ))}
                {match.songs.length > SONGS_SHOWN && (
                  <Pressable onPress={() => setAllSongs(v => !v)} hitSlop={8} accessibilityRole="button" style={styles.moreBtn}>
                    <Text style={styles.more}>{allSongs ? 'Show fewer' : `Show all ${match.songs.length}`}</Text>
                  </Pressable>
                )}
              </View>
            )}

            {/* Shared genres */}
            {sharedGenres.length > 0 && (
              <View style={styles.card}>
                <View style={styles.cardSpecular} />
                <Text style={styles.sectionLabel}>shared genres</Text>
                <View style={styles.tagWrap}>
                  {sharedGenres.map(g => (
                    <View key={g.genre} style={[styles.genreTag, { borderColor: `${colorA}40` }]}>
                      <Text style={styles.genreTagText}>{g.genre}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Vibes */}
            {(dataA.vibe || dataB.vibe) && (
              <View style={styles.vibeRow}>
                {dataA.vibe
                  ? <Text style={[styles.vibeChip, { borderColor: `${vibeColor(dataA.vibe)}40`, color: vibeColor(dataA.vibe) }]}>{dataA.vibe}</Text>
                  : <View style={{ flex: 1 }} />}
                {dataB.vibe
                  ? <Text style={[styles.vibeChip, { borderColor: `${vibeColor(dataB.vibe)}40`, color: vibeColor(dataB.vibe) }]}>{dataB.vibe}</Text>
                  : <View style={{ flex: 1 }} />}
              </View>
            )}

            {/* Key stats */}
            <View style={styles.card}>
              <View style={styles.cardSpecular} />
              <View style={styles.colHeaders}>
                <Text style={[styles.colHead, { color: colorA }]} numberOfLines={1}>{dataA.playlistName}</Text>
                <Text style={[styles.colHead, { color: colorB, textAlign: 'right' }]} numberOfLines={1}>{dataB.playlistName}</Text>
              </View>
              <StatRow label="tracks"     a={dataA.tracks.length.toLocaleString()} b={dataB.tracks.length.toLocaleString()} colorA={colorA} colorB={colorB} winner={dataA.tracks.length > dataB.tracks.length ? 'a' : dataB.tracks.length > dataA.tracks.length ? 'b' : 'tie'} />
              <StatRow label="artists"    a={dataA.artistCount.toString()} b={dataB.artistCount.toString()} colorA={colorA} colorB={colorB} winner={dataA.artistCount > dataB.artistCount ? 'a' : dataB.artistCount > dataA.artistCount ? 'b' : 'tie'} />
              <StatRow label="total time" a={fmtMs(dataA.totalMs)} b={fmtMs(dataB.totalMs)} colorA={colorA} colorB={colorB} />
              <StatRow label="avg pop"    a={`${dataA.avgPop}/100`} b={`${dataB.avgPop}/100`} colorA={colorA} colorB={colorB} winner={dataA.avgPop > dataB.avgPop ? 'a' : dataB.avgPop > dataA.avgPop ? 'b' : 'tie'} />
              {dataA.audioFeatures && dataB.audioFeatures && (
                <StatRow label="avg bpm" a={dataA.audioFeatures.avgTempo.toString()} b={dataB.audioFeatures.avgTempo.toString()} colorA={colorA} colorB={colorB} />
              )}
            </View>

            {/* Audio profile bars */}
            {dataA.audioFeatures && dataB.audioFeatures && (
              <View style={styles.card}>
                <View style={styles.cardSpecular} />
                <Text style={styles.sectionLabel}>audio profile</Text>
                {([
                  ['Danceability', dataA.audioFeatures.danceability,     dataB.audioFeatures.danceability],
                  ['Energy',       dataA.audioFeatures.energy,           dataB.audioFeatures.energy],
                  ['Positivity',   dataA.audioFeatures.valence,          dataB.audioFeatures.valence],
                  ['Acousticness', dataA.audioFeatures.acousticness,     dataB.audioFeatures.acousticness],
                  ['Liveness',     dataA.audioFeatures.liveness,         dataB.audioFeatures.liveness],
                ] as [string, number, number][]).map(([lbl, a, b]) => (
                  <AudioBar key={lbl} label={lbl} valA={a} valB={b} colorA={colorA} colorB={colorB} />
                ))}
              </View>
            )}

            {/* Top artists side-by-side */}
            <View style={styles.card}>
              <View style={styles.cardSpecular} />
              <Text style={styles.sectionLabel}>top artists</Text>
              <View style={styles.artistCols}>
                <View style={{ flex: 1 }}>
                  {dataA.topArtists.slice(0, 5).map((a, i) => (
                    <Text key={a.id} style={[styles.artistName, { color: i === 0 ? colorA : Colors.textMuted }]} numberOfLines={1}>
                      {i + 1}. {a.name}
                    </Text>
                  ))}
                </View>
                <View style={[styles.artistDivider, { backgroundColor: Colors.glassBorder }]} />
                <View style={{ flex: 1 }}>
                  {dataB.topArtists.slice(0, 5).map((b, i) => (
                    <Text key={b.id} style={[styles.artistName, { color: i === 0 ? colorB : Colors.textMuted, textAlign: 'right' }]} numberOfLines={1}>
                      {b.name} {i + 1}.
                    </Text>
                  ))}
                </View>
              </View>
            </View>

          </Animated.View>
        )}

        {/* Empty state */}
        {!hasResult && !loadingA && !loadingB && problem && (problem.err === 'gone' ? (
          <EmptyState icon="alert-circle-outline" title="That playlist is gone" body={`“${problem.name}” no longer exists on Spotify. Pick another one above.`} />
        ) : (
          <EmptyState icon="alert-circle-outline" title="Couldn’t analyse it" body={`“${problem.name}” didn’t load. The server may be waking up.`}
            actionLabel="Try again" onAction={retry} />
        ))}
        {!hasResult && !loadingA && !loadingB && !problem && (
          <EmptyState icon="git-compare-outline" title={plA || plB ? 'Now pick the other one' : 'Pick two playlists'} body="Tap a cover above to choose, and see how well they match." />
        )}
    </Screen>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = liveStyles(() => StyleSheet.create({

  // Ambient glows (match taste / share)

  // Branded header

  // Hero
  hero:       { gap: Spacing.md },
  covers:     { flexDirection: 'row', justifyContent: 'center', paddingVertical: Spacing.sm },
  cover: {
    width: 156, height: 156, borderRadius: Radius.lg, borderWidth: 2, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.sheet,
  },
  // Overlapping, each leaning its own way; the second sits on top.
  coverA:     { marginRight: -14, transform: [{ rotate: '-5deg' }] },
  coverB:     { marginLeft: -14, transform: [{ rotate: '5deg' }] },
  coverEmpty: { borderStyle: 'dashed', borderWidth: 1.5 },
  coverImg:   { width: '100%', height: '100%' },
  coverBusy:  { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  heroNames:  { flexDirection: 'row', gap: Spacing.xl },
  heroName:   { fontFamily: FontFamily.monoMedium, fontSize: FontSize.base },
  heroCount:  { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2 },
  right:      { textAlign: 'right' },
  score:      { alignItems: 'center', gap: 2 },
  scoreNum:   { fontFamily: FontFamily.syneBold, fontSize: 64, lineHeight: 72, letterSpacing: -3, color: Colors.greenPrimary },
  scoreLabel: { textAlign: 'center', fontFamily: FontFamily.syneBold, fontSize: FontSize.lg, letterSpacing: -0.5, color: Colors.text },
  scoreHint:  { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, textAlign: 'center' },

  // In both
  labelRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  count:      { fontFamily: FontFamily.monoMedium, fontSize: FontSize.sm, color: Colors.textSecondary },
  none:       { fontFamily: FontFamily.mono, fontSize: FontSize.sm, color: Colors.textMuted },
  sharedRow:  { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: 3 },
  sharedName: { flex: 1, minWidth: 0, fontFamily: FontFamily.monoMedium, fontSize: FontSize.base, color: Colors.text },
  sharedN:    { fontFamily: FontFamily.monoMedium, fontSize: FontSize.sm, color: Colors.textMuted },
  moreBtn:    { alignSelf: 'center', paddingVertical: Spacing.xs },
  more:       { fontFamily: FontFamily.monoMedium, fontSize: FontSize.sm, color: Colors.greenPrimary },

  // Results
  results:  { gap: Spacing.md },
  vibeRow:  { flexDirection: 'row', gap: Spacing.sm },
  vibeChip: {
    flex: 1, textAlign: 'center', fontFamily: FontFamily.mono, fontSize: FontSize.xs,
    borderWidth: 1, borderRadius: Radius.full, paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm, backgroundColor: Colors.glass,
  },

  // Cards
  card: {
    backgroundColor: Colors.glass, borderWidth: 1, borderColor: Colors.glassBorder,
    borderRadius: Radius.lg, padding: Spacing.lg, overflow: 'hidden', gap: Spacing.sm,
  },
  cardSpecular: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: Colors.glassHighlight },
  colHeaders:   { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing.xs, gap: Spacing.sm },
  colHead:      { flex: 1, fontFamily: FontFamily.display, fontSize: FontSize.sm, fontWeight: '700' },
  sectionLabel: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, textTransform: 'uppercase', letterSpacing: 2, marginBottom: Spacing.xs },

  // Stat rows
  statRow:   { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 3 },
  statVal:   { flex: 1, fontFamily: FontFamily.display, fontSize: 18, letterSpacing: -0.5 },
  statMid:   { alignItems: 'center', gap: 2, minWidth: 80 },
  statLabel: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1.5 },
  tieChip:   { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, borderWidth: 1, borderColor: Colors.glassBorder, borderRadius: Radius.full, paddingHorizontal: 4, paddingVertical: 1 },

  // Audio bars
  audioRow:     { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  audioLabel:   { fontFamily: FontFamily.mono, fontSize: FontSize.xs, width: 36, color: Colors.textMuted },
  audioBarLabel:{ fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 1 },
  barTrack:     { height: 6, backgroundColor: Colors.glass, borderWidth: 1, borderColor: Colors.glassBorder, borderRadius: 4, overflow: 'hidden', flexDirection: 'row' },
  barFill:      { height: '100%', borderRadius: 4 },

  // Shared genres
  tagWrap:      { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  genreTag:     { borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: 2, backgroundColor: Colors.glass },
  genreTagText: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted },

  // Artist cols
  artistCols:    { flexDirection: 'row', gap: Spacing.md },
  artistDivider: { width: 1, alignSelf: 'stretch' },
  artistName:    { fontFamily: FontFamily.mono, fontSize: FontSize.sm, paddingVertical: 3 },

  // Picker modal
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  modalSheet:    { backgroundColor: Colors.sheet, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, borderTopWidth: 1, borderColor: Colors.glassBorder, maxHeight: '75%', paddingTop: Spacing.sm },
  modalHandle:   { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.glassBorder, alignSelf: 'center', marginBottom: Spacing.md },
  modalTitle:    { fontFamily: FontFamily.display, fontSize: FontSize.lg, fontWeight: '700', color: Colors.text, paddingHorizontal: Spacing.lg, marginBottom: Spacing.md, letterSpacing: -0.5 },
  pickerRow:     { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.lg, borderBottomWidth: 1, borderColor: Colors.glassBorder },
  pickerThumb:   { width: 44, height: 44, borderRadius: Radius.sm },
  pickerName:    { fontFamily: FontFamily.mono, fontSize: FontSize.sm, color: Colors.text },
  pickerCount:   { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2 },

  // Empty state
}))
