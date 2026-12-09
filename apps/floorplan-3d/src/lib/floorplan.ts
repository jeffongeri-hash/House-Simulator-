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

export interface WallHost {
  grid: number
  /** Clear height of the wall, metres (floor surface to underside of the slab above). */
  wallHeight: number
  wallThickness: number
}

/** Ascent direction on the plan. +y is down the screen and +z in the 3D view. */
export type StairDir = 'n' | 'e' | 's' | 'w'

export interface Level {
  id: string
  name: string
  /** Metres from this floor surface up to the next floor surface. */
  floorHeight: number
  walls: Wall[]
  rooms: Room[]
  /** Walk-mode start (cells) and heading in degrees (0 = toward -y / up on the 2D plan). */
  spawn?: { x: number; y: number; yawDeg: number }
}

/**
 * Straight flight from `lowerLevelId` up to `upperLevelId`.
 * `(x, y)` is the bottom corner on your left as you face up the stairs.
 * `run` and `width` are in grid cells; width extends to your right.
 */
export interface Stair {
  id: string
  lowerLevelId: string
  upperLevelId: string
  x: number
  y: number
  run: number
  width: number
  dir: StairDir
}

/** All coordinates are in grid cells; `grid` converts cells to metres. */
export interface FloorPlan {
  version: 2
  name: string
  grid: number
  wallThickness: number
  levels: Level[]
  stairs: Stair[]
}

export const DOOR_HEIGHT = 2.05
export const WINDOW_SILL = 0.9
export const WINDOW_HEIGHT = 1.2
export const DEFAULT_DOOR_WIDTH = 0.95
export const DEFAULT_WINDOW_WIDTH = 1.4
export const SLAB_THICKNESS = 0.2
export const DEFAULT_FLOOR_HEIGHT = 2.8
export const MIN_FLOOR_HEIGHT = 2.4
export const MAX_FLOOR_HEIGHT = 6
export const TARGET_RISER = 0.175
export const MIN_RISER = 0.15
export const MAX_RISER = 0.2
export const MIN_STAIR_RUN_M = 1.6
export const MIN_STAIR_WIDTH_M = 0.9

const DIR_VEC: Record<StairDir, Pt> = {
  n: [0, -1],
  s: [0, 1],
  e: [1, 0],
  w: [-1, 0],
}

const YAW_FOR_DIR: Record<StairDir, number> = { n: 0, e: 270, s: 180, w: 90 }

export const uid = () => Math.random().toString(36).slice(2, 8)

const round3 = (n: number) => Math.round(n * 1000) / 1000

export function dirOf(dir: StairDir): Pt {
  return DIR_VEC[dir]
}

/** Screen-right when facing `dir` (plan +y points down the screen). */
export function dirRight(dir: StairDir): Pt {
  const [x, y] = DIR_VEC[dir]
  return [-y, x]
}

export function clearHeight(level: Level): number {
  return Math.max(DOOR_HEIGHT + 0.15, level.floorHeight - SLAB_THICKNESS)
}

export function levelHost(plan: FloorPlan, level: Level): WallHost {
  return { grid: plan.grid, wallHeight: clearHeight(level), wallThickness: plan.wallThickness }
}

export const wallLengthCells = (w: Wall) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1])
export const wallLengthM = (w: Wall, host: WallHost) => wallLengthCells(w) * host.grid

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

export function signedArea(pts: Pt[]) {
  let a = 0
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]
    const [x2, y2] = pts[(i + 1) % pts.length]
    a += x1 * y2 - x2 * y1
  }
  return a / 2
}

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export function levelBounds(level: Level): Bounds | null {
  const pts: Pt[] = [...level.walls.flatMap((w) => [w.a, w.b]), ...level.rooms.flatMap((r) => r.polygon)]
  if (pts.length === 0) return null
  return {
    minX: Math.min(...pts.map((p) => p[0])),
    minY: Math.min(...pts.map((p) => p[1])),
    maxX: Math.max(...pts.map((p) => p[0])),
    maxY: Math.max(...pts.map((p) => p[1])),
  }
}

