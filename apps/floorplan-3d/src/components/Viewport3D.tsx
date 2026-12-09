import { useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Scene3D } from './Scene3D'
import { Walker, type PlayerState } from './Walker'
import { Minimap } from './Minimap'
import type { FloorPlan } from '@/lib/floorplan'

interface Props {
  plan: FloorPlan
  mode: 'orbit' | 'walk'
  fitKey: number
}

export function Viewport3D({ plan, mode, fitKey }: Props) {
  const player = useRef<PlayerState>({ x: 0, z: 0, yaw: 0 })
  const [engaged, setEngaged] = useState(false)
  return (
    <div className="relative h-full w-full" data-testid="viewport-3d">
      <Canvas shadows="percentage" camera={{ fov: mode === 'walk' ? 72 : 50, near: 0.05, far: 300, position: [12, 14, 18] }} dpr={[1, 1.5]}>
        <Scene3D plan={plan} mode={mode} fitKey={fitKey} />
        {mode === 'walk' && <Walker key={fitKey} plan={plan} player={player} onEngaged={setEngaged} />}
      </Canvas>
      {mode === 'walk' && (
        <>
          <Minimap plan={plan} player={player} />
          <div className="pointer-events-none absolute bottom-4 left-4 rounded-lg bg-black/55 px-3 py-2 text-xs leading-relaxed text-white backdrop-blur">
            <b>WASD</b> move · <b>Mouse</b> look · <b>Shift</b> sprint · <b>Q/E</b> turn · <b>Esc</b> release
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
