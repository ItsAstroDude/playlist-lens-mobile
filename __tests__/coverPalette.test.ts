import { fillGaps, NO_SWATCH } from '@/utils/coverPalette'
import { chromeTint } from '@/utils/chromeTint'

const spread = (hex: string) => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return Math.max(...c) - Math.min(...c) }

describe('cover colours', () => {
  it('a grey cover stays grey, never Spotify green', () => {
    const p = fillGaps({ primary: '#181818', secondary: '#3A3A3A', detail: NO_SWATCH, background: '#1db954' }, '#7fb8fc')
    expect(p).toEqual({ primary: '#181818', secondary: '#3A3A3A', detail: '#939393', background: '#141414' })
    const bar = chromeTint([p.primary, p.detail, p.secondary, p.background], false)
    for (const c of [bar.from, bar.to, bar.highlight]) expect(spread(c)).toBe(0)
  })
  it('real swatches are left alone', () => {
    const p = { primary: '#3a7bd5', secondary: '#556677', detail: '#aaccff', background: '#102040' }
    expect(fillGaps(p, '#7fb8fc')).toEqual(p)
  })
  it('nothing readable: the accent', () => {
    const p = fillGaps({ primary: NO_SWATCH, secondary: '#0a4023', detail: NO_SWATCH, background: NO_SWATCH }, '#7fb8fc')
    expect([p.primary, p.secondary]).toEqual(['#7fb8fc', '#7fb8fc'])
  })
})
