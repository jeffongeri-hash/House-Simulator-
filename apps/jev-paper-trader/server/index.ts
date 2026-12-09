// Tiny Bun server: holds the Jev key (server-side only), proxies public price data.
import { getMarket } from './market'
import { pickProvider } from './providers'
import { SYMBOLS, type ConfigResponse, type DecideRequest } from '../src/lib/types'

const provider = pickProvider()
const port = Number(process.env.PORT || 8787)

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

Bun.serve({
  port,
  async fetch(req) {
    const url = new URL(req.url)
    try {
      if (url.pathname === '/api/config') {
        const cfg: ConfigResponse = { provider: provider.id, model: provider.model, label: provider.label }
        return json(cfg)
      }
      if (url.pathname === '/api/market') return json(await getMarket())
      if (url.pathname === '/api/decide' && req.method === 'POST') {
        const body = (await req.json()) as DecideRequest
        if (!SYMBOLS.includes(body.symbol) || !Array.isArray(body.candles) || !(body.price > 0)) {
          return json({ error: 'bad request' }, 400)
        }
        return json(await provider.decide(body))
      }
      return json({ error: 'not found' }, 404)
    } catch (e) {
      return json({ error: (e as Error).message }, 502)
    }
  },
})

console.log(`[server] http://localhost:${port}  provider=${provider.id} model=${provider.model}`)
console.log('[server] PAPER TRADING ONLY — no exchange keys, no order endpoints.')
