# tech-demos

Local monorepo of small, single-user tech demos built from X bookmarks.

## Conventions
- One app per demo in `apps/<slug>/`. Each app is standalone: `bun install && bun run dev`.
- Each app has `PLAN.md` (written first), `README.md`, and `media/` (screenshots + short video proof).
- Runtime: Bun. Scaffold from official generators (e.g. `bunx create-vite`).
- Every app has a `bunfig.toml` with `[install] minimumReleaseAge = 259200` created BEFORE the first install.
- UI chrome: shadcn/ui, minimal preset. Keep demos tasteful and simple.
- `tracking/seen-bookmarks.json` lists bookmarks already considered/used, so we don't repeat topics.
- Commit only your own app's files. No remote exists yet; do not create or push one.
