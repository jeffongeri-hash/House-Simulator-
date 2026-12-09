import { useEffect, useMemo, useRef, type ComponentRef } from 'react'
import { useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import {
  SLAB_THICKNESS,
  activeStairs,
  buildingBounds,
  clearHeight,
  dirOf,
  dirRight,
  levelDrawBounds,
  levelElevation,
  levelHost,
  pointInPolygon,
  signedArea,
  stairCorners,
  stairRise,
  wallLengthCells,
  wallPieces,
  type FloorPlan,
  type Level,
  type LinkedStair,
  type Pt,
  type WallHost,
} from '@/lib/floorplan'

const WALL_COLOR = '#f1ede4'

function opposite(pts: Pt[], positive: boolean) {
  const area = signedArea(pts)
  if (area === 0) return pts
  return area > 0 === positive ? pts : [...pts].reverse()
}

function pathFrom(pts: Pt[], grid: number, positive: boolean) {
  const ordered = opposite(pts, positive)
  const path = new THREE.Path()
  ordered.forEach(([x, y], i) => {
    const px = x * grid
    const py = y * grid
    if (i === 0) path.moveTo(px, py)
    else path.lineTo(px, py)
  })
  path.closePath()
  return path
}

function Wall3D({ wall, host }: { wall: FloorPlan['levels'][number]['walls'][number]; host: WallHost }) {
  const { pieces } = useMemo(() => wallPieces(wall, host), [wall, host])
  const th = host.wallThickness
  const ang = -Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0])
  if (wallLengthCells(wall) < 0.001) return null
  return (
    <group position={[wall.a[0] * host.grid, 0, wall.a[1] * host.grid]} rotation={[0, ang, 0]}>
      {pieces.map((p, i) => (
        <mesh key={i} position={[(p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, 0]} castShadow={p.kind === 'solid'} receiveShadow={p.kind === 'solid'} renderOrder={p.kind === 'glass' ? 2 : 0}>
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

function holesInside(roomPoly: Pt[], stairs: LinkedStair[]) {
  return stairs
    .map((stair) => stairCorners(stair))
    .filter((corners) => corners.every((corner) => pointInPolygon(corner, roomPoly)))
}

function RoomFloor({ room, plan, index }: { room: Level['rooms'][number]; plan: FloorPlan; index: number }) {
  const geometry = useMemo(() => {
    const holes = holesInside(
      room.polygon,
      activeStairs(plan).filter((stair) => stair.upper === index),
    )
    const shape = new THREE.Shape(opposite(room.polygon, true).map(([x, y]) => new THREE.Vector2(x * plan.grid, y * plan.grid)))
    for (const hole of holes) shape.holes.push(pathFrom(hole, plan.grid, false))
    return new THREE.ShapeGeometry(shape)
  }, [room, plan, index])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
      <meshStandardMaterial color={room.color} roughness={0.75} side={THREE.DoubleSide} />
    </mesh>
  )
}

function Slab({ plan, index }: { plan: FloorPlan; index: number }) {
  const geometry = useMemo(() => {
    const holes = activeStairs(plan)
      .filter((stair) => stair.upper === index)
      .map((stair) => stairCorners(stair))
    const b = levelDrawBounds(plan, index)
    const outer: Pt[] = [
      [b.minX, b.minY],
      [b.maxX, b.minY],
      [b.maxX, b.maxY],
      [b.minX, b.maxY],
    ]
    const shape = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x * plan.grid, y * plan.grid)))
    for (const hole of holes) shape.holes.push(pathFrom(hole, plan.grid, false))
    return new THREE.ExtrudeGeometry(shape, { depth: SLAB_THICKNESS, bevelEnabled: false })
  }, [plan, index])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow castShadow>
      <meshStandardMaterial color="#c9c3b6" roughness={0.9} />
    </mesh>
  )
}

function StairFlight({ plan, stair }: { plan: FloorPlan; stair: LinkedStair }) {
  const level = plan.levels[stair.lower]
  const { count, riser } = stairRise(level.floorHeight)
  const runM = stair.run * plan.grid
  const tread = runM / count
  const widthM = stair.width * plan.grid
  const d = dirOf(stair.dir)
  const r = dirRight(stair.dir)
  const ox = stair.x * plan.grid
  const oz = stair.y * plan.grid
  const elev = levelElevation(plan, stair.lower)
  const ang = -Math.atan2(d[1], d[0])
  return (
    <group>
      {Array.from({ length: count }, (_, i) => {
        const h = (i + 1) * riser
        const along = (i + 0.5) * tread
        const cx = ox + d[0] * along + r[0] * (widthM / 2)
        const cz = oz + d[1] * along + r[1] * (widthM / 2)
        return (
          <mesh key={i} position={[cx, elev + h / 2 + 0.004, cz]} rotation={[0, ang, 0]} castShadow receiveShadow>
            <boxGeometry args={[Math.max(tread * 0.98, 0.05), h, Math.max(widthM * 0.94, 0.05)]} />
            <meshStandardMaterial color={i % 2 === 0 ? '#c4a574' : '#b08968'} roughness={0.78} />
          </mesh>
        )
      })}
    </group>
  )
}

