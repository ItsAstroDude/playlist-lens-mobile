import React, { useState } from 'react'
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { Image } from 'expo-image'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  WALLPAPER_ACCENT_ID, accentChoices, wallpaperMoved, Colors, FONTS, FontFamily, FontSize, Radius, Spacing,
  activeAccentId, activeFontId, activeThemeMode,
} from '@/constants/theme'
import { haptic } from '@/constants/animation'
import { Icon, Screen, ScreenHeader, Section, type IconName } from '@/components/ui'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import { LookPreview } from '@/components/settings/LookPreview'
import { useIsCover } from '@/hooks/useScreen'
import { useBottomGutter } from '@/hooks/useCoverClearance'
import {
  NAVBAR_STYLES, getAccentId, getCustomQuote, getFontId, getNavbarStyle, getNowPlayingPos, getThemeMode, launchNavbarStyle,
  setAccentId, setCustomQuote, setFontId, setNavbarStyle, setNowPlayingPos, setThemeMode,
  type NavbarStyle, type NowPlayingPos, type ThemeMode,
} from '@/utils/settings'
import { APP_ICONS, appIconsSupported, getAppIcon, iconForAccent, setAppIcon, type AppIconOption } from '@/utils/appIcon'
import { showToast } from '@/utils/dialog'
import { reloadApp } from '@/utils/updates'
import { useAccent, liveStyles } from '@/utils/liveAccent'

/**
 * Settings › Appearance (2.0.58, its own page): every choice about the look, under a
 * small live picture of the app wearing it. Choices save at once; theme, accent, font
 * and navigation need a restart, which the preview stands in for until then.
 */

