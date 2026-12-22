import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  View, Text, StyleSheet, Image, Pressable, Modal, FlatList, ActivityIndicator, TouchableOpacity,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Colors, FontFamily, FontSize, Spacing, Radius, alpha } from '@/constants/theme'
import { haptic } from '@/constants/animation'
import { usePlaylists, usePlaylistTracks } from '@/hooks/useSpotify'
import { AddToQueueButton } from './AddToQueueButton'
import { TrackRow } from '@/components/ui/TrackRow'
import { addManyToCart, addAllMessage, cartFull, pickSome, type QueueItem } from '@/utils/queueCart'
import { CacheKeys, readCache } from '@/utils/cache'
import { showToast } from '@/utils/dialog'
import type { SpotifyPlaylist, SpotifyTrack } from '@/types'
import { Icon } from '@/components/ui/Icon'
import { useAccent, liveStyles } from '@/utils/liveAccent'

const toItem = (t: SpotifyTrack): QueueItem | null =>
  t.uri && t.uri.startsWith('spotify:track:')
    ? { uri: t.uri, name: t.name, artist: t.artists.map(a => a.name).join(', '), image: t.album?.images?.[0]?.url }
    : null

/**
 * "From your playlists" (v1.5) — a horizontal strip of the user's playlists; tap one
 * to open its tracks and ＋ them (or ＋ all) into the queue cart. Lives on the Queue
 * tab between the cart and the rediscovery shelves. "+ 10 songs" under a cover queues a
 * random ten in one tap (2.0.58). `lead`: the queue is empty, so this opens the page, big.
 */
const QUICK = 10
export function PlaylistSongPicker({ lead = false }: { lead?: boolean }) {
  useAccent()
  const { data: playlists, fetch, status } = usePlaylists()
  const { fetch: fetchTracks } = usePlaylistTracks()
  const [chosen, setChosen] = useState<SpotifyPlaylist | null>(null)

  useEffect(() => { if (!playlists?.length) fetch() }, [])  // eslint-disable-line react-hooks/exhaustive-deps

  const list = playlists ?? []

  // One tap, ten songs. Saved tracks are used however old, so it's instant for any
  // playlist you've opened before; otherwise they're fetched first.
  const [busy, setBusy] = useState<string | null>(null)
  const quickAdd = async (pl: SpotifyPlaylist) => {
    if (busy) return
    haptic.light()
    let tracks = readCache<SpotifyTrack[]>(CacheKeys.playlistTracks(pl.id))?.data ?? null
    if (!tracks) {
      setBusy(pl.id)
      tracks = await fetchTracks(pl.id)
      setBusy(null)
    }
    if (!tracks) { haptic.warning(); showToast(`Couldn’t load “${pl.name}”. Try again in a moment.`, 'alert-circle-outline'); return }
    const items = tracks.map(toItem).filter(Boolean) as QueueItem[]
    const some = pickSome(items, QUICK)
    const n = addManyToCart(some)
    n ? haptic.success() : haptic.light()
    showToast(n ? `Added ${n} ${n === 1 ? 'song' : 'songs'} from “${pl.name}”` : addAllMessage(0, items.length, cartFull()), n ? 'checkmark-circle' : 'information-circle-outline')
  }
  const size = lead ? 148 : 104

  return (
    <View style={styles.card}>
      <View style={styles.cardSpecular} />
      <Text style={styles.title} accessibilityRole="header">{lead ? 'Start with a playlist' : 'From your playlists'}</Text>
      <Text style={styles.sub}>{lead ? 'Queue ten random songs in one tap, or tap a cover to choose' : 'Ten random songs in one tap, or tap a cover to choose'}</Text>

      {list.length ? (
        <FlatList
          horizontal
          data={list}
          extraData={busy}
          keyExtractor={p => p.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.strip}
          renderItem={({ item }) => {
            const thumb = item.images?.[0]?.url
            return (
              <View style={{ width: size }}>
                <Pressable onPress={() => { haptic.light(); setChosen(item) }} accessibilityRole="button" accessibilityLabel={`Choose songs from ${item.name}`}
                  style={({ pressed }) => pressed && { opacity: 0.8 }}>
                  {thumb
                    ? <Image source={{ uri: thumb }} style={[styles.plThumb, { width: size, height: size }]} />
                    : <View style={[styles.plThumb, styles.plThumbEmpty, { width: size, height: size }]}><Icon name="musical-notes" style={styles.plThumbGlyph} /></View>}
                  <Text style={styles.plName} numberOfLines={1}>{item.name}</Text>
                </Pressable>
                <Pressable onPress={() => quickAdd(item)} disabled={busy !== null} hitSlop={{ top: 4, bottom: 8 }}
                  style={({ pressed }) => [styles.quick, lead && styles.quickLead, (pressed || (busy !== null && busy !== item.id)) && { opacity: 0.6 }]}
                  accessibilityRole="button" accessibilityLabel={`Add ${QUICK} songs from ${item.name}`} accessibilityState={{ busy: busy === item.id }}>
                  {busy === item.id
                    ? <ActivityIndicator size="small" color={lead ? Colors.background : Colors.greenPrimary} style={styles.quickBusy} />
                    : <><Icon name="add" size={14} color={lead ? Colors.background : Colors.greenPrimary} /><Text style={[styles.quickText, lead && { color: Colors.background }]}>{QUICK} songs</Text></>}
                </Pressable>
              </View>
            )
          }}
        />
      ) : (
        <Text style={styles.empty}>{status === 'loading' ? 'Loading your playlists…' : 'No playlists found.'}</Text>
      )}

      {chosen && <TrackPickerModal playlist={chosen} onClose={() => setChosen(null)} />}
    </View>
  )
}

