import { chromeTint, luminanceOf, LIMITS } from '@/utils/chromeTint'
import type { Tint } from '@/utils/liquidTint'

const blue: Tint = ['#3a7bd5', '#e0533a', '#4f86c6', '#222831']
const covers: Tint[] = [blue, ['#ffffff', '#fefefe', '#808080', '#7a7a7a'], ['#ffee00', '#00ff66', '#ff00aa', '#101010'], ['#8a8a8a', '#c03a5b', '#777777', '#666666']]
const spread = (hex: string) => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return Math.max(...c) - Math.min(...c) }

describe('the floating bars’ colours', () => {
  it('stay readable for any cover, on dark and on light', () => {
    for (const t of covers) {
      const d = chromeTint(t, false), l = chromeTint(t, true)
      for (const c of [d.from, d.to]) expect(luminanceOf(c)).toBeLessThanOrEqual(LIMITS.dark.bar)
      for (const c of [l.from, l.to]) expect(luminanceOf(c)).toBeGreaterThanOrEqual(LIMITS.light.bar)
      if (d.accent) expect(luminanceOf(d.accent)).toBeGreaterThanOrEqual(LIMITS.dark.accent)
      if (l.accent) expect(luminanceOf(l.accent)).toBeLessThanOrEqual(LIMITS.light.accent)
    }
  })
  it('carry the cover’s colour, and a grey cover stays grey', () => {
    const d = chromeTint(blue, false)
    expect(parseInt(d.from.slice(5), 16)).toBeGreaterThan(parseInt(d.from.slice(1, 3), 16))
    expect(d.to).not.toBe(d.from)
    expect(d.accent).not.toBeNull()
    expect(spread(chromeTint(covers[1], false).from)).toBe(0)
    expect(chromeTint(covers[1], false).accent).toBeNull()   // your own accent applies
    expect(spread(chromeTint(covers[3], false).from)).toBeGreaterThan(20)
  })
})
