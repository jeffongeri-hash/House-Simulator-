// Proof capture: headless Chrome via Playwright → screenshots + a 10–20 s video in media/.
// Usage: start `bun run dev` first, then `bun run media`. Env: URL (default http://localhost:5173), CHROME (default /usr/bin/google-chrome).
import { chromium } from 'playwright-core'
import { mkdirSync, readdirSync, renameSync } from 'node:fs'
import { join } from 'node:path'

const URL_ = process.env.URL ?? 'http://localhost:5173'
const out = join(import.meta.dir, '..', 'media')
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] })
const size = { width: 1360, height: 1000 }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// 1) warm up a session so the portfolio has history, take screenshots
const ctx1 = await browser.newContext({ viewport: size })
const p1 = await ctx1.newPage()
await p1.goto(`${URL_}/?interval=2`)
await p1.getByTestId('paper-badge').waitFor()
await sleep(12_000)
await p1.screenshot({ path: join(out, '01-dashboard-early.png'), fullPage: true })
await sleep(28_000)
await p1.screenshot({ path: join(out, '02-dashboard-running.png'), fullPage: true })
const state = await ctx1.storageState()
await ctx1.close()

// 2) record ~16 s of the live app, continuing that session
const ctx2 = await browser.newContext({ viewport: size, storageState: state, recordVideo: { dir: out, size } })
const p2 = await ctx2.newPage()
await p2.goto(`${URL_}/?interval=2`)
await p2.getByTestId('paper-badge').waitFor()
await sleep(8_000)
await p2.mouse.wheel(0, 500)
await sleep(5_000)
await p2.mouse.wheel(0, -500)
await sleep(3_000)
const video = p2.video()!
await ctx2.close()
const src = await video.path()
renameSync(src, join(out, 'demo.webm'))
await browser.close()
console.log(readdirSync(out))
