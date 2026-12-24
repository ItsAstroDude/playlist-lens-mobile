// utils/reanimatedLeak patches an internal Reanimated function; it must never crash launch.
const PATH = 'react-native-reanimated/src/ReanimatedModule'

function load(module: Record<string, unknown> | undefined) {
  jest.isolateModules(() => {
    jest.doMock(PATH, () => ({ ReanimatedModule: module }), { virtual: true })
    require('@/utils/reanimatedLeak')
  })
}

afterEach(() => { jest.dontMock(PATH); jest.useRealTimers() })

it('marks a removed view again one second later', () => {
  jest.useFakeTimers()
  const original = jest.fn()
  const mod: Record<string, any> = { markNodeAsRemovable: original }
  load(mod)
  expect(mod.markNodeAsRemovable).not.toBe(original)
  mod.markNodeAsRemovable('w')
  expect(original).toHaveBeenCalledTimes(1)
  jest.advanceTimersByTime(1000)
  expect(original).toHaveBeenCalledTimes(2)
  expect(original).toHaveBeenLastCalledWith('w')
})

it('skips the patch instead of crashing when the internal API is gone', () => {
  expect(() => load({})).not.toThrow()
  expect(() => load(undefined)).not.toThrow()
})
