import React, { useCallback, useMemo, useState } from 'react'
import { View, Text, StyleSheet, ActivityIndicator, Pressable, Switch } from 'react-native'
import { router } from 'expo-router'
import { Colors, FontFamily, FontSize, Radius, Spacing, Type, alpha } from '@/constants/theme'
import { haptic } from '@/constants/animation'
import { Screen, ScreenHeader, EmptyState, ArtThumb, Button, Card, Chip, Icon, TrackRow } from '@/components/ui'
import { AddToQueueButton } from '@/components/queue/AddToQueueButton'
import { MIN_SONGS, saveSmart, smartAsync, type SmartList } from '@/utils/smartPlaylists'
import { updateSmart, useSmartSaved, type SmartSaved } from '@/utils/smartState'
import { addAllMessage, addManyToCart, cartFull } from '@/utils/queueCart'
import { useCachedStat } from '@/utils/sqlJob'
import { showToast } from '@/utils/dialog'
import { useAccent, liveStyles } from '@/utils/liveAccent'

/**
 * Smart playlists (2.0.60): your own listening as playlists, on Spotify in one tap.
 * Saving shows as done at once (the outbox sends it).
 */
export default function SmartScreen() {
  useAccent()
  const now = useMemo(() => new Date(), [])
  const { value: lists, loading } = useCachedStat('smart', () => smartAsync(now), [now])
  const saved = useSmartSaved()
  return (
    <Screen>
      <ScreenHeader title="smart playlists" subtitle="Made from what you play. Yours on Spotify in one tap" />
      {!lists && loading ? (
        <View style={styles.wait}><ActivityIndicator color={Colors.greenPrimary} /><Text style={Type.caption}>Picking songs…</Text></View>
      ) : !lists?.length ? (
        <EmptyState icon="list-outline" title="Not enough plays yet"
          body={`Each playlist needs at least ${MIN_SONGS} songs. Turn on listening tracking, or import your Spotify history in Rewind.`}
          actionLabel="Go to Rewind" onAction={() => router.push('/wrapped')} />
      ) : (
        <>
          {lists.map(l => <SmartCard key={l.id} l={l} saved={saved[l.id]} />)}
          <Text style={styles.foot}>
            “Every Monday” swaps in fresh songs the first time you open the app each week. Songs you added to the playlist yourself stay.
          </Text>
        </>
      )}
    </Screen>
  )
}

const PREVIEW = 8
function SmartCard({ l, saved }: { l: SmartList; saved?: SmartSaved }) {
  useAccent()
  const [open, setOpen] = useState(false)
  const same = !!saved?.uris && saved.uris.length === l.songs.length && saved.uris.every((u, i) => u === l.songs[i].uri)
  const waiting = !!saved && !saved.uris     // sent on its way, not on Spotify yet
  const save = useCallback(() => {
    haptic.success()
    saveSmart(l)
    showToast(saved ? `“${l.name}” updated` : `“${l.name}” saved to Spotify`, 'checkmark-circle')
  }, [l, saved])
  const queue = useCallback(() => {
    haptic.light()
    const added = addManyToCart(l.songs.map(({ uri, name, artist }) => ({ uri, name, artist })))
    showToast(addAllMessage(added, l.songs.length, cartFull()), added ? 'checkmark-circle' : 'information-circle-outline')
  }, [l])
  return (
    <Card padded>
      <Pressable style={styles.head} onPress={() => { haptic.light(); setOpen(v => !v) }} accessibilityRole="button"
        accessibilityState={{ expanded: open }} accessibilityLabel={`${l.title}, ${l.songs.length} songs. ${l.hint}`}>
        <View style={styles.mosaic}>
          {l.songs.slice(0, 4).map(s => <ArtThumb key={s.uri} kind="track" name={s.name} artist={s.artist} size={38} />)}
        </View>
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={2}>{l.title}</Text>
          <Text style={Type.caption} numberOfLines={3}>{l.hint}</Text>
          <Text style={styles.count}>{l.songs.length} songs</Text>
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={Colors.textMuted} />
      </Pressable>

      {open && (
        <View style={styles.songs}>
          {l.songs.slice(0, PREVIEW).map(s => (
            <TrackRow key={s.uri} title={s.name} sub={`${s.artist} · ${s.plays}×`} leading={<ArtThumb kind="track" name={s.name} artist={s.artist} />}
              trailing={<AddToQueueButton item={{ uri: s.uri, name: s.name, artist: s.artist }} />} />
          ))}
          {l.songs.length > PREVIEW && <Text style={styles.more}>+{l.songs.length - PREVIEW} more</Text>}
        </View>
      )}

      <View style={styles.actions}>
        {same || waiting ? (
          <View style={styles.done}><Icon name="checkmark-circle" size={16} color={Colors.greenPrimary} /><Text style={styles.doneText}>On your Spotify</Text></View>
        ) : (
          <Button size="sm" label={saved ? 'Update it' : 'Save to Spotify'} icon={saved ? 'refresh' : 'add'} onPress={save} />
        )}
        <Chip label="Queue all" icon="list-outline" onPress={queue} />
      </View>
      {saved && l.weekly && (
        <View style={styles.auto}>
          <View style={styles.text}>
            <Text style={styles.autoLabel}>Every Monday</Text>
            <Text style={Type.caption}>Keep it fresh with new songs each week</Text>
          </View>
          <Switch value={!!saved.auto} onValueChange={v => { haptic.light(); updateSmart(l.id, { auto: v }) }} accessibilityLabel={`Refresh ${l.title} every Monday`}
            trackColor={{ true: alpha(Colors.greenPrimary, 0.5), false: Colors.glassBorder }} thumbColor={saved.auto ? Colors.greenPrimary : Colors.textMuted} />
        </View>
      )}
    </Card>
  )
}

const styles = liveStyles(() => StyleSheet.create({
  wait:    { alignItems: 'center', gap: Spacing.sm, paddingVertical: Spacing['3xl'] },
  head:    { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  mosaic:  { width: 80, flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  text:    { flex: 1, minWidth: 0 },
  title:   { fontFamily: FontFamily.syneBold, fontSize: FontSize.lg, color: Colors.text, letterSpacing: -0.5 },
  count:   { fontFamily: FontFamily.monoMedium, fontSize: FontSize.sm, color: Colors.textSecondary, marginTop: 2 },
  songs:   { marginTop: Spacing.md },
  more:    { ...Type.caption, marginTop: Spacing.xs },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.md },
  done:    { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: Spacing.sm, minHeight: 36, borderRadius: Radius.full },
  doneText: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.sm, color: Colors.greenPrimary },
  auto:    { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginTop: Spacing.md, paddingTop: Spacing.md, borderTopWidth: 1, borderTopColor: Colors.glassBorder },
  autoLabel: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.base, color: Colors.text },
  foot:    { ...Type.caption, textAlign: 'center', paddingHorizontal: Spacing.lg },
}))
