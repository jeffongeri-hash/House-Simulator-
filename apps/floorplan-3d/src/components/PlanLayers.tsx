import { wallLengthCells, type FloorPlan, type Opening, type Wall } from '@/lib/floorplan'

const INK = '#2b303b'

function centroid(poly: [number, number][]) {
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

export function PlanLayers({ plan, labels = true }: { plan: FloorPlan; labels?: boolean }) {
  const th = plan.wallThickness / plan.grid
  return (
    <g>
      {plan.rooms.map((r) => (
        <g key={r.id}>
          <polygon points={r.polygon.map((p) => p.join(',')).join(' ')} fill={r.color} fillOpacity={0.55} />
          {labels && (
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
      {plan.walls.map((w) => (
        <line key={w.id} x1={w.a[0]} y1={w.a[1]} x2={w.b[0]} y2={w.b[1]} stroke={INK} strokeWidth={th} strokeLinecap="square" />
      ))}
      {plan.walls.flatMap((w) => w.openings.map((op, i) => <OpeningGlyph key={`${w.id}-${i}`} op={op} wall={w} plan={plan} />))}
    </g>
  )
}
