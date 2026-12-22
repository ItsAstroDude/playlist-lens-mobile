import React, { useEffect, useCallback, useMemo, useState } from 'react'
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  TextInput, Keyboard, Share, Pressable,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import Animated, {
  useSharedValue, useAnimatedStyle, withSpring, withDelay,
  withTiming, withRepeat, Easing, FadeIn,
} from 'react-native-reanimated'
import { LinearGradient } from 'expo-linear-gradient'
import { Colors, FontFamily, FontSize, Spacing, Radius, Type, alpha } from '@/constants/theme'
import { Screen, ScreenHeader, Section, Card, Button, ArtThumb, ArtTile, EmptyState as DSEmptyState } from '@/components/ui'
import { useIsCover } from '@/hooks/useScreen'
import { Spring, haptic } from '@/constants/animation'
import { useTasteProfile } from '@/hooks/useTasteProfile'
import { usePlaylists } from '@/hooks/useSpotify'
import { RadarChart } from '@/components/ui/RadarChart'
import { WrappedItemSheet, openSelection, type WrappedSelection } from '@/components/wrapped/WrappedItemSheet'
import { withMemorialMark } from '@/utils/tribute'
import type { TasteProfile } from '@/types'
import { Icon } from '@/components/ui/Icon'
import { useAccent, liveStyles } from '@/utils/liveAccent'

// ─── Helpers ──────────────────────────────────────────────────────────────────
function computeCompatibility(mine: TasteProfile, theirs: TasteProfile): number {
  const myGenres    = new Set(mine.topGenres.slice(0, 10).map(g => g.genre))
  const theirGenres = theirs.topGenres.slice(0, 10).map(g => g.genre)
  const overlap     = theirGenres.filter(g => myGenres.has(g)).length
  const genreScore  = overlap / Math.max(myGenres.size, 1)

  if (mine.af && theirs.af) {
    const dims: Array<keyof typeof mine.af> = ['energy', 'valence', 'danceability', 'acousticness']
    const dist = dims.reduce((sum, k) => {
      return sum + Math.abs((mine.af![k] as number) - (theirs.af![k] as number))
    }, 0) / dims.length
    return Math.round((genreScore * 0.5 + (1 - dist) * 0.5) * 100)
  }
  return Math.round(genreScore * 100)
}

function formatCode(raw: string): string {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
  return clean.length > 3 ? `${clean.slice(0, 3)}-${clean.slice(3)}` : clean
}

// ─── Hero: your top artists as a collage, your vibe over them ─────────────────
function VibeDot({ color }: { color: string }) {
  const pulse = useSharedValue(1)
  useEffect(() => {
    pulse.value = withRepeat(withTiming(0.35, { duration: 1200, easing: Easing.inOut(Easing.sin) }), -1, true)
  }, [])
  const dotStyle = useAnimatedStyle(() => ({ opacity: pulse.value }))
  return <Animated.View style={[h_styles.dot, dotStyle, { backgroundColor: color }]} />
}

