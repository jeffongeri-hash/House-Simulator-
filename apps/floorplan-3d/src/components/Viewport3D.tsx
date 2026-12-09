import { useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Scene3D } from './Scene3D'
import { Walker, type PlayerState } from './Walker'
import { Minimap } from './Minimap'
import { defaultSpawn, levelElevation, type FloorPlan } from '@/lib/floorplan'

interface Props {
  plan: FloorPlan
  mode: 'orbit' | 'walk'
  frameKey: string
  walkKey: number
  activeLevelId: string
  cutaway: boolean
}

export function Viewport3D({ plan, mode, frameKey, walkKey, activeLevelId, cutaway }: Props) {
  const spawn = defaultSpawn(plan)
  const player = useRef<PlayerState>({
    x: spawn.x * plan.grid,
    z: spawn.y * plan.grid,
    yaw: (spawn.yawDeg * Math.PI) / 180,
    feetY: levelElevation(plan, spawn.levelIndex),
    levelId: plan.levels[spawn.levelIndex]?.id ?? plan.levels[0].id,
  })
  const [engaged, setEngaged] = useState(false)
  const [engagedKey, setEngagedKey] = useState(`${walkKey}:${mode}`)
  if (engagedKey !== `${walkKey}:${mode}`) {
    setEngagedKey(`${walkKey}:${mode}`)
    setEngaged(false)
  }
  return (
    <div className="relative h-full w-full" data-testid="viewport-3d">
      <Canvas shadows="percentage" camera={{ fov: mode === 'walk' ? 72 : 50, near: 0.05, far: 400, position: [12, 14, 18] }} dpr={[1, 1.5]}>
        <Scene3D plan={plan} mode={mode} frameKey={frameKey} activeLevelId={activeLevelId} cutaway={cutaway} />
        {mode === 'walk' && <Walker key={walkKey} plan={plan} player={player} onEngaged={setEngaged} />}
      </Canvas>
      {mode === 'walk' && (
        <>
          <Minimap plan={plan} player={player} />
          <div className="pointer-events-none absolute bottom-4 left-4 rounded-lg bg-black/55 px-3 py-2 text-xs leading-relaxed text-white backdrop-blur">
            <b>WASD</b> move · <b>Mouse</b> look · <b>Shift</b> sprint · <b>Q/E</b> turn · <b>Esc</b> release
            <div>Walk onto the stairs to change floors.</div>
          </div>
          {!engaged && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="rounded-xl bg-black/60 px-5 py-3 text-sm text-white shadow-xl backdrop-blur" data-testid="walk-hint">
                Click the view to look around
              </div>
            </div>
          )}
          {engaged && <div className="pointer-events-none absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 ring-1 ring-black/30" />}
        </>
      )}
    </div>
  )
}
