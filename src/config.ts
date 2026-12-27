export const GAME = {
  step: 1 / 60,
  maxSteps: 5,
  slow: 0.26,
  floors: 4,
  bays: 4,
  depth: 3,
  pitch: 3.2,
  level: 3.28,
  machineX: 12.6,
  reach: 8.25,
  top: 17.7,
  radius: 1.26,
  maxYaw: 0.45,
  minCable: 5.7,
  maxCable: 16.25,
  startCable: 10.1,
  rotationSpeed: 0.61,
  hoistSpeed: 4.4,
  windup: 0.38,
  cooldown: 1.74,
  launchSpeed: 16.8,
  shock: 4.65,
  gravity: 13.5,
  maxChips: 68,
  maxAwake: 110,
  maxParticles: 440,
} as const
export type Point = { x: number; y: number; z: number }
export const clamp = (x: number, low: number, high: number) => Math.min(high, Math.max(low, x))
export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}

// Arcade dimensions, radians and metres. One set of pivots for graphics and physics.
export const DIGGER = {
  startX: 7.15,
  startZ: 0.32,
  pivot: 0.78,
  height: 1.68,
  offset: -0.32,
  boom: 4.65,
  stick: 3.18,
  width: 1.68,
  maxForward: 3.15,
  maxReverse: 2.3,
  accel: 2.5,
  brake: 5.2,
  steering: 0.9,
  slew: 1.08,
  lift: 0.56,
  fold: 0.86,
  curl: 1.46,
  stroke: 1.96,
  cooldown: 0.24,
  xMin: -13.6,
  xMax: 14.2,
  zMin: -4.25,
  zMax: 5.1,
  boomRange: [0.08, 1.31],
  elbowRange: [0.9, 2.38],
  wristRange: [-1.42, 0.82],
  // Forward and upward coordinates along the scoop profile, ending at the teeth.
  profile: [
    [0, 0],
    [0.12, 0.46],
    [0.66, 0.61],
    [1.02, 0.37],
    [1.19, -0.56],
    [1.28, -0.83],
  ],
} as const
