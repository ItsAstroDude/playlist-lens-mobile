import { useState, useCallback, useRef } from 'react'
import { getColors } from 'react-native-image-colors'
import { getCache, setCache, CacheKeys } from '@/utils/cache'
import { Colors, OwnAccent } from '@/constants/theme'
import { NO_SWATCH, fillGaps } from '@/utils/coverPalette'
import type { PlaylistPalette } from '@/types'

// ─── Fallback palette when extraction fails ───────────────────────────────────
const tidy = (p: PlaylistPalette) => fillGaps(p, OwnAccent.ui)
const FALLBACK = tidy({ primary: NO_SWATCH, secondary: NO_SWATCH, background: Colors.background, detail: NO_SWATCH })

export function usePalette() {
  const [palettes, setPalettes] = useState<Record<string, PlaylistPalette>>({})
  // Ref-based dedup: avoids stale closure from useCallback([palettes])
  // so concurrent extractions don't all miss the in-memory check.
  const resolvedRef = useRef<Record<string, PlaylistPalette>>({})

  const extract = useCallback(async (
    playlistId: string,
    imageUrl: string
  ): Promise<PlaylistPalette> => {
    // Return from ref cache first — always current, no stale closure
    if (resolvedRef.current[playlistId]) return resolvedRef.current[playlistId]

    // Try MMKV cache
    const saved = getCache<PlaylistPalette>(CacheKeys.playlistPalette(playlistId))
    if (saved) {
      const cached = tidy(saved)
      resolvedRef.current[playlistId] = cached
      setPalettes(prev => ({ ...prev, [playlistId]: cached }))
      return cached
    }

    if (!imageUrl) {
      resolvedRef.current[playlistId] = FALLBACK
      setPalettes(prev => ({ ...prev, [playlistId]: FALLBACK }))
      return FALLBACK
    }

    try {
      const result = await getColors(imageUrl, {
        fallback: NO_SWATCH,
        cache: true,
        key: playlistId,
      })

      let palette: PlaylistPalette

      if (result.platform === 'android') {
        palette = tidy({
          primary:    result.dominant     || NO_SWATCH,
          secondary:  result.average      || NO_SWATCH,
          background: result.darkVibrant  || NO_SWATCH,
          detail:     result.lightVibrant || NO_SWATCH,
        })
      } else if (result.platform === 'ios') {
        palette = tidy({
          primary:    result.primary    || NO_SWATCH,
          secondary:  result.secondary  || NO_SWATCH,
          background: result.background || NO_SWATCH,
          detail:     result.detail     || NO_SWATCH,
        })
      } else {
        palette = FALLBACK
      }

      resolvedRef.current[playlistId] = palette
      setCache(CacheKeys.playlistPalette(playlistId), palette)
      setPalettes(prev => ({ ...prev, [playlistId]: palette }))
      return palette

    } catch {
      resolvedRef.current[playlistId] = FALLBACK
      setPalettes(prev => ({ ...prev, [playlistId]: FALLBACK }))
      return FALLBACK
    }
  }, []) // stable — ref handles dedup, no dep on palettes state

  return { palettes, extract }
}