const GAP = 3
/** One big tile (your #1) and up to five or four small ones, filling the card's width. */
function TasteHero({ profile, onSelectArtist }: { profile: TasteProfile; onSelectArtist: (a: TasteProfile['topArtists'][number], rank: number) => void }) {
  useAccent()
  const cover = useIsCover()
  const [w, setW] = useState(0)
  const cols = cover ? 4 : 3                       // the cover screen is short: a wide collage
  const c = w > 0 ? (w - GAP * (cols - 1)) / cols : 0
  const at = (col: number, row: number) => ({ left: col * (c + GAP), top: row * (c + GAP), width: c, height: c })
  const spots = cover ? [at(2, 0), at(3, 0), at(2, 1), at(3, 1)] : [at(2, 0), at(2, 1), at(0, 2), at(1, 2), at(2, 2)]
  const [first, ...rest] = profile.topArtists
  // A short list never leaves holes: the third row only shows when it's full.
  const small = !cover && rest.length < 5 ? rest.slice(0, 2) : rest.slice(0, spots.length)
  const alone = small.length < 2
  const rows = cover || small.length < 5 ? 2 : 3
  const height = c * rows + GAP * (rows - 1)
  const big = c * 2 + GAP
  const artists = profile.artistCount ?? profile.topArtists.length
  const facts = `${profile.playlistCount} ${profile.playlistCount === 1 ? 'playlist' : 'playlists'} · ${profile.trackCount.toLocaleString()} songs · ${artists.toLocaleString()} artists`
  // "🎹 Instrumental": the emoji goes with the small line, so the big one is one line.
  const cut = profile.vibe?.indexOf(' ') ?? -1
  const emoji = profile.vibe && cut > 0 && !/[a-z]/i.test(profile.vibe.slice(0, cut)) ? profile.vibe.slice(0, cut) : null
  const vibe = emoji ? profile.vibe!.slice(cut + 1) : profile.vibe
  return (
    <View style={h_styles.card} onLayout={e => setW(e.nativeEvent.layout.width - 2)}>
      {w > 0 && first && (
        <View style={{ height }}>
          <Pressable style={[h_styles.tile, { left: 0, top: 0, width: alone ? w : big, height: big }]} onPress={() => onSelectArtist(first, 1)}
            accessibilityRole="button" accessibilityLabel={`${first.name}, your top artist`}>
            <ArtTile kind="artist" name={first.name} size={big} style={h_styles.fill} />
          </Pressable>
          {!alone && small.map((a, i) => (
            <Pressable key={a.id} style={[h_styles.tile, spots[i]]} onPress={() => onSelectArtist(a, i + 2)}
              accessibilityRole="button" accessibilityLabel={`${a.name}, number ${i + 2}`}>
              <ArtTile kind="artist" name={a.name} size={c} style={h_styles.fill} />
            </Pressable>
          ))}
        </View>
      )}
      <LinearGradient colors={['rgba(8,6,14,0)', 'rgba(8,6,14,0.62)', 'rgba(8,6,14,0.8)']} locations={[0, 0.5, 1]} style={h_styles.shade} pointerEvents="none" />
      <View style={h_styles.words} pointerEvents="none">
        <View style={h_styles.kicker}>
          <VibeDot color={Colors.accentOnDark} />
          <Text style={h_styles.kickerText}>{profile.vibe ? 'Your vibe' : 'Your taste'}{emoji ? `  ${emoji}` : ''}</Text>
        </View>
        <Text style={h_styles.vibe} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} accessibilityRole="header">
          {vibe ?? (first ? `Mostly ${first.name}` : 'A bit of everything')}
        </Text>
        <Text style={h_styles.facts} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{facts}</Text>
      </View>
    </View>
  )
}
// Text over photos: dark whatever the theme, so the colours here are fixed.
const h_styles = StyleSheet.create({
  card:   { borderRadius: Radius.xl, overflow: 'hidden', borderWidth: 1, borderColor: Colors.glassBorder, backgroundColor: '#0d0b14', minHeight: 150 },
  tile:   { position: 'absolute' },
  fill:   { flex: 1 },
  shade:  { position: 'absolute', left: 0, right: 0, bottom: 0, height: 210 },
  words:  { position: 'absolute', left: Spacing.lg, right: Spacing.lg, bottom: Spacing.lg, gap: 4 },
  kicker: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  dot:    { width: 7, height: 7, borderRadius: 4 },
  kickerText: { ...Type.overline, color: 'rgba(255,255,255,0.8)' },
  vibe:   { fontFamily: FontFamily.syneBold, fontSize: 28, lineHeight: 33, letterSpacing: -1, color: '#fff' },
  facts:  { ...Type.caption, color: 'rgba(255,255,255,0.75)' },
})

