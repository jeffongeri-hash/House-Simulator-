import { dirOf, dirRight, stairCorners, wallLengthCells, type FloorPlan, type Level, type Opening, type Pt, type Stair, type Wall } from '@/lib/floorplan'

const INK = '#2b303b'

function centroid(poly: Pt[]) {
  const n = poly.length
  return [poly.reduce((s, p) => s + p[0], 0) / n, poly.reduce((s, p) => s + p[1], 0) / n] as const
}

/** Shared by the 2D editor and the walk-mode minimap. Units: grid cells. */
export function OpeningGlyph({ op, wall, plan, ghost }: { op: Opening; wall: Wall; plan: FloorPlan; ghost?: boolean }) {
  const len = wallLengthCells(wall)
  const wc = op.width / plan.grid
  const th = plan.wallThickness / plan.grid
  const x0 = op.t * len - wc / 2
  const angle = (Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0]) * 180) / Math.PI
  return (
    <g transform={`translate(${wall.a[0]} ${wall.a[1]}) rotate(${angle})`} opacity={ghost ? 0.55 : 1}>
      <rect x={x0} y={-th / 2 - 0.02} width={wc} height={th + 0.04} fill={ghost ? '#fff' : '#fafaf9'} />
      {op.type === 'door' ? (
        <>
          <line x1={x0} y1={0} x2={x0} y2={wc} stroke={INK} strokeWidth={0.07} strokeLinecap="round" />
          <path d={`M ${x0 + wc} 0 A ${wc} ${wc} 0 0 1 ${x0} ${wc}`} fill="none" stroke="#8a93a3" strokeWidth={0.05} strokeDasharray="0.18 0.12" />
        </>
      ) : (
        <>
          <rect x={x0} y={-th / 2} width={wc} height={th} fill="#e0f0ff" stroke="#3b82f6" strokeWidth={0.05} />
          <line x1={x0} y1={0} x2={x0 + wc} y2={0} stroke="#3b82f6" strokeWidth={0.04} />
        </>
      )}
    </g>
  )
}

export function PlanLayers({ level, plan, labels = true, ghost = false }: { level: Level; plan: FloorPlan; labels?: boolean; ghost?: boolean }) {
  const th = plan.wallThickness / plan.grid
  const stroke = ghost ? '#a8a29e' : INK
  return (
    <g>
      {level.rooms.map((r) => (
        <g key={r.id}>
          <polygon points={r.polygon.map((p) => p.join(',')).join(' ')} fill={r.color} fillOpacity={ghost ? 0.18 : 0.55} />
          {labels && !ghost && (
            <text
              x={centroid(r.polygon)[0]}
              y={centroid(r.polygon)[1]}
              fontSize={0.8}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#4b5262"
              style={{ pointerEvents: 'none', userSelect: 'none' }}
            >
              {r.name}
            </text>
          )}
        </g>
      ))}
      {level.walls.map((w) => (
        <line key={w.id} x1={w.a[0]} y1={w.a[1]} x2={w.b[0]} y2={w.b[1]} stroke={stroke} strokeWidth={th} strokeLinecap="square" />
      ))}
      {level.walls.flatMap((w) => w.openings.map((op, i) => <OpeningGlyph key={`${w.id}-${i}`} op={op} wall={w} plan={plan} ghost={ghost} />))}
    </g>
  )
}

function arrowHead(tip: Pt, from: Pt) {
  const ang = Math.atan2(tip[1] - from[1], tip[0] - from[0])
  const head = 0.55
  const left: Pt = [tip[0] - head * Math.cos(ang - 0.45), tip[1] - head * Math.sin(ang - 0.45)]
  const right: Pt = [tip[0] - head * Math.cos(ang + 0.45), tip[1] - head * Math.sin(ang + 0.45)]
  return `${tip[0]},${tip[1]} ${left[0]},${left[1]} ${right[0]},${right[1]}`
}

export function StairGlyph({ stair, role }: { stair: Stair; role: 'flight' | 'opening' }) {
  const d = dirOf(stair.dir)
  const r = dirRight(stair.dir)
  const at = (along: number): Pt => [
    stair.x + r[0] * (stair.width / 2) + d[0] * stair.run * along,
    stair.y + r[1] * (stair.width / 2) + d[1] * stair.run * along,
  ]
  const tail = at(role === 'opening' ? 0.78 : 0.22)
  const tip = at(role === 'opening' ? 0.38 : 0.78)
  const points = stairCorners(stair)
    .map((p) => p.join(','))
    .join(' ')
  return (
    <g style={{ pointerEvents: 'none' }}>
      <polygon
        points={points}
        fill={role === 'flight' ? '#f59e0b' : '#fff7ed'}
        fillOpacity={role === 'flight' ? 0.38 : 0.15}
        stroke="#b45309"
        strokeWidth={0.1}
        strokeDasharray={role === 'opening' ? '0.42 0.24' : undefined}
      />
      <line x1={tail[0]} y1={tail[1]} x2={tip[0]} y2={tip[1]} stroke="#b45309" strokeWidth={0.12} strokeLinecap="round" />
      <polygon points={arrowHead(tip, tail)} fill="#b45309" />
    </g>
  )
}

/** Flights on this level, and the matching opening on the level above. */
export function StairOverlay({ plan, levelId }: { plan: FloorPlan; levelId: string }) {
  return (
    <g>
      {plan.stairs.map((stair) => {
        if (stair.lowerLevelId === levelId) return <StairGlyph key={stair.id} stair={stair} role="flight" />
        if (stair.upperLevelId === levelId) return <StairGlyph key={stair.id} stair={stair} role="opening" />
        return null
      })}
    </g>
  )
}
