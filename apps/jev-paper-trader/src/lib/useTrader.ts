import { useCallback, useEffect, useRef, useState } from 'react'
import { applyAction, equity, newPortfolio, START_CASH, type Fill, type Portfolio } from './broker'
import { SYMBOLS, type ConfigResponse, type Decision, type MarketResponse, type Symbol } from './types'

export interface LogEntry {
  id: number
  t: number
  decision: Decision
  price: number
  fill: Fill | null
  note: string
}
export interface EquityPoint { t: number; pnl: number }

const KEY = 'jev-paper-trader/v1'
const MAX_LOG = 200

interface Persisted { portfolio: Portfolio; log: LogEntry[]; curve: EquityPoint[]; nextId: number }

function load(): Persisted {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as Persisted
  } catch { /* ignore corrupt state */ }
  return { portfolio: newPortfolio(), log: [], curve: [], nextId: 1 }
}

export function useTrader(intervalMs: number) {
  const [config, setConfig] = useState<ConfigResponse | null>(null)
  const [state, setState] = useState<Persisted>(load)
  const [prices, setPrices] = useState<Partial<Record<Symbol, number>>>({})
  const [latest, setLatest] = useState<Partial<Record<Symbol, Decision>>>({})
  const [status, setStatus] = useState<string>('starting…')
  const [cycles, setCycles] = useState(0)
  const [paused, setPaused] = useState(false)
  const stateRef = useRef(state)
  stateRef.current = state
  const busy = useRef(false)

  useEffect(() => { fetch('/api/config').then((r) => r.json()).then(setConfig).catch(() => setStatus('server unreachable')) }, [])
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(state)) }, [state])

  const cycle = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    try {
      const mres = await fetch('/api/market')
      if (!mres.ok) throw new Error(`market HTTP ${mres.status}`)
      const market = (await mres.json()) as MarketResponse
      const px = Object.fromEntries(market.symbols.map((s) => [s.symbol, s.price])) as Record<Symbol, number>
      setPrices(px)
      const cur = stateRef.current
      const decisions = await Promise.all(
        market.symbols.map(async (m) => {
          const pos = cur.portfolio.positions[m.symbol]
          const res = await fetch('/api/decide', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ symbol: m.symbol, price: m.price, candles: m.candles, position: pos ? { qty: pos.qty, avgCost: pos.avgCost } : null }),
          })
          if (!res.ok) throw new Error(`decide HTTP ${res.status}`)
          return (await res.json()) as Decision
        }),
      )
      const now = Date.now()
      let portfolio = cur.portfolio
      let nextId = cur.nextId
      const entries: LogEntry[] = []
      for (const d of decisions) {
        const r = applyAction(portfolio, d.symbol, d.action, px[d.symbol], px, now)
        portfolio = r.portfolio
        entries.push({ id: nextId++, t: now, decision: d, price: px[d.symbol], fill: r.fill, note: r.note })
      }
      setLatest(Object.fromEntries(decisions.map((d) => [d.symbol, d])))
      setState({
        portfolio,
        nextId,
        log: [...entries.reverse(), ...cur.log].slice(0, MAX_LOG),
        curve: [...cur.curve, { t: now, pnl: equity(portfolio, px) - START_CASH }].slice(-600),
      })
      setCycles((c) => c + 1)
      setStatus('live')
    } catch (e) {
      setStatus(`error: ${(e as Error).message}`)
    } finally {
      busy.current = false
    }
  }, [])

  useEffect(() => {
    if (paused) return
    void cycle()
    const id = setInterval(() => void cycle(), intervalMs)
    return () => clearInterval(id)
  }, [cycle, intervalMs, paused])

  const reset = useCallback(() => {
    setState({ portfolio: newPortfolio(), log: [], curve: [], nextId: 1 })
    setLatest({})
  }, [])

  const eq = equity(state.portfolio, prices)
  return { config, ...state, prices, latest, status, cycles, paused, setPaused, reset, equity: eq, symbols: SYMBOLS }
}
