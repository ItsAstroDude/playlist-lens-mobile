/**
 * Which smart playlists are on your Spotify (2.0.60): their ids there, when they were
 * last updated, and whether they refresh every Monday. Kept apart from the lists
 * themselves so the outbox can use it too. Cleared on logout like everything else.
 */
import { useSyncExternalStore } from 'react'
import { storage } from '@/utils/cache'

export interface SmartSaved {
  /** On Spotify (missing until the outbox has made it). */
  playlistId?: string
  /** What it holds there, as last sent. */
  uris?: string[]
  /** When it was last saved here (ms). */
  at: number
  auto?: boolean
}
const KEY = 'smart.saved'
const subs = new Set<() => void>()
let memo: { raw: string; value: Record<string, SmartSaved> } = { raw: '', value: {} }

export function smartSaved(): Record<string, SmartSaved> {
  const raw = storage.getString(KEY) ?? '{}'
  if (raw !== memo.raw) {
    let value: Record<string, SmartSaved> = {}
    try { const v = JSON.parse(raw); if (v && typeof v === 'object' && !Array.isArray(v)) value = v } catch { /* unreadable: start over */ }
    memo = { raw, value }
  }
  return memo.value
}
export function updateSmart(id: string, change: Partial<SmartSaved>): void {
  const all = smartSaved()
  storage.set(KEY, JSON.stringify({ ...all, [id]: { ...(all[id] ?? { at: 0 }), ...change } }))
  subs.forEach(f => f())
}
export function forgetSmart(id: string): void {
  const { [id]: _gone, ...rest } = smartSaved()
  storage.set(KEY, JSON.stringify(rest))
  subs.forEach(f => f())
}
export function useSmartSaved(): Record<string, SmartSaved> {
  return useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb) } }, smartSaved)
}
