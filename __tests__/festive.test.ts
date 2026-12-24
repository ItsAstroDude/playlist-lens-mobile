import { isFestive, garland, BULB_COLORS } from '@/utils/festive'

// jest.config pins TZ=UTC; the helper works in whatever zone the phone is in, and these
// dates are built in local time the same way.
describe('isFestive', () => {
  it('is on tonight (Christmas Eve 2026) and through New Year’s Day', () => {
    expect(isFestive(new Date(2026, 11, 24, 22, 0))).toBe(true)
    expect(isFestive(new Date(2026, 11, 31, 23, 59))).toBe(true)
    expect(isFestive(new Date(2027, 0, 1, 12, 0))).toBe(true)
  })

  it('switches off at local midnight between 1 and 2 January 2027', () => {
    expect(isFestive(new Date(2027, 0, 1, 23, 59, 59, 999))).toBe(true)
    expect(isFestive(new Date(2027, 0, 2, 0, 0, 0, 0))).toBe(false)
  })

  it('stays off afterwards, next Christmas included (needs a new release to come back)', () => {
    expect(isFestive(new Date(2027, 0, 15))).toBe(false)
    expect(isFestive(new Date(2027, 11, 24))).toBe(false)
  })

  it('is off before 1 December 2026 (a phone with its clock set back)', () => {
    expect(isFestive(new Date(2026, 10, 30, 23, 59, 59, 999))).toBe(false)
    expect(isFestive(new Date(2026, 11, 1, 0, 0))).toBe(true)
  })

  it('uses the phone’s own time when no date is given', () => {
    jest.useFakeTimers().setSystemTime(new Date(2027, 0, 2, 0, 0, 1))
    try { expect(isFestive()).toBe(false) } finally { jest.useRealTimers() }
  })
})

describe('garland', () => {
  it('hangs three loops of three bulbs across the width, each bulb on the wire', () => {
    const { path, bulbs } = garland(300, 3, 3, 10)
    expect(bulbs).toHaveLength(9)
    expect(path.startsWith('M 0 1')).toBe(true)
    expect(path.match(/Q/g)).toHaveLength(3)
    // Middle bulb of each loop sits at its lowest point, `sag` below the hooks.
    expect(bulbs[1]).toMatchObject({ x: 50, y: 11 })
    expect(bulbs[4]).toMatchObject({ x: 150, y: 11 })
    // Quarter points: 4·sag·t·(1−t) = 7.5 below the hooks.
    expect(bulbs[0]).toMatchObject({ x: 25, y: 8.5 })
    for (const b of bulbs) {
      expect(b.x).toBeGreaterThan(0)
      expect(b.x).toBeLessThan(300)
      expect(b.phase).toBeGreaterThanOrEqual(0)
      expect(b.phase).toBeLessThan(1)
    }
  })

  it('never puts two neighbours in the same colour', () => {
    const { bulbs } = garland(360)
    bulbs.forEach((b, i) => { if (i) expect(b.color).not.toBe(bulbs[i - 1].color) })
    expect(BULB_COLORS).toContain(bulbs[0].color)
  })
})
