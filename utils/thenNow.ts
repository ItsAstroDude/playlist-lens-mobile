/**
 * Then vs now (2.0.60): this month against the same month in an earlier year (or this
 * year against an earlier one), both up to the same day, so "so far" is a fair fight.
 * Who stayed, who's new, who faded.
 */
import { first, cachedAsync, type Job } from '@/utils/sqlJob'
import { periodStatsJob, periodRange, localOffsetSec, playSpan, pct, type PeriodStats, type Ranked } from '@/utils/stats'
import { overlap } from '@/utils/compare'

export type ThenKind = 'month' | 'year'
export interface Side { start: number; end: number; ms: number; plays: number; artists: number; topArtists: Ranked[]; topTracks: Ranked[] }
export interface Moved { name: string; now: number | null; then: number | null; ms: number }
export interface ThenNow {
  kind: ThenKind
  now: Side
  then: Side
  /** Both sides stop at the same day (the period isn't over). */
  soFar: boolean
  delta: number | null
  score: number
  label: string
  stayed: Moved[]
  fresh: Moved[]
  faded: Moved[]
}

const TOP = 60, SHOW = 6, HIGH = 20

export function changeLabel(score: number): string {
  return score >= 60 ? 'Still you' : score >= 35 ? 'Same you, new favourites' : score >= 15 ? 'You’ve moved on' : 'A different person'
}

/** Who's in both tops, who arrived and who left. Ranks are 1-based. */
export function movements(now: Ranked[], then: Ranked[]): Pick<ThenNow, 'stayed' | 'fresh' | 'faded'> {
  const rank = (l: Ranked[]) => new Map(l.map((a, i) => [a.name, i + 1]))
  const n = rank(now), t = rank(then)
  const stayed = now.filter(a => t.has(a.name) && Math.min(n.get(a.name)!, t.get(a.name)!) <= HIGH)
    .map(a => ({ name: a.name, now: n.get(a.name)!, then: t.get(a.name)!, ms: a.ms }))
    .sort((a, b) => (a.now + a.then) - (b.now + b.then)).slice(0, SHOW)
  const fresh = now.slice(0, HIGH).filter(a => !t.has(a.name)).slice(0, SHOW).map(a => ({ name: a.name, now: n.get(a.name)!, then: null, ms: a.ms }))
  const faded = then.slice(0, HIGH).filter(a => !n.has(a.name)).slice(0, SHOW).map(a => ({ name: a.name, now: null, then: t.get(a.name)!, ms: a.ms }))
  return { stayed, fresh, faded }
}

/**
 * How many periods back "now" is: the current one, or, in the first week of a month (the
 * first fortnight of a year), the one just finished, since there's nothing to say yet.
 */
export function baseBack(kind: ThenKind, now: Date): number {
  return kind === 'month' ? (now.getDate() < 8 ? 1 : 0) : (now.getMonth() === 0 && now.getDate() < 15 ? 1 : 0)
}

const side = (s: PeriodStats): Side => ({ start: s.start, end: s.end, ms: s.ms, plays: s.plays, artists: s.artists, topArtists: s.topArtists, topTracks: s.topTracks.slice(0, 5) })

export function* thenNowJob(kind: ThenKind, years: number, now: Date, offsetSec: number): Job<ThenNow> {
  const back = baseBack(kind, now), far = back + years * (kind === 'month' ? 12 : 1)
  const cur = periodRange(kind, now, offsetSec, back), old = periodRange(kind, now, offsetSec, far)
  const t = Math.floor(now.getTime() / 1000) + 1
  const soFar = back === 0
  const a: PeriodStats = yield* periodStatsJob(kind, { now, offsetSec, back, topN: TOP, cutoff: soFar ? t : undefined })
  const b: PeriodStats = yield* periodStatsJob(kind, { now, offsetSec, back: far, topN: TOP, cutoff: soFar ? old.start + (t - cur.start) : undefined })
  const share = (l: Ranked[]) => new Map(l.map(x => [x.name, x.ms]))
  const score = Math.round(100 * overlap(share(a.topArtists), share(b.topArtists)))
  return { kind, now: side(a), then: side(b), soFar, delta: pct(a.ms, b.ms), score, label: changeLabel(score), ...movements(a.topArtists, b.topArtists) }
}

export function thenNowAsync(kind: ThenKind, years: number, now: Date = new Date()): Promise<ThenNow> {
  const off = localOffsetSec(now)
  return cachedAsync(`then.${kind}.${years}`, `${off}:${Math.floor(now.getTime() / 3_600_000)}`, () => thenNowJob(kind, years, now, off))
}

/** The earlier years worth comparing with (at least a few songs then), nearest first. */
export function* thenYearsJob(kind: ThenKind, now: Date, offsetSec: number, firstT: number): Job<number[]> {
  const back = baseBack(kind, now), out: number[] = []
  for (let y = 1; y <= 30; y++) {
    const r = periodRange(kind, now, offsetSec, back + y * (kind === 'month' ? 12 : 1))
    if (r.end <= firstT) break
    const c: { n: number } | null = yield first(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM plays WHERE track IS NOT NULL AND t >= ? AND t < ? LIMIT 10)`, [r.start, r.end])
    if ((c?.n ?? 0) >= 10) out.push(y)
  }
  return out
}
export function thenYearsAsync(kind: ThenKind, now: Date = new Date()): Promise<number[]> {
  const off = localOffsetSec(now), span = playSpan()
  if (!span) return Promise.resolve([])
  return cachedAsync(`thenYears.${kind}`, `${off}:${now.getFullYear()}-${now.getMonth()}-${baseBack(kind, now)}`, () => thenYearsJob(kind, now, off, span.first))
}
