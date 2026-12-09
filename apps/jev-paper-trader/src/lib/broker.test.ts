import { describe, expect, test } from 'bun:test'
import { applyAction, equity, FEE_RATE, newPortfolio, START_CASH } from './broker'

const prices = { 'BTC-USD': 100, 'ETH-USD': 10, 'SOL-USD': 1 }

describe('paper broker', () => {
  test('starts with $10,000 and equity equals cash', () => {
    const p = newPortfolio()
    expect(p.cash).toBe(START_CASH)
    expect(equity(p, prices)).toBe(START_CASH)
  })
  test('buy deploys 20% incl. fee; equity drops by exactly the fee', () => {
    const r = applyAction(newPortfolio(), 'BTC-USD', 'buy', 100, prices, 1)
    expect(r.fill).not.toBeNull()
    expect(r.portfolio.cash).toBeCloseTo(8000, 6)
    expect(equity(r.portfolio, prices)).toBeCloseTo(START_CASH - r.fill!.fee, 6)
  })
  test('round trip at same price loses only fees', () => {
    const b = applyAction(newPortfolio(), 'BTC-USD', 'buy', 100, prices, 1)
    const s = applyAction(b.portfolio, 'BTC-USD', 'sell', 100, prices, 2)
    expect(s.portfolio.positions['BTC-USD']).toBeUndefined()
    expect(s.portfolio.cash).toBeLessThan(START_CASH)
    expect(START_CASH - s.portfolio.cash).toBeCloseTo(s.portfolio.feesPaid, 6)
    expect(s.portfolio.feesPaid).toBeGreaterThan(0)
  })
  test('cannot sell without a position (long-only, no shorting)', () => {
    const r = applyAction(newPortfolio(), 'ETH-USD', 'sell', 10, prices, 1)
    expect(r.fill).toBeNull()
    expect(r.portfolio.cash).toBe(START_CASH)
  })
  test('per-asset cap of 40% of equity stops repeated buys', () => {
    let p = newPortfolio()
    for (let i = 0; i < 10; i++) p = applyAction(p, 'BTC-USD', 'buy', 100, prices, i).portfolio
    const held = (p.positions['BTC-USD']?.qty ?? 0) * 100
    expect(held / equity(p, prices)).toBeLessThanOrEqual(0.4 + FEE_RATE)
  })
  test('profit on a price rise is realized net of fees', () => {
    const b = applyAction(newPortfolio(), 'SOL-USD', 'buy', 1, prices, 1)
    const s = applyAction(b.portfolio, 'SOL-USD', 'sell', 1.1, { ...prices, 'SOL-USD': 1.1 }, 2)
    expect(s.fill!.realizedPnl).toBeGreaterThan(0)
    expect(s.portfolio.realizedPnl).toBeCloseTo(s.portfolio.cash - START_CASH, 6)
  })
})
