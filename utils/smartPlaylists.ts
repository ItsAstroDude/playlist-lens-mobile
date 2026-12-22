/**
 * Smart playlists (2.0.60): playlists made from your own listening, saved to Spotify in
 * one tap. The lists come from the play database (so an import counts too); saving goes
 * through the outbox. "Every Monday" ones are refreshed by the app itself, the first time
 * it's open each week: your imported history only lives on this phone, so the server
 * couldn't make them.
 */
import { all, first, cachedAsync, type Job } from '@/utils/sqlJob'
import { localOffsetSec, localDay, periodRange } from '@/utils/stats'
import { onThisDayJob } from '@/utils/highlights'
import { storage } from '@/utils/cache'
import { enqueue } from '@/utils/outbox'
import { smartSaved, updateSmart } from '@/utils/smartState'
import type { QueueItem } from '@/utils/queueCart'

const DAY = 86_400
const PLAYABLE = `track IS NOT NULL AND uri LIKE 'spotify:track:%'`

export type SmartId = 'top50' | 'repeat' | 'fresh' | 'forgotten' | 'onthisday' | `year-${number}`
export interface SmartSong extends QueueItem { plays: number }
export interface SmartList {
  id:       SmartId
  title:    string
  hint:     string
  /** The name on Spotify. */
  name:     string
  /** Worth refreshing weekly. */
  weekly:   boolean
  songs:    SmartSong[]
}
/** Fewer songs than this isn't a playlist. */
export const MIN_SONGS = 5

type Row = { name: string; artist: string | null; uri: string; plays: number; last: number }
const song = (r: Row): SmartSong => ({ uri: r.uri, name: r.name, artist: r.artist ?? '', plays: r.plays })

function top(from: number, to: number, minPlays: number, limit: number) {
  return all(
    `SELECT track AS name, artist, MAX(uri) AS uri, COUNT(*) AS plays, MAX(t) AS last FROM plays
     WHERE ${PLAYABLE} AND t >= ? AND t < ? GROUP BY track, artist HAVING COUNT(*) >= ?
     ORDER BY plays DESC, SUM(ms) DESC, track LIMIT ?`, [from, to, minPlays, limit])
}

export function* smartJob(now: Date, offsetSec: number): Job<SmartList[]> {
  const t = Math.floor(now.getTime() / 1000) + 1
  const year = new Date(now.getTime() + offsetSec * 1000).getUTCFullYear()
  const out: SmartList[] = []

  const top50: Row[] = yield top(t - 30 * DAY, t, 1, 50)
  out.push({ id: 'top50', title: 'Top 50 this month', hint: 'What you played most in the last 30 days', name: 'Top 50 this month', weekly: true, songs: top50.map(song) })

  const repeat: Row[] = yield top(t - 10 * DAY, t, 3, 30)
  out.push({ id: 'repeat', title: 'On repeat', hint: 'The ones you can’t leave alone right now', name: 'On repeat', weekly: true, songs: repeat.map(song) })

  // New to you: only once the history starts well before the window, or everything is "new".
  const span: { a: number | null } | null = yield first(`SELECT MIN(t) AS a FROM plays`)
  const since = t - 60 * DAY
  if (span?.a != null && span.a < since - 60 * DAY) {
    const fresh: Row[] = yield all(
      `SELECT p.track AS name, p.artist AS artist, MAX(p.uri) AS uri, COUNT(*) AS plays, MAX(p.t) AS last FROM plays p
       WHERE p.track IS NOT NULL AND p.uri LIKE 'spotify:track:%' AND p.t >= ?
         AND NOT EXISTS (SELECT 1 FROM plays o WHERE o.artist = p.artist AND o.t < ? AND o.track = p.track)
       GROUP BY p.track, p.artist HAVING COUNT(*) >= 2 ORDER BY plays DESC, SUM(p.ms) DESC, p.track LIMIT 50`, [since, since])
    out.push({ id: 'fresh', title: 'New to you', hint: 'Songs you found in the last two months and came back to', name: 'New to me', weekly: true, songs: fresh.map(song) })
  }

  // Forgotten: played a lot, then not at all for three months. Longest gone counts for more.
  const gone: Row[] = yield all(
    `SELECT track AS name, artist, MAX(uri) AS uri, COUNT(*) AS plays, MAX(t) AS last FROM plays WHERE ${PLAYABLE}
     GROUP BY track, artist HAVING COUNT(*) >= 6 AND MAX(t) < ? ORDER BY plays DESC, track LIMIT 300`, [t - 90 * DAY])
  const score = (r: Row) => r.plays * Math.log1p((t - r.last) / DAY)
  out.push({ id: 'forgotten', title: 'Forgotten favourites', hint: 'Played a lot, then not once in three months', name: 'Forgotten favourites', weekly: true,
    songs: gone.sort((a, b) => score(b) - score(a)).slice(0, 50).map(song) })

  const otd = yield* onThisDayJob(now, offsetSec, 12)
  const seen = new Set<string>()
  const date = now.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })
  out.push({ id: 'onthisday', title: 'On this day', hint: `What you played on ${date} in other years`, name: `On this day · ${date}`, weekly: false,
    songs: otd.flatMap(y => y.tracks).filter(x => x.uri?.startsWith('spotify:track:') && !seen.has(x.uri) && !!seen.add(x.uri))
      .slice(0, 50).map(x => ({ uri: x.uri!, name: x.name, artist: x.artist, plays: x.plays })) })

  const yr = periodRange('year', now, offsetSec)
  const best: Row[] = yield top(yr.start, yr.end, 2, 100)
  out.push({ id: `year-${year}`, title: `Your top songs ${year}`, hint: `Up to 100, most played first`, name: `My top songs ${year}`, weekly: true, songs: best.map(song) })

  return out.filter(l => l.songs.length >= MIN_SONGS)
}

export function smartAsync(now: Date = new Date()): Promise<SmartList[]> {
  const off = localOffsetSec(now)
  return cachedAsync('smart', `${off}:${localDay(Math.floor(now.getTime() / 1000), off)}`, () => smartJob(now, off))
}

/** Save (or update) a list on Spotify: done at once here, sent by the outbox. */
export function saveSmart(l: SmartList, now = Date.now(), auto = false): void {
  const uris = l.songs.map(s => s.uri)
  updateSmart(l.id, { at: now })
  enqueue({ kind: 'smart', id: l.id, name: l.name, description: `${l.hint}. Made with playlist.lens`, uris, ...(auto ? { auto } : {}) }, now)
}

/** Local week number (Monday-start). */
const weekOf = (ms: number) => Math.floor((localDay(Math.floor(ms / 1000), localOffsetSec(new Date(ms))) + 3) / 7)

const CHECKED = 'smart.checkedWeek'
/** Update the "every Monday" playlists that haven't been this week. Cheap when there's nothing to do. */
export async function refreshSmart(now: Date = new Date()): Promise<number> {
  const week = weekOf(now.getTime())
  if (storage.getNumber(CHECKED) === week) return 0
  const saved = smartSaved()
  const due = Object.keys(saved).filter(id => saved[id].auto && weekOf(saved[id].at) < week)
  let n = 0
  if (due.length) {
    const lists = await smartAsync(now)
    // A list that's too short this week keeps last week's songs.
    for (const l of lists) if (due.includes(l.id)) { saveSmart(l, now.getTime(), true); n++ }
  }
  storage.set(CHECKED, week)
  return n
}
