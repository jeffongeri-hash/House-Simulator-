import { useEffect, useState } from 'react'
import { planBounds, type FloorPlan } from '@/lib/floorplan'
import { PlanLayers } from './PlanLayers'
import type { PlayerState } from './Walker'

export function Minimap({ plan, player }: { plan: FloorPlan; player: React.RefObject<PlayerState> }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 80)
    return () => clearInterval(id)
  }, [])
  const b = planBounds(plan)
  const m = 1.5
  const px = player.current.x / plan.grid
  const pz = player.current.z / plan.grid
  const deg = (-player.current.yaw * 180) / Math.PI
  return (
    <svg
      className="pointer-events-none absolute right-4 bottom-4 w-52 rounded-lg border border-white/40 bg-white/80 shadow-lg backdrop-blur"
      viewBox={`${b.minX - m} ${b.minY - m} ${b.maxX - b.minX + 2 * m} ${b.maxY - b.minY + 2 * m}`}
    >
      <PlanLayers plan={plan} labels={false} />
      <g transform={`translate(${px} ${pz}) rotate(${deg})`}>
        <path d="M 0 -1.3 L 0.8 0.7 L 0 0.3 L -0.8 0.7 Z" fill="#ef4444" stroke="#fff" strokeWidth={0.12} />
      </g>
    </svg>
  )
}
