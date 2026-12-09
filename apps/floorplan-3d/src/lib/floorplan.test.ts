import { describe, expect, test } from 'bun:test'
import {
  addLevel,
  clearLevel,
  collisionAt,
  deleteLevel,
  heightAlongStair,
  levelElevation,
  moveLevel,
  parseFloorPlan,
  placeStair,
  renameLevel,
  resolveCollisions,
  setFloorHeight,
  stairBarriers,
  stairFromCorners,
  stairRise,
  supportAt,
  type FloorPlan,
} from './floorplan'
import { house, loft, twoStory } from './samples'

const legacy = {
  name: 'Old cottage',
  grid: 0.5,
  wallHeight: 2.6,
  wallThickness: 0.15,
  spawn: { x: 3, y: 4, yawDeg: 90 },
  walls: [
    {
      id: 'w1',
      a: [0, 0],
      b: [8, 0],
      openings: [{ type: 'door', t: 0.5, width: 0.9 }],
    },
  ],
  rooms: [{ id: 'r1', name: 'Hall', color: '#d2b48c', polygon: [[0, 0], [8, 0], [8, 6], [0, 6]] }],
}

function bare(): FloorPlan {
  return {
    version: 2,
    name: 'Bare',
    grid: 0.5,
    wallThickness: 0.15,
    levels: [
      { id: 'a', name: 'Ground', floorHeight: 2.8, walls: [], rooms: [] },
      { id: 'b', name: 'Upper', floorHeight: 2.8, walls: [], rooms: [] },
    ],
    stairs: [],
  }
}

describe('JSON migration', () => {
  test('legacy single-level JSON becomes one ground level and no stairs', () => {
    const plan = parseFloorPlan(legacy)
    expect(plan.version).toBe(2)
    expect(plan.name).toBe('Old cottage')
    expect(plan.levels).toHaveLength(1)
    expect(plan.levels[0].id).toBe('ground')
    expect(plan.levels[0].name).toBe('Ground')
    expect(plan.levels[0].floorHeight).toBeCloseTo(2.8)
    expect(plan.levels[0].walls[0].openings[0]).toEqual({ type: 'door', t: 0.5, width: 0.9 })
    expect(plan.levels[0].rooms[0].name).toBe('Hall')
    expect(plan.levels[0].spawn).toEqual({ x: 3, y: 4, yawDeg: 90 })
    expect(plan.stairs).toEqual([])
  })

  test('legacy JSON without wallHeight still loads', () => {
    const { wallHeight: _wallHeight, ...rest } = legacy
    const plan = parseFloorPlan(rest)
    expect(plan.levels[0].floorHeight).toBeCloseTo(2.8)
    expect(plan.levels[0].walls).toHaveLength(1)
  })

  test('version 2 round-trips levels and stairs', () => {
    const saved = JSON.parse(JSON.stringify(twoStory()))
    const plan = parseFloorPlan(saved)
    expect(plan.levels.map((level) => level.name)).toEqual(['Ground', 'Upper'])
    expect(plan.levels[0].floorHeight).toBeCloseTo(2.8)
    expect(plan.levels[1].floorHeight).toBeCloseTo(2.7)
    expect(plan.stairs).toHaveLength(1)
    expect(plan.stairs[0]).toMatchObject({ lowerLevelId: 'ground', upperLevelId: 'upper', dir: 's', run: 10, width: 3 })
  })

  test('a stair whose levels are not neighbours is dropped', () => {
    const plan = parseFloorPlan({
      name: 'Gap',
      grid: 0.5,
      wallThickness: 0.15,
      levels: [
        { id: 'a', name: 'A', floorHeight: 2.8, walls: [], rooms: [] },
        { id: 'b', name: 'B', floorHeight: 2.8, walls: [], rooms: [] },
        { id: 'c', name: 'C', floorHeight: 2.8, walls: [], rooms: [] },
      ],
      stairs: [{ id: 'skip', lowerLevelId: 'a', upperLevelId: 'c', x: 0, y: 0, run: 8, width: 3, dir: 's' }],
    })
    expect(plan.stairs).toEqual([])
  })

  test('rejects JSON that is neither a legacy plan nor a level plan', () => {
    expect(() => parseFloorPlan({ name: 'nope' })).toThrow(/walls/)
    expect(() => parseFloorPlan(null)).toThrow(/walls/)
  })
})

describe('levels', () => {
  test('add, rename, reorder, and delete', () => {
    let plan = parseFloorPlan(legacy)
    plan = addLevel(plan, 'ground')
    expect(plan.levels.map((level) => level.name)).toEqual(['Ground', 'Upper'])
    const upperId = plan.levels[1].id
    plan = renameLevel(plan, upperId, 'Loft')
    expect(plan.levels[1].name).toBe('Loft')
    plan = setFloorHeight(plan, upperId, 3.25)
    expect(plan.levels[1].floorHeight).toBeCloseTo(3.25)
    plan = setFloorHeight(plan, upperId, 99)
    expect(plan.levels[1].floorHeight).toBe(6)

    plan = addLevel(plan, upperId)
    expect(plan.levels).toHaveLength(3)
    const topId = plan.levels[2].id
    plan = moveLevel(plan, topId, -1)
    expect(plan.levels.map((level) => level.id)).toEqual(['ground', topId, upperId])

    const kept = deleteLevel(plan, topId)
    expect(kept.levels.map((level) => level.id)).toEqual(['ground', upperId])
    expect(deleteLevel(clearLevel(parseFloorPlan(legacy), 'ground'), 'ground').levels).toHaveLength(1)
  })

  test('adding a floor above retargets the staircase onto it', () => {
    const plan = addLevel(twoStory(), 'ground')
    expect(plan.levels).toHaveLength(3)
    expect(plan.stairs[0].lowerLevelId).toBe('ground')
    expect(plan.stairs[0].upperLevelId).toBe(plan.levels[1].id)
    expect(plan.stairs[0].upperLevelId).not.toBe('upper')
  })

  test('reordering apart removes a stair that would skip a floor', () => {
    const plan = moveLevel(twoStory(), 'upper', -1)
    expect(plan.levels.map((level) => level.id)).toEqual(['upper', 'ground'])
    expect(plan.stairs).toEqual([])
  })

  test('deleting either end of a stair removes it', () => {
    const plan = deleteLevel(twoStory(), 'upper')
    expect(plan.levels.map((level) => level.id)).toEqual(['ground'])
    expect(plan.stairs).toEqual([])
  })

  test('elevations stack by each floor-to-floor height', () => {
    const plan = twoStory()
    expect(levelElevation(plan, 0)).toBe(0)
    expect(levelElevation(plan, 1)).toBeCloseTo(2.8)
    expect(levelElevation(plan, 2)).toBeCloseTo(2.8 + 2.7)
  })
})

