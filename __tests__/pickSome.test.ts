import { addToCart, clearCart, pickSome, type QueueItem } from '@/utils/queueCart'

const it_ = (n: number): QueueItem => ({ uri: `spotify:track:${n}`, name: `s${n}`, artist: 'a' })
const list = Array.from({ length: 30 }, (_, i) => it_(i))

describe('"+ 10 songs"', () => {
  beforeEach(() => clearCart())
  it('picks that many different songs, in the playlist’s order', () => {
    const got = pickSome([...list, ...list], 10).map(x => Number(x.uri.split(':')[2]))
    expect(new Set(got).size).toBe(10)
    expect(got).toEqual([...got].sort((a, b) => a - b))
  })
  it('skips what’s queued already, and gives what’s left of a short playlist', () => {
    addToCart(it_(0)); addToCart(it_(1))
    expect(pickSome(list.slice(0, 5), 10).map(x => x.name)).toEqual(['s2', 's3', 's4'])
    expect(pickSome(list.slice(0, 2), 10)).toEqual([])
  })
})