function LevelGroup({ plan, index }: { plan: FloorPlan; index: number }) {
  const level = plan.levels[index]
  const host = levelHost(plan, level)
  const elev = levelElevation(plan, index)
  return (
    <group position={[0, elev, 0]}>
      <Slab plan={plan} index={index} />
      {level.rooms.map((room) => (
        <RoomFloor key={room.id} room={room} plan={plan} index={index} />
      ))}
      {level.walls.map((wall) => (
        <Wall3D key={wall.id} wall={wall} host={host} />
      ))}
    </group>
  )
}

function Ground() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.22, 0]} receiveShadow>
      <circleGeometry args={[80, 64]} />
      <meshStandardMaterial color="#aebca0" roughness={1} />
    </mesh>
  )
}

function Lights({ plan, lastVisible }: { plan: FloorPlan; lastVisible: number }) {
  const b = buildingBounds(plan)
  const cx = ((b.minX + b.maxX) / 2) * plan.grid
  const cz = ((b.minY + b.maxY) / 2) * plan.grid
  const size = Math.max(b.maxX - b.minX, b.maxY - b.minY, 8) * plan.grid
  const sun = useRef<THREE.DirectionalLight>(null)
  const focusY = levelElevation(plan, lastVisible) * 0.5
  useEffect(() => {
    if (sun.current) sun.current.target.position.set(cx, focusY, cz)
    sun.current?.target.updateMatrixWorld()
  }, [cx, cz, focusY])
  const r = size * 0.9 + 6
  return (
    <>
      <hemisphereLight args={['#e6f1ff', '#8b8577', 0.8]} />
      <ambientLight intensity={0.3} />
      {plan.levels.slice(0, lastVisible + 1).flatMap((level, index) => {
        const elev = levelElevation(plan, index)
        return level.rooms.map((room) => {
          const n = room.polygon.length
          const x = (room.polygon.reduce((a, p) => a + p[0], 0) / n) * plan.grid
          const z = (room.polygon.reduce((a, p) => a + p[1], 0) / n) * plan.grid
          return <pointLight key={room.id} position={[x, elev + clearHeight(level) - 0.3, z]} intensity={5} distance={9} decay={2} color="#fff0dc" />
        })
      })}
      <directionalLight
        ref={sun}
        position={[cx + size * 0.7, size * 1.3 + focusY + 6, cz + size * 0.4]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-camera-left={-r}
        shadow-camera-right={r}
        shadow-camera-top={r}
        shadow-camera-bottom={-r}
        shadow-camera-near={1}
        shadow-camera-far={size * 5 + 40}
      />
    </>
  )
}

function OrbitRig({ plan, frameKey, lastVisible }: { plan: FloorPlan; frameKey: string; lastVisible: number }) {
  const camera = useThree((s) => s.camera)
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const b = buildingBounds(plan)
  const cx = ((b.minX + b.maxX) / 2) * plan.grid
  const cz = ((b.minY + b.maxY) / 2) * plan.grid
  const d = Math.max(b.maxX - b.minX, b.maxY - b.minY, 8) * plan.grid
  const focusY = (levelElevation(plan, lastVisible) + clearHeight(plan.levels[lastVisible])) / 2
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.fov = 50
    cam.updateProjectionMatrix()
    const stacked = lastVisible > 0
    if (stacked) {
      camera.position.set(cx + d * 1.05, d * 0.62 + 2.4, cz + d * 1.2)
      controls.current?.target.set(cx, 1.5, cz)
    } else {
      camera.position.set(cx + d * 0.62, focusY + d * 0.85 + 2.5, cz + d * 1.05)
      controls.current?.target.set(cx, Math.min(focusY, 1.1), cz)
    }
    controls.current?.update()
  }, [frameKey, camera, cx, cz, d, focusY, lastVisible])
  return <OrbitControls ref={controls} makeDefault maxPolarAngle={Math.PI / 2.05} minDistance={2} maxDistance={120} enableDamping />
}

export function Scene3D({
  plan,
  mode,
  frameKey,
  activeLevelId,
  cutaway,
}: {
  plan: FloorPlan
  mode: 'orbit' | 'walk'
  frameKey: string
  activeLevelId: string
  cutaway: boolean
}) {
  const activeIndex = Math.max(0, plan.levels.findIndex((level) => level.id === activeLevelId))
  const lastVisible = mode === 'walk' || !cutaway ? plan.levels.length - 1 : activeIndex
  const stairs = activeStairs(plan).filter((stair) => stair.lower <= lastVisible)
  return (
    <>
      <color attach="background" args={['#cfe3f6']} />
      <Lights plan={plan} lastVisible={lastVisible} />
      <Ground />
      {plan.levels.slice(0, lastVisible + 1).map((level, index) => (
        <LevelGroup key={level.id} plan={plan} index={index} />
      ))}
      {stairs.map((stair) => (
        <StairFlight key={stair.id} plan={plan} stair={stair} />
      ))}
      {mode === 'orbit' && <OrbitRig plan={plan} frameKey={frameKey} lastVisible={lastVisible} />}
    </>
  )
}
