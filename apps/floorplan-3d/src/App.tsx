import { useRef, useState } from 'react'
import { ChevronDown, ChevronUp, DoorOpen, Download, Eraser, Footprints, ImagePlus, Layers, Orbit, Pencil, PencilRuler, Plus, RectangleHorizontal, RotateCcw, Trash2, Undo2, Upload, AppWindow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Editor2D, type Tool } from '@/components/Editor2D'
import { Viewport3D } from '@/components/Viewport3D'
import {
  addLevel,
  clearLevel,
  deleteLevel,
  levelElevation,
  moveLevel,
  parseFloorPlan,
  renameLevel,
  setFloorHeight,
  type StairDir,
} from '@/lib/floorplan'
import { SAMPLES } from '@/lib/samples'
import { usePlan } from '@/lib/usePlan'

type Mode = 'edit' | 'orbit' | 'walk'

const TOOL_HELP: Record<Tool, string> = {
  wall: 'Click to start a wall, click again to add the next one. Double-click, right-click or Esc to stop.',
  door: 'Hover a wall and click to place a door.',
  window: 'Hover a wall and click to place a window.',
  room: 'Click two opposite corners to add a coloured floor room.',
  stair: 'Drag the footprint. Direction is the way up. The floor above gets an opening.',
  erase: 'Click a door, window, staircase, wall or room to remove it.',
}

