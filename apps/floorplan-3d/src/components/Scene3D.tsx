import { useEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { planBounds, wallLengthCells, wallPieces, type FloorPlan } from '@/lib/floorplan'

const WALL_COLOR = '#f1ede4'

function Wall3D({ wall, plan }: { wall: FloorPlan['walls'][number]; plan: FloorPlan }) {
  const { pieces } = useMemo(() => wallPieces(wall, plan), [wall, plan])
  const th = plan.wallThickness
  const ang = -Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0])
  if (wallLengthCells(wall) < 0.001) return null
  return (
    <group position={[wall.a[0] * plan.grid, 0, wall.a[1] * plan.grid]} rotation={[0, ang, 0]}>
      {pieces.map((p, i) => (
        <mesh
          key={i}
          position={[(p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, 0]}
          castShadow={p.kind === 'solid'}
          receiveShadow={p.kind === 'solid'}
          renderOrder={p.kind === 'glass' ? 2 : 0}
        >
          <boxGeometry args={[p.x1 - p.x0, p.y1 - p.y0, p.kind === 'glass' ? 0.03 : th]} />
          {p.kind === 'glass' ? (
            <meshStandardMaterial color="#9fcbff" transparent opacity={0.28} roughness={0.55} depthWrite={false} />
          ) : (
            <meshStandardMaterial color={WALL_COLOR} roughness={0.92} />
          )}
        </mesh>
      ))}
    </group>
  )
}

function Floors({ plan }: { plan: FloorPlan }) {
  const g = plan.grid
  const b = planBounds(plan)
  const rooms = useMemo(
    () =>
      plan.rooms.map((r) => {
        const shape = new THREE.Shape(r.polygon.map(([x, y]) => new THREE.Vector2(x * g, y * g)))
        return { id: r.id, color: r.color, geo: new THREE.ShapeGeometry(shape) }
      }),
    [plan.rooms, g],
  )
  const pad = plan.wallThickness / 2
  const w = (b.maxX - b.minX) * g + pad * 2
  const d = (b.maxY - b.minY) * g + pad * 2
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.12, 0]} receiveShadow>
        <circleGeometry args={[80, 64]} />
        <meshStandardMaterial color="#aebca0" roughness={1} />
      </mesh>
      <mesh position={[(b.minX + b.maxX) * g * 0.5, -0.08, (b.minY + b.maxY) * g * 0.5]} receiveShadow>
        <boxGeometry args={[w + 0.6, 0.1, d + 0.6]} />
        <meshStandardMaterial color="#d8d3c8" roughness={0.9} />
      </mesh>
      <mesh position={[(b.minX + b.maxX) * g * 0.5, -0.06, (b.minY + b.maxY) * g * 0.5]} receiveShadow>
        <boxGeometry args={[w, 0.1, d]} />
        <meshStandardMaterial color="#c9c3b6" roughness={0.9} />
      </mesh>
      {rooms.map((r) => (
        <mesh key={r.id} geometry={r.geo} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
          <meshStandardMaterial color={r.color} roughness={0.75} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

function Lights({ plan }: { plan: FloorPlan }) {
  const b = planBounds(plan)
  const cx = ((b.minX + b.maxX) / 2) * plan.grid
  const cz = ((b.minY + b.maxY) / 2) * plan.grid
  const size = Math.max(b.maxX - b.minX, b.maxY - b.minY) * plan.grid
  const sun = useRef<THREE.DirectionalLight>(null)
  useEffect(() => {
    if (sun.current) sun.current.target.position.set(cx, 0, cz)
    sun.current?.target.updateMatrixWorld()
  }, [cx, cz])
  const r = size * 0.9 + 4
  return (
    <>
      <hemisphereLight args={['#e6f1ff', '#8b8577', 0.8]} />
      <ambientLight intensity={0.3} />
      {plan.rooms.map((r) => {
        const n = r.polygon.length
        const x = (r.polygon.reduce((a, p) => a + p[0], 0) / n) * plan.grid
        const z = (r.polygon.reduce((a, p) => a + p[1], 0) / n) * plan.grid
        return <pointLight key={r.id} position={[x, plan.wallHeight - 0.3, z]} intensity={5} distance={9} decay={2} color="#fff0dc" />
      })}
      <directionalLight
        ref={sun}
        position={[cx + size * 0.7, size * 1.1 + 6, cz + size * 0.4]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-r}
        shadow-camera-right={r}
        shadow-camera-top={r}
        shadow-camera-bottom={-r}
        shadow-camera-near={1}
        shadow-camera-far={size * 4 + 40}
      />
    </>
  )
}

/** Orbit overview. Refits the camera whenever `fitKey` changes (new plan loaded) and on mount. */
function OrbitRig({ plan, fitKey }: { plan: FloorPlan; fitKey: number }) {
  const camera = useThree((s) => s.camera)
  const controls = useRef<any>(null)
  const b = planBounds(plan)
  const cx = ((b.minX + b.maxX) / 2) * plan.grid
  const cz = ((b.minY + b.maxY) / 2) * plan.grid
  const d = Math.max(b.maxX - b.minX, b.maxY - b.minY) * plan.grid
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = 50
    cam.updateProjectionMatrix()
    camera.position.set(cx + d * 0.55, d * 0.95 + 3, cz + d * 0.95)
    controls.current?.target.set(cx, 0.8, cz)
    controls.current?.update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, camera])
  return <OrbitControls ref={controls} makeDefault maxPolarAngle={Math.PI / 2.05} minDistance={2} maxDistance={80} enableDamping />
}

export function Scene3D({ plan, mode, fitKey }: { plan: FloorPlan; mode: 'orbit' | 'walk'; fitKey: number }) {
  return (
    <>
      <color attach="background" args={['#cfe3f6']} />
      <Lights plan={plan} />
      <Floors plan={plan} />
      {plan.walls.map((w) => (
        <Wall3D key={w.id} wall={w} plan={plan} />
      ))}
      {mode === 'orbit' && <OrbitRig plan={plan} fitKey={fitKey} />}
    </>
  )
}
