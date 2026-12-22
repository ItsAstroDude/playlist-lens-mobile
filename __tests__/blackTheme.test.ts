/** The Black theme: true #000000 behind everything, dark-theme text, and Dark left alone. */
function load(mode?: string) {
  let out: any
  jest.isolateModules(() => {
    const { storage } = require('@/utils/cache')
    if (mode) storage.set('settings.themeMode', mode)
    const theme = require('@/constants/theme')
    const { ensureReadable } = require('@/utils/color')
    out = { ...theme, ensureReadable }
    storage.delete('settings.themeMode')
  })
  return out
}

describe('Black theme', () => {
  it('is true black, with the dark theme’s text', () => {
    const black = load('black'), dark = load()
    expect(black.isBlackTheme).toBe(true)
    expect(black.Colors.background).toBe('#000000')
    expect(black.Colors.text).toBe(dark.Colors.text)
    expect(black.Colors.greenPrimary).toBe(dark.Colors.greenPrimary)   // not darkened like light mode
    expect(black.Floating.blur).toBe('dark')
    expect(black.ensureReadable('#100005')).not.toBe('#100005')        // near-black covers still lifted
  })
  it('leaves Dark and Light as they were', () => {
    expect(load().Colors.background).toBe('#131315')
    expect(load().isBlackTheme).toBe(false)
    expect(load('light').Colors.background).toBe('#F6F5F8')
    expect(load('light').isBlackTheme).toBe(false)
  })
})
