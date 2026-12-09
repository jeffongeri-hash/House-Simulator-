import { afterAll, beforeAll, expect, test } from 'bun:test'
import { MockProvider } from './providers'
import type { DecideRequest } from '../src/lib/types'

// A fake server that mimics the documented POST /v1/systemone contract
// (https://docs.typesafe.ai/api/system-one). No real key or network involved.
let srv: ReturnType<typeof Bun.serve>
let lastBody: any
let lastAuth: string | null
beforeAll(() => {
  srv = Bun.serve({
    port: 0,
    async fetch(req) {
      lastAuth = req.headers.get('authorization')
      lastBody = await req.json()
      return Response.json({
        model: 'jev-1.14.0',
        answers: {
          action: { type: 'choice', choice: 'buy', confidence: 0.72, probabilities: { buy: 0.8, sell: 0.05, hold: 0.15 } },
          up_5m: { type: 'noul', noul: 0.64 },
          volatile: { type: 'noul', noul: 0.2 },
        },
        usage: { input_tokens: 300, output_tokens: 20 },
      })
    },
  })
  process.env.JEV_BASE_URL = `http://localhost:${srv.port}`
})
afterAll(() => srv.stop(true))

const candles = Array.from({ length: 40 }, (_, i) => ({ t: i * 60, o: 100 + i, h: 101 + i, l: 99 + i, c: 100 + i, v: 1 }))
const req: DecideRequest = { symbol: 'BTC-USD', price: 141, candles, position: null }

test('JevProvider sends Bearer auth + typed questions and maps the answer', async () => {
  // JEV_URL is read at import time, so import a fresh copy after setting the env var
  const { JevProvider: Fresh } = await import('./providers?fake=1' as string)
  const d = await new Fresh('test-key').decide(req)
  expect(lastAuth).toBe('Bearer test-key')
  expect(lastBody.model).toBe('jev-latest')
  expect(lastBody.questions.action.type).toBe('choice')
  expect(Object.keys(lastBody.questions.action.criteria)).toEqual(['buy', 'sell', 'hold'])
  expect(d.action).toBe('buy')
  expect(d.provider).toBe('jev')
  expect(d.model).toBe('jev-1.14.0')
  expect(d.reason).toContain('P(up 5m)=0.64')
  expect(JSON.stringify(d)).not.toContain('test-key')
})

test('MockProvider never reports itself as Jev', async () => {
  const d = await new MockProvider().decide(req)
  expect(d.provider).toBe('mock')
})
