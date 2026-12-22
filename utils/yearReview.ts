/**
 * Year in review (2.0.60): what a year's story shows on top of a week's or a month's:
 * the artist of every month, who you found, your eras, and the moments (first song,
 * biggest day, longest streak, milestones).
 */
import { all, first, type Job } from '@/utils/sqlJob'
import { erasJob, type Era } from '@/utils/eras'
import { milestonesJob, newToYouJob, type Milestone } from '@/utils/highlights'

const DAY = 86_400
const MUSIC = 'track IS NOT NULL'

export interface YearExtras {
  /** Each month's top artist (null: nothing played). */
  months:     ({ artist: string; ms: number } | null)[]
  /** Artists first heard this year, most played first. Empty when "first" can't be known. */
  found:      { name: string; ms: number; plays: number }[]
  foundSong:  { name: string; artist: string; uri: string | null } | null
  eras:       Era[]
  /** The year's first song. Null when your history starts partway through the year. */
  firstSong:  { name: string; artist: string; t: number } | null
  bigDay:     { t: number; ms: number; plays: number } | null
  streak:     { length: number; from: number; to: number } | null
  milestones: Milestone[]
}

export function* yearExtrasJob(from: number, to: number, now: Date, offsetSec: number): Job<YearExtras> {
  const off = Math.round(offsetSec)
  const y = new Date((from + off) * 1000 + DAY * 1000).getUTCFullYear()     // a day in: safe from DST edges

  const months: YearExtras['months'] = []
  for (let m = 0; m < 12; m++) {
    const r: { artist: string; ms: number } | null = yield first(
      `SELECT artist, SUM(ms) AS ms FROM plays WHERE ${MUSIC} AND artist IS NOT NULL AND t >= ? AND t < ?
       GROUP BY artist ORDER BY ms DESC, artist LIMIT 1`, [Date.UTC(y, m, 1) / 1000 - off, Date.UTC(y, m + 1, 1) / 1000 - off])
    months.push(r ? { artist: r.artist, ms: r.ms } : null)
  }

  const fresh = yield* newToYouJob(from, to, 6)
  const found = fresh.trusted ? fresh.topArtists.map(a => ({ name: a.name, ms: a.ms, plays: a.plays })) : []
  let foundSong: YearExtras['foundSong'] = null
  if (found.length) {
    const s: { name: string; uri: string | null } | null = yield first(
      `SELECT track AS name, MAX(NULLIF(uri, '')) AS uri FROM plays WHERE ${MUSIC} AND artist = ? AND t >= ? AND t < ?
       GROUP BY track ORDER BY COUNT(*) DESC, SUM(ms) DESC, track LIMIT 1`, [found[0].name, from, to])
    if (s) foundSong = { name: s.name, artist: found[0].name, uri: s.uri }
  }

  // Eras that spent at least two weeks in this year, oldest first.
  const eras = (yield* erasJob(now, off))
    .filter((e: Era) => Math.min(e.end, to) - Math.max(e.start, from) >= 14 * DAY)
    .sort((a: Era, b: Era) => b.ms - a.ms).slice(0, 5).sort((a: Era, b: Era) => a.start - b.start)

  const f: { name: string; artist: string | null; t: number } | null = yield first(
    `SELECT track AS name, artist, t FROM plays WHERE ${MUSIC} AND t >= ? AND t < ? ORDER BY t, uri LIMIT 1`, [from, to])
  const firstSong = f && f.t < from + 3 * DAY ? { name: f.name, artist: f.artist ?? '', t: f.t } : null

  const days: { d: number; ms: number; n: number }[] = yield all(
    `SELECT CAST((t + ${off}) / ${DAY} AS INTEGER) AS d, SUM(ms) AS ms, COUNT(*) AS n FROM plays
     WHERE ${MUSIC} AND t >= ? AND t < ? GROUP BY d ORDER BY d`, [from, to])
  let bigDay: YearExtras['bigDay'] = null, streak: YearExtras['streak'] = null, run = 0
  days.forEach((r, i) => {
    const t = r.d * DAY - off + DAY / 2                                     // its local noon
    if (!bigDay || r.ms > bigDay.ms) bigDay = { t, ms: r.ms, plays: r.n }
    run = i && days[i - 1].d === r.d - 1 ? run + 1 : 1
    if (!streak || run > streak.length) streak = { length: run, from: t - (run - 1) * DAY, to: t }
  })

  const miles = yield* milestonesJob()
  return { months, found, foundSong, eras, firstSong, bigDay, streak, milestones: miles.reached.filter((m: Milestone) => m.t >= from && m.t < to).reverse() }
}

/** From 1 December to 15 January there's a year to look back on: which, and how far back. */
export function reviewYear(now: Date = new Date()): { year: number; back: 0 | 1 } | null {
  const m = now.getMonth()
  if (m === 11) return { year: now.getFullYear(), back: 0 }
  if (m === 0 && now.getDate() <= 15) return { year: now.getFullYear() - 1, back: 1 }
  return null
}
