const mockPost = jest.fn(), mockGet = jest.fn()
jest.mock('@/utils/api', () => {
  class ApiError extends Error { status = 0 }
  return { ApiError, api: { post: (...a: unknown[]) => mockPost(...a), get: (...a: unknown[]) => mockGet(...a) } }
})
jest.mock('@/utils/dialog', () => ({ showToast: jest.fn() }))
jest.mock('@/utils/scopeStatus', () => ({ setScopeStatus: jest.fn() }))

import { storage } from '@/utils/cache'
import { insertPlays, _resetForTests } from '@/utils/playDb'
import { _resetOutbox, enqueue, kick, pendingCount } from '@/utils/outbox'
import { smartSaved, updateSmart } from '@/utils/smartState'
import { refreshSmart } from '@/utils/smartPlaylists'

const job = (uris: string[], auto?: boolean) => ({ kind: 'smart' as const, id: 'top50', name: 'Top 50', description: 'd', uris, ...(auto ? { auto } : {}) })
const run = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); await kick(); for (let i = 0; i < 30; i++) await Promise.resolve() }
const paths = () => mockPost.mock.calls.map(c => c[0])

beforeEach(() => { storage.clearAll(); _resetForTests(); _resetOutbox(); mockPost.mockReset(); mockGet.mockReset()
  mockPost.mockResolvedValue({ id: 'PL' }); mockGet.mockResolvedValue({ items: [{ id: 'PL' }], total: 1 }) })
afterEach(() => _resetOutbox())

describe('smart playlists in the outbox', () => {
  it('makes it once, then swaps the songs in the same playlist', async () => {
    enqueue(job(['a', 'b'])); await run()
    expect(paths()).toEqual(['/api/playlist/create'])
    expect(smartSaved().top50).toMatchObject({ playlistId: 'PL', uris: ['a', 'b'] })
    enqueue(job(['b', 'c'])); await run()
    expect(mockPost.mock.calls.slice(1)).toEqual([
      ['/api/playlist/PL/remove', { uris: ['a', 'b', 'c'] }], ['/api/playlist/PL/add', { uris: ['b', 'c'] }]])
    expect(smartSaved().top50.uris).toEqual(['b', 'c'])
    expect(pendingCount()).toBe(0)
  })
  it('the newest version replaces one still waiting', async () => {
    mockPost.mockRejectedValue(new Error('down'))
    enqueue(job(['a'])); await run(); enqueue(job(['b'])); await run()
    expect(pendingCount()).toBe(1)
  })
  it('deleted on Spotify: Monday leaves it, a tap makes a new one', async () => {
    updateSmart('top50', { playlistId: 'PL', uris: ['a'], at: 1, auto: true })
    mockGet.mockResolvedValue({ items: [{ id: 'other' }], total: 1 })
    enqueue(job(['b'], true)); await run()
    expect(paths()).toEqual([]); expect(smartSaved().top50).toBeUndefined(); expect(pendingCount()).toBe(0)
    updateSmart('top50', { playlistId: 'PL', uris: ['a'], at: 1 })
    enqueue(job(['b'])); await run()
    expect(paths()).toEqual(['/api/playlist/create'])
  })
  it('gives no verdict when the library is longer than the page', async () => {
    updateSmart('top50', { playlistId: 'PL', uris: ['a'], at: 1 })
    mockGet.mockResolvedValue({ items: [{ id: 'other' }], total: 80 })
    enqueue(job(['b'], true)); await run()
    expect(paths()).toEqual(['/api/playlist/PL/remove', '/api/playlist/PL/add'])
  })
})

describe('every Monday', () => {
  const mon = new Date(2026, 11, 21, 10)
  const seed = () => insertPlays([1, 2, 3, 4, 5, 6].flatMap(i => [0, 1].map(d => ({
    ts: new Date(mon.getTime() - (d + 1) * 86_400_000 - i * 3_600_000).toISOString(), ms_played: 180_000, spotify_track_uri: `spotify:track:s${i}`,
    master_metadata_track_name: `S${i}`, master_metadata_album_artist_name: 'A', master_metadata_album_album_name: 'Al' }))), 'recent')
  it('once a week, only the ones switched on', async () => {
    seed()
    updateSmart('top50', { playlistId: 'PL', uris: ['a'], at: mon.getTime() - 3 * 86_400_000, auto: true })
    updateSmart('year-2026', { playlistId: 'P2', uris: ['a'], at: mon.getTime() - 3 * 86_400_000 })
    expect(await refreshSmart(mon)).toBe(1)
    expect(await refreshSmart(new Date(mon.getTime() + 86_400_000))).toBe(0)
    expect(await refreshSmart(new Date(mon.getTime() + 7 * 86_400_000))).toBe(1)
  })
  it('not again in a week you saved it yourself', async () => {
    seed()
    updateSmart('top50', { playlistId: 'PL', uris: ['a'], at: mon.getTime() - 3_600_000, auto: true })
    expect(await refreshSmart(mon)).toBe(0)
  })
})
