import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { PerspectiveCamera } from 'three'
import { collisionAt, defaultSpawn, levelElevation, resolveCollisions, supportAt, type FloorPlan } from '@/lib/floorplan'

export interface PlayerState {
  x: number
  z: number
  yaw: number
  feetY: number
  levelId: string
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

/** First-person controller. Feet follow stairs, and walls on the floors you overlap still block. */
export function Walker({ plan, player, onEngaged }: Props) {
  const { camera, gl } = useThree()
  const keys = useRef(new Set<string>())
  const pitch = useRef(0)
  const levelIdx = useRef(0)
  const feetY = useRef(0)
  const camY = useRef(EYE)

  useEffect(() => {
    const s = defaultSpawn(plan)
    levelIdx.current = s.levelIndex
    feetY.current = levelElevation(plan, s.levelIndex)
    camY.current = feetY.current + EYE
    player.current.x = s.x * plan.grid
    player.current.z = s.y * plan.grid
    player.current.yaw = (s.yawDeg * Math.PI) / 180
    player.current.feetY = feetY.current
    player.current.levelId = plan.levels[s.levelIndex]?.id ?? plan.levels[0].id
    pitch.current = 0
    const cam = camera as PerspectiveCamera
    cam.fov = 72
    cam.updateProjectionMatrix()
    camera.position.set(player.current.x, camY.current, player.current.z)
    // Respawn when walk mode opens, not on every plan edit.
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
      if (Math.abs(e.movementX) > 280 || Math.abs(e.movementY) > 280) return
      if (document.pointerLockElement === el || dragging) look(e.movementX, e.movementY)
    }
    const onDown = () => {
      dragging = true
    }
    const onUp = () => {
      dragging = false
    }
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
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.08))
      for (let i = 0; i < steps; i++) {
        const segs = collisionAt(plan, feetY.current, levelIdx.current)
        ;[p.x, p.z] = resolveCollisions(p.x + dx / steps, p.z + dz / steps, RADIUS, segs)
        const support = supportAt(plan, p.x, p.z, levelIdx.current)
        levelIdx.current = support.levelIndex
        feetY.current = support.feetY
      }
    } else {
      const support = supportAt(plan, p.x, p.z, levelIdx.current)
      levelIdx.current = support.levelIndex
      feetY.current = support.feetY
    }
    const level = plan.levels[levelIdx.current] ?? plan.levels[0]
    p.feetY = feetY.current
    p.levelId = level.id
    const target = feetY.current + EYE
    camY.current += (target - camY.current) * (1 - Math.exp(-12 * dt))
    camera.position.set(p.x, camY.current, p.z)
    camera.rotation.set(pitch.current, p.yaw, 0, 'YXZ')
  })

  return null
}