export default function App() {
  const { plan, commit, load, undo, canUndo, loadId } = usePlan()
  const [mode, setMode] = useState<Mode>('edit')
  const [tool, setTool] = useState<Tool>('wall')
  const [stairDir, setStairDir] = useState<StairDir>('s')
  const [showGhost, setShowGhost] = useState(true)
  const [cutaway, setCutaway] = useState(false)
  const [activeId, setActiveId] = useState(() => plan.levels[0].id)
  const [nameDraft, setNameDraft] = useState(plan.levels[0].name)
  const [heightDraft, setHeightDraft] = useState(String(plan.levels[0].floorHeight))
  const [draftLevelId, setDraftLevelId] = useState(plan.levels[0].id)
  const [draftName, setDraftName] = useState(plan.levels[0].name)
  const [draftHeight, setDraftHeight] = useState(plan.levels[0].floorHeight)
  const [underlay, setUnderlay] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const jsonInput = useRef<HTMLInputElement>(null)
  const imgInput = useRef<HTMLInputElement>(null)

  const activeIndex = Math.max(0, plan.levels.findIndex((level) => level.id === activeId))
  const active = plan.levels[activeIndex] ?? plan.levels[0]

  if (!plan.levels.some((level) => level.id === activeId)) setActiveId(plan.levels[0].id)
  if (active.id !== draftLevelId || active.name !== draftName || active.floorHeight !== draftHeight) {
    setDraftLevelId(active.id)
    setDraftName(active.name)
    setDraftHeight(active.floorHeight)
    setNameDraft(active.name)
    setHeightDraft(String(active.floorHeight))
  }

  const onImportJson = async (f?: File) => {
    if (!f) return
    try {
      const next = parseFloorPlan(JSON.parse(await f.text()))
      load(next)
      setActiveId(next.levels[0].id)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that file')
    }
  }
  const onExport = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${plan.name.toLowerCase().replace(/\W+/g, '-') || 'floorplan'}.json`
    a.click()
    URL.revokeObjectURL(url)
  }
  const loadSample = (make: () => ReturnType<(typeof SAMPLES)[string]>) => {
    const next = make()
    load(next)
    setActiveId(next.levels.find((level) => level.spawn)?.id ?? next.levels[0].id)
  }

  const previewCutaway = mode === 'edit' ? true : cutaway
  const stairHelp = activeIndex >= plan.levels.length - 1 ? 'Add a level above this one, then drag a staircase up to it.' : TOOL_HELP.stair

  return (
    <div className="flex h-screen flex-col bg-stone-100 text-stone-900">
      <header className="flex flex-wrap items-center gap-3 border-b bg-white px-4 py-2.5">
        <div className="flex items-center gap-2">
          <PencilRuler className="size-5 text-blue-600" />
          <h1 className="text-base font-semibold tracking-tight">Floorplan 3D</h1>
          <Badge variant="secondary">{plan.name}</Badge>
        </div>
        <Separator orientation="vertical" className="mx-1 h-6" />
        <ToggleGroup type="single" value={mode} onValueChange={(v) => v && setMode(v as Mode)} variant="outline" size="sm" data-testid="mode-toggle">
          <ToggleGroupItem value="edit" aria-label="Edit">
            <Pencil /> Edit
          </ToggleGroupItem>
          <ToggleGroupItem value="orbit" aria-label="Orbit">
            <Orbit /> Orbit
          </ToggleGroupItem>
          <ToggleGroupItem value="walk" aria-label="Walk">
            <Footprints /> Walk
          </ToggleGroupItem>
        </ToggleGroup>
        {mode === 'orbit' && (
          <ToggleGroup type="single" value={cutaway ? 'cut' : 'all'} onValueChange={(v) => v && setCutaway(v === 'cut')} variant="outline" size="sm" data-testid="cutaway-toggle">
            <ToggleGroupItem value="all" title="Show every floor">
              All levels
            </ToggleGroupItem>
            <ToggleGroupItem value="cut" title="Hide floors above the active one">
              Cutaway
            </ToggleGroupItem>
          </ToggleGroup>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="text-xs text-stone-500">Samples</span>
          {Object.entries(SAMPLES).map(([k, make]) => (
            <Button key={k} size="sm" variant="outline" onClick={() => loadSample(make)} className="capitalize" data-testid={`sample-${k}`}>
              {k}
            </Button>
          ))}
          <Separator orientation="vertical" className="mx-1 h-6" />
          <Button size="sm" variant="ghost" onClick={() => jsonInput.current?.click()}>
            <Upload /> Import
          </Button>
          <Button size="sm" variant="ghost" onClick={onExport}>
            <Download /> Export
          </Button>
          <Button size="sm" variant="ghost" onClick={() => (underlay ? setUnderlay(null) : imgInput.current?.click())} title="Show an image under the grid to trace walls by hand">
            <ImagePlus /> {underlay ? 'Clear trace image' : 'Trace image'}
          </Button>
          <input
            ref={jsonInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              onImportJson(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <input
            ref={imgInput}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) setUnderlay(URL.createObjectURL(f))
              e.target.value = ''
            }}
          />
        </div>
      </header>
      <div className="flex flex-wrap items-center gap-2 border-b bg-white px-3 py-2">
        <span className="text-xs font-medium text-stone-500">Level</span>
        {plan.levels.map((level) => (
          <Button key={level.id} size="sm" variant={level.id === active.id ? 'default' : 'outline'} aria-pressed={level.id === active.id} onClick={() => setActiveId(level.id)} data-testid={`level-${level.id}`}>
            {level.name}
          </Button>
        ))}
        <Button
          size="sm"
          variant="outline"
          data-testid="add-level"
          onClick={() => {
            const next = addLevel(plan, active.id)
            commit(next)
          }}
        >
          <Plus /> Add above
        </Button>
        <Separator orientation="vertical" className="mx-1 h-6" />
        <label className="flex items-center gap-1 text-xs text-stone-500">
          Name
          <input
            aria-label="Level name"
            className="h-7 w-28 rounded-md border bg-white px-2 text-sm text-stone-900"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={() => {
              if (nameDraft.trim() && nameDraft.trim() !== active.name) commit(renameLevel(plan, active.id, nameDraft))
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
          />
        </label>
        <label className="flex items-center gap-1 text-xs text-stone-500">
          Floor to floor
          <input
            aria-label="Floor to floor height in metres"
            data-testid="floor-height"
            className="h-7 w-16 rounded-md border bg-white px-2 text-sm text-stone-900"
            type="number"
            min={2.4}
            max={6}
            step={0.05}
            value={heightDraft}
            onChange={(e) => setHeightDraft(e.target.value)}
            onBlur={() => {
              const next = Number(heightDraft)
              if (Number.isFinite(next) && next !== active.floorHeight) commit(setFloorHeight(plan, active.id, next))
            }}
          />
          m
        </label>
        <span className="text-xs text-stone-400">at {levelElevation(plan, activeIndex).toFixed(1)} m</span>
        <Button size="icon-sm" variant="ghost" aria-label="Move level higher" disabled={activeIndex >= plan.levels.length - 1} onClick={() => commit(moveLevel(plan, active.id, 1))}>
          <ChevronUp />
        </Button>
        <Button size="icon-sm" variant="ghost" aria-label="Move level lower" disabled={activeIndex <= 0} onClick={() => commit(moveLevel(plan, active.id, -1))}>
          <ChevronDown />
        </Button>
        <Button size="sm" variant="ghost" disabled={plan.levels.length <= 1} onClick={() => commit(deleteLevel(plan, active.id))}>
          <Trash2 /> Delete
        </Button>
      </div>
      {error && <div className="bg-red-50 px-4 py-1.5 text-sm text-red-700">{error}</div>}
      <main className="flex min-h-0 flex-1">
        {mode === 'edit' && (
          <section className="flex min-w-0 flex-[1.15] flex-col border-r bg-white">
            <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
              <ToggleGroup type="single" value={tool} onValueChange={(v) => v && setTool(v as Tool)} variant="outline" size="sm" data-testid="tool-toggle">
                <ToggleGroupItem value="wall">
                  <PencilRuler /> Wall
                </ToggleGroupItem>
                <ToggleGroupItem value="door">
                  <DoorOpen /> Door
                </ToggleGroupItem>
                <ToggleGroupItem value="window">
                  <AppWindow /> Window
                </ToggleGroupItem>
                <ToggleGroupItem value="room">
                  <RectangleHorizontal /> Room
                </ToggleGroupItem>
                <ToggleGroupItem value="stair">
                  <Layers /> Stair
                </ToggleGroupItem>
                <ToggleGroupItem value="erase">
                  <Eraser /> Erase
                </ToggleGroupItem>
              </ToggleGroup>
              {tool === 'stair' && (
                <ToggleGroup type="single" value={stairDir} onValueChange={(v) => v && setStairDir(v as StairDir)} variant="outline" size="sm" aria-label="Stair direction" data-testid="stair-dir">
                  <ToggleGroupItem value="n">N</ToggleGroupItem>
                  <ToggleGroupItem value="e">E</ToggleGroupItem>
                  <ToggleGroupItem value="s">S</ToggleGroupItem>
                  <ToggleGroupItem value="w">W</ToggleGroupItem>
                </ToggleGroup>
              )}
              <Button size="sm" variant="ghost" disabled={!canUndo} onClick={undo}>
                <Undo2 /> Undo
              </Button>
              <Button size="sm" variant="ghost" onClick={() => commit(clearLevel(plan, active.id))}>
                <RotateCcw /> Clear
              </Button>
              <Button size="sm" variant={showGhost ? 'secondary' : 'ghost'} aria-pressed={showGhost} onClick={() => setShowGhost((value) => !value)}>
                Ghost
              </Button>
              <span className="ml-auto max-w-sm text-xs text-stone-500">{tool === 'stair' ? stairHelp : TOOL_HELP[tool]}</span>
            </div>
            <div className="min-h-0 flex-1">
              <Editor2D plan={plan} activeLevelId={active.id} tool={tool} stairDir={stairDir} showGhost={showGhost} onCommit={commit} underlay={underlay} />
            </div>
          </section>
        )}
        <section className="relative min-w-0 flex-1">
          <Viewport3D plan={plan} mode={mode === 'walk' ? 'walk' : 'orbit'} frameKey={`${loadId}:${previewCutaway}:${active.id}`} walkKey={loadId} activeLevelId={active.id} cutaway={previewCutaway} />
          {mode === 'edit' && (
            <div className="pointer-events-none absolute top-3 left-3 rounded-md bg-white/80 px-2 py-1 text-xs text-stone-600 shadow">
              Live 3D · {active.name} · drag to orbit
            </div>
          )}
          {mode === 'orbit' && (
            <div className="pointer-events-none absolute top-3 left-3 rounded-md bg-white/80 px-2 py-1 text-xs text-stone-600 shadow">
              {cutaway ? `Cut away above ${active.name}` : 'All levels'} · drag to orbit
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
