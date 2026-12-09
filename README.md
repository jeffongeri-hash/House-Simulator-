# tech-demos

Small, single-user tech demos. Each app lives in `apps/<slug>/` and runs on its own with Bun.

## Apps

### floorplan-3d

2D floor-plan editor with a live 3D view, multiple levels and staircases, orbit and first-person walk modes, a minimap, sample plans, JSON import/export, and a trace-over image.

```bash
cd apps/floorplan-3d
bun install
bun run dev
```

Open http://localhost:5173. `bun run build` writes a static site to `dist/`.

### jev-paper-trader

Paper-only crypto trading dashboard (BTC, ETH, SOL) with a Bun server. With no API key it starts in demo mode.

```bash
cd apps/jev-paper-trader
bun install
bun run dev
```

The API listens on port 8787 and the UI on http://localhost:5173. See `apps/jev-paper-trader/README.md` for the optional Jev key.

## Conventions

See `AGENTS.md`. Each app has its own `bunfig.toml` with `[install] minimumReleaseAge = 259200`, created before dependencies are installed.
