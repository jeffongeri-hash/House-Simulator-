// Paper broker. Pure functions, no I/O, no network: this module cannot place real orders.
import { SYMBOLS, type Action, type Symbol } from './types'

export const START_CASH = 10_000
export const FEE_RATE = 0.001 // 0.10% per fill
export const BUY_FRACTION = 0.2 // each buy deploys 20% of equity (cash permitting)
export const MAX_POSITION_FRACTION = 0.4 // per-asset cap, 40% of equity
export const MIN_ORDER_USD = 25

export interface Position { qty: number; avgCost: number }
export interface Fill {
  t: number
  symbol: Symbol
  side: 'buy' | 'sell'
  qty: number
  price: number
  fee: number
  realizedPnl: number // net of fees, sells only
}
export interface Portfolio {
  cash: number
  positions: Partial<Record<Symbol, Position>>
  fills: Fill[]
  feesPaid: number
  realizedPnl: number
}

export const newPortfolio = (): Portfolio => ({ cash: START_CASH, positions: {}, fills: [], feesPaid: 0, realizedPnl: 0 })

export type Prices = Record<Symbol, number>

export function equity(p: Portfolio, prices: Partial<Prices>): number {
  let e = p.cash
  for (const s of SYMBOLS) {
    const pos = p.positions[s]
    if (pos) e += pos.qty * (prices[s] ?? pos.avgCost)
  }
  return e
}

export interface ApplyResult { portfolio: Portfolio; fill: Fill | null; note: string }

export function applyAction(p: Portfolio, symbol: Symbol, action: Action, price: number, prices: Partial<Prices>, t: number): ApplyResult {
  if (action === 'hold') return { portfolio: p, fill: null, note: '' }
  const pos = p.positions[symbol]
  if (action === 'sell') {
    if (!pos || pos.qty <= 0) return { portfolio: p, fill: null, note: 'no position' }
    const gross = pos.qty * price
    const fee = gross * FEE_RATE
    const realized = gross - fee - pos.qty * pos.avgCost
    const fill: Fill = { t, symbol, side: 'sell', qty: pos.qty, price, fee, realizedPnl: realized }
    const positions = { ...p.positions }
    delete positions[symbol]
    return {
      portfolio: { cash: p.cash + gross - fee, positions, fills: [...p.fills, fill], feesPaid: p.feesPaid + fee, realizedPnl: p.realizedPnl + realized },
      fill,
      note: '',
    }
  }
  // buy
  const eq = equity(p, { ...prices, [symbol]: price })
  const held = pos ? pos.qty * price : 0
  const room = MAX_POSITION_FRACTION * eq - held
  const spend = Math.min(p.cash, BUY_FRACTION * eq, room)
  if (spend < MIN_ORDER_USD) return { portfolio: p, fill: null, note: room < MIN_ORDER_USD ? 'position cap' : 'low cash' }
  const notional = spend / (1 + FEE_RATE)
  const fee = notional * FEE_RATE
  const qty = notional / price
  const newQty = (pos?.qty ?? 0) + qty
  const avgCost = ((pos?.qty ?? 0) * (pos?.avgCost ?? 0) + notional + fee) / newQty // fees folded into cost basis
  const fill: Fill = { t, symbol, side: 'buy', qty, price, fee, realizedPnl: 0 }
  return {
    portfolio: { cash: p.cash - spend, positions: { ...p.positions, [symbol]: { qty: newQty, avgCost } }, fills: [...p.fills, fill], feesPaid: p.feesPaid + fee, realizedPnl: p.realizedPnl },
    fill,
    note: '',
  }
}
