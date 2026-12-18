import type { Box } from './facility'

export const deathmatchMapName = 'Foundry Annex'
export const deathmatchBounds = { x: 30, z: 32 }
export const deathmatchSpawns: readonly { x: number; y: number; z: number }[] = [
  { x: 0, y: 1, z: 12 },
  { x: 0, y: 1, z: -12 },
  { x: 24, y: 1, z: -25 },
  { x: -24, y: 1, z: 25 },
  { x: 0, y: 1, z: -26 },
  { x: 0, y: 1, z: 26 },
  { x: -25, y: 1, z: 2 },
  { x: 25, y: 1, z: -3 },
]

const obstacle = (x: number, z: number, w: number, h: number, d: number, material: Box['material']): Box =>
  ({ x, y: h / 2, z, w, h, d, material })

/** Open-roof blockout with a full-height opening on each side. */
function hall(x: number, z: number, w: number, d: number, height: number, material: Box['material']): Box[] {
  const doorway = 3.8
  const thick = .55
  const endSection = (w - doorway) / 2
  const sideSection = (d - doorway) / 2
  const walls: Box[] = []
  for (const side of [-1, 1]) {
    walls.push(
      obstacle(x - (endSection + doorway) / 2, z + side * d / 2, endSection, height, thick, material),
      obstacle(x + (endSection + doorway) / 2, z + side * d / 2, endSection, height, thick, material),
      obstacle(x + side * w / 2, z - (sideSection + doorway) / 2, thick, height, sideSection + thick, material),
      obstacle(x + side * w / 2, z + (sideSection + doorway) / 2, thick, height, sideSection + thick, material),
    )
  }
  return walls
}

/** Original shared collisions: exterior apron, two walk-through halls and service islands. */
export const deathmatchFacility: Box[] = [
  { x: 0, y: -.25, z: 0, w: 60, h: .5, d: 64, material: 'concrete' },
  obstacle(-30, 0, .68, 4.2, 64.68, 'concrete'),
  obstacle(30, 0, .68, 4.2, 64.68, 'concrete'),
  obstacle(0, -32, 60.68, 4.2, .68, 'concrete'),
  obstacle(0, 32, 60.68, 4.2, .68, 'concrete'),
  // Fabrication and Stores: opposing silhouettes and usable interiors.
  ...hall(-15, -7, 14, 14, 5, 'steel'),
  ...hall(16, 8, 15, 13, 4.6, 'concrete'),
  obstacle(-17.6, -9.6, 2.4, 1.15, 2.7, 'crate'),
  obstacle(-12.7, -4.8, 2.1, 1.45, 2, 'crate'),
  obstacle(13.6, 10.1, 2.6, 1.4, 2.15, 'crate'),
  obstacle(19, 5.6, 2.1, 1.2, 2.8, 'crate'),
  // Equipment pads, loading containers and low dividers.
  obstacle(11, -18, 10, 3.5, 5.4, 'steel'),
  obstacle(-11, 18, 10, 3.5, 5.4, 'steel'),
  obstacle(18, -7.4, 4.8, 2.8, 2.65, 'crate'),
  obstacle(-18, 7.4, 4.8, 2.8, 2.65, 'crate'),
  obstacle(-7.8, -19.8, 3, 1.4, 2.8, 'crate'),
  obstacle(7.8, 19.8, 3, 1.4, 2.8, 'crate'),
  obstacle(-1.8, -7.5, 1.1, 1.36, 6.4, 'concrete'),
  obstacle(1.8, 7.5, 1.1, 1.36, 6.4, 'concrete'),
  obstacle(-7, 4.1, 2.2, 1.36, 1.8, 'crate'),
  obstacle(6.8, -3.8, 2.2, 1.36, 1.8, 'crate'),
  obstacle(-23.5, -19, 3.55, 1.65, 1.6, 'concrete'),
  obstacle(23.5, 19, 3.55, 1.65, 1.6, 'concrete'),
  obstacle(22.3, -22.1, 2.5, 1.4, 1.45, 'crate'),
  obstacle(-22.3, 22.1, 2.5, 1.4, 1.45, 'crate'),
]
