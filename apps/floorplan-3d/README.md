# floorplan-3d

Draw a 2D floor plan on a grid and walk through it in 3D, in the browser. Inspired by https://x.com/i/status/2110036224320884998.

```bash
bun install && bun run dev      # http://localhost:5173
```

- **Edit**: 2D grid editor (wall / door / window / room / erase tools, undo) with a live 3D preview. Pick a sample (House, Loft), import/export the plan as JSON, or load an image to trace over by hand.
- **Orbit**: overhead orbit camera (drag to rotate, scroll to zoom).
- **Walk**: first-person. Click the view, then WASD to move, mouse to look, Shift to sprint, Q/E to turn, Esc to release. Walls collide; doors are walkable, windows are not. A minimap shows where you are.

Plan format: see `src/lib/floorplan.ts` (`FloorPlan`) and `src/lib/samples.ts`. Coordinates are grid cells (`grid` metres per cell); openings sit at `t` (0..1) along a wall. Plans autosave to localStorage.

Stack: Bun, Vite, React + TS, three + react-three-fiber + drei, Tailwind v4, shadcn/ui (radix-nova preset). `bunfig.toml` sets `minimumReleaseAge = 259200` (3 days) for installs.

Proof media: `bun run dev` in one terminal, then `node scripts/capture.mjs http://127.0.0.1:5173/` (headless Chrome via playwright-core, set `CHROME=` to override the browser path). Output goes to `media/`.

Deferred: AI image-to-walls parsing, auto-detected rooms from walls, multiple floors, furniture/textures, glTF export.
