import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { PerspectiveCamera } from 'three'
import { collisionSegments, defaultSpawn, resolveCollisions, type FloorPlan } from '@/lib/floorplan'

export interface PlayerState {
  x: number
  z: number
  yaw: number
}

const EYE = 1.65
const RADIUS = 0.25
const WALK = 2.6
const SPRINT = 5
const LOOK = 0.0024
const TURN = 1.9

interface Props {
  plan: FloorPlan
  player: React.RefObject<PlayerState>
  onEngaged: (engaged: boolean) => void
}

/** First-person controller: WASD + mouse look (pointer lock, or click-drag fallback), arrows/Q/E turn, Shift sprints. */
export function Walker({ plan, player, onEngaged }: Props) {
  const { camera, gl } = useThree()
  const segs = useMemo(() => collisionSegments(plan), [plan])
  const keys = useRef(new Set<string>())
  const pitch = useRef(0)

  useEffect(() => {
    const s = defaultSpawn(plan)
    player.current.x = s.x * plan.grid
    player.current.z = s.y * plan.grid
    player.current.yaw = (s.yawDeg * Math.PI) / 180
    pitch.current = 0
    const cam = camera as PerspectiveCamera
    cam.fov = 72
    cam.updateProjectionMatrix()
    // spawn only when entering walk mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const el = gl.domElement
    let dragging = false
    const look = (dx: number, dy: number) => {
      player.current.yaw -= dx * LOOK
      pitch.current = Math.max(-1.35, Math.min(1.35, pitch.current - dy * LOOK))
    }
    const onMove = (e: MouseEvent) => {
      if (document.pointerLockElement === el || dragging) look(e.movementX, e.movementY)
    }
    const onDown = () => (dragging = true)
    const onUp = () => (dragging = false)
    const onClick = () => {
      onEngaged(true)
      try {
        const p = el.requestPointerLock() as unknown as Promise<void> | undefined
        p?.catch?.(() => {})
      } catch {
        /* drag-to-look fallback */
      }
    }
    const onLock = () => {
      if (document.pointerLockElement !== el) onEngaged(false)
    }
    const typing = (e: KeyboardEvent) => ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)
    const kd = (e: KeyboardEvent) => {
      if (typing(e)) return
      keys.current.add(e.code)
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    }
    const ku = (e: KeyboardEvent) => keys.current.delete(e.code)
    const blur = () => keys.current.clear()
    document.addEventListener('mousemove', onMove)
    el.addEventListener('mousedown', onDown)
    window.addEventListener('mouseup', onUp)
    el.addEventListener('click', onClick)
    document.addEventListener('pointerlockchange', onLock)
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    window.addEventListener('blur', blur)
    return () => {
      document.removeEventListener('mousemove', onMove)
      el.removeEventListener('mousedown', onDown)
      window.removeEventListener('mouseup', onUp)
      el.removeEventListener('click', onClick)
      document.removeEventListener('pointerlockchange', onLock)
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
      window.removeEventListener('blur', blur)
      if (document.pointerLockElement === el) document.exitPointerLock()
    }
  }, [gl, player, onEngaged])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.25)
    const k = keys.current
    const p = player.current
    const turn = (k.has('ArrowLeft') || k.has('KeyQ') ? 1 : 0) - (k.has('ArrowRight') || k.has('KeyE') ? 1 : 0)
    p.yaw += turn * TURN * dt
    const f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0)
    const r = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0)
    if (f || r) {
      const len = Math.hypot(f, r)
      const speed = (k.has('ShiftLeft') || k.has('ShiftRight') ? SPRINT : WALK) * dt
      const fx = -Math.sin(p.yaw)
      const fz = -Math.cos(p.yaw)
      const rx = Math.cos(p.yaw)
      const rz = -Math.sin(p.yaw)
      const dx = ((fx * f + rx * r) / len) * speed
      const dz = ((fz * f + rz * r) / len) * speed
      // sub-step so low frame rates cannot tunnel through thin walls
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.1))
      for (let i = 0; i < steps; i++) {
        ;[p.x, p.z] = resolveCollisions(p.x + dx / steps, p.z + dz / steps, RADIUS, segs)
      }
    }
    camera.position.set(p.x, EYE, p.z)
    camera.rotation.set(pitch.current, p.yaw, 0, 'YXZ')
  })

  return null
}
