export const SYMBOLS = ['BTC-USD', 'ETH-USD', 'SOL-USD'] as const
export type Symbol = (typeof SYMBOLS)[number]

export type Action = 'buy' | 'sell' | 'hold'

/** One-minute candle, oldest-first arrays everywhere. `t` is unix seconds. */
export interface Candle {
  t: number
  o: number
  h: number
  l: number
  c: number
  v: number
}

export interface MarketSymbol {
  symbol: Symbol
  price: number
  candles: Candle[]
}

export interface MarketResponse {
  ts: number
  symbols: MarketSymbol[]
}

export interface PositionView {
  qty: number
  avgCost: number
}

export interface DecideRequest {
  symbol: Symbol
  price: number
  candles: Candle[]
  position: PositionView | null
}

export type ProviderId = 'jev' | 'mock'

export interface Decision {
  symbol: Symbol
  action: Action
  confidence: number // 0..1
  reason: string // composed in code from provider outputs; Jev itself returns no prose
  latencyMs: number // time spent inside the provider call (server side)
  provider: ProviderId
  model: string
  error?: string
}

export interface ConfigResponse {
  provider: ProviderId
  model: string
  label: string
}
