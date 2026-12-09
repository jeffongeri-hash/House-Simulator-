import { useEffect, useState } from 'react'
import { levelDrawBounds, type FloorPlan } from '@/lib/floorplan'
import { PlanLayers, StairOverlay } from './PlanLayers'
import type { PlayerState } from './Walker'

export function Minimap({ plan, player }: { plan: FloorPlan; player: React.RefObject<PlayerState> }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 80)
    return () => clearInterval(id)
  }, [])
  const level = plan.levels.find((item) => item.id === player.current.levelId) ?? plan.levels[0]
  const index = Math.max(0, plan.levels.findIndex((item) => item.id === level.id))
  const b = levelDrawBounds(plan, index)
  const m = 1.5
  const px = player.current.x / plan.grid
  const pz = player.current.z / plan.grid
  const deg = (-player.current.yaw * 180) / Math.PI
  return (
    <div className="pointer-events-none absolute right-4 bottom-4 w-52 overflow-hidden rounded-lg border border-white/40 bg-white/80 shadow-lg backdrop-blur">
      <div className="border-b border-stone-200/80 px-2 py-1 text-center text-[11px] font-medium tracking-wide text-stone-700" data-testid="minimap-level">
        {level.name}
      </div>
      <svg viewBox={`${b.minX - m} ${b.minY - m} ${b.maxX - b.minX + 2 * m} ${b.maxY - b.minY + 2 * m}`}>
        <PlanLayers level={level} plan={plan} labels={false} />
        <StairOverlay plan={plan} levelId={level.id} />
        <g transform={`translate(${px} ${pz}) rotate(${deg})`}>
          <path d="M 0 -1.3 L 0.8 0.7 L 0 0.3 L -0.8 0.7 Z" fill="#ef4444" stroke="#fff" strokeWidth={0.12} />
        </g>
      </svg>
    </div>
  )
}
