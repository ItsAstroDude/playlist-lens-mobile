/**
 * Eras (2.0.60): the phases in your listening, found by themselves. An era is a stretch
 * of weeks where one artist stood out: a big share of what you played then, and clearly
 * more than their usual share over your whole history (so a lifelong favourite doesn't
 * swallow everything). SQL adds up weeks; `pickEras` (pure) finds the stretches.
 */
import { all, first, cachedAsync, type Job } from '@/utils/sqlJob'
import { localOffsetSec, localDay } from '@/utils/stats'

const DAY = 86_400
const MUSIC = 'track IS NOT NULL'

export interface Era {
  artist: string
  /** UTC seconds, [start, end): whole local weeks. */
  start:  number
  end:    number
  weeks:  number
  ms:     number
  plays:  number
  /** Their share of everything you played in those weeks, 0–1. */
  share:  number
  track:  { name: string; uri: string | null } | null
  /** Still going. */
  now:    boolean
}

export interface WeekArtist { w: number; artist: string; ms: number }

/** Share of a (smoothed) week an artist needs, and how far above their usual. */
const MIN_SHARE = 0.15, MIN_LIFT = 1.5
/** Weeks an era lasts at least; and what it adds up to. */
export const MIN_WEEKS = 3
const MIN_ERA_MS = 2 * 3_600_000
/** Two weeks either side: one odd week neither makes nor breaks an era. */
const SMOOTH = 2
const MIN_WINDOW_MS = 3 * 3_600_000

/** Stretches [w0, w1] (week numbers, inclusive) where one artist stood out, oldest first. */
export function pickEras(rows: WeekArtist[], totals: Map<number, number>): { artist: string; w0: number; w1: number }[] {
  if (!rows.length) return []
  const by = new Map<number, Map<string, number>>()
  const life = new Map<string, number>()
  for (const r of rows) {
    let m = by.get(r.w); if (!m) by.set(r.w, m = new Map())
    m.set(r.artist, (m.get(r.artist) ?? 0) + r.ms)
    life.set(r.artist, (life.get(r.artist) ?? 0) + r.ms)
  }
  let allMs = 0
  totals.forEach(v => { allMs += v })
  let lo = Infinity, hi = -Infinity
  totals.forEach((_, w) => { if (w < lo) lo = w; if (w > hi) hi = w })

  const win: (string | null)[] = []
  for (let w = lo; w <= hi; w++) {
    let total = 0
    const sum = new Map<string, number>()
    for (let k = w - SMOOTH; k <= w + SMOOTH; k++) {
      total += totals.get(k) ?? 0
      by.get(k)?.forEach((ms, a) => sum.set(a, (sum.get(a) ?? 0) + ms))
    }
    let best: string | null = null, bestScore = 0
    if (total >= MIN_WINDOW_MS) sum.forEach((ms, a) => {
      const share = ms / total, usual = (life.get(a) ?? 0) / allMs
      const score = share - usual / 2
      if (share >= MIN_SHARE && share >= usual * MIN_LIFT && score > bestScore) { best = a; bestScore = score }
    })
    win.push(best)
  }
  // Up to two weeks away inside a stretch (another artist, a holiday) don't split it.
  for (let i = 1; i < win.length; i++) {
    const a = win[i - 1]
    if (!a || win[i] === a) continue
    const gap = win[i + 1] === a ? 1 : win[i + 2] === a ? 2 : 0
    for (let k = 0; k < gap; k++) win[i + k] = a
  }

  const out: { artist: string; w0: number; w1: number }[] = []
  for (let i = 0; i < win.length;) {
    const a = win[i]
    let j = i
    while (j + 1 < win.length && win[j + 1] === a) j++
    if (a) {
      // The smoothing reaches past both ends: back to weeks they really were a part of.
      const real = (w: number) => (by.get(w)?.get(a) ?? 0) >= (totals.get(w) ?? Infinity) * 0.1
      let w0 = lo + i, w1 = lo + j
      while (w0 < w1 && !real(w0)) w0++
      while (w1 > w0 && !real(w1)) w1--
      if (w1 - w0 + 1 >= MIN_WEEKS) out.push({ artist: a, w0, w1 })
    }
    i = j + 1
  }
  return out
}

