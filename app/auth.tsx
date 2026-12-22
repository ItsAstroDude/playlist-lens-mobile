import React, { useEffect } from 'react'
import {
  View,
  Text,
  StyleSheet,
} from 'react-native'
import { router } from 'expo-router'
import { BlurView } from 'expo-blur'
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSpring,
  withTiming,
  withDelay,
  withSequence,
  Easing,
} from 'react-native-reanimated'
import { Colors, FontFamily, FontSize, Spacing, Type, GreenGlow } from '@/constants/theme'
import { Spring, haptic } from '@/constants/animation'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui/Button'
import { reduceMotionEnabled } from '@/utils/settings'
import { useLiveWindow } from '@/utils/liveWindow'
import { useAccent, liveStyles } from '@/utils/liveAccent'

export default function AuthScreen() {
  useAccent()
  const { login, isLoading, error } = useAuth()
  // The live window (the Flip's cover screen is short): the orb fits whichever screen.
  const { width, height } = useLiveWindow()
  const orbSize = Math.min(width * 0.9, height * 0.7)
  const orbBox = { width: orbSize, height: orbSize, borderRadius: orbSize / 2, top: height * 0.1 }

  // ── Orb animation (pulsing blurred green glow) ──
  const orbScale   = useSharedValue(1)
  const orbOpacity = useSharedValue(0.16)

  // ── Entrance animations ──
  const logoY       = useSharedValue(20)
  const logoOpacity = useSharedValue(0)
  const btnY        = useSharedValue(30)
  const btnOpacity  = useSharedValue(0)
  const tagY        = useSharedValue(20)
  const tagOpacity  = useSharedValue(0)

  useEffect(() => {
    // Reduce motion: everything simply appears, and the orb holds still.
    if (reduceMotionEnabled()) {
      logoY.value = 0; logoOpacity.value = 1
      tagY.value  = 0; tagOpacity.value  = 1
      btnY.value  = 0; btnOpacity.value  = 1
      return
    }

    // Orb pulse — breathes in and out on repeat
    orbScale.value = withRepeat(
      withSequence(
        withTiming(1.25, { duration: 2800, easing: Easing.inOut(Easing.ease) }),
        withTiming(1.0,  { duration: 2800, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    )
    orbOpacity.value = withRepeat(
      withSequence(
        withTiming(0.22, { duration: 2800, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.12, { duration: 2800, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    )

    // Staggered entrance
    logoY.value       = withDelay(200, withSpring(0, Spring.entrance))
    logoOpacity.value = withDelay(200, withTiming(1, { duration: 500 }))
    tagY.value        = withDelay(350, withSpring(0, Spring.entrance))
    tagOpacity.value  = withDelay(350, withTiming(1, { duration: 500 }))
    btnY.value        = withDelay(500, withSpring(0, Spring.entrance))
    btnOpacity.value  = withDelay(500, withTiming(1, { duration: 500 }))
  }, [])

  const orbStyle = useAnimatedStyle(() => ({
    transform:  [{ scale: orbScale.value }],
    opacity:    orbOpacity.value,
  }))
  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: logoY.value }],
    opacity:   logoOpacity.value,
  }))
  const tagStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: tagY.value }],
    opacity:   tagOpacity.value,
  }))
  const btnStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: btnY.value }],
    opacity:   btnOpacity.value,
  }))

  const handleLogin = async () => {
    haptic.medium()
    const success = await login()
    if (success) {
      haptic.success()
      router.replace('/(tabs)')
    }
  }

  return (
    <View style={styles.container}>
      {/* Pulsing green orb behind everything */}
      <Animated.View style={[styles.orb, orbBox, orbStyle]} pointerEvents="none">
        <BlurView intensity={80} tint="dark" style={[styles.orbBlur, { borderRadius: orbSize / 2 }]} />
      </Animated.View>

      {/* Logo */}
      <Animated.View style={[styles.logoWrap, logoStyle]}>
        <Text
          style={styles.logoText}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          playlist<Text style={styles.logoDot}>.</Text>lens
        </Text>
      </Animated.View>

      {/* Tagline */}
      <Animated.Text style={[styles.tagline, tagStyle]}>
        Look inside your playlists, relive your week,{'\n'}and keep every song you play.
      </Animated.Text>

      {/* Login button */}
      <Animated.View style={[styles.btnWrap, btnStyle]}>
        <Button
          label="Log in with Spotify"
          variant="spotify"
          onPress={handleLogin}
          loading={isLoading}
          size="lg"
          fullWidth
          accessibilityRole="button"
          accessibilityLabel="Log in with Spotify"
        />
        {error && (
          <Text style={styles.error} accessibilityRole="alert">{error}</Text>
        )}
      </Animated.View>

      {/* Subtle bottom note — what's stored where, in one honest line */}
      <Animated.Text style={[styles.note, tagStyle]}>
        Your stats stay on this phone. Server tracking is opt-in.
      </Animated.Text>
    </View>
  )
}


const styles = liveStyles(() => StyleSheet.create({
  container: {
    flex:            1,
    backgroundColor: Colors.background,
    alignItems:      'center',
    justifyContent:  'center',
    paddingHorizontal: Spacing['3xl'],
    gap:             Spacing['2xl'],
  },

  // Pulsing glow orb
  orb: {
    position:     'absolute',
    backgroundColor: Colors.greenPrimary,
    alignSelf:     'center',
    ...GreenGlow,
    shadowRadius:  80,
    shadowOpacity: 0.30,
  },
  orbBlur: {
    flex:         1,
  },

  // Logo
  logoWrap: { alignItems: 'center', alignSelf: 'stretch' },
  logoText: {
    fontFamily:    FontFamily.syneBold,
    fontSize:      44,
    color:         Colors.text,
    letterSpacing: -2,
    textAlign:     'center',
  },
  logoDot: { color: Colors.greenPrimary },

  // Tagline
  tagline: { ...Type.body, color: Colors.textMuted, textAlign: 'center', lineHeight: FontSize.base * 1.7, maxWidth: 300 },

  // Button
  btnWrap: {
    width:  '100%',
    gap:    Spacing.md,
    alignItems: 'center',
  },
  error: { ...Type.caption, fontSize: FontSize.sm, color: Colors.error, textAlign: 'center' },

  note: { ...Type.caption, position: 'absolute', bottom: Spacing['3xl'], left: Spacing['3xl'], right: Spacing['3xl'], textAlign: 'center' },
}))
