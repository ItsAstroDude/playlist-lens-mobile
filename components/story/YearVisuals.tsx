import React, { useState } from 'react'
import { View, Text, StyleSheet } from 'react-native'
import { FontFamily, Spacing } from '@/constants/theme'
import { RackFocus } from '@/components/motion'
import { ArtThumb, Icon } from '@/components/ui'
import type { StorySlide } from '@/utils/story'

/**
 * The year in review's own pictures (2.0.60): twelve months of faces, eras as a line you
 * can follow, and the moments. Sized from the space they get (the cover screen is short).
 */

const GAP = Spacing.md
const NAME_H = 34

/** Twelve faces, one a month. Three across, or six where it's wide and short. */
export function StoryMonths({ months }: { months: NonNullable<StorySlide['months']> }) {
  const [box, setBox] = useState({ w: 0, h: 0 })
  const cols = box.h && box.h < 330 ? 6 : 3
  const rows = Math.ceil(months.length / cols)
  const size = Math.floor(Math.min(92, (box.w - GAP * (cols - 1)) / cols, (box.h - GAP * (rows - 1)) / rows - NAME_H))
  return (
    <View style={styles.fill} onLayout={e => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size > 0 && Array.from({ length: rows }, (_, r) => (
        <View key={r} style={styles.monthRow}>
          {months.slice(r * cols, (r + 1) * cols).map((m, k) => (
            <RackFocus key={m.label} index={r * cols + k + 1} step={55} style={styles.month}>
              {m.artist
                ? <ArtThumb kind="artist" name={m.artist} size={size} />
                : <View style={[styles.none, { width: size, height: size, borderRadius: size / 2 }]} />}
              <Text style={styles.monthLabel}>{m.label}</Text>
              <Text style={styles.monthName} numberOfLines={1}>{m.artist ?? '–'}</Text>
            </RackFocus>
          ))}
        </View>
      ))}
    </View>
  )
}

const ERA_ROW = 76
/** The year's eras down a line, in the order they happened. */
export function StoryEras({ eras }: { eras: NonNullable<StorySlide['eras']> }) {
  const [h, setH] = useState(0)
  const shown = eras.slice(0, h ? Math.max(1, Math.floor(h / ERA_ROW)) : 0)
  return (
    <View style={styles.fill} onLayout={e => setH(e.nativeEvent.layout.height)}>
      {shown.map((e, k) => (
        <RackFocus key={`${e.artist}-${e.range}`} index={k + 1} step={120}>
          <View style={styles.era}>
            {k < shown.length - 1 && <View style={styles.eraLine} />}
            <ArtThumb kind="artist" name={e.artist} size={56} />
            <View style={styles.text}>
              <Text style={styles.name} numberOfLines={1}>{e.artist}</Text>
              <Text style={styles.sub} numberOfLines={1}>{e.range}</Text>
            </View>
            <Text style={styles.value}>{e.value}</Text>
          </View>
        </RackFocus>
      ))}
    </View>
  )
}

const MOMENT_ROW = 78
export function StoryMoments({ moments }: { moments: NonNullable<StorySlide['moments']> }) {
  const [h, setH] = useState(0)
  return (
    <View style={styles.fill} onLayout={e => setH(e.nativeEvent.layout.height)}>
      {moments.slice(0, h ? Math.max(1, Math.floor(h / MOMENT_ROW)) : 0).map((m, k) => (
        <RackFocus key={m.big + k} index={k + 1} step={120}>
          <View style={styles.moment}>
            <View style={styles.dot}><Icon name={m.icon} size={18} color="#fff" /></View>
            <View style={styles.text}>
              <Text style={styles.momentBig} numberOfLines={1}>{m.big}</Text>
              <Text style={styles.sub} numberOfLines={2}>{m.text}</Text>
            </View>
          </View>
        </RackFocus>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  fill:       { flex: 1, justifyContent: 'center' },
  monthRow:   { flexDirection: 'row', justifyContent: 'space-between', gap: GAP, marginBottom: GAP },
  month:      { flex: 1, alignItems: 'center', minWidth: 0 },
  none:       { backgroundColor: 'rgba(255,255,255,0.1)' },
  monthLabel: { fontFamily: FontFamily.syneBold, fontSize: 12, lineHeight: 16, color: '#fff', marginTop: 4 },
  monthName:  { fontFamily: FontFamily.mono, fontSize: 10.5, lineHeight: 14, color: 'rgba(255,255,255,0.78)', maxWidth: '100%' },
  era:        { height: ERA_ROW, flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  eraLine:    { position: 'absolute', left: 27, top: ERA_ROW / 2, height: ERA_ROW, width: 2, backgroundColor: 'rgba(255,255,255,0.35)' },
  text:       { flex: 1, minWidth: 0 },
  name:       { fontFamily: FontFamily.syneBold, fontSize: 17, color: '#fff', letterSpacing: -0.4 },
  sub:        { fontFamily: FontFamily.mono, fontSize: 12.5, lineHeight: 17, color: 'rgba(255,255,255,0.82)' },
  value:      { fontFamily: FontFamily.monoMedium, fontSize: 13, color: '#fff' },
  moment:     { height: MOMENT_ROW, flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  dot:        { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  momentBig:  { fontFamily: FontFamily.syneBold, fontSize: 20, color: '#fff', letterSpacing: -0.6 },
})
