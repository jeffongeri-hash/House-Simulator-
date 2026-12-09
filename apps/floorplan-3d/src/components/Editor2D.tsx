import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DEFAULT_DOOR_WIDTH,
  DEFAULT_WINDOW_WIDTH,
  activeStairs,
  buildingBounds,
  closestOnSegment,
  placeStair,
  pointInPolygon,
  removeStair,
  stairFromCorners,
  stairLocal,
  uid,
  wallLengthCells,
  type FloorPlan,
  type Level,
  type Pt,
  type StairDir,
  type Wall,
} from '@/lib/floorplan'
import { OpeningGlyph, PlanLayers, StairOverlay } from './PlanLayers'

export type Tool = 'wall' | 'door' | 'window' | 'room' | 'stair' | 'erase'

const ROOM_COLORS = ['#d2b48c', '#d9d4c5', '#c9b9a6', '#b8d0d6', '#cdbba0', '#c5d3b8', '#d8c2cf']
const MIN_W = 34
const MIN_H = 24

interface Props {
  plan: FloorPlan
  activeLevelId: string
  tool: Tool
  stairDir: StairDir
  showGhost: boolean
  onCommit: (p: FloorPlan) => void
  underlay?: string | null
}

export function Editor2D({ plan, activeLevelId, tool, stairDir, showGhost, onCommit, underlay }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const [start, setStart] = useState<Pt | null>(null)
  const [cursor, setCursor] = useState<Pt | null>(null)
  const [gestureKey, setGestureKey] = useState(`${tool}:${activeLevelId}`)

  const levelIndex = Math.max(0, plan.levels.findIndex((level) => level.id === activeLevelId))
  const level = plan.levels[levelIndex] ?? plan.levels[0]
  const upper = plan.levels[levelIndex + 1]

  if (gestureKey !== `${tool}:${activeLevelId}`) {
    setGestureKey(`${tool}:${activeLevelId}`)
    setStart(null)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStart(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const view = useMemo(() => {
    const b = buildingBounds(plan)
    const m = 4
    const minX = Math.min(0, b.minX) - m
    const minY = Math.min(0, b.minY) - m
    const w = Math.max(MIN_W, b.maxX + m - minX)
    const h = Math.max(MIN_H, b.maxY + m - minY)
    return { minX, minY, w, h }
  }, [plan])

  const commitLevel = (next: Level) => {
    onCommit({ ...plan, levels: plan.levels.map((item) => (item.id === level.id ? next : item)) })
  }

  const toPlan = (e: { clientX: number; clientY: number }): Pt => {
    const svg = svgRef.current!
    const pt = svg.createSVGPoint()
    pt.x = e.clientX
    pt.y = e.clientY
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse())
    return [p.x, p.y]
  }
  const snap = (p: Pt): Pt => [Math.round(p[0]), Math.round(p[1])]

  const nearestWall = (p: Pt, maxDist: number) => {
    let best: { wall: Wall; t: number; dist: number } | null = null
    for (const w of level.walls) {
      const c = closestOnSegment(p, w.a, w.b)
      if (c.dist <= maxDist && (!best || c.dist < best.dist)) best = { wall: w, t: c.t, dist: c.dist }
    }
    return best
  }

  const openingWidth = tool === 'door' ? DEFAULT_DOOR_WIDTH : DEFAULT_WINDOW_WIDTH
  const clampT = (w: Wall, t: number, width: number) => {
    const half = width / plan.grid / 2 / wallLengthCells(w)
    return half >= 0.5 ? null : Math.min(1 - half, Math.max(half, t))
  }

  const hoverOpening = useMemo(() => {
    if (!cursor || (tool !== 'door' && tool !== 'window')) return null
    const hit = nearestWall(cursor, 0.9)
    if (!hit) return null
    const t = clampT(hit.wall, hit.t, openingWidth)
    return t === null ? null : { wall: hit.wall, op: { type: tool, t, width: openingWidth } as const }
    // nearestWall closes over the active level; cursor/tool/plan cover the inputs that change the hit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, tool, plan, level.id])

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const raw = toPlan(e)
    const p = snap(raw)
    if (tool === 'wall') {
      if (!start) return setStart(p)
      if (start[0] === p[0] && start[1] === p[1]) return
      commitLevel({ ...level, walls: [...level.walls, { id: uid(), a: start, b: p, openings: [] }] })
      setStart(p)
    } else if (tool === 'room') {
      if (!start) return setStart(p)
      if (start[0] === p[0] || start[1] === p[1]) return
      const [x0, x1] = [Math.min(start[0], p[0]), Math.max(start[0], p[0])]
      const [y0, y1] = [Math.min(start[1], p[1]), Math.max(start[1], p[1])]
      const idx = level.rooms.length
      commitLevel({
        ...level,
        rooms: [
          ...level.rooms,
          { id: uid(), name: `Room ${idx + 1}`, color: ROOM_COLORS[idx % ROOM_COLORS.length], polygon: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] },
        ],
      })
      setStart(null)
    } else if (tool === 'stair') {
      if (!upper) return
      if (!start) return setStart(p)
      const stair = stairFromCorners(start[0], start[1], p[0], p[1], stairDir, level.id, upper.id, plan.grid)
      if (stair) onCommit(placeStair(plan, stair))
      setStart(null)
    } else if (tool === 'door' || tool === 'window') {
      if (!hoverOpening) return
      const { wall, op } = hoverOpening
      commitLevel({ ...level, walls: level.walls.map((w) => (w.id === wall.id ? { ...w, openings: [...w.openings, { ...op }] } : w)) })
    } else if (tool === 'erase') {
      const hit = nearestWall(raw, 0.6)
      if (hit) {
        const len = wallLengthCells(hit.wall)
        const idx = hit.wall.openings.findIndex((op) => Math.abs(op.t - hit.t) * len < op.width / plan.grid / 2 + 0.2)
        if (idx >= 0) {
          return commitLevel({
            ...level,
            walls: level.walls.map((w) => (w.id === hit.wall.id ? { ...w, openings: w.openings.filter((_, i) => i !== idx) } : w)),
          })
        }
        return commitLevel({ ...level, walls: level.walls.filter((w) => w.id !== hit.wall.id) })
      }
      const stair = activeStairs(plan).find((item) => (item.lowerLevelId === level.id || item.upperLevelId === level.id) && stairLocal(item, raw))
      if (stair) return onCommit(removeStair(plan, stair.id))
      const room = [...level.rooms].reverse().find((r) => pointInPolygon(raw, r.polygon))
      if (room) commitLevel({ ...level, rooms: level.rooms.filter((r) => r.id !== room.id) })
    }
  }

  const live = start && cursor && (tool === 'wall' || tool === 'room' || tool === 'stair') ? snap(cursor) : null
  const cursorClass = tool === 'erase' ? 'cursor-not-allowed' : 'cursor-crosshair'
  const ghosts = showGhost ? plan.levels.filter((item) => item.id !== level.id) : []

  return (
    <svg
      ref={svgRef}
      className={`h-full w-full touch-none select-none bg-stone-50 ${cursorClass}`}
      viewBox={`${view.minX} ${view.minY} ${view.w} ${view.h}`}
      preserveAspectRatio="xMidYMid meet"
      onPointerMove={(e) => setCursor(toPlan(e))}
      onPointerLeave={() => setCursor(null)}
      onPointerDown={onPointerDown}
      onDoubleClick={() => setStart(null)}
      onContextMenu={(e) => {
        e.preventDefault()
        setStart(null)
      }}
      data-testid="editor-2d"
    >
      <defs>
        <pattern id="g1" width="1" height="1" patternUnits="userSpaceOnUse">
          <path d="M 1 0 L 0 0 0 1" fill="none" stroke="#e7e5e4" strokeWidth="0.03" />
        </pattern>
        <pattern id="g2" width="2" height="2" patternUnits="userSpaceOnUse">
          <path d="M 2 0 L 0 0 0 2" fill="none" stroke="#d6d3d1" strokeWidth="0.05" />
        </pattern>
      </defs>
      <rect x={view.minX} y={view.minY} width={view.w} height={view.h} fill="url(#g1)" />
      <rect x={view.minX} y={view.minY} width={view.w} height={view.h} fill="url(#g2)" />
      {underlay && <image href={underlay} x={0} y={0} width={Math.min(MIN_W, view.w) - 2} opacity={0.35} preserveAspectRatio="xMinYMin meet" style={{ pointerEvents: 'none' }} />}
      {ghosts.map((ghost) => (
        <g key={ghost.id} opacity={0.28} style={{ pointerEvents: 'none' }}>
          <PlanLayers level={ghost} plan={plan} labels={false} ghost />
          <StairOverlay plan={plan} levelId={ghost.id} />
        </g>
      ))}
      <PlanLayers level={level} plan={plan} />
      <StairOverlay plan={plan} levelId={level.id} />
      {hoverOpening && <OpeningGlyph op={hoverOpening.op} wall={hoverOpening.wall} plan={plan} ghost />}
      {tool === 'wall' && start && live && (
        <g style={{ pointerEvents: 'none' }}>
          <line x1={start[0]} y1={start[1]} x2={live[0]} y2={live[1]} stroke="#2563eb" strokeWidth={plan.wallThickness / plan.grid} strokeOpacity={0.5} strokeLinecap="square" />
          <text x={(start[0] + live[0]) / 2} y={(start[1] + live[1]) / 2 - 0.6} fontSize={0.7} textAnchor="middle" fill="#2563eb">
            {(Math.hypot(live[0] - start[0], live[1] - start[1]) * plan.grid).toFixed(1)} m
          </text>
        </g>
      )}
      {(tool === 'room' || tool === 'stair') && start && live && (
        <rect
          x={Math.min(start[0], live[0])}
          y={Math.min(start[1], live[1])}
          width={Math.abs(live[0] - start[0])}
          height={Math.abs(live[1] - start[1])}
          fill={tool === 'stair' ? '#f59e0b' : '#2563eb'}
          fillOpacity={0.12}
          stroke={tool === 'stair' ? '#b45309' : '#2563eb'}
          strokeWidth={0.08}
          strokeDasharray="0.3 0.2"
          style={{ pointerEvents: 'none' }}
        />
      )}
      {start && <circle cx={start[0]} cy={start[1]} r={0.22} fill="#2563eb" style={{ pointerEvents: 'none' }} />}
      {cursor && (tool === 'wall' || tool === 'room' || tool === 'stair') && (
        <circle cx={snap(cursor)[0]} cy={snap(cursor)[1]} r={0.16} fill="#2563eb" fillOpacity={0.6} style={{ pointerEvents: 'none' }} />
      )}
    </svg>
  )
}
