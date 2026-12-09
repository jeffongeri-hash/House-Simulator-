import { useCallback, useEffect, useState } from 'react'
import { parseFloorPlan, type FloorPlan } from './floorplan'
import { house } from './samples'

const KEY = 'floorplan-3d:plan:v2'
const LEGACY_KEY = 'floorplan-3d:plan:v1'

function initial(): FloorPlan {
  try {
    const s = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY)
    if (s) return parseFloorPlan(JSON.parse(s))
  } catch {
    /* fall through to sample */
  }
  return house()
}

/** Plan state with undo history and localStorage autosave. `loadId` bumps when a whole plan is replaced. */
export function usePlan() {
  const [plan, setPlan] = useState<FloorPlan>(initial)
  const [history, setHistory] = useState<FloorPlan[]>([])
  const [loadId, setLoadId] = useState(0)

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(plan))
  }, [plan])

  const commit = useCallback(
    (next: FloorPlan) => {
      setHistory((h) => [...h.slice(-49), plan])
      setPlan(next)
    },
    [plan],
  )
  const load = useCallback((next: FloorPlan) => {
    setHistory([])
    setPlan(next)
    setLoadId((i) => i + 1)
  }, [])
  const undo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h
      setPlan(h[h.length - 1])
      return h.slice(0, -1)
    })
  }, [])

  return { plan, commit, load, undo, canUndo: history.length > 0, loadId }
}
