import { SLAB_THICKNESS, type FloorPlan, type Level, type Opening, type Pt, type Stair, type Wall } from './floorplan'

let n = 0
const wall = (a: Pt, b: Pt, openings: Opening[] = []): Wall => ({ id: `s${++n}`, a, b, openings })
const door = (t: number, width = 0.95): Opening => ({ type: 'door', t, width })
const win = (t: number, width = 1.4): Opening => ({ type: 'window', t, width })
const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
]
const room = (name: string, polygon: Pt[], color: string) => ({ id: `r${++n}`, name, polygon, color })

function single(name: string, wallHeight: number, spawn: Level['spawn'], walls: Wall[], rooms: Level['rooms']): FloorPlan {
  return {
    version: 2,
    name,
    grid: 0.5,
    wallThickness: 0.15,
    levels: [
      {
        id: 'ground',
        name: 'Ground',
        floorHeight: Math.round((wallHeight + SLAB_THICKNESS) * 1000) / 1000,
        walls,
        rooms,
        spawn,
      },
    ],
    stairs: [],
  }
}

/** 12 m x 9 m family house, 0.5 m grid. Front door is on the top (y = 0) wall. */
export const house = (): FloorPlan =>
  single(
    'Family house',
    2.6,
    { x: 4, y: 5, yawDeg: 270 },
    [
      wall([0, 0], [24, 0], [win(3 / 24), door(7 / 24), win(11 / 24), win(19 / 24, 2)]),
      wall([24, 0], [24, 18], [win(4.5 / 18), win(14 / 18)]),
      wall([24, 18], [0, 18], [win(3.5 / 24), win(10 / 24, 0.8), win(19.5 / 24)]),
      wall([0, 18], [0, 0], [win(4 / 18), win(14 / 18)]),
      wall([14, 0], [14, 10], [door(0.5)]),
      wall([0, 10], [24, 10], [door(5.5 / 24), door(14 / 24), door(20.5 / 24)]),
      wall([11, 10], [11, 18]),
      wall([17, 10], [17, 18]),
    ],
    [
      room('Living', rect(0, 0, 14, 10), '#d2b48c'),
      room('Kitchen', rect(14, 0, 24, 10), '#d9d4c5'),
      room('Bedroom', rect(0, 10, 11, 18), '#c9b9a6'),
      room('Bath', rect(11, 10, 17, 18), '#b8d0d6'),
      room('Study', rect(17, 10, 24, 18), '#cdbba0'),
    ],
  )

/** 10 m x 7 m studio loft with an L-shaped main room and a bathroom. */
export const loft = (): FloorPlan =>
  single(
    'Studio loft',
    2.8,
    { x: 5, y: 11, yawDeg: 0 },
    [
      wall([0, 0], [20, 0], [win(4 / 20, 2), win(10 / 20, 2), win(16 / 20, 2)]),
      wall([20, 0], [20, 14], [win(4 / 14)]),
      wall([20, 14], [0, 14], [win(3 / 20, 1.0), door(16 / 20), win(11 / 20, 2)]),
      wall([0, 14], [0, 0], [win(7 / 14, 2)]),
      wall([14, 8], [14, 14], [door(2 / 6, 0.85)]),
      wall([14, 8], [20, 8]),
    ],
    [
      room('Main room', [[0, 0], [20, 0], [20, 8], [14, 8], [14, 14], [0, 14]], '#c8a97e'),
      room('Bath', rect(14, 8, 20, 14), '#b8d0d6'),
    ],
  )

/**
 * 10 m x 8 m house. The stair climbs toward +y (down the plan) and opens into the upper landing.
 * Spawn stands at the bottom of the flight, facing up it.
 */
export const twoStory = (): FloorPlan => {
  const stair: Stair = { id: 'st1', lowerLevelId: 'ground', upperLevelId: 'upper', x: 5, y: 2, run: 10, width: 3, dir: 's' }
  return {
    version: 2,
    name: 'Two-story house',
    grid: 0.5,
    wallThickness: 0.15,
    levels: [
      {
        id: 'ground',
        name: 'Ground',
        floorHeight: 2.8,
        spawn: { x: 3.5, y: 1.2, yawDeg: 180 },
        walls: [
          wall([0, 0], [20, 0], [win(3 / 20), door(8 / 20), win(15 / 20, 1.8)]),
          wall([20, 0], [20, 16], [win(4 / 16), win(12 / 16)]),
          wall([20, 16], [0, 16], [win(4 / 20, 1.6), win(14 / 20)]),
          wall([0, 16], [0, 0], [win(5 / 16), win(12 / 16)]),
          wall([12, 0], [12, 16], [door(5 / 16), door(13 / 16)]),
        ],
        rooms: [room('Living', rect(0, 0, 12, 16), '#d2b48c'), room('Kitchen', rect(12, 0, 20, 16), '#d9d4c5')],
      },
      {
        id: 'upper',
        name: 'Upper',
        floorHeight: 2.7,
        walls: [
          wall([0, 0], [20, 0], [win(4 / 20, 1.8), win(14 / 20, 1.6)]),
          wall([20, 0], [20, 16], [win(4 / 16), win(12 / 16)]),
          wall([20, 16], [0, 16], [win(5 / 20), win(15 / 20)]),
          wall([0, 16], [0, 0], [win(6 / 16, 1.6)]),
          wall([12, 0], [12, 16], [door(13 / 16)]),
        ],
        rooms: [room('Landing', rect(0, 0, 12, 16), '#c9b9a6'), room('Bedroom', rect(12, 0, 20, 16), '#cdbba0')],
      },
    ],
    stairs: [stair],
  }
}

export const SAMPLES: Record<string, () => FloorPlan> = { house, loft, 'two-story': twoStory }