// ─── Artist bar ───────────────────────────────────────────────────────────────
function ArtistBar({ name, photo, count, maxCount, rank, onPress }: { name: string; /** The plain name, for the picture. */ photo: string; count: number; maxCount: number; rank: number; onPress?: () => void }) {
  useAccent()
  const w = useSharedValue(0)
  const frac = count / Math.max(maxCount, 1)
  const barStyle = useAnimatedStyle(() => ({ width: `${w.value}%` as any }))
  useEffect(() => { w.value = withDelay(rank * 60, withSpring(frac * 100, { mass: 1, damping: 20, stiffness: 100 })) }, [frac])
  const inner = (
    <View style={a_styles.row}>
      <Text style={a_styles.rank}>{rank}</Text>
      <ArtThumb kind="artist" name={photo} size={36} />
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={a_styles.name} numberOfLines={1}>{name}</Text>
        <View style={a_styles.track}><Animated.View style={[a_styles.fill, barStyle]} /></View>
      </View>
      <Text style={a_styles.count}>{count}</Text>
    </View>
  )
  return onPress ? <TouchableOpacity onPress={onPress} activeOpacity={0.6} accessibilityRole="button" accessibilityLabel={`${rank}. ${name}, ${count} ${count === 1 ? 'song' : 'songs'}`}>{inner}</TouchableOpacity> : inner
}
const a_styles = liveStyles(() => StyleSheet.create({
  row:   { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: 5 },
  rank:  { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, width: 16, textAlign: 'right' },
  name:  { fontFamily: FontFamily.monoMedium, fontSize: FontSize.base, color: Colors.text, flex: 1 },
  track: { height: 3, backgroundColor: Colors.glass, borderRadius: 2, overflow: 'hidden', flexDirection: 'row' },
  fill:  { height: '100%', backgroundColor: Colors.greenPrimary, borderRadius: 2, opacity: 0.7 },
  count: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, width: 28, textAlign: 'right' },
}))

// ─── Section head (divider w/ label) ──────────────────────────────────────────

