import { useRef, useState } from 'react'
import { DoorOpen, Download, Eraser, Footprints, ImagePlus, Orbit, PencilRuler, RectangleHorizontal, RotateCcw, Undo2, Upload, AppWindow, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Editor2D, type Tool } from '@/components/Editor2D'
import { Viewport3D } from '@/components/Viewport3D'
import { parseFloorPlan } from '@/lib/floorplan'
import { SAMPLES } from '@/lib/samples'
import { usePlan } from '@/lib/usePlan'

type Mode = 'edit' | 'orbit' | 'walk'

const TOOL_HELP: Record<Tool, string> = {
  wall: 'Click to start a wall, click again to add the next one. Double-click, right-click or Esc to stop.',
  door: 'Hover a wall and click to place a door.',
  window: 'Hover a wall and click to place a window.',
  room: 'Click two opposite corners to add a coloured floor room.',
  erase: 'Click a door/window, wall or room to remove it.',
}

export default function App() {
  const { plan, commit, load, undo, canUndo, loadId } = usePlan()
  const [mode, setMode] = useState<Mode>('edit')
  const [tool, setTool] = useState<Tool>('wall')
  const [underlay, setUnderlay] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const jsonInput = useRef<HTMLInputElement>(null)
  const imgInput = useRef<HTMLInputElement>(null)

  const onImportJson = async (f?: File) => {
    if (!f) return
    try {
      load(parseFloorPlan(JSON.parse(await f.text())))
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
          <ToggleGroupItem value="edit" aria-label="Edit"><Pencil /> Edit</ToggleGroupItem>
          <ToggleGroupItem value="orbit" aria-label="Orbit"><Orbit /> Orbit</ToggleGroupItem>
          <ToggleGroupItem value="walk" aria-label="Walk"><Footprints /> Walk</ToggleGroupItem>
        </ToggleGroup>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="text-xs text-stone-500">Samples</span>
          {Object.entries(SAMPLES).map(([k, make]) => (
            <Button key={k} size="sm" variant="outline" onClick={() => load(make())} className="capitalize" data-testid={`sample-${k}`}>
              {k}
            </Button>
          ))}
          <Separator orientation="vertical" className="mx-1 h-6" />
          <Button size="sm" variant="ghost" onClick={() => jsonInput.current?.click()}><Upload /> Import</Button>
          <Button size="sm" variant="ghost" onClick={onExport}><Download /> Export</Button>
          <Button size="sm" variant="ghost" onClick={() => (underlay ? setUnderlay(null) : imgInput.current?.click())} title="Show an image under the grid to trace walls by hand">
            <ImagePlus /> {underlay ? 'Clear trace image' : 'Trace image'}
          </Button>
          <input ref={jsonInput} type="file" accept="application/json,.json" hidden onChange={(e) => { onImportJson(e.target.files?.[0]); e.target.value = '' }} />
          <input ref={imgInput} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setUnderlay(URL.createObjectURL(f)); e.target.value = '' }} />
        </div>
      </header>
      {error && <div className="bg-red-50 px-4 py-1.5 text-sm text-red-700">{error}</div>}
      <main className="flex min-h-0 flex-1">
        {mode === 'edit' && (
          <section className="flex min-w-0 flex-[1.15] flex-col border-r bg-white">
            <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
              <ToggleGroup type="single" value={tool} onValueChange={(v) => v && setTool(v as Tool)} variant="outline" size="sm" data-testid="tool-toggle">
                <ToggleGroupItem value="wall"><PencilRuler /> Wall</ToggleGroupItem>
                <ToggleGroupItem value="door"><DoorOpen /> Door</ToggleGroupItem>
                <ToggleGroupItem value="window"><AppWindow /> Window</ToggleGroupItem>
                <ToggleGroupItem value="room"><RectangleHorizontal /> Room</ToggleGroupItem>
                <ToggleGroupItem value="erase"><Eraser /> Erase</ToggleGroupItem>
              </ToggleGroup>
              <Button size="sm" variant="ghost" disabled={!canUndo} onClick={undo}><Undo2 /> Undo</Button>
              <Button size="sm" variant="ghost" onClick={() => load({ ...plan, name: 'Blank plan', walls: [], rooms: [], spawn: undefined })}><RotateCcw /> Clear</Button>
              <span className="ml-auto max-w-sm text-xs text-stone-500">{TOOL_HELP[tool]}</span>
            </div>
            <div className="min-h-0 flex-1">
              <Editor2D plan={plan} tool={tool} onCommit={commit} underlay={underlay} />
            </div>
          </section>
        )}
        <section className="relative min-w-0 flex-1">
          <Viewport3D plan={plan} mode={mode === 'walk' ? 'walk' : 'orbit'} fitKey={loadId} />
          {mode === 'edit' && <div className="pointer-events-none absolute top-3 left-3 rounded-md bg-white/80 px-2 py-1 text-xs text-stone-600 shadow">Live 3D preview · drag to orbit</div>}
        </section>
      </main>
    </div>
  )
}
