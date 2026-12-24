import React, { useCallback, useState } from 'react'
import { View, StyleSheet, type LayoutChangeEvent } from 'react-native'
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg'
import Animated, {
  Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming, type SharedValue,
} from 'react-native-reanimated'
import { useFocusEffect } from 'expo-router'
import { Colors, Spacing } from '@/constants/theme'
import { useMotionReduced } from '@/components/motion/reduced'
import { garland, isFestive, type Bulb } from '@/utils/festive'

const TWINKLE_MS = 5200

/**
 * A string of lights across the top of Home's big card, until the end of 1 January 2027
 * (utils/festive). Decoration only: it never takes a touch and screen readers skip it.
 *
 * Cheap on purpose: one clock drives every bulb, it runs only while Home is on screen,
 * and with Reduce motion the bulbs simply stay lit.
 */
export function FestiveLights() {
  const [on, setOn] = useState(isFestive)
  const [width, setWidth] = useState(0)
  const still = useMotionReduced()
  const clock = useSharedValue(0)

  // Asked again each time Home comes back, so the lights go out by themselves after New Year.
  useFocusEffect(useCallback(() => {
    const live = isFestive()
    setOn(live)
    if (!live || still) return
    clock.value = 0
    clock.value = withRepeat(withTiming(1, { duration: TWINKLE_MS, easing: Easing.linear }), -1, false)
    return () => cancelAnimation(clock)
  }, [still, clock]))

  const onLayout = useCallback((e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width)), [])
  if (!on) return null

  const g = width > 0 ? garland(width, 3, 3, SPACE) : null
  return (
    <View style={styles.space} pointerEvents="none"
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.wrap} onLayout={onLayout}>
      {g && (
        <>
          <Svg width={width} height={HEIGHT} style={StyleSheet.absoluteFill}>
            <Path d={g.path} stroke={Colors.text} strokeOpacity={0.32} strokeWidth={1} fill="none" />
            {g.hooks.map((x, i) => <Circle key={i} cx={Math.min(Math.max(x, 2), width - 2)} cy={1.5} r={1.5} fill={Colors.text} fillOpacity={0.45} />)}
          </Svg>
          {g.bulbs.map((b, i) => <Light key={i} bulb={b} clock={clock} still={still} />)}
        </>
      )}
      </View>
    </View>
  )
}

function Light({ bulb, clock, still }: { bulb: Bulb; clock: SharedValue<number>; still: boolean }) {
  const phase = bulb.phase
  const glow = useAnimatedStyle(() => {
    if (still) return { opacity: 1 }
    // A slow breath between half and full brightness, each bulb at its own point in it.
    const s = 0.5 + 0.5 * Math.sin(2 * Math.PI * (clock.value + phase))
    return { opacity: 0.45 + 0.55 * s }
  }, [still, phase])
  return (
    <Animated.View style={[styles.light, { left: bulb.x - GLOW / 2, top: bulb.y - 1, transform: [{ rotate: `${bulb.angle}deg` }] }, glow]}>
      <Svg width={GLOW} height={GLOW} style={styles.glow}>
        <Defs>
          <RadialGradient id="g" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={bulb.color} stopOpacity={0.75} />
            <Stop offset="1" stopColor={bulb.color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={GLOW / 2} cy={GLOW / 2} r={GLOW / 2} fill="url(#g)" />
      </Svg>
      <View style={styles.cap} />
      <View style={[styles.bulb, { backgroundColor: bulb.color }]} />
    </Animated.View>
  )
}

// A strip above the card (only while the lights are up); the wire's lowest points touch
// the card's top edge, so the bulbs hang over it, clear of the card's top row.
const SPACE = 10
const HEIGHT = 30
const GLOW = 24
const BULB_W = 7
const BULB_H = 10

const styles = StyleSheet.create({
  space: { height: SPACE, marginHorizontal: Spacing.lg, zIndex: 2 },
  wrap:  { position: 'absolute', top: 0, left: 0, right: 0, height: HEIGHT },
  // Turns about the clip on the wire, so a tilted bulb still hangs from it.
  light: { position: 'absolute', width: GLOW, height: GLOW, alignItems: 'center', transformOrigin: 'top' },
  glow:  { position: 'absolute', top: -3 },
  cap:   { width: 5, height: 3, borderRadius: 1, backgroundColor: 'rgba(60,60,70,0.95)' },
  bulb:  { width: BULB_W, height: BULB_H, borderRadius: BULB_W / 2 },
})
