// Relative arcade units. These values do not model construction materials.
export const materials = {
  concrete: { mass: 112, life: 1.31, color: 0xc3b7a3, dust: 0xd5c8b3 },
  brick: { mass: 36, life: 0.62, color: 0xbb5c42, dust: 0xdf9976 },
  glass: { mass: 9, life: 0.22, color: 0x375369, dust: 0xa2deec },
  steel: { mass: 55, life: 0.85, color: 0x434a4d, dust: 0xffc15c },
  plaster: { mass: 26, life: 0.45, color: 0xefe3cd, dust: 0xf6e6cd },
  wood: { mass: 15, life: 0.42, color: 0x94613a, dust: 0xe7be96 },
}
export type Substance = keyof typeof materials
