import { describe, expect, it } from 'vitest'
import { deathmatchBounds, deathmatchFacility, deathmatchSpawns } from '../shared/src/deathmatch-map'

const skin = .42
const blockers = deathmatchFacility.filter(box => box.y > 0)
const isClear = (x: number, z: number) =>
  Math.abs(x) < deathmatchBounds.x && Math.abs(z) < deathmatchBounds.z &&
  blockers.every(box => Math.abs(box.x - x) > box.w / 2 + skin || Math.abs(box.z - z) > box.d / 2 + skin)

describe('Foundry Annex deathmatch blockout', () => {
  it('provides eight separated pads with movement clearance', () => {
    expect(deathmatchSpawns).toHaveLength(8)
    for (const [index, { x, y, z }] of deathmatchSpawns.entries()) {
      expect(y).toBe(1)
      for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        expect(isClear(x + dx, z + dz), `spawn ${index + 1}`).toBe(true)
      }
      for (const other of deathmatchSpawns.slice(0, index)) {
        expect(Math.hypot(x - other.x, z - other.z)).toBeGreaterThan(10)
      }
    }
  })

  it('places the first two pads across an unobstructed 24-metre centre lane', () => {
    const [start, end] = deathmatchSpawns
    expect(start.x).toBe(end.x)
    expect(start.z - end.z).toBe(24)
    for (let z = end.z; z <= start.z; z++) expect(isClear(start.x, z)).toBe(true)
  })

  it('connects every pad, the yard and both building interiors at one-metre resolution', () => {
    const start = deathmatchSpawns[0]
    const positions: [number, number][] = [[start.x, start.z]]
    const visited = new Set([`${start.x},${start.z}`])
    for (const [x, z] of positions) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz, key = `${nx},${nz}`
        if (!visited.has(key) && isClear(nx, nz)) {
          visited.add(key)
          positions.push([nx, nz])
        }
      }
    }
    for (const point of [...deathmatchSpawns, { x: 0, z: 0 }, { x: -15, z: -7 }, { x: 16, z: 8 }]) {
      expect(visited.has(`${point.x},${point.z}`), `route to ${point.x},${point.z}`).toBe(true)
    }
    expect(visited.size).toBeGreaterThan(2800)
  })
})