function TrackPickerModal({ playlist, onClose }: { playlist: SpotifyPlaylist; onClose: () => void }) {
  useAccent()
  const insets = useSafeAreaInsets()
  const { data: tracks, fetch, status } = usePlaylistTracks()
  useEffect(() => { fetch(playlist.id) }, [playlist.id])  // eslint-disable-line react-hooks/exhaustive-deps

  const items = ((tracks ?? []).map(toItem).filter(Boolean) as QueueItem[])
  // Inline feedback — this sheet is a native <Modal>, which would cover the root toast.
  const [note, setNote] = useState<string | null>(null)
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const flash = useCallback((msg: string) => {
    if (noteTimer.current) clearTimeout(noteTimer.current)
    setNote(msg)
    noteTimer.current = setTimeout(() => setNote(null), 2600)
  }, [])
  useEffect(() => () => { if (noteTimer.current) clearTimeout(noteTimer.current) }, [])

  const addAll = () => {
    const n = addManyToCart(items)
    n ? haptic.success() : haptic.light()
    flash(addAllMessage(n, items.length, cartFull()))
  }

  return (
    <Modal animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose} />
      <View style={[styles.modalSheet, { paddingBottom: insets.bottom + Spacing.md }]}>
        <View style={styles.modalHandle} />
        <View style={styles.modalHead}>
          <Text style={styles.modalTitle} numberOfLines={1}>{playlist.name}</Text>
          {items.length > 0 && (
            <TouchableOpacity
              style={styles.addAll} onPress={addAll} hitSlop={6}
              accessibilityRole="button" accessibilityLabel={`Add all ${items.length} tracks to queue`}
            >
              <Text style={styles.addAllText}><Icon name="add" inline style={styles.addAllText} /> all</Text>
            </TouchableOpacity>
          )}
        </View>
        {note && <Text style={styles.note} accessibilityLiveRegion="polite">{note}</Text>}

        {status === 'loading' ? (
          <View style={styles.loading}><ActivityIndicator color={Colors.greenPrimary} /></View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={it => it.uri}
            contentContainerStyle={styles.modalList}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <TrackRow title={item.name} sub={item.artist} image={item.image} trailing={<AddToQueueButton item={item} onFeedback={flash} />} />
            )}
            ListEmptyComponent={<Text style={[styles.empty, { paddingHorizontal: Spacing.lg }]}>No playable tracks here.</Text>}
          />
        )}
      </View>
    </Modal>
  )
}

const styles = liveStyles(() => StyleSheet.create({
  card: { backgroundColor: Colors.glass, borderWidth: 1, borderColor: Colors.glassBorder, borderRadius: Radius.lg, overflow: 'hidden', padding: Spacing.lg },
  cardSpecular: { position: 'absolute', top: 0, left: 0, right: 0, height: 1, backgroundColor: Colors.glassHighlight },
  title: { fontFamily: FontFamily.syneBold, fontSize: FontSize.lg, color: Colors.text, letterSpacing: -0.5 },
  sub: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted, marginTop: 2 },

  strip: { gap: Spacing.md, paddingTop: Spacing.md },
  quick: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, height: 32, marginTop: Spacing.sm, borderRadius: Radius.full, borderWidth: 1, borderColor: alpha(Colors.greenPrimary, 0.4), backgroundColor: alpha(Colors.greenPrimary, 0.1) },
  quickLead: { backgroundColor: Colors.greenPrimary, borderColor: Colors.greenPrimary, height: 36 },
  quickText: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.sm, color: Colors.greenPrimary },
  quickBusy: { transform: [{ scale: 0.8 }] },
  plThumb: { borderRadius: Radius.md, backgroundColor: Colors.glass },
  plThumbEmpty: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.glassBorder },
  plThumbGlyph: { fontFamily: FontFamily.mono, fontSize: FontSize.lg, color: Colors.textMuted },
  plName: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: Spacing.xs, lineHeight: FontSize.xs * 1.3 },
  empty: { fontFamily: FontFamily.mono, fontSize: FontSize.sm, color: Colors.textMuted, marginTop: Spacing.sm },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  modalSheet: { backgroundColor: Colors.sheet, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl, borderTopWidth: 1, borderColor: Colors.glassBorder, maxHeight: '78%', paddingTop: Spacing.sm },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.glassBorder, alignSelf: 'center', marginBottom: Spacing.md },
  modalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm, paddingHorizontal: Spacing.lg, marginBottom: Spacing.sm },
  modalTitle: { flex: 1, fontFamily: FontFamily.syneBold, fontSize: FontSize.lg, color: Colors.text, letterSpacing: -0.5 },
  addAll: { borderWidth: 1, borderColor: alpha(Colors.greenPrimary, 0.4), borderRadius: Radius.full, paddingVertical: 6, paddingHorizontal: Spacing.md, backgroundColor: alpha(Colors.greenPrimary, 0.1) },
  note: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.greenPrimary, paddingHorizontal: Spacing.lg, marginTop: -Spacing.xs, marginBottom: Spacing.sm },
  addAllText: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.xs, color: Colors.greenPrimary },
  loading: { paddingVertical: Spacing['3xl'], alignItems: 'center' },
  modalList: { paddingBottom: 20, paddingHorizontal: Spacing.lg },

}))