// ─── Compatibility bar ────────────────────────────────────────────────────────
function CompatBar({ pct }: { pct: number }) {
  useAccent()
  const w = useSharedValue(0)
  useEffect(() => { w.value = withDelay(200, withSpring(pct, { mass: 1, damping: 20, stiffness: 80 })) }, [pct])
  const barStyle = useAnimatedStyle(() => ({ width: `${w.value}%` as any }))
  const color = pct >= 75 ? Colors.greenPrimary : pct >= 50 ? Colors.lavender : pct >= 30 ? Colors.pink : Colors.textMuted
  return (
    <View style={c_styles.wrap}>
      <View style={c_styles.track}><Animated.View style={[c_styles.fill, barStyle, { backgroundColor: color }]} /></View>
      <Text style={[c_styles.pct, { color }]}>{pct}%</Text>
    </View>
  )
}
const c_styles = StyleSheet.create({
  wrap:  { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  track: { flex: 1, height: 6, backgroundColor: Colors.glass, borderRadius: 3, overflow: 'hidden', borderWidth: 1, borderColor: Colors.glassBorder },
  fill:  { height: '100%', borderRadius: 3 },
  pct:   { fontFamily: FontFamily.monoMedium, fontSize: FontSize.lg, letterSpacing: -0.5, width: 48, textAlign: 'right' },
})

// ─── Friend result card ───────────────────────────────────────────────────────
function FriendCard({ theirs, mine }: { theirs: TasteProfile; mine: TasteProfile | null }) {
  useAccent()
  const compat = mine ? computeCompatibility(mine, theirs) : null
  const genreAccents = [Colors.greenPrimary, Colors.pink, Colors.lavender]
  const sharedGenres = mine
    ? (() => { const mySet = new Set(mine.topGenres.map(g => g.genre)); return theirs.topGenres.filter(g => mySet.has(g.genre)).slice(0, 6) })()
    : []
  return (
    <Animated.View entering={FadeIn.duration(300)} style={f_styles.card}>
      <View style={f_styles.specular} />
      <View style={f_styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={f_styles.name}>{theirs.name || 'Anonymous listener'}</Text>
          <Text style={f_styles.meta}>{theirs.playlistCount} playlists · {theirs.trackCount.toLocaleString()} songs</Text>
        </View>
        {theirs.vibe && (
          <View style={f_styles.vibePill}><Text style={f_styles.vibeText} numberOfLines={1}>{theirs.vibe}</Text></View>
        )}
      </View>
      {compat !== null && (
        <View style={f_styles.section}>
          <Text style={f_styles.sectionLabel}>TASTE MATCH</Text>
          <CompatBar pct={compat} />
        </View>
      )}
      {theirs.af && (
        <View style={f_styles.section}>
          <Text style={f_styles.sectionLabel}>AUDIO PROFILE</Text>
          <View style={{ alignItems: 'center' }}>
            <RadarChart acousticness={theirs.af.acousticness} danceability={theirs.af.danceability} energy={theirs.af.energy} valence={theirs.af.valence} instrumentalness={theirs.af.instrumentalness} liveness={theirs.af.liveness} color={Colors.lavender} size={180} />
          </View>
        </View>
      )}
      {theirs.topArtists.length > 0 && (
        <View style={f_styles.section}>
          <Text style={f_styles.sectionLabel}>TOP ARTISTS</Text>
          {theirs.topArtists.slice(0, 5).map((a, i) => (
            <View key={a.id} style={f_styles.artistRow}>
              <Text style={f_styles.artistRank}>{i + 1}</Text>
              <ArtThumb kind="artist" name={a.name} size={28} />
              <Text style={f_styles.artistName} numberOfLines={1}>{a.name}</Text>
            </View>
          ))}
        </View>
      )}
      {sharedGenres.length > 0 && (
        <View style={f_styles.section}>
          <Text style={f_styles.sectionLabel}>YOU BOTH LIKE</Text>
          <View style={f_styles.genreCloud}>
            {sharedGenres.map((g, i) => (
              <View key={g.genre} style={[f_styles.genrePill, { borderColor: `${genreAccents[i % 3]}30` }]}>
                <Text style={[f_styles.genreText, { color: genreAccents[i % 3] }]}>{g.genre}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </Animated.View>
  )
}
const f_styles = StyleSheet.create({
  card: { backgroundColor: Colors.glass, borderWidth: 1, borderColor: Colors.glassBorder, borderRadius: Radius.lg, overflow: 'hidden', padding: Spacing.lg, gap: Spacing.lg },
  specular: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: Colors.glassHighlight },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: Spacing.sm },
  name: { fontFamily: FontFamily.display, fontSize: FontSize.lg, color: Colors.text, letterSpacing: -0.5 },
  meta: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2 },
  vibePill: { backgroundColor: Colors.glass, borderWidth: 1, borderColor: Colors.glassBorder, borderRadius: Radius.full, paddingVertical: 3, paddingHorizontal: Spacing.sm, maxWidth: 140 },
  vibeText: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.lavender },
  section: { gap: Spacing.sm },
  sectionLabel: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.xs, color: Colors.textMuted, letterSpacing: 2, textTransform: 'uppercase' },
  artistRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingVertical: 2 },
  artistRank: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, width: 16, textAlign: 'right' },
  artistName: { fontFamily: FontFamily.mono, fontSize: FontSize.sm, color: Colors.textSecondary, flex: 1 },
  genreCloud: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  genrePill: { borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: 3, backgroundColor: Colors.glass },
  genreText: { fontFamily: FontFamily.mono, fontSize: FontSize.xs },
})

