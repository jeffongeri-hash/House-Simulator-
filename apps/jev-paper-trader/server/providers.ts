import { features, type Features } from '../src/lib/indicators'
import type { Action, DecideRequest, Decision, ProviderId } from '../src/lib/types'

export interface DecisionProvider {
  readonly id: ProviderId
  readonly model: string
  readonly label: string
  decide(req: DecideRequest): Promise<Decision>
}

/** Below this Jev confidence the policy layer refuses to act (thresholds live in code, per TypeSafe's guidance). */
export const MIN_CONFIDENCE = 0.4

const fmtPos = (req: DecideRequest) => (req.position ? 'long' : 'flat')

function snapshotForModel(req: DecideRequest, f: Features) {
  const unrealized = req.position
    ? Number((((req.price - req.position.avgCost) / req.position.avgCost) * 100).toFixed(3))
    : 0
  return {
    asset: req.symbol,
    interval: '1m candles',
    price: f.price,
    return_1m_pct: f.ret1m,
    return_5m_pct: f.ret5m,
    return_15m_pct: f.ret15m,
    rsi14: f.rsi14,
    sma10_vs_sma30_pct: f.sma10VsSma30,
    realized_vol_15m_pct: f.vol15m,
    range_30m_pct: f.range30m,
    last_20_closes: f.closes,
    position: fmtPos(req),
    position_unrealized_pct: unrealized,
  }
}

// ---------------------------------------------------------------------------
// Jev (TypeSafe AI) — POST https://api.typesafe.ai/v1/systemone
// Docs: https://docs.typesafe.ai/api/system-one  (Bearer auth, not OpenAI-compatible)
// Jev returns typed answers + probabilities, no prose; the "reason" is composed here.
// ---------------------------------------------------------------------------
const JEV_URL = process.env.JEV_BASE_URL?.replace(/\/$/, '') ?? 'https://api.typesafe.ai'

interface ChoiceAnswer { type: 'choice'; choice: string; confidence: number; probabilities: Record<string, number> }
interface NoulAnswer { type: 'noul'; noul: number }
interface SystemOneResponse {
  model: string
  answers: Record<string, ChoiceAnswer | NoulAnswer>
  usage?: { input_tokens: number; output_tokens: number }
}

export class JevProvider implements DecisionProvider {
  readonly id = 'jev' as const
  readonly model: string
  readonly label = 'JEV LIVE'
  // The key is only ever held in this server-side object.
  readonly #key: string

  constructor(key: string, model = process.env.JEV_MODEL || 'jev-latest') {
    this.#key = key
    this.model = model
  }

  async decide(req: DecideRequest): Promise<Decision> {
    const f = features(req.price, req.candles)
    const body = {
      model: this.model,
      state: snapshotForModel(req, f),
      questions: {
        action: {
          type: 'choice',
          instructions:
            'Paper-trading, long-only. Given this market snapshot, what should the trader do right now? ' +
            'If position is flat, sell is not possible (choose hold instead).',
          criteria: {
            buy: 'Short-term upside is likely; open or add to a long position.',
            sell: 'Downside or exhaustion is likely; close the existing long position.',
            hold: 'No clear edge; do nothing.',
          },
        },
        up_5m: { type: 'noul', instructions: 'The price will be higher 5 minutes from now than the current price.' },
        volatile: { type: 'noul', instructions: 'The market is unusually volatile right now.' },
      },
    }
    const t0 = performance.now()
    let res: Response
    try {
      res = await fetch(`${JEV_URL}/v1/systemone`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.#key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(4000),
      })
    } catch (e) {
      return this.fail(req, performance.now() - t0, `Jev request failed: ${(e as Error).message}`)
    }
    const latencyMs = Math.round(performance.now() - t0)
    if (!res.ok) {
      const txt = (await res.text()).slice(0, 160)
      return this.fail(req, latencyMs, `Jev HTTP ${res.status}: ${txt}`)
    }
    const data = (await res.json()) as SystemOneResponse
    const a = data.answers.action as ChoiceAnswer
    const up = (data.answers.up_5m as NoulAnswer | undefined)?.noul
    const vol = (data.answers.volatile as NoulAnswer | undefined)?.noul
    let action = (['buy', 'sell', 'hold'].includes(a.choice) ? a.choice : 'hold') as Action
    let gate = ''
    if (a.confidence < MIN_CONFIDENCE && action !== 'hold') {
      gate = ` · gated to HOLD (confidence < ${MIN_CONFIDENCE})`
      action = 'hold'
    } else if (action === 'sell' && !req.position) {
      gate = ' · nothing to sell (flat) → HOLD'
      action = 'hold'
    }
    const pTop = Math.round((a.probabilities[a.choice] ?? 0) * 100)
    const reason =
      `Jev ${a.choice} p=${pTop}%` +
      (up !== undefined ? ` · P(up 5m)=${up.toFixed(2)}` : '') +
      (vol !== undefined ? ` · P(volatile)=${vol.toFixed(2)}` : '') +
      ` · RSI ${f.rsi14}${gate}`
    return {
      symbol: req.symbol,
      action,
      confidence: a.confidence,
      reason,
      latencyMs,
      provider: 'jev',
      model: data.model,
    }
  }

  private fail(req: DecideRequest, ms: number, error: string): Decision {
    // Never silently swap in the mock: surface the error and stand down.
    return {
      symbol: req.symbol, action: 'hold', confidence: 0, reason: error, latencyMs: Math.round(ms),
      provider: 'jev', model: this.model, error,
    }
  }
}

// ---------------------------------------------------------------------------
// Mock "demo mode" — NOT Jev. Simple momentum + mean-reversion score with noise,
// so the dashboard is lively without an API key. Latency is simulated (30–90 ms).
// ---------------------------------------------------------------------------
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())

export class MockProvider implements DecisionProvider {
  readonly id = 'mock' as const
  readonly model = 'mock-heuristic-v1'
  readonly label = 'DEMO MODE · mock provider (not Jev)'

  async decide(req: DecideRequest): Promise<Decision> {
    const t0 = performance.now()
    await new Promise((r) => setTimeout(r, 30 + Math.random() * 60))
    const f = features(req.price, req.candles)
    const sigma = Math.max(f.vol15m, 0.005)
    const mom = Math.tanh(f.ret5m / (sigma * Math.sqrt(5)))
    const rev = (50 - f.rsi14) / 50
    const score = mom * 0.5 + rev * 0.4 + gauss() * 0.3
    let action: Action = score > 0.45 ? 'buy' : score < -0.45 ? 'sell' : 'hold'
    let gate = ''
    if (action === 'sell' && !req.position) { action = 'hold'; gate = ' · flat, nothing to sell' }
    const confidence = Math.min(0.95, 0.35 + Math.abs(score) * 0.45)
    return {
      symbol: req.symbol,
      action,
      confidence,
      reason: `mock score ${score.toFixed(2)} (mom ${mom.toFixed(2)}, rsi ${f.rsi14})${gate}`,
      latencyMs: Math.round(performance.now() - t0),
      provider: 'mock',
      model: this.model,
    }
  }
}

export function pickProvider(): DecisionProvider {
  const key = process.env.JEV_API_KEY || process.env.TYPESAFE_API_KEY
  return key ? new JevProvider(key) : new MockProvider()
}