describe('stairs', () => {
  test('step count tracks a 175 mm riser', () => {
    expect(stairRise(2.8)).toEqual({ count: 16, riser: 0.175 })
    const odd = stairRise(2.55)
    expect(odd.count).toBe(15)
    expect(odd.riser).toBeCloseTo(2.55 / 15)
    expect(odd.riser).toBeGreaterThan(0.15)
    expect(odd.riser).toBeLessThan(0.2)
  })

  test('tread height is flush with both floors', () => {
    expect(heightAlongStair(0, 5, 2.8)).toBe(0)
    expect(heightAlongStair(0.01, 5, 2.8)).toBeCloseTo(0.175)
    expect(heightAlongStair(5, 5, 2.8)).toBeCloseTo(2.8)
  })

  test('footprint follows the chosen direction', () => {
    const south = stairFromCorners(2, 2, 5, 12, 's', 'a', 'b', 0.5)
    expect(south).toMatchObject({ x: 5, y: 2, run: 10, width: 3, dir: 's' })
    const north = stairFromCorners(2, 2, 5, 12, 'n', 'a', 'b', 0.5)
    expect(north).toMatchObject({ x: 2, y: 12, run: 10, width: 3, dir: 'n' })
    const east = stairFromCorners(6, 3, 12, 6, 'e', 'a', 'b', 0.5)
    expect(east).toMatchObject({ x: 6, y: 3, run: 6, width: 3, dir: 'e' })
    expect(stairFromCorners(0, 0, 1, 2, 's', 'a', 'b', 0.5)).toBeNull()
  })

  test('the upper opening is walked, and the bottom edge is barred only from above', () => {
    const plan = twoStory()
    const low = supportAt(plan, 3.5 * 0.5, 7 * 0.5, 0)
    expect(low.levelIndex).toBe(0)
    expect(low.feetY).toBeGreaterThan(1)
    expect(low.feetY).toBeLessThan(2.8)

    const top = supportAt(plan, 3.5 * 0.5, 12 * 0.5, 0)
    expect(top.levelIndex).toBe(1)
    expect(top.feetY).toBeCloseTo(2.8)

    const landed = supportAt(plan, 3.5 * 0.5, 13 * 0.5, top.levelIndex)
    expect(landed).toEqual({ feetY: 2.8, levelIndex: 1 })

    const stair = plan.stairs[0]
    expect(stairBarriers(stair, plan.grid, 0, 0, 2.8, plan.wallThickness)).toHaveLength(2)
    expect(stairBarriers(stair, plan.grid, 2.6, 0, 2.8, plan.wallThickness)).toHaveLength(3)
  })

  test('walking forward from the two-story spawn climbs onto the upper floor', () => {
    const plan = twoStory()
    const spawn = plan.levels[0].spawn!
    let x = spawn.x * plan.grid
    let z = spawn.y * plan.grid
    let level = 0
    let feet = 0
    const yaw = (spawn.yawDeg * Math.PI) / 180
    const fx = -Math.sin(yaw)
    const fz = -Math.cos(yaw)
    let peak = 0
    for (let i = 0; i < 90; i++) {
      const segs = collisionAt(plan, feet, level)
      ;[x, z] = resolveCollisions(x + fx * 0.08, z + fz * 0.08, 0.25, segs)
      const support = supportAt(plan, x, z, level)
      level = support.levelIndex
      feet = support.feetY
      peak = Math.max(peak, feet)
    }
    expect(peak).toBeGreaterThan(2)
    expect(level).toBe(1)
    expect(feet).toBeCloseTo(2.8)
  })

  test('placeStair stores the flight and aims the spawn up it', () => {
    const stair = stairFromCorners(2, 2, 5, 12, 's', 'a', 'b', 0.5)
    const plan = placeStair(bare(), stair!)
    expect(plan.stairs).toHaveLength(1)
    expect(plan.levels[0].spawn?.yawDeg).toBe(180)
    expect(placeStair(bare(), { ...stair!, upperLevelId: 'missing' }).stairs).toHaveLength(0)
  })
})

describe('samples', () => {
  test('house and loft stay single-level, two-story connects Ground to Upper', () => {
    expect(house().levels).toHaveLength(1)
    expect(house().stairs).toHaveLength(0)
    expect(loft().levels[0].floorHeight).toBeCloseTo(3)
    const plan = twoStory()
    expect(plan.levels.map((level) => level.id)).toEqual(['ground', 'upper'])
    expect(plan.stairs).toHaveLength(1)
    expect(parseFloorPlan(JSON.parse(JSON.stringify(house()))).levels[0].walls.length).toBeGreaterThan(0)
  })
})
