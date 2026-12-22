import React, { useCallback, useEffect, useState } from 'react'
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { router, useFocusEffect } from 'expo-router'
import { Image } from 'expo-image'
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withTiming, withDelay } from 'react-native-reanimated'
import {
  Colors, FontFamily, FontSize, Spacing, Radius, Type, alpha,
  activeAccentId, activeFontId, activeThemeMode, wallpaperMoved,
} from '@/constants/theme'
import { BackButton } from '@/components/ui/BackButton'
import { useIsCover } from '@/hooks/useScreen'
import { useBottomGutter } from '@/hooks/useCoverClearance'
import { LiquidBackground } from '@/components/motion/LiquidBackground'
import { Icon } from '@/components/ui/Icon'
import { Section, ListRow as SettingRow, ToggleRow } from '@/components/ui'
import { Spring, haptic } from '@/constants/animation'
import { useAuth } from '@/hooks/useAuth'
import { clearCaches } from '@/utils/cache'
import {
  hapticsEnabled, setHapticsEnabled,
  reduceMotionEnabled, setReduceMotionEnabled,
  artworkEnabled, setArtworkEnabled,
  tributeEnabled, setTributeEnabled,
  getAccentId, getFontId, getThemeMode, getNavbarStyle, launchNavbarStyle,
  errorReportsEnabled, setErrorReportsEnabled,
} from '@/utils/settings'
import { dropPendingErrors } from '@/utils/errorReport'

const PRIVACY_POLICY_URL = 'https://playlist-lens-mobile.onrender.com/privacy'
import { notificationsEnabled, setNotificationsEnabled, sendTestNotification } from '@/utils/notifications'
import { clearWrappedStats } from '@/hooks/useWrapped'
import { loadArtReports } from '@/hooks/useArtwork'
import { checkForUpdate, applyUpdate, otaEnabled, currentUpdateLabel } from '@/utils/updates'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { emitOpenTutorial, emitOpenWhatsNew } from '@/utils/overlayEvents'
import { appVersion, nativeVersion } from '@/utils/version'
import { showDialog, confirmDialog, showToast } from '@/utils/dialog'
import {
  fetchTrackingStatus, enrollTracking, unenrollTracking, syncTrackedPlays, trackingEnrolled,
  type TrackingStatus,
} from '@/utils/tracking'
import type { SpotifyUser } from '@/types'
import { useSparkMode, setSparkMode, nextSparkMode } from '@/components/spark'
import { backupStatus, onBackupStatus, backupAgo } from '@/utils/backup'
import { useAccent, liveStyles } from '@/utils/liveAccent'

/** The saved theme, and whether it's waiting for a restart. */
function readLook() {
  const mode = getThemeMode()
  return {
    label: mode === 'black' ? 'Black' : mode === 'light' ? 'Light' : 'Dark',
    dirty: mode !== activeThemeMode() || getAccentId() !== activeAccentId() || getFontId() !== activeFontId() || getNavbarStyle() !== launchNavbarStyle() || wallpaperMoved(),
  }
}

// ─── Profile card — who's connected, on what plan ──────────────────────────────
function ProfileCard({ me, onReconnect, reconnectMsg }: {
  me: SpotifyUser | null; onReconnect: () => void; reconnectMsg: string | null
}) {
  useAccent()
  const avatar = me?.images?.[0]?.url
  const initial = (me?.display_name || '?').trim().charAt(0).toUpperCase()
  const plan = me?.product === 'premium' ? 'Premium' : me?.product ? 'Free' : null
  return (
    <View style={styles.profile}>
      <View style={styles.cardSpecular} />
      {avatar
        ? <Image source={{ uri: avatar }} style={styles.avatar} contentFit="cover" transition={150} />
        : <View style={[styles.avatar, styles.avatarEmpty]}><Text style={styles.avatarInitial}>{initial}</Text></View>}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.profileName} numberOfLines={1}>{me?.display_name || (me ? 'Spotify user' : 'Loading…')}</Text>
        <View style={styles.profileMeta}>
          <Icon name="checkmark-circle" size={12} color={Colors.greenPrimary} />
          <Text style={styles.profileMetaText}>Connected</Text>
          {plan && <View style={[styles.planChip, plan === 'Premium' && styles.planChipPremium]}>
            <Text style={[styles.planText, plan === 'Premium' && styles.planTextPremium]}>{plan}</Text>
          </View>}
        </View>
      </View>
      <TouchableOpacity
        style={styles.reconnectBtn} onPress={onReconnect} activeOpacity={0.75} hitSlop={6}
        accessibilityRole="button" accessibilityLabel="Reconnect Spotify"
        accessibilityHint="Re-runs the Spotify sign-in to pick up new permissions"
      >
        <Icon name="sync" size={14} color={Colors.greenPrimary} />
        <Text style={styles.reconnectText}>{reconnectMsg ?? 'Reconnect'}</Text>
      </TouchableOpacity>
    </View>
  )
}

