export type Pt = [number, number]

export interface Opening {
  type: 'door' | 'window'
  /** 0..1 position of the opening centre along the wall (a -> b) */
  t: number
  /** metres */
  width: number
}

export interface Wall {
  id: string
  a: Pt
  b: Pt
  openings: Opening[]
}

export interface Room {
  id: string
  name: string
  polygon: Pt[]
  color: string
}

/** All coordinates are in grid cells; `grid` converts cells to metres. */
export interface FloorPlan {
  name: string
  grid: number
  wallHeight: number
  wallThickness: number
  walls: Wall[]
  rooms: Room[]
  /** optional walk-mode start (cells) and heading in degrees (0 = toward -y / up on the 2D plan) */
  spawn?: { x: number; y: number; yawDeg: number }
}

export const DOOR_HEIGHT = 2.05
export const WINDOW_SILL = 0.9
export const WINDOW_HEIGHT = 1.2
export const DEFAULT_DOOR_WIDTH = 0.95
export const DEFAULT_WINDOW_WIDTH = 1.4

export const uid = () => Math.random().toString(36).slice(2, 8)

export const wallLengthCells = (w: Wall) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1])
export const wallLengthM = (w: Wall, plan: FloorPlan) => wallLengthCells(w) * plan.grid

export function closestOnSegment(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2))
  const x = a[0] + dx * t
  const y = a[1] + dy * t
  return { t, x, y, dist: Math.hypot(p[0] - x, p[1] - y) }
}

export function pointInPolygon(p: Pt, poly: Pt[]) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export function planBounds(plan: FloorPlan) {
  const pts: Pt[] = [...plan.walls.flatMap((w) => [w.a, w.b]), ...plan.rooms.flatMap((r) => r.polygon)]
  if (pts.length === 0) return { minX: 0, minY: 0, maxX: 10, maxY: 10 }
  return {
    minX: Math.min(...pts.map((p) => p[0])),
    minY: Math.min(...pts.map((p) => p[1])),
    maxX: Math.max(...pts.map((p) => p[0])),
    maxY: Math.max(...pts.map((p) => p[1])),
  }
}

export interface Piece {
  /** local x range along the wall, in metres (wall starts at 0, ends at length) */
  x0: number
  x1: number
  y0: number
  y1: number
  kind: 'solid' | 'glass'
}

/** Split a wall into boxes around its door/window openings (metres, local to wall start). */
export function wallPieces(wall: Wall, plan: FloorPlan): { length: number; pieces: Piece[]; solids: [number, number][] } {
  const L = wallLengthM(wall, plan)
  const H = plan.wallHeight
  const ext = plan.wallThickness / 2
  const pieces: Piece[] = []
  const solids: [number, number][] = []
  const ops = [...wall.openings].sort((p, q) => p.t - q.t)
  let cursor = -ext
  const add = (x0: number, x1: number, y0: number, y1: number, kind: Piece['kind'] = 'solid') => {
    if (x1 - x0 > 0.001 && y1 - y0 > 0.001) pieces.push({ x0, x1, y0, y1, kind })
  }
  for (const op of ops) {
    const c = op.t * L
    const lo = Math.max(cursor, c - op.width / 2)
    const hi = Math.min(L, c + op.width / 2)
    if (hi - lo < 0.05) continue
    add(cursor, lo, 0, H)
    if (op.type === 'door') {
      add(lo, hi, DOOR_HEIGHT, H)
      if (lo - cursor > 0.001) solids.push([cursor, lo])
    } else {
      add(lo, hi, 0, WINDOW_SILL)
      add(lo, hi, WINDOW_SILL + WINDOW_HEIGHT, H)
      add(lo, hi, WINDOW_SILL, WINDOW_SILL + WINDOW_HEIGHT, 'glass')
      // windows stay solid for collision
      if (lo - cursor > 0.001) solids.push([cursor, lo])
      solids.push([lo, hi])
    }
    cursor = hi
  }
  add(cursor, L + ext, 0, H)
  if (L + ext - cursor > 0.001) solids.push([cursor, L + ext])
  return { length: L, pieces, solids }
}

export interface Capsule {
  ax: number
  az: number
  bx: number
  bz: number
  half: number
}

/** Solid wall runs as thick segments in world metres (x, z) for walk-mode collision. */
export function collisionSegments(plan: FloorPlan): Capsule[] {
  const out: Capsule[] = []
  for (const w of plan.walls) {
    const { length, solids } = wallPieces(w, plan)
    if (length < 0.001) continue
    const ux = (w.b[0] - w.a[0]) / wallLengthCells(w)
    const uz = (w.b[1] - w.a[1]) / wallLengthCells(w)
    const ox = w.a[0] * plan.grid
    const oz = w.a[1] * plan.grid
    for (const [s0, s1] of solids) {
      out.push({ ax: ox + ux * s0, az: oz + uz * s0, bx: ox + ux * s1, bz: oz + uz * s1, half: plan.wallThickness / 2 })
    }
  }
  return out
}

/** Push a circle (x,z,r) out of every wall segment. */
export function resolveCollisions(x: number, z: number, r: number, segs: Capsule[]): [number, number] {
  for (let pass = 0; pass < 3; pass++) {
    for (const s of segs) {
      const c = closestOnSegment([x, z], [s.ax, s.az], [s.bx, s.bz])
      const min = s.half + r
      if (c.dist < min) {
        if (c.dist > 1e-6) {
          x = c.x + ((x - c.x) / c.dist) * min
          z = c.y + ((z - c.y) / c.dist) * min
        } else {
          const nx = -(s.bz - s.az)
          const nz = s.bx - s.ax
          const nl = Math.hypot(nx, nz) || 1
          x = c.x + (nx / nl) * min
          z = c.y + (nz / nl) * min
        }
      }
    }
  }
  return [x, z]
}

export function defaultSpawn(plan: FloorPlan) {
  if (plan.spawn) return plan.spawn
  const b = planBounds(plan)
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, yawDeg: 0 }
}

/** Validate unknown JSON as a FloorPlan; returns a cleaned plan or throws. */
export function parseFloorPlan(raw: unknown): FloorPlan {
  const o = raw as Partial<FloorPlan>
  if (!o || typeof o !== 'object' || !Array.isArray(o.walls)) throw new Error('Not a floor plan: "walls" array missing')
  const pt = (p: unknown): Pt => {
    if (!Array.isArray(p) || p.length !== 2 || p.some((n) => typeof n !== 'number' || !isFinite(n))) throw new Error('Bad point')
    return [p[0], p[1]]
  }
  return {
    name: typeof o.name === 'string' ? o.name : 'Imported plan',
    grid: typeof o.grid === 'number' && o.grid > 0 ? o.grid : 0.5,
    wallHeight: typeof o.wallHeight === 'number' ? o.wallHeight : 2.6,
    wallThickness: typeof o.wallThickness === 'number' ? o.wallThickness : 0.15,
    walls: o.walls.map((w) => ({
      id: w.id ?? uid(),
      a: pt(w.a),
      b: pt(w.b),
      openings: (w.openings ?? []).map((op) => ({
        type: op.type === 'window' ? 'window' : 'door',
        t: Math.min(1, Math.max(0, Number(op.t))),
        width: Number(op.width) || DEFAULT_DOOR_WIDTH,
      })),
    })),
    rooms: (o.rooms ?? []).map((r) => ({
      id: r.id ?? uid(),
      name: r.name ?? 'Room',
      color: r.color ?? '#d9c7a8',
      polygon: r.polygon.map(pt),
    })),
    spawn: o.spawn,
  }
}
