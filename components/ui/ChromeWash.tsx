import React, { useEffect, useRef } from 'react'
import { StyleSheet } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import Animated, { FadeIn } from 'react-native-reanimated'
import { Colors, activeThemeMode, isBlackTheme } from '@/constants/theme'
import { useNowPlayingSelect } from '@/hooks/useNowPlaying'
import { useTint } from '@/utils/liquidTint'
import { chromeTint, type ChromeTint } from '@/utils/chromeTint'
import { useMotionReduced } from '@/components/motion/reduced'

const IDLE: ChromeTint = { from: '#000000', to: '#000000', highlight: Colors.greenPrimary }

/** The floating bars' colours for the playing song. The cover screen's strip is dark in every theme. */
export function useChromeTint(alwaysDark = false): ChromeTint {
  const tint = useTint()
  // True black with nothing playing: a black bar, and your accent on the open tab.
  const idle = useNowPlayingSelect(np => isBlackTheme && !(np?.is_playing && np.item))
  return React.useMemo(() => (idle ? IDLE : chromeTint(tint, !alwaysDark && activeThemeMode() === 'light')), [tint, alwaysDark, idle])
}

/** Fills a floating bar with the song's colours; a new song's fade in over the last one's. */
export function ChromeWash({ alwaysDark }: { alwaysDark?: boolean }) {
  const c = useChromeTint(alwaysDark)
  const reduced = useMotionReduced()
  const last = useRef(c)
  const before = last.current
  useEffect(() => {
    const t = setTimeout(() => { last.current = c }, 1000)
    return () => clearTimeout(t)
  }, [c])
  return (
    <>
      <Wash c={before} />
      <Animated.View key={c.from + c.to} entering={reduced || before === c ? undefined : FadeIn.duration(900)} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Wash c={c} />
      </Animated.View>
    </>
  )
}

function Wash({ c }: { c: ChromeTint }) {
  // Solid, so the list behind doesn't show through the icons.
  return <LinearGradient pointerEvents="none" colors={[c.from, c.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
}
