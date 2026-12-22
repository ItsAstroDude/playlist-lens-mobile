import React, { forwardRef } from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { FontFamily } from '@/constants/theme'
import { ArtTile } from '@/components/ui/ArtTile'
import { ArtThumb } from '@/components/ui/ArtThumb'
import { periodTitle, type PeriodSummary } from '@/utils/listening'
import { fmtListen, type Palette } from '@/utils/story'
import { eraRange } from '@/utils/eras'
import type { YearExtras } from '@/utils/yearReview'

/** 2:3, like a print (20 × 30 cm). Captured at 3×: 1920 × 2880. */
export const POSTER_W = 640
export const POSTER_H = 960
const M = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

/** The year as a poster (2.0.60). Plain views, like ShareCard, so it captures reliably. */
export const YearPoster = forwardRef<View, { s: PeriodSummary; year: YearExtras; palette: Palette }>(function YearPoster({ s, year, palette }, ref) {
  const star = s.topArtists[0]
  const max = Math.max(...s.buckets, 1)
  const era = [...year.eras].sort((a, b) => b.ms - a.ms)[0]
  const foot = [
    era ? `The ${era.artist} era (${eraRange(era)})` : null,
    year.found[0] ? `Found ${year.found[0].name}` : null,
    year.streak && year.streak.length >= 3 ? `${year.streak.length} days in a row` : null,
  ].filter(Boolean).join('  ·  ')
  return (
    <View ref={ref} collapsable={false} style={styles.poster}>
      <LinearGradient colors={['#0d0b14', '#0d0b14', palette[0]]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      {star && <ArtTile kind="artist" name={star.name} size={420} letter={false} style={styles.photo} />}
      <LinearGradient colors={['rgba(13,11,20,0.35)', 'rgba(13,11,20,0.05)', 'rgba(13,11,20,1)']} locations={[0, 0.4, 1]} style={styles.photo} />

      <View style={styles.head}>
        <Text style={styles.brand}>playlist<Text style={{ color: palette[2] }}>.</Text>lens</Text>
        <Text style={styles.brandR}>my year in music</Text>
      </View>

      <View style={styles.title}>
        <Text style={styles.year} allowFontScaling={false}>{periodTitle(s)}</Text>
        <Text style={styles.totals}>{fmtListen(s.ms)} listened  ·  {s.plays.toLocaleString()} plays  ·  {s.artists.toLocaleString()} artists</Text>
      </View>

      <View style={styles.cols}>
        <View style={styles.col}>
          <Text style={styles.cap}>Artists</Text>
          {s.topArtists.slice(0, 5).map((a, i) => (
            <View key={a.name} style={styles.row}>
              <Text style={styles.rank}>{i + 1}</Text>
              <ArtThumb kind="artist" name={a.name} size={42} />
              <View style={styles.rowText}><Text style={styles.name} numberOfLines={1}>{a.name}</Text><Text style={styles.sub}>{fmtListen(a.ms)}</Text></View>
            </View>
          ))}
        </View>
        <View style={styles.col}>
          <Text style={styles.cap}>Songs</Text>
          {s.topTracks.slice(0, 5).map((t, i) => (
            <View key={t.name + i} style={styles.row}>
              <Text style={styles.rank}>{i + 1}</Text>
              <ArtThumb kind="track" name={t.name} artist={t.sub} size={42} />
              <View style={styles.rowText}><Text style={styles.name} numberOfLines={1}>{t.name}</Text><Text style={styles.sub} numberOfLines={1}>{t.sub}</Text></View>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.months}>
        {s.buckets.slice(0, 12).map((v, i) => (
          <View key={i} style={styles.month}>
            <View style={styles.barBox}><View style={[styles.bar, { height: `${Math.max(4, (v / max) * 100)}%`, backgroundColor: v === max ? palette[2] : 'rgba(255,255,255,0.35)' }]} /></View>
            {year.months[i] ? <ArtThumb kind="artist" name={year.months[i]!.artist} size={32} /> : <View style={styles.blank} />}
            <Text style={styles.monthL}>{M[i]}</Text>
          </View>
        ))}
      </View>
      {foot ? <Text style={styles.foot} numberOfLines={1} adjustsFontSizeToFit>{foot}</Text> : null}
    </View>
  )
})

const styles = StyleSheet.create({
  poster:  { width: POSTER_W, height: POSTER_H, backgroundColor: '#0d0b14', overflow: 'hidden', padding: 40 },
  photo:   { position: 'absolute', top: 0, left: 0, width: POSTER_W, height: 450, backgroundColor: 'transparent' },
  head:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand:   { fontFamily: FontFamily.syneBold, fontSize: 22, color: '#fff', letterSpacing: -0.7 },
  brandR:  { fontFamily: FontFamily.monoMedium, fontSize: 15, color: 'rgba(255,255,255,0.9)' },
  title:   { marginTop: 146 },
  year:    { fontFamily: FontFamily.syneBold, fontSize: 136, lineHeight: 168, color: '#fff', letterSpacing: -7 },
  totals:  { fontFamily: FontFamily.monoMedium, fontSize: 17, color: 'rgba(255,255,255,0.92)', marginTop: 4 },
  cols:    { flexDirection: 'row', gap: 28, marginTop: 28 },
  col:     { flex: 1, minWidth: 0, gap: 8 },
  cap:     { fontFamily: FontFamily.monoMedium, fontSize: 12, letterSpacing: 2.5, textTransform: 'uppercase', color: 'rgba(255,255,255,0.65)', marginBottom: 2 },
  row:     { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowText: { flex: 1, minWidth: 0 },
  rank:    { fontFamily: FontFamily.syneBold, fontSize: 15, color: 'rgba(255,255,255,0.55)', width: 16 },
  name:    { fontFamily: FontFamily.syneBold, fontSize: 16, color: '#fff', letterSpacing: -0.4 },
  sub:     { fontFamily: FontFamily.mono, fontSize: 12, color: 'rgba(255,255,255,0.75)' },
  months:  { flexDirection: 'row', justifyContent: 'space-between', marginTop: 28 },
  month:   { alignItems: 'center', width: 40, gap: 6 },
  barBox:  { height: 48, justifyContent: 'flex-end' },
  bar:     { width: 22, borderRadius: 5 },
  blank:   { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.08)' },
  monthL:  { fontFamily: FontFamily.monoMedium, fontSize: 11, color: 'rgba(255,255,255,0.7)' },
  foot:    { fontFamily: FontFamily.monoMedium, fontSize: 14, color: 'rgba(255,255,255,0.88)', textAlign: 'center', marginTop: 'auto' },
})