/** Footprint of a level, using a neighbouring floor when this one is still empty. */
export function resolvedLevelBounds(plan: FloorPlan, index: number): Bounds {
  const own = plan.levels[index] ? levelBounds(plan.levels[index]) : null
  if (own) return own
  for (let distance = 1; distance < plan.levels.length; distance++) {
    const below = index - distance
    if (below >= 0) {
      const bounds = levelBounds(plan.levels[below])
      if (bounds) return bounds
    }
    const above = index + distance
    if (above < plan.levels.length) {
      const bounds = levelBounds(plan.levels[above])
      if (bounds) return bounds
    }
  }
  return { minX: 0, minY: 0, maxX: 10, maxY: 10 }
}

export function expandBounds(b: Bounds, other: Bounds): Bounds {
  return {
    minX: Math.min(b.minX, other.minX),
    minY: Math.min(b.minY, other.minY),
    maxX: Math.max(b.maxX, other.maxX),
    maxY: Math.max(b.maxY, other.maxY),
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
export function wallPieces(wall: Wall, host: WallHost): { length: number; pieces: Piece[]; solids: [number, number][] } {
  const L = wallLengthM(wall, host)
  const H = host.wallHeight
  const ext = host.wallThickness / 2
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
export function collisionSegments(host: WallHost, walls: Wall[]): Capsule[] {
  const out: Capsule[] = []
  for (const w of walls) {
    const { length, solids } = wallPieces(w, host)
    if (length < 0.001) continue
    const cells = wallLengthCells(w)
    const ux = (w.b[0] - w.a[0]) / cells
    const uz = (w.b[1] - w.a[1]) / cells
    const ox = w.a[0] * host.grid
    const oz = w.a[1] * host.grid
    for (const [s0, s1] of solids) {
      out.push({ ax: ox + ux * s0, az: oz + uz * s0, bx: ox + ux * s1, bz: oz + uz * s1, half: host.wallThickness / 2 })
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

export function levelIndex(plan: FloorPlan, id: string) {
  return plan.levels.findIndex((l) => l.id === id)
}

export function levelElevation(plan: FloorPlan, index: number) {
  let y = 0
  for (let i = 0; i < index && i < plan.levels.length; i++) y += plan.levels[i].floorHeight
  return y
}

export function buildingTop(plan: FloorPlan) {
  return plan.levels.reduce((sum, level) => sum + level.floorHeight, 0)
}

/** Step count from the floor-to-floor height, with a riser near 175 mm. */
export function stairRise(floorHeight: number): { count: number; riser: number } {
  const h = Math.max(floorHeight, MIN_RISER * 2)
  let count = Math.max(2, Math.round(h / TARGET_RISER))
  while (count < 80 && h / count > MAX_RISER) count++
  while (count > 2 && h / count < MIN_RISER) count--
  return { count, riser: h / count }
}

export function stairTread(runCells: number, grid: number, floorHeight: number) {
  const { count, riser } = stairRise(floorHeight)
  const runM = runCells * grid
  return { count, riser, tread: runM / count, runM }
}

/** Height of the tread under a point, in metres above the lower floor. `alongM` is 0 at the bottom. */
export function heightAlongStair(alongM: number, runM: number, floorHeight: number) {
  const { count, riser } = stairRise(floorHeight)
  if (alongM <= 0) return 0
  if (runM <= 0.001 || alongM >= runM - 1e-4) return count * riser
  const tread = runM / count
  const step = Math.min(count - 1, Math.floor(alongM / tread))
  return (step + 1) * riser
}

export function stairCorners(stair: Stair): Pt[] {
  const d = DIR_VEC[stair.dir]
  const r = dirRight(stair.dir)
  const o: Pt = [stair.x, stair.y]
  const b: Pt = [o[0] + d[0] * stair.run, o[1] + d[1] * stair.run]
  const c: Pt = [b[0] + r[0] * stair.width, b[1] + r[1] * stair.width]
  const dpt: Pt = [o[0] + r[0] * stair.width, o[1] + r[1] * stair.width]
  return [o, b, c, dpt]
}

export function stairAabb(stair: Stair): Bounds {
  const corners = stairCorners(stair)
  return {
    minX: Math.min(...corners.map((p) => p[0])),
    minY: Math.min(...corners.map((p) => p[1])),
    maxX: Math.max(...corners.map((p) => p[0])),
    maxY: Math.max(...corners.map((p) => p[1])),
  }
}

/** Along / across in cells. Null when the point is outside the flight. */
export function stairLocal(stair: Stair, p: Pt): { along: number; across: number } | null {
  const d = DIR_VEC[stair.dir]
  const r = dirRight(stair.dir)
  const dx = p[0] - stair.x
  const dy = p[1] - stair.y
  const along = dx * d[0] + dy * d[1]
  const across = dx * r[0] + dy * r[1]
  if (along < -1e-4 || across < -1e-4 || along > stair.run + 1e-4 || across > stair.width + 1e-4) return null
  return { along, across }
}

export interface LinkedStair extends Stair {
  lower: number
  upper: number
}

/** A stair is live only when its two levels are still immediate neighbours, lower then upper. */
export function stairLink(plan: FloorPlan, stair: Stair): { lower: number; upper: number } | null {
  const lower = levelIndex(plan, stair.lowerLevelId)
  const upper = levelIndex(plan, stair.upperLevelId)
  if (lower < 0 || upper !== lower + 1) return null
  return { lower, upper }
}

export function activeStairs(plan: FloorPlan): LinkedStair[] {
  return plan.stairs.flatMap((stair) => {
    const link = stairLink(plan, stair)
    return link ? [{ ...stair, ...link }] : []
  })
}

export function pruneStairs(plan: FloorPlan): FloorPlan {
  const stairs = plan.stairs.filter((stair) => stairLink(plan, stair))
  return stairs.length === plan.stairs.length ? plan : { ...plan, stairs }
}

export function levelDrawBounds(plan: FloorPlan, index: number): Bounds {
  let b = resolvedLevelBounds(plan, index)
  for (const stair of activeStairs(plan)) {
    if (stair.lower !== index && stair.upper !== index) continue
    b = expandBounds(b, stairAabb(stair))
  }
  return b
}

export function buildingBounds(plan: FloorPlan): Bounds {
  if (plan.levels.length === 0) return { minX: 0, minY: 0, maxX: 10, maxY: 10 }
  return plan.levels.reduce((b, _, i) => expandBounds(b, levelDrawBounds(plan, i)), levelDrawBounds(plan, 0))
}

/**
 * Side rails for the whole flight, plus a barrier across the bottom edge once
 * your feet are up at the next floor so the stairwell can't be walked into from above.
 */
export function stairBarriers(stair: Stair, grid: number, feetY: number, lowerElev: number, floorHeight: number, thickness: number): Capsule[] {
  const d = DIR_VEC[stair.dir]
  const r = dirRight(stair.dir)
  const runM = stair.run * grid
  const widthM = stair.width * grid
  const ox = stair.x * grid
  const oz = stair.y * grid
  const half = Math.max(0.04, thickness / 2)
  const end = runM + 0.06
  const segs: Capsule[] = [0, widthM].map((across) => ({
    ax: ox + r[0] * across,
    az: oz + r[1] * across,
    bx: ox + d[0] * end + r[0] * across,
    bz: oz + d[1] * end + r[1] * across,
    half,
  }))
  if (feetY > lowerElev + floorHeight - 0.5) {
    segs.push({
      ax: ox,
      az: oz,
      bx: ox + r[0] * widthM,
      bz: oz + r[1] * widthM,
      half,
    })
  }
  return segs
}

export function collisionAt(plan: FloorPlan, feetY: number, levelIdx: number): Capsule[] {
  const segs: Capsule[] = []
  const head = feetY + 1.75
  plan.levels.forEach((level, i) => {
    const elev = levelElevation(plan, i)
    const top = elev + level.floorHeight
    const near = i === levelIdx || (head > elev + 0.2 && feetY < top - 0.08)
    if (near) segs.push(...collisionSegments(levelHost(plan, level), level.walls))
  })
  for (const stair of activeStairs(plan)) {
    const elev = levelElevation(plan, stair.lower)
    segs.push(...stairBarriers(stair, plan.grid, feetY, elev, plan.levels[stair.lower].floorHeight, plan.wallThickness))
  }
  return segs
}

export interface Support {
  feetY: number
  levelIndex: number
}

/** Floor or tread height under a walker. `levelIdx` is the floor they were on. */
export function supportAt(plan: FloorPlan, x: number, z: number, levelIdx: number): Support {
  const idx = Math.max(0, Math.min(plan.levels.length - 1, levelIdx))
  const cell: Pt = [x / plan.grid, z / plan.grid]
  for (const stair of activeStairs(plan)) {
    if (stair.lower !== idx && stair.upper !== idx) continue
    const local = stairLocal(stair, cell)
    if (!local) continue
    const alongM = local.along * plan.grid
    const runM = stair.run * plan.grid
    const elev = levelElevation(plan, stair.lower)
    const floorH = plan.levels[stair.lower].floorHeight
    const rise = heightAlongStair(alongM, runM, floorH)
    const feetY = elev + rise
    const onUpper = rise >= floorH - 0.02
    return { feetY, levelIndex: onUpper ? stair.upper : stair.lower }
  }
  return { feetY: levelElevation(plan, idx), levelIndex: idx }
}

export function spawnForStair(stair: Stair): NonNullable<Level['spawn']> {
  const d = DIR_VEC[stair.dir]
  const r = dirRight(stair.dir)
  return {
    x: round3(stair.x + r[0] * (stair.width / 2) - d[0] * 1.6),
    y: round3(stair.y + r[1] * (stair.width / 2) - d[1] * 1.6),
    yawDeg: YAW_FOR_DIR[stair.dir],
  }
}

export function defaultSpawn(plan: FloorPlan): { x: number; y: number; yawDeg: number; levelIndex: number } {
  const withSpawn = plan.levels.findIndex((level) => level.spawn)
  const idx = withSpawn >= 0 ? withSpawn : 0
  const level = plan.levels[idx]
  if (level?.spawn) return { ...level.spawn, levelIndex: idx }
  const b = resolvedLevelBounds(plan, idx)
  return { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, yawDeg: 0, levelIndex: idx }
}

export function stairFromCorners(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  dir: StairDir,
  lowerLevelId: string,
  upperLevelId: string,
  grid: number,
): Stair | null {
  const minX = Math.min(x0, x1)
  const maxX = Math.max(x0, x1)
  const minY = Math.min(y0, y1)
  const maxY = Math.max(y0, y1)
  const spanX = maxX - minX
  const spanY = maxY - minY
  const vertical = dir === 'n' || dir === 's'
  const run = vertical ? spanY : spanX
  const width = vertical ? spanX : spanY
  if (run * grid < MIN_STAIR_RUN_M || width * grid < MIN_STAIR_WIDTH_M) return null
  let x = minX
  let y = minY
  if (dir === 'n') y = maxY
  else if (dir === 's') x = maxX
  else if (dir === 'w') {
    x = maxX
    y = maxY
  }
  return { id: uid(), lowerLevelId, upperLevelId, x, y, run, width, dir }
}

function withLevel(plan: FloorPlan, id: string, update: (level: Level) => Level): FloorPlan {
  return { ...plan, levels: plan.levels.map((level) => (level.id === id ? update(level) : level)) }
}

export function addLevel(plan: FloorPlan, aboveId: string): FloorPlan {
  const index = levelIndex(plan, aboveId)
  const at = index < 0 ? plan.levels.length - 1 : index
  const below = plan.levels[at]
  const name = plan.levels.length === 1 && !plan.levels.some((level) => level.name === 'Upper') ? 'Upper' : `Level ${plan.levels.length + 1}`
  const level: Level = {
    id: uid(),
    name,
    floorHeight: below?.floorHeight ?? DEFAULT_FLOOR_HEIGHT,
    walls: [],
    rooms: [],
  }
  const levels = [...plan.levels]
  levels.splice(at + 1, 0, level)
  const stairs = plan.stairs.map((stair) => (stair.lowerLevelId === below?.id ? { ...stair, upperLevelId: level.id } : stair))
  return pruneStairs({ ...plan, levels, stairs })
}

export function renameLevel(plan: FloorPlan, id: string, name: string): FloorPlan {
  const trimmed = name.trim() || 'Level'
  return withLevel(plan, id, (level) => ({ ...level, name: trimmed }))
}

export function setFloorHeight(plan: FloorPlan, id: string, floorHeight: number): FloorPlan {
  if (!Number.isFinite(floorHeight)) return plan
  const next = round3(Math.min(MAX_FLOOR_HEIGHT, Math.max(MIN_FLOOR_HEIGHT, floorHeight)))
  return withLevel(plan, id, (level) => ({ ...level, floorHeight: next }))
}

export function deleteLevel(plan: FloorPlan, id: string): FloorPlan {
  if (plan.levels.length <= 1) return plan
  const levels = plan.levels.filter((level) => level.id !== id)
  const stairs = plan.stairs.filter((stair) => stair.lowerLevelId !== id && stair.upperLevelId !== id)
  return pruneStairs({ ...plan, levels, stairs })
}

export function moveLevel(plan: FloorPlan, id: string, dir: -1 | 1): FloorPlan {
  const index = levelIndex(plan, id)
  const target = index + dir
  if (index < 0 || target < 0 || target >= plan.levels.length) return plan
  const levels = [...plan.levels]
  const [level] = levels.splice(index, 1)
  levels.splice(target, 0, level)
  return pruneStairs({ ...plan, levels })
}

export function clearLevel(plan: FloorPlan, id: string): FloorPlan {
  const single = plan.levels.length === 1
  return {
    ...withLevel(plan, id, (level) => ({ ...level, walls: [], rooms: [], spawn: undefined })),
    stairs: plan.stairs.filter((stair) => stair.lowerLevelId !== id && stair.upperLevelId !== id),
    name: single ? 'Blank plan' : plan.name,
  }
}

export function placeStair(plan: FloorPlan, stair: Stair): FloorPlan {
  const link = stairLink(plan, { ...stair })
  if (!link) return plan
  return withLevel(
    { ...plan, stairs: [...plan.stairs, stair] },
    stair.lowerLevelId,
    (level) => ({ ...level, spawn: spawnForStair(stair) }),
  )
}

export function removeStair(plan: FloorPlan, id: string): FloorPlan {
  return { ...plan, stairs: plan.stairs.filter((stair) => stair.id !== id) }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function pt(value: unknown): Pt {
  if (!Array.isArray(value) || value.length !== 2 || value.some((n) => typeof n !== 'number' || !Number.isFinite(n))) {
    throw new Error('Bad point')
  }
  return [value[0], value[1]]
}

function parseWalls(value: unknown): Wall[] {
  if (!Array.isArray(value)) throw new Error('Not a floor plan: "walls" array missing')
  return value.map((wall) => {
    if (!isRecord(wall)) throw new Error('Bad wall')
    return {
      id: typeof wall.id === 'string' ? wall.id : uid(),
      a: pt(wall.a),
      b: pt(wall.b),
      openings: (Array.isArray(wall.openings) ? wall.openings : []).map((op) => {
        if (!isRecord(op)) throw new Error('Bad opening')
        return {
          type: op.type === 'window' ? 'window' : 'door',
          t: Math.min(1, Math.max(0, Number(op.t))),
          width: Number(op.width) || DEFAULT_DOOR_WIDTH,
        } satisfies Opening
      }),
    }
  })
}

function parseRooms(value: unknown): Room[] {
  if (!Array.isArray(value)) return []
  return value.map((room) => {
    if (!isRecord(room) || !Array.isArray(room.polygon)) throw new Error('Bad room')
    return {
      id: typeof room.id === 'string' ? room.id : uid(),
      name: typeof room.name === 'string' ? room.name : 'Room',
      color: typeof room.color === 'string' ? room.color : '#d9c7a8',
      polygon: room.polygon.map(pt),
    }
  })
}

function parseSpawn(value: unknown): Level['spawn'] | undefined {
  if (!isRecord(value) || typeof value.x !== 'number' || typeof value.y !== 'number') return undefined
  return { x: value.x, y: value.y, yawDeg: typeof value.yawDeg === 'number' ? value.yawDeg : 0 }
}

function parseFloorHeight(value: unknown, fallback: number) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return round3(Math.min(MAX_FLOOR_HEIGHT, Math.max(MIN_FLOOR_HEIGHT, value)))
}

function migrateLegacy(raw: Record<string, unknown>): FloorPlan {
  const wallHeight = typeof raw.wallHeight === 'number' && Number.isFinite(raw.wallHeight) ? raw.wallHeight : 2.6
  return {
    version: 2,
    name: typeof raw.name === 'string' ? raw.name : 'Imported plan',
    grid: typeof raw.grid === 'number' && raw.grid > 0 ? raw.grid : 0.5,
    wallThickness: typeof raw.wallThickness === 'number' && raw.wallThickness > 0 ? raw.wallThickness : 0.15,
    levels: [
      {
        id: 'ground',
        name: 'Ground',
        floorHeight: parseFloorHeight(round3(wallHeight + SLAB_THICKNESS), DEFAULT_FLOOR_HEIGHT),
        walls: parseWalls(raw.walls),
        rooms: parseRooms(raw.rooms),
        spawn: parseSpawn(raw.spawn),
      },
    ],
    stairs: [],
  }
}

const STAIR_DIRS = new Set<StairDir>(['n', 'e', 's', 'w'])

function parseStairs(value: unknown, levels: Level[]): Stair[] {
  if (!Array.isArray(value)) return []
  const ids = new Set(levels.map((level) => level.id))
  const stairs: Stair[] = []
  for (const item of value) {
    if (!isRecord(item)) continue
    const dir = item.dir
    if (typeof dir !== 'string' || !STAIR_DIRS.has(dir as StairDir)) continue
    if (typeof item.lowerLevelId !== 'string' || typeof item.upperLevelId !== 'string') continue
    if (!ids.has(item.lowerLevelId) || !ids.has(item.upperLevelId)) continue
    const run = Number(item.run)
    const width = Number(item.width)
    const x = Number(item.x)
    const y = Number(item.y)
    if (![run, width, x, y].every((n) => Number.isFinite(n)) || run <= 0 || width <= 0) continue
    stairs.push({
      id: typeof item.id === 'string' ? item.id : uid(),
      lowerLevelId: item.lowerLevelId,
      upperLevelId: item.upperLevelId,
      x,
      y,
      run,
      width,
      dir: dir as StairDir,
    })
  }
  return stairs
}

function parseLevels(value: unknown): Level[] {
  if (!Array.isArray(value) || value.length === 0) throw new Error('Not a floor plan: "levels" array missing')
  return value.map((item, index) => {
    if (!isRecord(item)) throw new Error('Bad level')
    return {
      id: typeof item.id === 'string' && item.id ? item.id : uid(),
      name: typeof item.name === 'string' && item.name.trim() ? item.name : `Level ${index + 1}`,
      floorHeight: parseFloorHeight(item.floorHeight, DEFAULT_FLOOR_HEIGHT),
      walls: parseWalls(item.walls ?? []),
      rooms: parseRooms(item.rooms),
      spawn: parseSpawn(item.spawn),
    }
  })
}

/** Validate unknown JSON as a FloorPlan. Legacy single-level files become one ground level. */
export function parseFloorPlan(raw: unknown): FloorPlan {
  if (!isRecord(raw)) throw new Error('Not a floor plan: "walls" array missing')
  if (Array.isArray(raw.levels)) {
    const levels = parseLevels(raw.levels)
    return pruneStairs({
      version: 2,
      name: typeof raw.name === 'string' ? raw.name : 'Imported plan',
      grid: typeof raw.grid === 'number' && raw.grid > 0 ? raw.grid : 0.5,
      wallThickness: typeof raw.wallThickness === 'number' && raw.wallThickness > 0 ? raw.wallThickness : 0.15,
      levels,
      stairs: parseStairs(raw.stairs, levels),
    })
  }
  if (Array.isArray(raw.walls)) return migrateLegacy(raw)
  throw new Error('Not a floor plan: "walls" array missing')
}
