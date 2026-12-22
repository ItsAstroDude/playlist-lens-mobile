import { matchLabel, matchPlaylists, overlap } from '@/utils/compare'
import { makeAnalysis } from './fixtures'
import type { SpotifyTrack } from '@/types'

const song = (id: string, name: string, artist: string): SpotifyTrack => ({
  id, uri: `spotify:track:${id}`, name, popularity: 50, duration_ms: 1000, artists: [{ id: `id-${artist}`, name: artist }],
  album: { name: 'x', release_date: '2020', images: [] }, external_urls: { spotify: '' },
})
const pl = (tracks: SpotifyTrack[], genres: [string, number][] = []) =>
  makeAnalysis({ tracks, topGenres: genres.map(([genre, count]) => ({ genre, count })) })

describe('compare: the match', () => {
  const a = pl([song('1', 'One', 'X'), song('2', 'Two', 'X'), song('3', 'Three', 'Y')], [['pop', 4], ['rock', 2]])
  it('the same playlist is 100, nothing in common is 0', () => {
    expect(matchPlaylists(a, a)).toMatchObject({ score: 100, label: 'Practically twins' })
    const z = pl([song('9', 'Nine', 'Z')], [['jazz', 1]])
    expect(matchPlaylists(a, z)).toMatchObject({ score: 0, label: 'Worlds apart', songs: [], artists: [] })
  })
  it('finds shared artists (counts per side) and the same song on another release, once', () => {
    const b = pl([song('1b', 'one', 'X'), song('7', 'Seven', 'Y'), song('8', 'Eight', 'Y')])
    const m = matchPlaylists(a, b)
    expect(m.songs.map(t => t.id)).toEqual(['1'])
    expect(m.artists).toEqual([{ id: 'id-X', name: 'X', a: 2, b: 1 }, { id: 'id-Y', name: 'Y', a: 1, b: 2 }])
    expect(matchPlaylists(pl([song('1', 'One', 'X'), song('1c', 'One', 'X')]), b).songs).toHaveLength(1)
  })
  it('is the same either way round, and missing genres don’t count against it', () => {
    const b = pl([song('1', 'One', 'X'), song('5', 'Five', 'Q')], [['pop', 1]])
    expect(matchPlaylists(a, b).score).toBe(matchPlaylists(b, a).score)
    const bare = pl(a.tracks)
    expect(matchPlaylists(a, bare).score).toBe(100)
  })
  it('handles empty lists', () => {
    expect(matchPlaylists(pl([]), pl([])).score).toBe(0)
    expect(overlap(new Map(), new Map([['a', 1]]))).toBe(0)
    expect(matchLabel(50)).toBe('Close family')
  })
})