// ─── Accent swatches ──────────────────────────────────────────────────────────
function AccentPicker({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  return (
    <View style={styles.swatchRow}>
      {accentChoices().map(a => {
        const active = a.id === value
        return (
          <TouchableOpacity
            key={a.id}
            onPress={() => onPick(a.id)}
            activeOpacity={0.7}
            style={[styles.swatch, { backgroundColor: a.hex }, active && styles.swatchActive]}
            accessibilityRole="radio" accessibilityLabel={a.label} accessibilityState={{ selected: active }}
          >
            {active ? <Icon name="checkmark" size={16} color="#000" /> : a.id === WALLPAPER_ACCENT_ID ? <Icon name="image" size={15} color="#000" /> : null}
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

// ─── App icon (2.0) — applies right away, no restart ───────────────────────────────
function IconPicker({ value, onPick }: { value: AppIconOption['name']; onPick: (name: AppIconOption['name']) => void }) {
  return (
    <View style={styles.swatchRow}>
      {APP_ICONS.map(i => {
        const active = i.name === value
        return (
          <TouchableOpacity
            key={i.name}
            onPress={() => onPick(i.name)}
            activeOpacity={0.7}
            style={[styles.iconTile, active && styles.iconTileActive]}
            accessibilityRole="radio" accessibilityLabel={`${i.label} icon`} accessibilityState={{ selected: active }}
          >
            <Image source={i.preview} style={styles.iconImg} contentFit="cover" />
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

// ─── Font options (each label rendered in its own face) ─────────────────────────
function FontPicker({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  useAccent()
  return (
    <View>
      {FONTS.map((f, i) => {
        const active = f.id === value
        return (
          <TouchableOpacity
            key={f.id}
            onPress={() => onPick(f.id)}
            activeOpacity={0.7}
            style={[styles.fontRow, i === FONTS.length - 1 && { borderBottomWidth: 0 }]}
          >
            <Text style={[styles.fontSample, { fontFamily: f.mono }, active && { color: Colors.greenPrimary }]}>
              {f.label}
            </Text>
            {active && <Icon name="checkmark-circle" size={18} color={Colors.greenPrimary} />}
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

// ─── Navbar style options ───────────────────────────────────────────────────────
function NavbarPicker({ value, onPick }: { value: NavbarStyle; onPick: (id: NavbarStyle) => void }) {
  useAccent()
  return (
    <View>
      {NAVBAR_STYLES.map((n, i) => {
        const active = n.id === value
        return (
          <TouchableOpacity
            key={n.id}
            onPress={() => onPick(n.id)}
            activeOpacity={0.7}
            style={[styles.fontRow, i === NAVBAR_STYLES.length - 1 && { borderBottomWidth: 0 }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.navbarLabel, active && { color: Colors.greenPrimary }]}>{n.label}</Text>
              <Text style={styles.navbarHint}>{n.hint}</Text>
            </View>
            {active && <Icon name="checkmark-circle" size={18} color={Colors.greenPrimary} />}
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

// ─── Screen ───────────────────────────────────────────────────────────────────
export default function AppearanceScreen() {
  useAccent()
  const cover = useIsCover()
  const insets = useSafeAreaInsets()
  const bottom = useBottomGutter(insets.bottom + Spacing['4xl'])

  // ── Appearance — selections persist immediately, apply on the next reload ──
  const [pendingMode, setPendingMode]     = useState<ThemeMode>(getThemeMode)
  const [pendingAccent, setPendingAccent] = useState(getAccentId)
  const [appIcon, setAppIconState] = useState(getAppIcon)
  const onPickIcon = async (name: AppIconOption['name']) => {
    if (name === appIcon) return
    haptic.light()
    try {
      await setAppIcon(name)
      setAppIconState(name)
      showToast('Icon changed — your home screen updates in a moment', 'sparkles')
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Couldn’t change the icon', 'alert-circle-outline')
    }
  }
  const [pendingFont, setPendingFont]     = useState(getFontId)
  const [pendingNavbar, setPendingNavbar] = useState<NavbarStyle>(getNavbarStyle)
  const [showApplyRestart, setShowApplyRestart] = useState(false)
  const appearanceDirty =
    pendingMode   !== activeThemeMode() ||
    pendingAccent !== activeAccentId() ||
    pendingFont   !== activeFontId()   ||
    pendingNavbar !== launchNavbarStyle() ||
    (pendingAccent === WALLPAPER_ACCENT_ID && wallpaperMoved())

  // Now-playing placement applies LIVE (the bar/strip subscribe) — no restart row.
  const [npPos, setNpPos] = useState<NowPlayingPos>(getNowPlayingPos)
  const onPickNpPos = (p: NowPlayingPos) => { haptic.light(); setNowPlayingPos(p); setNpPos(p) }

  const onPickMode   = (m: ThemeMode) => { haptic.light(); setThemeMode(m); setPendingMode(m) }
  const onPickAccent = (id: string) => { haptic.light(); setAccentId(id); setPendingAccent(id) }
  const onPickFont   = (id: string) => { haptic.light(); setFontId(id);   setPendingFont(id) }
  const onPickNavbar = (id: NavbarStyle) => { haptic.light(); setNavbarStyle(id); setPendingNavbar(id) }

  // Custom home banner — saved as you type (leaving the page never loses it), applies live (no restart needed).
  const [quote, setQuote] = useState(getCustomQuote)
  const saveQuote = () => { setCustomQuote(quote); haptic.light() }

  const preview = <LookPreview mode={pendingMode} accentId={pendingAccent} fontId={pendingFont} navbar={pendingNavbar} nowPlaying={npPos} />
  const top = (
    <View style={styles.top}>
      {preview}
      {appearanceDirty && (
        <TouchableOpacity
          style={styles.applyRow} onPress={() => { haptic.medium(); setShowApplyRestart(true) }} activeOpacity={0.7}
          accessibilityRole="button"
        >
          <Icon name="refresh" size={16} color={Colors.greenPrimary} />
          <Text style={styles.applyText}>Restart to apply your new look</Text>
          <Icon name="chevron-forward" size={14} color={Colors.greenPrimary} />
        </TouchableOpacity>
      )}
    </View>
  )

  return (
    <Screen scroll={false} overlay={
        <ConfirmModal
          visible={showApplyRestart}
          glyph="sparkles"
          title="Restart to apply"
          message="Your new look is saved. Restart the app now to see it?"
          confirmLabel="Restart"
          cancelLabel="Later"
          onConfirm={() => { setShowApplyRestart(false); reloadApp() }}
          onCancel={() => setShowApplyRestart(false)}
        />
    }>
      <View style={styles.head}><ScreenHeader title="appearance" /></View>
      {/* The main screen keeps the preview in sight; the cover screen has no room to. */}
      {!cover && <View style={styles.pinned}>{top}</View>}
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: bottom }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {cover && top}
          <Section footer="Everything saves as you tap. Theme, accent, font and navigation show after a quick restart.">
            <View style={styles.appearanceBlock}>
              <Text style={styles.pickerLabel}>Theme</Text>
              <View style={styles.segment}>
                {(['dark', 'black', 'light'] as ThemeMode[]).map(m => {
                  const active = pendingMode === m
                  return (
                    <TouchableOpacity
                      key={m}
                      onPress={() => onPickMode(m)}
                      activeOpacity={0.8}
                      style={[styles.segItem, active && styles.segItemActive]}
                      accessibilityRole="radio" accessibilityState={{ selected: active }}
                    >
                      <Icon name={m === 'dark' ? 'moon' : m === 'black' ? 'contrast' : 'sunny'} size={14} color={active ? Colors.background : Colors.textMuted} />
                      <Text style={[styles.segText, active && styles.segTextActive]}>{m === 'dark' ? 'Dark' : m === 'black' ? 'Black' : 'Light'}</Text>
                    </TouchableOpacity>
                  )
                })}
              </View>
            </View>
            <View style={styles.appearanceBlock}>
              <View style={styles.pickerHead}>
                <Text style={styles.pickerLabel}>Accent</Text>
                <Text style={styles.pickerValue}>{(accentChoices().find(a => a.id === pendingAccent) ?? accentChoices().find(a => a.id === 'green'))?.label}</Text>
              </View>
              <AccentPicker value={pendingAccent} onPick={onPickAccent} />
              <Text style={styles.quoteHint}>While a song plays, its cover’s colour takes over.</Text>
              {pendingAccent === WALLPAPER_ACCENT_ID && (
                <Text style={styles.quoteHint}>The colours your phone takes from its wallpaper. A new wallpaper shows the next time the app starts.</Text>
              )}
            </View>
            {appIconsSupported() && (
              <View style={styles.appearanceBlock}>
                <View style={styles.pickerHead}>
                  <Text style={styles.pickerLabel}>App icon</Text>
                  {pendingAccent !== WALLPAPER_ACCENT_ID && iconForAccent(pendingAccent).name !== appIcon ? (
                    <TouchableOpacity onPress={() => onPickIcon(iconForAccent(pendingAccent).name)} hitSlop={8} accessibilityRole="button">
                      <Text style={[styles.pickerValue, { color: Colors.greenPrimary }]}>Match accent</Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.pickerValue}>{APP_ICONS.find(i => i.name === appIcon)?.label}</Text>
                  )}
                </View>
                <IconPicker value={appIcon} onPick={onPickIcon} />
              </View>
            )}
            <View style={styles.appearanceBlock}>
              <Text style={styles.pickerLabel}>Font</Text>
              <FontPicker value={pendingFont} onPick={onPickFont} />
            </View>
            <View style={styles.appearanceBlock}>
              <Text style={styles.pickerLabel}>Navigation</Text>
              <NavbarPicker value={pendingNavbar} onPick={onPickNavbar} />
            </View>
            <View style={styles.appearanceBlock}>
              <Text style={styles.pickerLabel}>Now playing</Text>
              <View style={styles.segment}>
                {([
                  { id: 'bottom', icon: 'chevron-down-circle-outline', label: 'Above nav' },
                  { id: 'top',    icon: 'chevron-up-circle-outline',   label: 'Header button' },
                ] as Array<{ id: NowPlayingPos; icon: IconName; label: string }>).map(o => {
                  const active = npPos === o.id
                  return (
                    <TouchableOpacity
                      key={o.id}
                      onPress={() => onPickNpPos(o.id)}
                      activeOpacity={0.8}
                      style={[styles.segItem, active && styles.segItemActive]}
                      accessibilityRole="radio" accessibilityState={{ selected: active }}
                    >
                      <Icon name={o.icon} size={14} color={active ? Colors.background : Colors.textMuted} />
                      <Text style={[styles.segText, active && styles.segTextActive]}>{o.label}</Text>
                    </TouchableOpacity>
                  )
                })}
              </View>
              <Text style={styles.quoteHint}>
                Where the live bar lives — docked above the nav, or as a cover button by Settings on Home (news drops out of it; tap it for controls).
              </Text>
            </View>
            <View style={[styles.appearanceBlock, { borderBottomWidth: 0 }]}>
              <Text style={styles.pickerLabel}>Home banner</Text>
              <TextInput
                style={styles.quoteInput}
                value={quote}
                onChangeText={t => { setQuote(t); setCustomQuote(t) }}
                onBlur={saveQuote}
                onSubmitEditing={saveQuote}
                placeholder="Your own line on the home strip…"
                placeholderTextColor={Colors.textMuted}
                maxLength={64}
                returnKeyType="done"
                accessibilityLabel="Home banner text"
              />
              <Text style={styles.quoteHint}>
                {quote.trim() ? 'Joins the rotating tips — applies right away.' : 'Empty = the rotating tips only.'}
              </Text>
            </View>
          </Section>
      </ScrollView>
    </Screen>
  )
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = liveStyles(() => StyleSheet.create({
  head:   { paddingHorizontal: Spacing.lg },
  pinned: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md, paddingBottom: Spacing.md },
  top:    { gap: Spacing.sm },
  scroll: { paddingHorizontal: Spacing.lg, gap: Spacing.lg },
  pickerHead:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickerValue: { fontFamily: FontFamily.mono, fontSize: FontSize.xs, color: Colors.textSecondary },

  // ── Appearance ──
  appearanceBlock: {
    paddingHorizontal: Spacing.md,
    paddingVertical:   Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.glassBorder,
    gap:               Spacing.md,
  },
  pickerLabel: {
    fontFamily:    FontFamily.mono,
    fontSize:      FontSize.xs,
    color:         Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 1.5,
  },
  segment: {
    flexDirection:   'row',
    gap:             Spacing.sm,
  },
  segItem: {
    flex:            1,
    flexDirection:   'row',
    alignItems:      'center',
    justifyContent:  'center',
    gap:             Spacing.xs + 2,
    paddingVertical: Spacing.sm + 1,
    borderRadius:    Radius.md,
    backgroundColor: Colors.glass,
    borderWidth:     1,
    borderColor:     Colors.glassBorder,
  },
  segItemActive: {
    backgroundColor: Colors.greenPrimary,
    borderColor:     Colors.greenPrimary,
  },
  segText: {
    fontFamily: FontFamily.monoMedium,
    fontSize:   FontSize.sm,
    color:      Colors.textMuted,
  },
  segTextActive: {
    color: Colors.background,
  },
  swatchRow: {
    flexDirection: 'row',
    gap:           Spacing.sm,
    flexWrap:      'wrap',
  },
  swatch: {
    width:          34,
    height:         34,
    borderRadius:   Radius.full,
    alignItems:     'center',
    justifyContent: 'center',
    borderWidth:    2,
    borderColor:    'transparent',
  },
  swatchActive: {
    borderColor: Colors.text,
  },
  iconTile: {
    width: 46, height: 46, borderRadius: 13, overflow: 'hidden',
    borderWidth: 2, borderColor: 'transparent',
  },
  iconTileActive: { borderColor: Colors.text },
  iconImg: { width: '100%', height: '100%' },
  fontRow: {
    flexDirection:     'row',
    alignItems:        'center',
    justifyContent:    'space-between',
    paddingVertical:   Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.glassBorder,
  },
  fontSample: {
    fontSize: FontSize.md,
    color:    Colors.textSecondary,
  },
  navbarLabel: {
    fontFamily: FontFamily.monoMedium,
    fontSize:   FontSize.sm,
    color:      Colors.textSecondary,
  },
  navbarHint: {
    fontFamily: FontFamily.mono,
    fontSize:   FontSize.xs,
    color:      Colors.textMuted,
    marginTop:  1,
  },
  applyRow: {
    flexDirection:     'row',
    alignItems:        'center',
    gap:               Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical:   Spacing.md,
    borderRadius:      Radius.md,
    backgroundColor:   Colors.greenSubtle,
  },
  applyText: {
    flex:       1,
    fontFamily: FontFamily.monoMedium,
    fontSize:   FontSize.sm,
    color:      Colors.greenPrimary,
  },
  quoteInput: {
    fontFamily:        FontFamily.mono,
    fontSize:          FontSize.sm,
    color:             Colors.text,
    backgroundColor:   Colors.glass,
    borderWidth:       1,
    borderColor:       Colors.glassBorder,
    borderRadius:      Radius.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical:   Spacing.sm,
  },
  quoteHint: {
    fontFamily: FontFamily.mono,
    fontSize:   FontSize.xs,
    color:      Colors.textMuted,
  },
}))
