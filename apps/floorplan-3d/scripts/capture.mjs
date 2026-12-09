// Headless proof capture: `node scripts/capture.mjs [url]` (dev server must be running).
// Uses system Chrome via playwright-core (WebGL through SwiftShader). Session 1 takes screenshots,
// session 2 records the short demo video.
import { chromium } from 'playwright-core'
import { mkdirSync, rmSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const URL = process.argv[2] ?? 'http://127.0.0.1:5174/'
const OUT = path.resolve(import.meta.dirname, '../media')
const TMP = path.join(OUT, '.video-tmp')
mkdirSync(OUT, { recursive: true })
rmSync(TMP, { recursive: true, force: true })

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'],
})

async function open(record) {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    ...(record ? { recordVideo: { dir: TMP, size: { width: 1280, height: 720 } } } : {}),
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.log('[pageerror]', e.message))
  const t0 = Date.now()
  await page.goto(URL)
  await page.waitForSelector('canvas')
  await page.waitForTimeout(2500)
  const helpers = {
    at: (x, y) =>
      page.evaluate(([x, y]) => {
        const s = document.querySelector('[data-testid=editor-2d]')
        const p = s.createSVGPoint(); p.x = x; p.y = y
        const r = p.matrixTransform(s.getScreenCTM())
        return [r.x, r.y]
      }, [x, y]),
    tool: (name) => page.locator('[data-testid=tool-toggle]').getByRole('radio', { name: new RegExp(name, 'i') }).click(),
    mode: (name) => page.getByRole('radio', { name }).click(),
  }
  helpers.click = async (x, y, wait = 250) => {
    const [px, py] = await helpers.at(x, y)
    await page.mouse.move(px, py, { steps: 6 })
    await page.mouse.click(px, py)
    await page.waitForTimeout(wait)
  }
  const vp = await page.locator('[data-testid=viewport-3d]').boundingBox()
  return { ctx, page, h: helpers, t0, ready: (Date.now() - t0) / 1000, cx: vp.x + vp.width / 2, cy: vp.y + vp.height / 2 }
}

const sweep = async (page, cx, cy, from, to, n = 30) => {
  for (let i = 0; i <= n; i++) { await page.mouse.move(cx + from + ((to - from) * i) / n, cy); await page.waitForTimeout(35) }
}
const hold = async (page, key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key) }

// ---------- Session 1: screenshots ----------
{
  const { ctx, page, h } = await open(false)
  await h.tool('wall')
  await h.click(24, 0); await h.click(28, 0); await h.click(28, 10); await h.click(24, 10)
  await page.keyboard.press('Escape')
  await h.tool('door')
  await h.click(24, 7.5)
  await h.tool('window')
  await h.click(26, 0)
  await h.tool('room')
  await h.click(24, 0); await h.click(28, 10)
  await h.tool('wall')
  const [px, py] = await h.at(19, 7.5)
  await page.mouse.move(px, py)
  await page.waitForTimeout(1500)
  await page.screenshot({ path: path.join(OUT, '01-editor-2d.png') })
  await ctx.close()
}
{
  const { ctx, page, h, cx, cy } = await open(false)
  await h.mode('Orbit')
  await page.waitForTimeout(1500)
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 160, cy + 20, { steps: 25 }); await page.mouse.up()
  await page.waitForTimeout(1200)
  await page.screenshot({ path: path.join(OUT, '02-orbit-overview.png') })
  await h.mode('Walk')
  await page.waitForTimeout(1500)
  await page.mouse.move(cx, cy); await page.mouse.click(cx, cy)
  await page.waitForTimeout(800)
  await hold(page, 'KeyW', 1600)
  await page.waitForTimeout(400)
  await page.screenshot({ path: path.join(OUT, '03-walk-first-person.png') })
  await hold(page, 'KeyW', 1100)
  await sweep(page, cx, cy, 0, -650, 40)
  await page.waitForTimeout(500)
  await page.screenshot({ path: path.join(OUT, '04-walk-kitchen.png') })
  await ctx.close()
}

// ---------- Session 2: video (target 10-20 s) ----------
let webmTmp, startAt
{
  const { ctx, page, h, cx, cy, ready } = await open(true)
  startAt = Math.max(0, ready - 0.2)
  await h.tool('wall')
  await h.click(24, 0, 150); await h.click(28, 0, 150); await h.click(28, 10, 150); await h.click(24, 10, 150)
  await page.keyboard.press('Escape')
  await h.tool('door'); await h.click(24, 7.5, 150)
  await h.tool('window'); await h.click(26, 0, 150)
  await page.waitForTimeout(400)
  await h.mode('Orbit')
  await page.waitForTimeout(500)
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx - 220, cy + 30, { steps: 40 }); await page.mouse.up()
  await page.waitForTimeout(500)
  await h.mode('Walk')
  await page.waitForTimeout(800)
  await page.mouse.move(cx, cy); await page.mouse.click(cx, cy)
  await hold(page, 'KeyW', 3000)
  await sweep(page, cx, cy, 0, -650, 40)
  await hold(page, 'KeyW', 800)
  await sweep(page, cx, cy, -650, -200, 25)
  await page.waitForTimeout(300)
  const v = page.video()
  await ctx.close()
  webmTmp = await v.path()
}
await browser.close()

const webm = path.join(OUT, 'floorplan-3d-demo.webm')
const mp4 = path.join(OUT, 'floorplan-3d-demo.mp4')
rmSync(webm, { force: true }); rmSync(mp4, { force: true })
const raw = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', webmTmp]).toString())
// software WebGL is slow, so speed the clip up just enough to land under ~19 s
const speed = Math.max(1, (raw - startAt) / 19)
console.log('raw video s:', raw, 'start offset', startAt, 'speed x', speed.toFixed(2))
const common = ['-y', '-loglevel', 'error', '-ss', String(startAt), '-i', webmTmp, '-vf', `setpts=PTS/${speed},fps=30`, '-t', '20']
execFileSync('ffmpeg', [...common, '-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '8', webm])
execFileSync('ffmpeg', [...common, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4])
rmSync(TMP, { recursive: true, force: true })
console.log(readdirSync(OUT), execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp4]).toString().trim() + 's')
