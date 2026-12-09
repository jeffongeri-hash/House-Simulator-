export {}
// `bun run dev`: Bun API server (8787) + Vite (5173) together.
const procs = [
  Bun.spawn(['bun', '--watch', 'server/index.ts'], { stdio: ['inherit', 'inherit', 'inherit'] }),
  Bun.spawn(['bun', '--bun', 'vite'], { stdio: ['inherit', 'inherit', 'inherit'] }),
]
const stop = () => procs.forEach((p) => p.kill())
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
await Promise.race(procs.map((p) => p.exited))
stop()
