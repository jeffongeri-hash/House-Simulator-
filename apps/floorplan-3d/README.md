# floorplan-3d

Draw a 2D floor plan on a grid and walk through it in 3D, in the browser. Inspired by https://x.com/i/status/2110036224320884998.

```bash
bun install && bun run dev      # http://localhost:5173
```

- **Edit**: 2D grid editor (wall / door / window / room / stair / erase tools, undo) with a live 3D preview. Add, rename, delete and reorder levels; each level has its own walls, openings, rooms and floor-to-floor height. Other levels show as a faint ghost. Pick a sample (House, Loft, Two-story), import/export the plan as JSON, or load an image to trace over by hand.
- **Stairs**: drag a footprint on a level. It climbs to the level above (step count follows the floor-to-floor height) and cuts an opening in that floor.
- **Orbit**: overhead orbit camera (drag to rotate, scroll to zoom). Show every level, or cut away the floors above the active one.
- **Walk**: first-person. Click the view, then WASD to move, mouse to look, Shift to sprint, Q/E to turn, Esc to release. Walls collide; doors and stairs are walkable, windows are not. Walking onto a stair follows the treads up or down. The minimap shows the level you are on.

Plan format: see `src/lib/floorplan.ts` (`FloorPlan`) and `src/lib/samples.ts`. Coordinates are grid cells (`grid` metres per cell); openings sit at `t` (0..1) along a wall. A file with only `walls` (the old single-level shape) loads as one ground level. Plans autosave to localStorage.

```bash
bun run test        # level, stair and JSON migration checks
bun run build       # static site in dist/ — Vercel root directory: apps/floorplan-3d
```

Stack: Bun, Vite, React + TS, three + react-three-fiber + drei, Tailwind v4, shadcn/ui (radix-nova preset). `bunfig.toml` sets `minimumReleaseAge = 259200` (3 days) for installs.

Proof media: `bun run dev` in one terminal, then `node scripts/capture.mjs http://127.0.0.1:5173/` (headless Chrome via playwright-core, set `CHROME=` to override the browser path). Output goes to `media/`.

Deferred: AI image-to-walls parsing, auto-detected rooms from walls, furniture/textures, glTF export.
