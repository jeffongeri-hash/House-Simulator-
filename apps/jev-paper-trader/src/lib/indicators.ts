import type { Candle } from './types'

export const sma = (xs: number[], n: number): number => {
  const s = xs.slice(-n)
  return s.reduce((a, b) => a + b, 0) / Math.max(1, s.length)
}

export const stdev = (xs: number[]): number => {
  if (xs.length < 2) return 0
  const m = xs.reduce((a, b) => a + b, 0) / xs.length
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1))
}

export function rsi(closes: number[], n = 14): number {
  const s = closes.slice(-(n + 1))
  let gain = 0
  let loss = 0
  for (let i = 1; i < s.length; i++) {
    const d = s[i] - s[i - 1]
    if (d >= 0) gain += d
    else loss -= d
  }
  if (gain + loss === 0) return 50
  return 100 - 100 / (1 + gain / (loss || 1e-12))
}

const pct = (a: number, b: number) => (b === 0 ? 0 : ((a - b) / b) * 100)
const r = (x: number, d = 3) => Number(x.toFixed(d))

export interface Features {
  price: number
  ret1m: number
  ret5m: number
  ret15m: number
  rsi14: number
  sma10VsSma30: number
  vol15m: number // stdev of 1m returns (percent)
  range30m: number
  closes: number[]
}

/** Deterministic state snapshot: code computes the numbers, the model only judges them. */
export function features(price: number, candles: Candle[]): Features {
  const closes = [...candles.map((c) => c.c)]
  // treat the live ticker price as the newest observation
  closes.push(price)
  const at = (back: number) => closes[Math.max(0, closes.length - 1 - back)]
  const rets: number[] = []
  for (let i = Math.max(1, closes.length - 15); i < closes.length; i++) rets.push(pct(closes[i], closes[i - 1]))
  const last30 = closes.slice(-30)
  return {
    price,
    ret1m: r(pct(price, at(1))),
    ret5m: r(pct(price, at(5))),
    ret15m: r(pct(price, at(15))),
    rsi14: r(rsi(closes), 1),
    sma10VsSma30: r(pct(sma(closes, 10), sma(closes, 30))),
    vol15m: r(stdev(rets), 4),
    range30m: r(pct(Math.max(...last30), Math.min(...last30))),
    closes: closes.slice(-20),
  }
}
