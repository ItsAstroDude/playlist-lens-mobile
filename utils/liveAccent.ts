/**
 * The live accent (2.0.66): while a song plays, its colour stands in for the accent you
 * chose, everywhere. `Colors.greenPrimary` and friends in constants/theme read it, so:
 *  - a component that shows the accent calls `useAccent()`, which redraws it on a change;
 *  - a stylesheet that contains the accent is made with `liveStyles`, not StyleSheet.create.
 * Imports nothing of ours: the theme reads this file.
 */
import { useSyncExternalStore } from 'react'

export interface LiveAccent {
  /** For the current theme's surfaces. */
  ui: string
  /** For surfaces that are dark in every theme (photo cards). */
  onDark: string
}

let live: LiveAccent | null = null
let version = 0
const subs = new Set<() => void>()

/** The song's accent, or null when your own applies. */
export function liveAccent(): LiveAccent | null { return live }

export function setLiveAccent(next: LiveAccent | null): void {
  if (next?.ui === live?.ui && next?.onDark === live?.onDark) return
  live = next
  version++
  subs.forEach(f => f())
}

const subscribe = (cb: () => void) => { subs.add(cb); return () => { subs.delete(cb) } }
const getVersion = () => version

/** Redraws the component when the accent changes. The number works as a memo dependency. */
export function useAccent(): number {
  return useSyncExternalStore(subscribe, getVersion, getVersion)
}

/** A stylesheet that is rebuilt, on its next use, after the accent changed. */
export function liveStyles<T extends object>(build: () => T): T {
  let made: T | null = null, at = -1
  const now = () => { if (!made || at !== version) { made = build(); at = version } return made }
  return new Proxy({} as T, { get: (_, key) => (now() as any)[key] })
}
