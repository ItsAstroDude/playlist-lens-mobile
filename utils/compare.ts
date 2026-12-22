/**
 * Compare: how alike two playlists are (2.0.58). One 0–100 score from what both hold:
 * the artists, the genres and the very same songs. Pure; tested.
 */
import type { PlaylistAnalysis, SpotifyTrack } from '@/types'

export interface SharedArtist { id: string; name: string; a: number; b: number }
export interface Match {
  score: number
  label: string
  songs: SpotifyTrack[]
  artists: SharedArtist[]
}

const norm = (s: string) => s.toLowerCase().trim()
/** The same song on another release has another id: match on title + main artist too. */
const songKey = (t: SpotifyTrack) => `${norm(t.name)}|${norm(t.artists[0]?.name ?? '')}`

function artistCounts(tracks: SpotifyTrack[]): Map<string, { name: string; n: number }> {
  const m = new Map<string, { name: string; n: number }>()
  for (const t of tracks) for (const x of t.artists) {
    const k = x.id || norm(x.name)
    const e = m.get(k)
    if (e) e.n++; else m.set(k, { name: x.name, n: 1 })
  }
  return m
}

/** How much two sets of shares overlap, 0–1 (1 = the same mix in the same amounts). */
export function overlap(a: Map<string, number>, b: Map<string, number>): number {
  let ta = 0, tb = 0, both = 0
  a.forEach(v => { ta += v }); b.forEach(v => { tb += v })
  if (!ta || !tb) return 0
  a.forEach((v, k) => { both += Math.min(v / ta, (b.get(k) ?? 0) / tb) })
  return both
}

export function matchLabel(score: number): string {
  return score >= 85 ? 'Practically twins' : score >= 65 ? 'Two of a kind' : score >= 40 ? 'Close family' : score >= 20 ? 'Some common ground' : score >= 8 ? 'Distant cousins' : 'Worlds apart'
}

export function matchPlaylists(a: PlaylistAnalysis, b: PlaylistAnalysis): Match {
  const keysB = new Set(b.tracks.map(songKey))
  const taken = new Set<string>()
  const songs = a.tracks.filter(t => {
    const k = songKey(t)
    if (!keysB.has(k) || taken.has(k)) return false
    taken.add(k)
    return true
  })

  const ca = artistCounts(a.tracks), cb = artistCounts(b.tracks)
  const artists: SharedArtist[] = []
  ca.forEach((e, id) => { const o = cb.get(id); if (o) artists.push({ id, name: e.name, a: e.n, b: o.n }) })
  // The ones that matter to both first: many songs in one and one in the other ranks low.
  artists.sort((x, y) => Math.min(y.a, y.b) - Math.min(x.a, x.b) || (y.a + y.b) - (x.a + x.b))

  const nums = (m: Map<string, { n: number }>) => new Map([...m].map(([k, v]) => [k, v.n]))
  const smaller = Math.min(new Set(a.tracks.map(songKey)).size, keysB.size)
  const parts: [weight: number, value: number][] = [
    [0.4, overlap(nums(ca), nums(cb))],
    [0.2, smaller ? songs.length / smaller : 0],
  ]
  // Genres only count when Spotify gave us some for both sides.
  if (a.topGenres.length && b.topGenres.length) {
    parts.push([0.4, overlap(new Map(a.topGenres.map(g => [g.genre, g.count])), new Map(b.topGenres.map(g => [g.genre, g.count])))])
  }
  const weight = parts.reduce((s, [w]) => s + w, 0)
  const score = Math.max(0, Math.min(100, Math.round(100 * parts.reduce((s, [w, v]) => s + w * v, 0) / weight)))
  return { score, label: matchLabel(score), songs, artists }
}