/** Local week number (Monday-start) of a UTC time. Its Monday is local day 7w − 3. */
const weekOf = (t: number, off: number) => Math.floor((localDay(t, off) + 3) / 7)

/** Every era, newest first (the 40 biggest). */
export function* erasJob(now: Date = new Date(), offsetSec = localOffsetSec(now)): Job<Era[]> {
  const off = Math.round(offsetSec)
  const W = `CAST((CAST((t + ${off}) / ${DAY} AS INTEGER) + 3) / 7 AS INTEGER)`
  const totals: { w: number; ms: number }[] = yield all(`SELECT ${W} AS w, SUM(ms) AS ms FROM plays WHERE ${MUSIC} GROUP BY w`)
  const rows: WeekArtist[] = yield all(
    `SELECT ${W} AS w, artist, SUM(ms) AS ms FROM plays WHERE ${MUSIC} AND artist IS NOT NULL
     GROUP BY w, artist HAVING SUM(ms) >= 600000`)
  const totalOf = new Map(totals.map(r => [r.w, r.ms]))
  const cur = weekOf(Math.floor(now.getTime() / 1000), off)
  const msOf = new Map<string, number>()
  for (const r of rows) msOf.set(`${r.w}|${r.artist}`, r.ms)
  const sum = (e: { artist: string; w0: number; w1: number }) => {
    let ms = 0
    for (let w = e.w0; w <= e.w1; w++) ms += msOf.get(`${w}|${e.artist}`) ?? 0
    return ms
  }
  const picked = pickEras(rows, totalOf)
    .map(e => ({ ...e, sum: sum(e) })).filter(e => e.sum >= MIN_ERA_MS)
    .sort((a, b) => b.sum - a.sum).slice(0, 40)
    .sort((a, b) => b.w0 - a.w0)

  const out: Era[] = []
  for (const e of picked) {
    const start = (e.w0 * 7 - 3) * DAY - off, end = (e.w1 * 7 + 4) * DAY - off
    const r: { ms: number; n: number } | null = yield first(
      `SELECT SUM(ms) AS ms, COUNT(*) AS n FROM plays WHERE ${MUSIC} AND artist = ? AND t >= ? AND t < ?`, [e.artist, start, end])
    const t: { name: string; uri: string | null } | null = yield first(
      `SELECT track AS name, MAX(NULLIF(uri, '')) AS uri FROM plays WHERE ${MUSIC} AND artist = ? AND t >= ? AND t < ?
       GROUP BY track ORDER BY COUNT(*) DESC, SUM(ms) DESC, track LIMIT 1`, [e.artist, start, end])
    let total = 0
    for (let w = e.w0; w <= e.w1; w++) total += totalOf.get(w) ?? 0
    out.push({
      artist: e.artist, start, end, weeks: e.w1 - e.w0 + 1,
      ms: r?.ms ?? e.sum, plays: r?.n ?? 0, share: total ? (r?.ms ?? e.sum) / total : 0,
      track: t ? { name: t.name, uri: t.uri } : null,
      now: e.w1 >= cur - 1,
    })
  }
  return out
}

export function erasAsync(now: Date = new Date()): Promise<Era[]> {
  const off = localOffsetSec(now)
  return cachedAsync('eras', `${off}:${weekOf(Math.floor(now.getTime() / 1000), off)}`, () => erasJob(now, off))
}

/** "Mar – May 2024", "May 2024", "Nov 2023 – Feb 2024", "Since Oct 2026". */
export function eraRange(e: Pick<Era, 'start' | 'end' | 'now'>): string {
  const a = new Date(e.start * 1000), b = new Date((e.end - 1) * 1000)
  const my = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
  if (e.now) return `Since ${my(a)}`
  if (my(a) === my(b)) return my(a)
  return a.getFullYear() === b.getFullYear() ? `${a.toLocaleDateString(undefined, { month: 'short' })} – ${my(b)}` : `${my(a)} – ${my(b)}`
}
