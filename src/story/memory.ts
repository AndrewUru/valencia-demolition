import type { Save } from './career.ts'

const KEY = 'valencia-llegar-sin-nada'
/** Game kept in this browser. Without storage the story still works, but is not kept. */
export function recall(): unknown {
  try { const text = localStorage.getItem(KEY); return text ? JSON.parse(text) : undefined } catch { return }
}
export function remember(save: Save) { try { localStorage.setItem(KEY, JSON.stringify(save)); return true } catch { return false } }
const PREFS = 'valencia-ajustes'
type Time = 'cycle' | 'morning' | 'afternoon' | 'sunset' | 'night'
/** The story keeps its own time of day, apart from the free game. */
export type Prefs = { quality?: 'auto' | '0' | '1' | '2'; time?: Time; storyTime?: Time; hour?: number }
export function prefs(): Prefs {
  try { const v = JSON.parse(localStorage.getItem(PREFS) ?? '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} }
}
export function prefer(change: Prefs) { try { localStorage.setItem(PREFS, JSON.stringify({ ...prefs(), ...change })) } catch { /* It lasts until the page is closed. */ } }
export function forget() { try { localStorage.removeItem(KEY) } catch { /* Nothing was kept. */ } }
