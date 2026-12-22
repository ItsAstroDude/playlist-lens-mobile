import React from 'react'
import { Text, View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native'
import { Image } from 'expo-image'
import { ACCENTS, FontFamily, alpha } from '@/constants/theme'
import { useArtwork, type ArtKind } from '@/hooks/useArtwork'

/** A steady colour per name, for tiles without a picture. */
function tintFor(name: string): string {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return ACCENTS[h % ACCENTS.length].hex
}

/**
 * Design system — a big picture that fills its box (heroes, collages), where ArtThumb is
 * the small one for rows. No picture (yet, or artwork switched off): the name's first
 * letter on its own colour, so a collage never has holes. Always a dark surface.
 */
export const ArtTile = React.memo(function ArtTile({ kind, name, artist, size, letter = true, style }: {
  kind: ArtKind; name: string; artist?: string
  /** Roughly how big it shows, for the letter. */
  size: number
  /** Off when words sit over the picture: then it's just the colour. */
  letter?: boolean
  style?: StyleProp<ViewStyle>
}) {
  const url = useArtwork(kind, name, artist)
  const tint = tintFor(name)
  return (
    <View style={[styles.tile, style]}>
      <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: alpha(tint, 0.22) }]}>
        {letter && <Text style={[styles.letter, { color: tint, fontSize: Math.round(size * 0.36) }]} allowFontScaling={false}>
          {(name.trim().charAt(0) || '?').toUpperCase()}
        </Text>}
      </View>
      {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} recyclingKey={url} cachePolicy="memory-disk" /> : null}
    </View>
  )
})

const styles = StyleSheet.create({
  tile:   { overflow: 'hidden', backgroundColor: '#131315' },
  center: { alignItems: 'center', justifyContent: 'center' },
  letter: { fontFamily: FontFamily.syneBold, includeFontPadding: false },
})
