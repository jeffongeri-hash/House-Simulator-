// Public, read-only Coinbase Exchange market data. No keys, no trading endpoints.
import { SYMBOLS, type Candle, type MarketResponse, type MarketSymbol, type Symbol } from '../src/lib/types'

const BASE = 'https://api.exchange.coinbase.com'
const HEADERS = { 'User-Agent': 'jev-paper-trader-demo', Accept: 'application/json' }

const candleCache = new Map<Symbol, { at: number; candles: Candle[] }>()

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path, { headers: HEADERS, signal: AbortSignal.timeout(5000) })
  if (!res.ok) throw new Error(`Coinbase ${path} -> HTTP ${res.status}`)
  return (await res.json()) as T
}

async function candles(symbol: Symbol): Promise<Candle[]> {
  const hit = candleCache.get(symbol)
  if (hit && Date.now() - hit.at < 10_000) return hit.candles
  // Coinbase row: [time, low, high, open, close, volume], newest first
  const rows = await getJson<number[][]>(`/products/${symbol}/candles?granularity=60`)
  const out = rows
    .slice(0, 40)
    .reverse()
    .map(([t, l, h, o, c, v]) => ({ t, o, h, l, c, v }))
  candleCache.set(symbol, { at: Date.now(), candles: out })
  return out
}

async function one(symbol: Symbol): Promise<MarketSymbol> {
  const [cs, tick] = await Promise.all([candles(symbol), getJson<{ price: string }>(`/products/${symbol}/ticker`)])
  return { symbol, price: Number(tick.price), candles: cs }
}

export async function getMarket(): Promise<MarketResponse> {
  const symbols = await Promise.all(SYMBOLS.map(one))
  return { ts: Date.now(), symbols }
}
