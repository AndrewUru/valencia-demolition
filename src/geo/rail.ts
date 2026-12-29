import type { XY } from './projection.ts'

/** Railways of València from OpenStreetMap, written by scripts/import-rail.ts in the frame of the complex. */
export type System = 'cercanias' | 'ave' | 'metro' | 'tram'
export type RailTrack = { kind: 'rail' | 'metro' | 'tram'; wide: boolean; level: number; line: XY[] }
/** Stretch of a mapped way, in the order in which the line runs over it. */
export type Piece = { way: number; from: number; to: number; same: boolean; level: number }
export type RailLine = { system: System; ref: string; to: string; color: string; points: XY[]; pieces: Piece[]; stops: { name: string; s: number }[] }
export type RailMap = { source: string; license: string; tracks: RailTrack[]; lines: RailLine[]; platforms: { closed: boolean; line: XY[] }[]; entrances: XY[] }

const pairs = (flat: number[]): XY[] => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]])
export function railFrom(source: string): RailMap {
  const d = JSON.parse(source)
  return {
    source: d.source, license: d.license, entrances: d.entrances,
    tracks: d.tracks.map((t: { kind: RailTrack['kind']; wide: number; level: number; line: number[] }) => ({ kind: t.kind, wide: !!t.wide, level: t.level, line: pairs(t.line) })),
    platforms: d.platforms.map((p: { closed: boolean; line: number[] }) => ({ closed: !!p.closed, line: pairs(p.line) })),
    lines: d.lines.map((l: Omit<RailLine, 'points' | 'pieces'> & { points: number[]; pieces: number[] }) => ({
      ...l, points: pairs(l.points),
      pieces: Array.from({ length: l.pieces.length / 5 }, (_, i): Piece => { const [way, from, to, same, level] = l.pieces.slice(i * 5, i * 5 + 5); return { way, from, to, same: !!same, level } }),
    })),
  }
}
