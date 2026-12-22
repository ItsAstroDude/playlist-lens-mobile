import { storage } from '@/utils/cache'
import { insertPlays, _resetForTests } from '@/utils/playDb'
import { runSync } from '@/utils/sqlJob'
import { erasJob, eraRange } from '@/utils/eras'
import { yearExtrasJob, reviewYear } from '@/utils/yearReview'
import { thenNowJob, thenYearsJob, movements, baseBack } from '@/utils/thenNow'
import { smartJob } from '@/utils/smartPlaylists'
import { storyJob } from '@/utils/storyData'
import { buildStory, slideSongs } from '@/utils/story'
import { buildStrip, seasonLines } from '@/utils/stripLines'
import type { StreamRow } from '@/utils/wrapped'

const row = (t: number, track: string, artist: string, ms = 180_000): StreamRow => ({
  ts: new Date(t).toISOString(), ms_played: ms, spotify_track_uri: `spotify:track:${track.replace(/\W/g, '')}`,
  master_metadata_track_name: track, master_metadata_album_artist_name: artist, master_metadata_album_album_name: 'Al',
})
const UTC = 0, DAY = 86_400_000
const NOW = new Date(Date.UTC(2026, 11, 22, 12))      // Tue 22 Dec 2026
/** n plays a day from one date to another (inclusive), an hour apart. */
function daily(from: string, to: string, artist: string, n: number, track = `${artist} hit`): StreamRow[] {
  const out: StreamRow[] = []
  for (let d = Date.parse(from); d <= Date.parse(to); d += DAY) for (let i = 0; i < n; i++) out.push(row(d + (8 + i) * 3_600_000, track, artist))
  return out
}
beforeEach(() => { storage.clearAll(); _resetForTests() })

describe('eras', () => {
  // Fav all the time; Phase takes over for March and April; Fling for ten days in August.
  const base = () => [
    ...daily('2025-01-06', '2026-12-20', 'Fav', 5),
    ...daily('2026-03-02', '2026-04-26', 'Phase', 6),
    ...daily('2026-08-03', '2026-08-12', 'Fling', 6),
  ]
  it('finds the phase, on its own weeks, and not the favourite or the fling', () => {
    insertPlays(base(), 'recent')
    const eras = runSync(erasJob(NOW, UTC))
    expect(eras.map(e => e.artist)).toEqual(['Phase'])
    const e = eras[0]
    expect(new Date(e.start * 1000).toISOString().slice(0, 10)).toBe('2026-03-02')
    expect(new Date(e.end * 1000).toISOString().slice(0, 10)).toBe('2026-04-27')
    expect(e).toMatchObject({ weeks: 8, plays: 56 * 6, now: false, track: { name: 'Phase hit' } })
    expect(e.share).toBeCloseTo(6 / 11, 2)
  })
  it('knows the one you are in', () => {
    insertPlays([...base(), ...daily('2026-11-16', '2026-12-21', 'Newest', 8)], 'recent')
    const eras = runSync(erasJob(NOW, UTC))
    expect(eras[0]).toMatchObject({ artist: 'Newest', now: true })
    expect(eraRange(eras[0])).toBe('Since Nov 2026')
  })
  it('a few plays, or none, are no era', () => {
    expect(runSync(erasJob(NOW, UTC))).toEqual([])
    insertPlays(daily('2026-05-04', '2026-05-31', 'Rare', 1), 'recent')
    expect(runSync(erasJob(NOW, UTC))).toEqual([])
  })
  it('names ranges', () => {
    const at = (a: string, b: string) => eraRange({ start: Date.parse(a) / 1000, end: Date.parse(b) / 1000, now: false })
    expect(at('2024-03-04T12:00Z', '2024-05-20T12:00Z')).toBe('Mar – May 2024')
    expect(at('2023-11-06T12:00Z', '2024-02-05T12:00Z')).toBe('Nov 2023 – Feb 2024')
    expect(at('2024-05-06T12:00Z', '2024-05-27T12:00Z')).toBe('May 2024')
  })
})

