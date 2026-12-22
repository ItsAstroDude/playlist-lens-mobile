/** Material You: the wallpaper accent, and falling back when a phone or APK can't say. */
const TONES = { accent1_200: '#AAC7FF', accent1_600: '#415F91', neutral1_900: '#1a1b20', neutral1_10: '#fdfbff' }

function load(native: unknown, settings: Record<string, string> = {}) {
  let out: any
  jest.isolateModules(() => {
    jest.doMock('expo-modules-core', () => ({ ...jest.requireActual('expo-modules-core'), requireOptionalNativeModule: () => native }))
    const { storage } = require('@/utils/cache')
    for (const k in settings) storage.set(k, settings[k])
    out = { ...require('@/constants/theme'), ...require('@/utils/wallpaper'), widget: require('../widgets/data').buildWidgetData().accent }
    for (const k in settings) storage.remove(k)
  })
  return out
}
const phone = (t: Record<string, string> = TONES) => ({ getDynamicColors: () => t })
const chosen = { 'settings.accentId': 'wallpaper' }

describe('Material You', () => {
  it('takes the accent and a faint background from the wallpaper', () => {
    const t = load(phone(), chosen)
    expect(t.Colors.greenPrimary).toBe('#aac7ff')
    expect(t.Colors.background).toBe('#121216')
    expect(t.OwnAccent.onDark).toBe('#aac7ff')
    expect(t.widget).toBe('#aac7ff')
    expect(t.accentChoices()[0].id).toBe('wallpaper')
  })
  it('light uses the dark tone of the accent; black stays true black', () => {
    const light = load(phone(), { ...chosen, 'settings.themeMode': 'light' })
    expect([light.Colors.greenPrimary, light.Colors.background]).toEqual(['#415f91', '#fdfbff'])
    expect(load(phone(), { ...chosen, 'settings.themeMode': 'black' }).Colors.background).toBe('#000000')
  })
  it('changes nothing until it is chosen', () => {
    const t = load(phone())
    expect([t.Colors.greenPrimary, t.Colors.background]).toEqual(['#53e076', '#131315'])
    expect(t.previewLook('dark', 'wallpaper', 'manrope').accent).toBe('#aac7ff')
  })
  it('an older APK, an older Android or odd values: not offered, and the default colours', () => {
    for (const n of [null, {}, phone({}), phone({ ...TONES, accent1_200: 'blue' }), { getDynamicColors: () => { throw new Error('x') } }]) {
      const t = load(n, chosen)
      expect(t.accentChoices().map((a: any) => a.id)).not.toContain('wallpaper')
      expect([t.Colors.greenPrimary, t.Colors.background, t.widget]).toEqual(['#53e076', '#131315', '#53e076'])
    }
  })
  it('a washed-out palette gets its colour back; a grey one stays grey', () => {
    const t = load(phone({ ...TONES, accent1_200: '#bec8d4', accent1_600: '#566070' }), chosen)
    const [r, g, b] = [1, 3, 5].map(i => parseInt(t.Colors.greenPrimary.slice(i, i + 2), 16))
    expect(b).toBeGreaterThan(240); expect(b - r).toBeGreaterThan(80); expect(g).toBeGreaterThan(r)
    expect(load(phone({ ...TONES, accent1_200: '#c8c6c7' }), chosen).Colors.greenPrimary).toBe('#c8c6c7')
  })
  it('notices a new wallpaper', () => {
    const tones = { ...TONES }
    const t = load(phone(tones), chosen)
    expect(t.wallpaperMoved()).toBe(false)
    tones.accent1_200 = '#ffb4ab'
    expect(t.wallpaperMoved()).toBe(true)
  })
})