// ─── Screen ───────────────────────────────────────────────────────────────────
export default function SettingsScreen() {
  useAccent()
  const { login, logout, getMe } = useAuth()

  const [haptics, setHaptics]           = useState(hapticsEnabled())
  const [reduceMotion, setReduceMotion] = useState(reduceMotionEnabled())
  const [artwork, setArtwork]           = useState(artworkEnabled())
  const [tribute, setTribute]           = useState(tributeEnabled())
  const [crashReports, setCrashReports] = useState(errorReportsEnabled())
  const sparkMode = useSparkMode()
  const [notifs, setNotifs]             = useState(notificationsEnabled())
  const [notifTested, setNotifTested]   = useState(false)
  const [me, setMe]                     = useState<SpotifyUser | null>(null)
  const [cacheCleared, setCacheCleared] = useState(false)
  // Backup & restore (2.0.47): when you last backed up, live.
  const [backup, setBackup] = useState(backupStatus)
  useEffect(() => onBackupStatus(() => setBackup(backupStatus())), [])
  const [wrappedCleared, setWrappedCleared] = useState(false)
  const [updateMsg, setUpdateMsg]       = useState<string | null>(null)
  const [showRestart, setShowRestart]   = useState(false)
  const flaggedCount = loadArtReports().length

  // Appearance has its own page (2.0.58). Re-read when you come back from it.
  const [look, setLook] = useState(readLook)
  useFocusEffect(useCallback(() => { setLook(readLook()) }, []))

  useEffect(() => { getMe().then(setMe) }, [])

  // ── Listening tracking (v1.8) — server saves every play hourly ──
  const [track, setTrack]         = useState<TrackingStatus | null>(null)
  const [trackOn, setTrackOn]     = useState(trackingEnrolled())
  const [trackBusy, setTrackBusy] = useState(false)
  const refreshTrack = () =>
    fetchTrackingStatus().then(s => { setTrack(s); setTrackOn(!!s.enrolled) }).catch(() => {})
  useEffect(() => { refreshTrack() }, [])

  const trackHint = (() => {
    if (trackBusy) return 'Working…'
    if (track && !track.available) return 'Not switched on for this server yet'
    if (!trackOn) return 'Saves every play hourly — even with the app closed — for real weekly stats'
    if (track?.status === 'paused') return 'Paused — Spotify stopped accepting the sign-in. Reconnect, then turn this off and on.'
    const since = track?.enrolled_at ? new Date(track.enrolled_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null
    const n = track?.plays ?? 0
    return `${since ? `Since ${since} · ` : ''}${n.toLocaleString()} ${n === 1 ? 'play' : 'plays'} saved`
  })()

  const onToggleTracking = (v: boolean) => {
    haptic.light()
    if (v) {
      confirmDialog({
        glyph: 'pulse', title: 'Track your listening?', confirmLabel: 'Turn on',
        message: 'Spotify only remembers your last 50 plays. With tracking on, the playlist.lens server saves them every hour — even when the app is closed — so weekly and monthly stats are complete. Your Spotify sign-in is stored encrypted, and turning this off deletes it along with every saved play.',
        onConfirm: async () => {
          setTrackBusy(true)
          try {
            const r = await enrollTracking()
            setTrackOn(true)
            showToast(`Tracking on — ${r.backfilled} recent ${r.backfilled === 1 ? 'play' : 'plays'} saved`, 'pulse')
          } catch (e: any) {
            showDialog({ glyph: 'alert-circle-outline', title: 'Couldn’t turn on tracking', message: e?.message ?? 'Try again in a moment.' })
          } finally {
            setTrackBusy(false); refreshTrack()
          }
        },
      })
    } else {
      confirmDialog({
        glyph: 'trash-outline', destructive: true, confirmLabel: 'Turn off & delete',
        title: 'Turn off tracking?',
        message: 'The server stops saving your plays and deletes your stored sign-in and every play it saved. Stats already on this phone stay.',
        onConfirm: async () => {
          setTrackBusy(true)
          try {
            await unenrollTracking()
            setTrackOn(false)
            showToast('Tracking off — server data deleted', 'trash-outline')
          } catch (e: any) {
            showDialog({ glyph: 'alert-circle-outline', title: 'Couldn’t turn off tracking', message: e?.message ?? 'Try again in a moment.' })
          } finally {
            setTrackBusy(false); refreshTrack()
          }
        },
      })
    }
  }

  const onSyncNow = async () => {
    haptic.light()
    setTrackBusy(true)
    try {
      const n = await syncTrackedPlays()
      showToast(n ? `Synced ${n} new ${n === 1 ? 'play' : 'plays'}` : 'Already up to date', 'checkmark-circle')
    } catch {
      showToast('Couldn’t sync — try again in a moment', 'cloud-offline-outline')
    } finally {
      setTrackBusy(false); refreshTrack()
    }
  }

  const onToggleHaptics = (v: boolean) => {
    setHaptics(v)
    setHapticsEnabled(v)
    if (v) haptic.light()
  }

  const onToggleReduceMotion = (v: boolean) => {
    setReduceMotion(v)
    setReduceMotionEnabled(v)
    haptic.light()
  }

  const onToggleArtwork = (v: boolean) => {
    setArtwork(v)
    setArtworkEnabled(v)
    haptic.light()
  }

  const onToggleCrashReports = (v: boolean) => {
    setCrashReports(v)
    setErrorReportsEnabled(v)
    if (!v) dropPendingErrors()   // unsent ones never leave the phone
    haptic.light()
    showToast(v ? 'Crash reports on' : 'Crash reports off', v ? 'bug-outline' : 'eye-off-outline')
  }

  // Logging out only clears the phone. With tracking on, the server would keep saving
  // plays with the stored sign-in, so ask what the user wants instead of guessing.
  const onLogout = () => {
    if (!trackOn) { logout(); return }
    showDialog({
      glyph: 'pulse', title: 'Log out',
      message: 'Listening tracking is on. If you keep it, the server keeps saving your plays while you’re logged out. If you stop it, the server deletes your stored sign-in and every saved play.',
      cancelLabel: 'Cancel',
      altLabel: 'Keep tracking',
      confirmLabel: 'Stop tracking', destructive: true,
      onAlt: () => { logout() },
      onConfirm: async () => {
        setTrackBusy(true)
        try {
          await unenrollTracking()
          await logout()
        } catch (e: any) {
          setTrackBusy(false)
          showDialog({ glyph: 'alert-circle-outline', title: 'Couldn’t turn off tracking',
            message: `${e?.message ?? 'Try again in a moment.'} You’re still logged in, so you can try again.` })
        }
      },
    })
  }

  const onToggleTribute = (v: boolean) => {
    setTribute(v)
    setTributeEnabled(v)
    haptic.light()
  }

  // Permission denied at the OS level — offer a one-tap jump to the app's settings page.
  const notificationsOffDialog = (why: string) => showDialog({
    glyph: 'notifications-off-outline', title: 'Notifications are off',
    message: `Allow notifications for playlist.lens in your phone settings ${why}.`,
    confirmLabel: 'Open settings', cancelLabel: 'Not now',
    onConfirm: () => { Linking.openSettings().catch(() => {}) },
  })

  // Recap notifications — turning on asks OS permission; reverts if it's denied.
  const onToggleNotifications = async (v: boolean) => {
    haptic.light()
    setNotifs(v)
    const result = await setNotificationsEnabled(v)
    if (result !== v) {
      setNotifs(result)
      if (v && !result) {
        notificationsOffDialog('to get recap nudges')
      }
    }
  }

  const onTestNotification = async () => {
    haptic.light()
    const ok = await sendTestNotification()
    if (ok) {
      if (!notifs) setNotifs(true)   // permission just granted via the test
      setNotifTested(true)
      setTimeout(() => setNotifTested(false), 3000)
    } else {
      notificationsOffDialog('to receive a test')
    }
  }

  const onClearWrapped = () => {
    confirmDialog({
      glyph: 'trash-outline', destructive: true, confirmLabel: 'Clear',
      title: 'Clear imported history?',
      message: 'Removes the plays you imported from Spotify and their stats. Plays tracked by playlist.lens stay, and you can import again anytime.',
      onConfirm: () => {
        clearWrappedStats()
        setWrappedCleared(true)
        setTimeout(() => setWrappedCleared(false), 2500)
      },
    })
  }

  const onCheckUpdates = async () => {
    if (!otaEnabled()) { setUpdateMsg('Not in this build'); setTimeout(() => setUpdateMsg(null), 2500); return }
    haptic.light()
    setUpdateMsg('Checking…')
    const outcome = await checkForUpdate()
    if (outcome === 'ready') {
      setUpdateMsg('Update ready')
      setShowRestart(true)
    } else if (outcome === 'none') {
      setUpdateMsg('Up to date')
      setTimeout(() => setUpdateMsg(null), 2500)
    } else {
      setUpdateMsg('Check failed')
      setTimeout(() => setUpdateMsg(null), 2500)
    }
  }

  // ── Reconnect Spotify (v1.3) — re-runs OAuth to pick up the new scopes
  // (now-playing + playlist editing). Safe to do anytime; tokens just refresh.
  const [reconnectMsg, setReconnectMsg] = useState<string | null>(null)
  const onReconnect = async () => {
    haptic.medium()
    setReconnectMsg('Opening Spotify…')
    const ok = await login()
    setReconnectMsg(ok ? 'Connected' : 'Cancelled')
    if (ok) haptic.success()
    setTimeout(() => setReconnectMsg(null), 2500)
  }

  const onClearCache = () => {
    confirmDialog({
      glyph: 'trash-outline', destructive: true, confirmLabel: 'Clear',
      title: 'Clear cache?',
      message: 'Removes saved playlist analyses and your taste profile, which rebuild as you browse. Your queue, unsent playlist changes, game bests and settings stay.',
      onConfirm: () => {
        clearCaches()
        setCacheCleared(true)
        setTimeout(() => setCacheCleared(false), 2500)
      },
    })
  }

  const insets = useSafeAreaInsets()
  // Flip cover screen: back + title on one row (like every page there), content ends above the cameras.
  const cover = useIsCover()
  const bottom = useBottomGutter(insets.bottom + Spacing['4xl'])

  // ── Entrance — header + content rise in like the other screens ──
  const enterY = useSharedValue(14)
  const enterO = useSharedValue(0)
  useEffect(() => {
    enterY.value = withDelay(40, withSpring(0, Spring.entrance))
    enterO.value = withDelay(40, withTiming(1, { duration: 320 }))
  }, [])
  const enterStyle = useAnimatedStyle(() => ({ opacity: enterO.value, transform: [{ translateY: enterY.value }] }))

  const okMsg = (m: string | null) => m === 'Up to date' || m === 'Connected'

  return (
    <View style={styles.container}>
      <LiquidBackground />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>

        <View style={[styles.header, cover && styles.headerCover]}>
          <BackButton />
          {cover && <Text style={styles.titleCover} accessibilityRole="header" numberOfLines={1}>Settings</Text>}
        </View>

        <Animated.View style={[{ flex: 1 }, enterStyle]}>
        <ScrollView
          contentContainerStyle={[styles.scroll, cover && styles.scrollCover, { paddingBottom: bottom }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {!cover && <Text style={styles.title} accessibilityRole="header">settings</Text>}

          <ProfileCard me={me} onReconnect={onReconnect} reconnectMsg={reconnectMsg} />

          {/* Appearance */}
          <Section>
            <SettingRow icon="color-palette-outline" tint="violet" label="Appearance"
              hint={look.dirty ? 'Restart to apply your new look' : 'Theme, accent, app icon, font and tab bar'}
              value={look.label} onPress={() => { haptic.light(); router.push('/appearance') }} last />
          </Section>

          {/* Listening tracking */}
          <Section label="listening">
            <ToggleRow icon="pulse" label="Track my listening" hint={trackHint}
              value={trackOn} onValueChange={onToggleTracking}
              disabled={trackBusy || (track !== null && !track.available)} last={!trackOn} />
            {trackOn && (
              <SettingRow icon="sync" tint="sky" label="Sync now"
                hint="Pull the latest saved plays onto this phone" onPress={onSyncNow} last />
            )}
          </Section>

          {/* Experience */}
          <Section label="experience">
            <ToggleRow icon="phone-portrait-outline" label="Haptics" hint="Little taps on presses and confirmations"
              value={haptics} onValueChange={onToggleHaptics} />
            <ToggleRow icon="leaf-outline" tint="sky" label="Reduce motion" hint="Calmer screens — no drifting glows or auto-rotating tips"
              value={reduceMotion} onValueChange={onToggleReduceMotion} />
            <ToggleRow icon="image-outline" tint="violet" label="Show artwork" hint="Covers and artist photos across the app"
              value={artwork} onValueChange={onToggleArtwork} />
            <ToggleRow icon="flower-outline" tint="pink" label="Memorial marks" hint="A quiet † beside artists who’ve passed"
              value={tribute} onValueChange={onToggleTribute} />
            <SettingRow icon="star-outline" tint="amber" label="Spark"
              hint={sparkMode === 'on' ? 'Says hi now and then, and answers when you tap him'
                : sparkMode === 'quiet' ? 'Only talks when you tap him' : 'Hidden — the wordmark gets its dot back'}
              value={sparkMode === 'on' ? 'On' : sparkMode === 'quiet' ? 'Quiet' : 'Off'}
              onPress={() => { haptic.light(); setSparkMode(nextSparkMode(sparkMode)) }} last />
          </Section>

          {/* Notifications */}
          <Section label="notifications">
            <ToggleRow icon="notifications-outline" tint="amber" label="Recap notifications"
              hint="A nudge when your weekly, monthly, seasonal or yearly recap is ready"
              value={notifs} onValueChange={onToggleNotifications} />
            <SettingRow icon="paper-plane-outline" tint="amber" label="Send a test notification"
              value={notifTested ? 'Sent' : undefined} valueTone="ok" onPress={onTestNotification} last />
          </Section>

          {/* Data */}
          <Section label="data & storage">
            <SettingRow icon="shield-half-outline" tint="violet" label="Backup & restore"
              hint="Keep your history safe: one file in Drive or Files"
              value={backup.lastAt ? backupAgo(backup.lastAt) : 'Never'}
              onPress={() => { haptic.light(); router.push('/backup') }} />
            <SettingRow icon="layers-outline" tint="sky" label="Clear cache"
              hint="Playlist analyses + taste profile — they rebuild as you browse"
              value={cacheCleared ? 'Cleared' : undefined} valueTone="ok" onPress={onClearCache} />
            <SettingRow icon="disc-outline" tint="violet" label="Clear imported history"
              hint="Only the Spotify import. Tracked plays stay"
              value={wrappedCleared ? 'Cleared' : undefined} valueTone="ok" onPress={onClearWrapped} />
            <SettingRow icon="flag-outline" tint="pink" label="Flagged covers"
              value={flaggedCount > 0 ? String(flaggedCount) : undefined}
              onPress={() => { haptic.light(); router.push('/flagged-covers') }} last />
          </Section>

          {/* Help */}
          <Section label="help">
            <SettingRow icon="book-outline" tint="sky" label="Learn the app"
              hint="Everything playlist.lens can do, and where to find it"
              onPress={() => { haptic.light(); router.push('/learn') }} />
            <SettingRow icon="sparkles-outline" label="What’s new" value={`v${appVersion()}`}
              onPress={() => { haptic.light(); emitOpenWhatsNew() }} />
            <SettingRow icon="school-outline" tint="sky" label="Replay the tour"
              onPress={() => { haptic.light(); emitOpenTutorial() }} last />
          </Section>

          {/* About */}
          <Section label="about">
            <SettingRow icon="information-circle-outline" tint="violet" label="Version"
              hint={`Build ${nativeVersion()} · ${currentUpdateLabel() === 'base build' ? 'base build' : `update ${currentUpdateLabel()}`}`}
              value={appVersion()} />
            <SettingRow icon="cloud-download-outline" tint="sky" label="Check for updates"
              value={updateMsg ?? undefined} valueTone={okMsg(updateMsg) ? 'ok' : undefined} onPress={onCheckUpdates} />
            <SettingRow icon="flask-outline" tint="amber" label="Labs"
              hint="Prototypes and testing tools: cover screen, motion, load times, errors, design system, update details"
              onPress={() => { haptic.light(); router.push('/labs') }} />
            <ToggleRow icon="bug-outline" tint="pink" label="Send crash reports"
              hint="Error details go to the playlist.lens server, linked to your Spotify account"
              value={crashReports} onValueChange={onToggleCrashReports} />
            <SettingRow icon="shield-checkmark-outline" tint="sky" label="Privacy policy"
              hint="What’s stored, where, and how to delete it"
              onPress={() => { haptic.light(); Linking.openURL(PRIVACY_POLICY_URL).catch(() => {}) }} />
            <SettingRow icon="shapes-outline" tint="pink" label="Icons" hint="Ionicons by Ionic — MIT licence"
              onPress={() => { Linking.openURL('https://ionic.io/ionicons').catch(() => {}) }} last />
          </Section>

          <TouchableOpacity
            style={styles.logout} onPress={onLogout} activeOpacity={0.75}
            accessibilityRole="button" accessibilityLabel="Log out"
          >
            <Icon name="log-out-outline" size={16} color={Colors.error} />
            <Text style={styles.logoutText}>Log out</Text>
          </TouchableOpacity>

          <View style={styles.footer}>
            <Text style={styles.footerMark}>playlist<Text style={{ color: Colors.greenPrimary }}>.</Text>lens</Text>
            <Text style={styles.footerSub}>v{appVersion()} · made with Expo</Text>
          </View>
        </ScrollView>
        </Animated.View>
      </SafeAreaView>

      <ConfirmModal
        visible={showRestart}
        glyph="sparkles"
        title="Update ready"
        message="A fresh version is downloaded and ready to go. Restart now to apply it?"
        confirmLabel="Restart"
        cancelLabel="Later"
        onConfirm={() => { setShowRestart(false); applyUpdate() }}
        onCancel={() => { setShowRestart(false); setUpdateMsg(null) }}
      />
    </View>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = liveStyles(() => StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },

  header: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.sm, paddingBottom: Spacing.xs },
  headerCover: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingBottom: Spacing.sm },
  titleCover:  { ...Type.title, fontSize: 24, lineHeight: 30, letterSpacing: -1, flex: 1, minWidth: 0 },
  title: {
    fontFamily: FontFamily.syneBold, fontSize: FontSize['3xl'], color: Colors.text,
    letterSpacing: -1.5, marginBottom: Spacing.xs,
  },

  scroll: { paddingHorizontal: Spacing.lg, gap: Spacing.xl },
  scrollCover: { gap: Spacing.lg },

  // Profile
  profile: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.md,
    padding: Spacing.lg, borderRadius: Radius.xl, overflow: 'hidden',
    backgroundColor: alpha(Colors.greenPrimary, 0.07),
    borderWidth: 1, borderColor: alpha(Colors.greenPrimary, 0.25),
  },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  avatarEmpty: { backgroundColor: alpha(Colors.greenPrimary, 0.18), alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { fontFamily: FontFamily.syneBold, fontSize: FontSize.xl, color: Colors.greenPrimary },
  profileName: { fontFamily: FontFamily.syneBold, fontSize: FontSize.lg, color: Colors.text, letterSpacing: -0.5 },
  profileMeta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, flexWrap: 'wrap' },
  profileMetaText: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted },
  planChip: {
    marginLeft: 4, paddingHorizontal: 7, paddingVertical: 2, borderRadius: Radius.full,
    backgroundColor: Colors.glass, borderWidth: 1, borderColor: Colors.glassBorder,
  },
  planChipPremium: { backgroundColor: alpha(Colors.greenPrimary, 0.15), borderColor: alpha(Colors.greenPrimary, 0.4) },
  planText: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.xs, color: Colors.textMuted, letterSpacing: 0.5, textTransform: 'uppercase' },
  planTextPremium: { color: Colors.greenPrimary },
  reconnectBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm - 1, borderRadius: Radius.full,
    borderWidth: 1, borderColor: alpha(Colors.greenPrimary, 0.4), backgroundColor: alpha(Colors.greenPrimary, 0.08),
  },
  reconnectText: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.xs, color: Colors.greenPrimary },

  // Section
  cardSpecular: { position: 'absolute', top: 0, left: Spacing.lg, right: Spacing.lg, height: 1, backgroundColor: Colors.glassHighlight },

  // Log out + footer
  logout: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm,
    paddingVertical: Spacing.md, borderRadius: Radius.lg,
    borderWidth: 1, borderColor: alpha(Colors.error, 0.35), backgroundColor: alpha(Colors.error, 0.07),
  },
  logoutText: { fontFamily: FontFamily.monoMedium, fontSize: FontSize.base, color: Colors.error },
  footer: { alignItems: 'center', gap: 4, paddingTop: Spacing.sm },
  footerMark: { fontFamily: FontFamily.syneBold, fontSize: FontSize.lg, color: Colors.textMuted, letterSpacing: -0.5 },
  footerSub: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textMuted },
}))
