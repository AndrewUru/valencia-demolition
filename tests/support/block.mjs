import { materials } from '../../src/physics/materials.ts'

/** Plain four-storey block: a small, regular structure to test tools and collapse on. Not part of the game. */
export const FRAME = { floors: 4, bays: 4, depth: 3, pitch: 3.2, level: 3.28 }
const g = FRAME
export function generateBlock() {
  const parts = []
  const p = g.pitch,
    h = g.level,
    n = g.bays,
    m = g.depth
  let below = []
  for (let l = 0; l < g.floors; l++) {
    function put(
      kind,
      material,
      x,
      y,
      z,
      w,
      height,
      d,
      supports,
      needed = 1,
      face = 0,
    ) {
      const id = parts.length
      parts.push({
        id,
        kind,
        material,
        pos: { x, y, z },
        size: { x: w, y: height, z: d },
        face,
        level: l,
        supports,
        needed,
        hp: materials[material].life,
        state: 'intact',
        delay: 0,
      })
      return id
    }
    const base = l * h
    const columns = Array.from({ length: n + 1 }, (_, i) =>
      Array.from({ length: m + 1 }, (_, j) => {
        const feet = [below[i]?.[j], below[i - 1]?.[j], below[i]?.[j - 1], below[i - 1]?.[j - 1]].filter(
          (id) => id !== undefined,
        )
        return put(
          'column',
          'concrete',
          (i - n) * p,
          base + (h - 0.24) / 2,
          (j - m / 2) * p,
          0.32,
          h - 0.25,
          0.32,
          feet,
          l === 0 ? 0 : Math.ceil(feet.length * 0.6),
        )
      }),
    )
    below = Array.from({ length: n }, (_, i) =>
      Array.from({ length: m }, (_, j) => {
        const x = (i - n + 0.5) * p,
          z = (j - m / 2 + 0.5) * p
        const legs = [columns[i][j], columns[i + 1][j], columns[i][j + 1], columns[i + 1][j + 1]]
        const slab = put('floor', 'concrete', x, base + h - 0.12, z, p - 0.016, 0.232, p - 0.016, legs, 2)
        function facade(face, index) {
          const side = Math.abs(face) === 2,
            sign = Math.sign(face)
          function wall(
            kind,
            mat,
            offset,
            y,
            out,
            w,
            ht,
            d,
          ) {
            return put(
              kind,
              mat,
              x + (side ? sign * (p / 2 + out) : offset),
              base + y,
              z + (side ? offset : sign * (p / 2 + out)),
              side ? d : w,
              ht,
              side ? w : d,
              [slab],
              1,
              face,
            )
          }
          const balcony = !side && l > 0 && (index === 0 || index === 2)
          const blank = side && index === 0
          if (blank) wall('pier', 'brick', 0, 1.52, -0.035, p - 0.34, 3.015, 0.24)
          else {
            const foot = balcony ? 0.15 : 1.04
            wall('sill', 'brick', 0, foot / 2, -0.035, p - 0.34, foot - 0.02, 0.24)
            for (const s of [-1, 1])
              wall('pier', 'brick', s * 1.155, (foot + 3.04) / 2, -0.035, 0.54, 3.025 - foot, 0.24)
            wall('pier', 'brick', 0, 2.857, -0.035, 1.76, 0.35, 0.24)
            wall('window', 'glass', 0, (foot + 2.67) / 2, -0.092, 1.755, 2.66 - foot, 0.08)
            if (balcony) wall('balcony', 'steel', 0, 0.085, 0.74, p - 0.23, 0.16, 1.14)
          }
          if (l === g.floors - 1) wall('parapet', 'plaster', 0, h + 0.295, 0, p - 0.02, 0.58, 0.18)
        }
        if (j === m - 1) facade(1, i)
        if (j === 0) facade(-1, i)
        if (i === n - 1) facade(2, j)
        if (i === 0) facade(-2, j)
        if (l === g.floors - 1 && i === 1 && j === 1)
          put('roof', 'plaster', x, base + h + 1.02, z, 2.8, 2, 2.8, [slab])
        return slab
      }),
    )
  }
  return parts
}
export const BLOCK = {
  rig: {
    machineX: 12.6, reach: 8.25, top: 17.7, radius: 1.26,
    minCable: 5.7, maxCable: 16.25, startCable: 10.1,
    back: 2.45, windup: 0.38, cooldown: 1.74, launchSpeed: 16.8,
    hoistSpeed: 4.4, crawlSpeed: 3.1, travel: 4.8, chassis: 1,
  },
  shock: 4.65,
  view: { distance: 42, height: 6.15, ahead: 11.25, halfWidth: 5.2, roof: 17.8 },
  generate: generateBlock,
}
