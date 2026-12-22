import { storage } from '@/utils/cache'
import { insertPlays, _resetForTests } from '@/utils/playDb'
import { markReviewSeen, pickMoment, readMoment, type HomeFacts } from '@/utils/homeMoment'

const H = 3_600_000
const era = { artist: 'Phase', start: Date.UTC(2026, 9, 5) / 1000, end: Date.UTC(2026, 10, 30) / 1000, weeks: 8, ms: 20 * H, plays: 300, share: 0.4, track: null, now: true }
const base: HomeFacts = { weekday: 3, review: null, week: { ms: 4 * H, delta: 12, topArtist: 'A' }, lastWeek: null, era, life: { ms: 900 * H, topArtist: 'B' }, tracked: true }

describe('the big card on Home', () => {
  it('picks one thing, in order', () => {
    expect(pickMoment({ ...base, review: { year: 2026, back: 0 } })).toMatchObject({ id: 'review', value: '2026', href: '/story?kind=year&back=0' })
    expect(pickMoment(base)).toMatchObject({ id: 'week', line: '+12% vs last week at this point' })
    const thin = { ...base, week: { ms: 20 * 60_000, delta: null } }
    expect(pickMoment({ ...thin, weekday: 1, lastWeek: { ms: 9 * H } })).toMatchObject({ id: 'lastWeek', href: '/story?kind=week&back=1' })
    expect(pickMoment(thin)).toMatchObject({ id: 'era', value: 'Phase era', line: '20h · since Oct 2026' })
    expect(pickMoment({ ...thin, era: null }).id).toBe('week')
    expect(pickMoment({ ...base, week: null, era: null }).id).toBe('life')
    expect(pickMoment({ ...base, week: null, era: null, life: null }).button).toBeUndefined()
    expect(pickMoment({ ...base, week: null, era: null, life: null, tracked: false })).toMatchObject({ id: 'empty', href: '/settings' })
  })
  it('the review steps aside once played, and comes back when the year is over', () => {
    storage.clearAll(); _resetForTests()
    insertPlays(Array.from({ length: 60 }, (_, i) => ({
      ts: new Date(Date.UTC(2026, 11, 21, 8) + i * 300_000).toISOString(), ms_played: 200_000, spotify_track_uri: `spotify:track:${i}`,
      master_metadata_track_name: `S${i}`, master_metadata_album_artist_name: 'A', master_metadata_album_album_name: 'Al' })), 'recent')
    const dec = new Date(2026, 11, 22, 12)
    expect(readMoment(dec).id).toBe('review')
    markReviewSeen(2026, 0)
    expect(readMoment(dec).id).toBe('week')
    expect(readMoment(new Date(2027, 0, 5, 12)).id).toBe('review')
  })
})
