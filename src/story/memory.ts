import type { Save } from './career.ts'

const KEY = 'valencia-llegar-sin-nada'
/** Game kept in this browser. Without storage the story still works, but is not kept. */
export function recall(): unknown {
  try { const text = localStorage.getItem(KEY); return text ? JSON.parse(text) : undefined } catch { return }
}
export function remember(save: Save) { try { localStorage.setItem(KEY, JSON.stringify(save)); return true } catch { return false } }
export function forget() { try { localStorage.removeItem(KEY) } catch { /* Nothing was kept. */ } }