// ─── Profile (playlist aggregate) ─────────────────────────────────────────────
function ProfileContent({ profile, onSelectArtist }: { profile: TasteProfile; onSelectArtist: (s: WrappedSelection) => void }) {
  useAccent()
  const maxArtistCount = profile.topArtists[0]?.count ?? 1
  const genreAccents   = [Colors.greenPrimary, Colors.pink, Colors.lavender]
  const open = (a: TasteProfile['topArtists'][number], rank: number) =>
    onSelectArtist({ kind: 'artist', name: a.name, rank, tracks: a.count, accent: Colors.greenPrimary })
  return (
    <>
      <TasteHero profile={profile} onSelectArtist={open} />
      {profile.topArtists.length > 0 && (
        <View style={styles.card}>
          <View style={styles.cardSpecular} />
          <View style={styles.labelRow}>
            <Text style={styles.sectionLabel}>TOP ARTISTS</Text>
            <Text style={Type.caption}>by songs in your playlists</Text>
          </View>
          {profile.topArtists.slice(0, 10).map((a, i) => (
            <ArtistBar key={a.id} rank={i + 1} name={withMemorialMark(a.name)} photo={a.name} count={a.count} maxCount={maxArtistCount}
              onPress={() => open(a, i + 1)} />
          ))}
        </View>
      )}
      {profile.topGenres.length > 0 && (
        <View style={styles.card}>
          <View style={styles.cardSpecular} />
          <Text style={styles.sectionLabel}>TOP GENRES</Text>
          <View style={styles.genreCloud}>
            {profile.topGenres.map((g, i) => (
              <View key={g.genre} style={[styles.genrePill, i < 3 && styles.genreTop, { borderColor: `${genreAccents[i % 3]}30` }]}>
                <Text style={[styles.genreText, i < 3 && styles.genreTopText, { color: genreAccents[i % 3] }]}>{g.genre}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
      {profile.af && (
        <View style={styles.card}>
          <View style={styles.cardSpecular} />
          <Text style={styles.sectionLabel}>AUDIO FINGERPRINT</Text>
          <View style={{ alignItems: 'center' }}>
            <RadarChart acousticness={profile.af.acousticness} danceability={profile.af.danceability} energy={profile.af.energy} valence={profile.af.valence} instrumentalness={profile.af.instrumentalness} liveness={profile.af.liveness} color={Colors.greenPrimary} size={200} />
          </View>
          {profile.af.avgTempo > 0 && <Text style={styles.bpmText}>{Math.round(profile.af.avgTempo)} BPM avg</Text>}
        </View>
      )}
    </>
  )
}

// ─── Screen ───────────────────────────────────────────────────────────────────
export default function TasteScreen() {
  useAccent()
  const { fetch: fetchPlaylists, data: playlists } = usePlaylists()
  const {
    profile, shareCode, friendProfile, status, errorMsg, scanProgress,
    buildFromCache, scanAll, saveProfile, loadFriend,
  } = useTasteProfile()

  const [scanBtnVisible, setScanBtnVisible] = useState(false)
  const [codeInput, setCodeInput]           = useState('')
  const [sel, setSel]                       = useState<WrappedSelection | null>(null)

  useEffect(() => {
    buildFromCache()
    fetchPlaylists().then(pls => { if (pls && pls.length > 0) setScanBtnVisible(true) })
  }, [])

  const uncachedCount = useMemo(() => {
    if (!playlists || !profile) return playlists?.length ?? 0
    return Math.max(0, playlists.length - profile.playlistCount)
  }, [playlists, profile])

  const handleScanAll = useCallback(async () => {
    if (!playlists) return
    haptic.medium()
    await scanAll(playlists)
  }, [playlists, scanAll])

  const handleGenerate = useCallback(async () => {
    if (!profile) return
    haptic.light()
    const code = await saveProfile(profile)
    if (code) await Share.share({ message: `Check out my music taste on playlist.lens! Enter my code: ${code}` })
  }, [profile, saveProfile])

  const handleShare = useCallback(async () => {
    if (!shareCode) return
    haptic.light()
    await Share.share({ message: `Check out my music taste on playlist.lens! Enter my code: ${shareCode}` })
  }, [shareCode])

  const handleLoad = useCallback(async () => {
    if (codeInput.replace(/-/g, '').length < 6) return
    Keyboard.dismiss()
    haptic.light()
    await loadFriend(codeInput)
  }, [codeInput, loadFriend])

  const isScanning      = status === 'scanning'
  const isSaving        = status === 'saving'
  const isLoadingFriend = status === 'loading-friend'
  const canLoad         = codeInput.replace(/-/g, '').length === 6

  return (
    <Screen
      scrollProps={{ keyboardShouldPersistTaps: 'handled' }}
      overlay={<WrappedItemSheet selection={sel} onClose={() => setSel(null)} />}
    >
      <ScreenHeader title="taste" subtitle="What your playlists say about you" />

      {isScanning && (
        <Card padded style={styles.scanCard}>
          <ActivityIndicator size="small" color={Colors.greenPrimary} />
          <Text style={Type.caption}>Scanning {scanProgress.done}/{scanProgress.total} playlists…</Text>
        </Card>
      )}

      {profile ? <ProfileContent profile={profile} onSelectArtist={s => openSelection(s, setSel)} /> : !isScanning ? (
        <DSEmptyState
          icon="aperture-outline"
          title="No taste profile yet"
          body="It's built from your analysed playlists. Scan them all at once, or open a few on Home."
          actionLabel={playlists?.length ? 'Scan my playlists' : undefined}
          onAction={playlists?.length ? handleScanAll : undefined}
        />
      ) : null}

      {profile && !isScanning && scanBtnVisible && uncachedCount > 0 && (
        <Button label={`Scan ${uncachedCount} more playlist${uncachedCount !== 1 ? 's' : ''}`} icon="scan" variant="secondary" onPress={handleScanAll} />
      )}

      {/* ── Share your taste ── */}
      {profile && (
        <Section label="your code">
          <View style={styles.codeCard}>
            {shareCode ? (
              <>
                <Text style={[Type.caption, styles.center]}>Friends enter this to see your taste</Text>
                <View style={my_styles.codeBox}><Text style={my_styles.code} selectable>{shareCode}</Text></View>
                <Button label="Share code" icon="share-outline" onPress={handleShare} />
              </>
            ) : (
              <>
                <Text style={[Type.caption, styles.center]}>Generate a 6-character code so friends can view your taste profile.</Text>
                <Button label="Generate & share" icon="share-outline" onPress={handleGenerate} loading={isSaving} />
              </>
            )}
          </View>
        </Section>
      )}

      {/* ── Load a friend ── */}
      <Section label="load a friend" footer={errorMsg && status === 'error' ? errorMsg : undefined}>
        <View style={styles.friendRow}>
          <TextInput
            style={styles.input}
            value={codeInput}
            onChangeText={t => setCodeInput(formatCode(t))}
            placeholder="ABC-123"
            placeholderTextColor={Colors.textMuted}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={7}
            returnKeyType="search"
            onSubmitEditing={handleLoad}
            selectionColor={Colors.greenPrimary}
            accessibilityLabel="Friend's taste code"
          />
          <Button label="Load" size="sm" onPress={handleLoad} disabled={!canLoad} loading={isLoadingFriend} style={styles.loadBtn} />
        </View>
      </Section>

      {friendProfile && <FriendCard theirs={friendProfile} mine={profile} />}
    </Screen>
  )
}

// ─── Your-code card styles ────────────────────────────────────────────────────
const my_styles = liveStyles(() => StyleSheet.create({
  codeBox: { backgroundColor: alpha(Colors.greenPrimary, 0.08), borderWidth: 1, borderColor: alpha(Colors.greenPrimary, 0.25), borderRadius: Radius.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing['2xl'] },
  code: { fontFamily: FontFamily.monoMedium, fontSize: 28, color: Colors.greenPrimary, letterSpacing: 6 },
}))

// ─── Screen styles ────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  scanCard:  { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  codeCard:  { padding: Spacing.lg, gap: Spacing.md, alignItems: 'stretch' },
  center:    { textAlign: 'center' },
  friendRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md },


  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },


  labelRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  genreTop:     { paddingHorizontal: Spacing.md, paddingVertical: 6 },
  genreTopText: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.md },

  card: { backgroundColor: Colors.glass, borderWidth: 1, borderColor: Colors.glassBorder, borderRadius: Radius.lg, overflow: 'hidden', padding: Spacing.lg, gap: Spacing.sm },
  cardSpecular: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: Colors.glassHighlight },
  sectionLabel: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.xs, color: Colors.textMuted, letterSpacing: 2, textTransform: 'uppercase', marginBottom: Spacing.xs },
  bpmText: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, textAlign: 'center', marginTop: Spacing.xs },

  genreCloud: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.xs + 2 },
  genrePill: { borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: 3, backgroundColor: Colors.glass },
  genreText: { fontFamily: FontFamily.mono, fontSize: FontSize.xs },


  input: { flex: 1, backgroundColor: Colors.glass, borderWidth: 1, borderColor: Colors.glassBorder, borderRadius: Radius.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, fontFamily: FontFamily.monoMedium, fontSize: FontSize.lg, color: Colors.text, letterSpacing: 3 },
  loadBtn: { minWidth: 72 },

})
