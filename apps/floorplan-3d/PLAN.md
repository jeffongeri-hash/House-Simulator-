# floorplan-3d — PLAN

Inspired by https://x.com/i/status/2110036224320884998 (2D floor plan → walkable 3D house).

## Goal
Single-user browser MVP: draw/edit a 2D floor plan on a grid, see it extruded into a 3D house, and walk through it first-person (WASD + mouse look) or view it from above in an orbit camera.

## Non-goals (deferred)
- Image → walls AI parsing (upload an image and auto-trace). Stub: image can be loaded as an underlay for tracing by hand only if time allows.
- Multi-floor, furniture, textures, export to glTF, persistence beyond localStorage/JSON file.

## Stack
- Bun + Vite (`bunx create-vite`, React + TS template). `bunfig.toml` with `[install] minimumReleaseAge = 259200` created before any install.
- three, @react-three/fiber, @react-three/drei (OrbitControls, PointerLockControls).
- Tailwind v4 + shadcn/ui (minimal preset: button, toggle-group, separator, tooltip-free) for chrome.

## Data format (`FloorPlan` JSON)
```json
{
  "name": "Sample",
  "grid": 0.5,                      // meters per grid cell
  "wallHeight": 2.6, "wallThickness": 0.15,
  "walls": [{ "id": "w1", "a": [0,0], "b": [10,0], "openings": [
      { "type": "door"|"window", "t": 0.5, "width": 0.9 } ] }],
  "rooms": [{ "name": "Living", "polygon": [[0,0],[6,0],[6,5],[0,5]], "color": "#d9c7a8" }]
}
```
Coordinates are in grid cells (integers); the 3D scene multiplies by `grid`. `t` is the 0..1 position of the opening center along the wall.

## Features
1. **2D editor** (SVG canvas, snap to grid): tools = Select, Draw wall (click-click chains), Door, Window, Erase. Pan/zoom optional. Reset to sample, Import/Export JSON, localStorage autosave.
2. **3D scene**: each wall is extruded as a box split into segments around openings (door: full-height gap with lintel; window: sill + lintel pieces); floor slab from bounding box + per-room colored floor polygons; ambient + hemisphere + directional light with shadows; simple sky color.
3. **Modes**: Edit (2D), Orbit (overview), Walk (pointer lock, WASD, shift sprint, simple wall collision against wall segments w/ radius, eye height 1.65 m).
4. Split view: editor left, 3D right in edit mode; full-screen 3D in Orbit/Walk.

## Structure
- `src/lib/floorplan.ts` types + sample + geometry helpers (wall segments with openings, collision).
- `src/components/Editor2D.tsx`, `Scene3D.tsx`, `Walker.tsx`, `Toolbar.tsx`.
- `src/App.tsx` mode state + layout.

## Verification
- `bun run build` passes (tsc + vite).
- `scripts/capture.mjs` (Playwright, headless Chromium, SwiftShader WebGL): screenshots of 2D editor and 3D walkthrough, plus a 10–20 s video that edits a wall, switches to orbit, then walk mode moving with keys. Media in `media/`.
- Visually inspect screenshots and fix defects.

## Milestones
1. Scaffold + bunfig + install. 2. Data + geometry. 3. 3D scene + modes. 4. Editor. 5. shadcn chrome. 6. Capture + inspect + fix. 7. README + commit.
