/** What each quality costs. `ratio` is the most pixels drawn per point of the screen; `relief` and `leaves`, metres around the player with balconies and with leafy trees. */
export const LEVELS = [
  { name: 'Baja', ratio: 1, shadow: 2048, finish: false, contact: false, samples: 0, relief: 0, leaves: 0 },
  { name: 'Media', ratio: 1.25, shadow: 4096, finish: true, contact: false, samples: 2, relief: 65, leaves: 60 },
  { name: 'Alta', ratio: 1.5, shadow: 4096, finish: true, contact: true, samples: 4, relief: 120, leaves: 110 },
] as const
export type Level = 0 | 1 | 2

/**
 * Picks the quality by itself: it goes down when the game runs slowly for some
 * seconds, and up only once, if there is plenty to spare. Below the lowest one it
 * still draws fewer pixels.
 */
export class Pace {
  level: Level = 1
  /** Extra reduction of the resolution, for the slowest computers. */
  scale = 1
  private time = 0
  private frames = 0
  private slow = 0
  private quick = 0
  private fallen = false
  /** `dt` in seconds. Returns true when the quality has changed. */
  frame(dt: number) {
    // Loading or another window: it says nothing about the drawing.
    if (dt > 0.4) return false
    this.time += dt; this.frames++
    if (this.time < 2) return false
    const fps = this.frames / this.time
    this.time = this.frames = 0
    this.slow = fps < 34 ? this.slow + 1 : 0
    this.quick = fps > 57 ? this.quick + 1 : 0
    if (this.slow >= 2) {
      this.slow = 0
      this.fallen = true
      if (this.level > 0) { this.level--; return true }
      if (this.scale > 0.75) { this.scale = 0.7; return true }
    }
    if (this.quick >= 8 && !this.fallen && this.level < 2) { this.quick = 0; this.level++; return true }
    return false
  }
}
