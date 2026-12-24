/**
 * Festive season 2026 (2.0.67): a string of lights across the top of Home.
 *
 * On from 1 December 2026 through the end of 1 January 2027, in the phone's own time;
 * off by itself after that, with no new release. Both bounds are local midnights, worked
 * out when asked, so a phone that changes zone follows its new clock.
 */

/** True while the lights are up: 1 Dec 2026 00:00 ≤ now < 2 Jan 2027 00:00, local time. */
export function isFestive(now: Date = new Date()): boolean {
  const t = now.getTime()
  return t >= new Date(2026, 11, 1).getTime() && t < new Date(2027, 0, 2).getTime()
}

/** Warm glass colours, repeated along the string. No accent: the lights are the same for everyone. */
export const BULB_COLORS = ['#FFC86B', '#FF6B6B', '#7FE0A8', '#FFF1D0', '#8FCBFF'] as const

/** A bulb's top (where it clips on the wire), its colour, its twinkle offset (0–1) and its tilt in degrees. */
export interface Bulb { x: number; y: number; color: string; phase: number; angle: number }

/**
 * The wire and its bulbs for a card `width` wide: `swags` drooping loops hung from the
 * top edge, each sagging `sag` at its middle, with `perSwag` bulbs evenly along it.
 * Each loop is a quadratic curve, so a bulb sits exactly on the wire.
 */
export function garland(width: number, swags = 3, perSwag = 3, sag = 11): { path: string; bulbs: Bulb[]; hooks: number[] } {
  const span = width / swags
  const top = 1                     // the hooks, just inside the top of the strip
  let path = `M 0 ${top}`
  const bulbs: Bulb[] = []
  const hooks: number[] = [0]
  for (let s = 0; s < swags; s++) {
    const x0 = s * span, x1 = x0 + span
    // The control point at 2·sag makes the curve's lowest point exactly `sag` below the hooks.
    path += ` Q ${round(x0 + span / 2)} ${round(top + sag * 2)} ${round(x1)} ${top}`
    for (let i = 1; i <= perSwag; i++) {
      const t = i / (perSwag + 1)
      const n = bulbs.length
      bulbs.push({
        x: round(x0 + span * t),
        y: round(top + 4 * sag * t * (1 - t)),   // the quadratic's height at t
        color: BULB_COLORS[n % BULB_COLORS.length],
        // Spread the twinkles so neighbours never peak together.
        phase: (n * 0.382) % 1,
        // Hang square to the wire: its slope there is 4·sag·(1−2t)/span.
        angle: round(Math.atan2(4 * sag * (1 - 2 * t), span) * 180 / Math.PI),
      })
    }
    hooks.push(round(x1))
  }
  return { path, bulbs, hooks }
}

function round(n: number): number { return Math.round(n * 10) / 10 }