describe('year in review', () => {
  it('months, finds, first song, streak and biggest day', () => {
    insertPlays([
      ...daily('2025-06-01', '2025-06-10', 'Old', 2),
      ...daily('2026-01-01', '2026-01-20', 'Old', 2, 'Opener'),
      ...daily('2026-02-05', '2026-02-10', 'Found', 9),
    ], 'recent')
    const x = runSync(yearExtrasJob(Date.UTC(2026, 0, 1) / 1000, Date.UTC(2027, 0, 1) / 1000, NOW, UTC))
    expect(x.months.map(m => m?.artist ?? null).slice(0, 3)).toEqual(['Old', 'Found', null])
    expect(x.found[0]).toMatchObject({ name: 'Found', plays: 54 })
    expect(x.foundSong?.name).toBe('Found hit')
    expect(x.firstSong?.name).toBe('Opener')
    expect(x.streak?.length).toBe(20)
    expect(x.bigDay?.plays).toBe(9)
  })
  it('claims no first song when the history starts partway through the year', () => {
    insertPlays(daily('2026-05-01', '2026-05-09', 'A', 3), 'recent')
    const x = runSync(yearExtrasJob(Date.UTC(2026, 0, 1) / 1000, Date.UTC(2027, 0, 1) / 1000, NOW, UTC))
    expect(x.firstSong).toBeNull()
    expect(x.found).toEqual([])
  })
  it('the story gets the slides, only for a year', () => {
    insertPlays([...daily('2025-01-06', '2026-12-20', 'Fav', 5), ...daily('2026-03-02', '2026-04-26', 'Phase', 6)], 'recent')
    const d = runSync(storyJob('year', 0, NOW, UTC))
    const slides = buildStory(d.comparison, { year: d.year, review: true })
    const ids = slides.map(s => s.id)
    expect(ids).toEqual(expect.arrayContaining(['months', 'found', 'eras', 'moments']))
    expect(ids.at(-1)).toBe('outro')
    expect(slides[0].kicker).toBe('Your year in review')
    expect(slides.find(s => s.id === 'eras')).toMatchObject({ big: 'Your Phase era' })
    expect(slideSongs(slides, d.comparison.current.topTracks)[ids.indexOf('eras')]?.name).toBe('Phase hit')
    expect(runSync(storyJob('month', 0, NOW, UTC)).year).toBeUndefined()
  })
  it('is in season from December to mid-January', () => {
    expect(reviewYear(new Date(2026, 11, 1))).toEqual({ year: 2026, back: 0 })
    expect(reviewYear(new Date(2027, 0, 15))).toEqual({ year: 2026, back: 1 })
    expect(reviewYear(new Date(2027, 0, 16))).toBeNull()
    expect(reviewYear(new Date(2026, 10, 30))).toBeNull()
  })
  it('leads the strip in season, after your own banner', () => {
    const season = seasonLines({ review: { year: 2026, back: 0 }, era: { artist: 'X' } })
    const s = buildStrip({ custom: 'mine', season, week: [], life: [], backedUp: true })
    expect(s.slice(0, 3).map(l => l.id)).toEqual(['custom', 's.review', 's.era'])
  })
})

describe('then vs now', () => {
  it('compares up to the same day, and says who stayed, came and went', () => {
    insertPlays([
      ...daily('2025-12-01', '2025-12-31', 'Stay', 2), ...daily('2025-12-01', '2025-12-31', 'Gone', 1),
      ...daily('2026-12-01', '2026-12-21', 'Stay', 2), ...daily('2026-12-01', '2026-12-21', 'New', 1),
    ], 'recent')
    const d = runSync(thenNowJob('month', 1, NOW, UTC))
    expect(d.soFar).toBe(true)
    expect(d.now.plays).toBe(63)
    expect(d.then.plays).toBe(21 * 3 + 3)       // 22 December's three were all before noon
    expect(d.score).toBe(67)
    expect([d.stayed, d.fresh, d.faded].map(l => l.map(m => m.name))).toEqual([['Stay'], ['New'], ['Gone']])
    expect(runSync(thenYearsJob('month', NOW, UTC, Date.UTC(2025, 11, 1) / 1000))).toEqual([1])
  })
  it('early in a month it looks at the month just finished', () => {
    expect(baseBack('month', new Date(2026, 11, 3))).toBe(1)
    expect(baseBack('month', new Date(2026, 11, 8))).toBe(0)
    expect(baseBack('year', new Date(2027, 0, 3))).toBe(1)
  })
  it('nobody at all is fine', () => { expect(movements([], [])).toEqual({ stayed: [], fresh: [], faded: [] }) })
})

describe('smart playlists', () => {
  it('forgotten means loved, then silent for three months; short lists stay away', () => {
    const many = (from: string, to: string, tag: string, per: number) => [1, 2, 3, 4, 5, 6].flatMap(i => daily(from, to, tag, per, `${tag} ${i}`))
    insertPlays([...many('2025-02-01', '2025-02-08', 'Lost', 1), ...many('2026-12-10', '2026-12-20', 'Hot', 1), ...daily('2026-12-01', '2026-12-02', 'Once', 1)], 'recent')
    const lists = runSync(smartJob(NOW, UTC))
    const by = Object.fromEntries(lists.map(l => [l.id, l.songs.map(s => s.name)]))
    expect(by.forgotten.sort()).toEqual([1, 2, 3, 4, 5, 6].map(i => `Lost ${i}`))
    expect(by.top50).toHaveLength(7)
    expect(by.repeat).toHaveLength(6)
    expect(by.fresh.every(n => !n.startsWith('Lost'))).toBe(true)
    expect(by['year-2026']).toBeDefined()
    expect(by.onthisday).toBeUndefined()
  })
})
