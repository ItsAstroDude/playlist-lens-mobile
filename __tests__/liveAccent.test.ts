import { Colors, OwnAccent } from '@/constants/theme'
import { liveStyles, setLiveAccent } from '@/utils/liveAccent'
import { fallbackTint } from '@/utils/liquidTint'
import { vibeColor } from '@/utils/color'

describe('the song’s colour as the accent', () => {
  afterEach(() => setLiveAccent(null))
  it('replaces the accent everywhere while set, then gives yours back', () => {
    const styles = liveStyles(() => ({ a: { color: Colors.greenPrimary }, b: { backgroundColor: Colors.greenSubtle } }))
    const mine = { ...styles.a }, soft = styles.b.backgroundColor, same = styles.a
    expect(mine.color).toBe(OwnAccent.ui)
    expect(styles.a).toBe(same)   // not rebuilt on every read
    setLiveAccent({ ui: '#ff8899', onDark: '#ff8899' })
    expect([styles.a.color, Colors.accentOnDark, vibeColor(null)]).toEqual(['#ff8899', '#ff8899', '#ff8899'])
    expect(styles.b.backgroundColor).not.toBe(soft)
    expect(fallbackTint()[0]).toBe(OwnAccent.ui)   // never feeds back into itself
    setLiveAccent(null)
    expect(styles.a).toEqual(mine)
  })
})
