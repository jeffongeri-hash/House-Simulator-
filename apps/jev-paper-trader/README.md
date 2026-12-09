# Jev Paper Trader

**PAPER TRADING ONLY.** A small single-user dashboard where [Jev](https://docs.typesafe.ai) (TypeSafe AI's "System One" decision model) makes buy / sell / hold calls on live BTC, ETH and SOL prices, against a simulated $10,000 portfolio. No real money, no exchange keys, no order endpoints — the only network calls are public read-only Coinbase price data and the Jev decision call.

## Run
```bash
bun install
bun run dev        # Bun API server :8787 + Vite :5173 → open http://localhost:5173
```
No key? It starts in **DEMO MODE** with a clearly labelled mock provider (not Jev).

To use real Jev: `cp .env.example .env`, set `JEV_API_KEY=...` (create one at https://console.typesafe.ai/keys), restart. `TYPESAFE_API_KEY` (the SDK's name) also works. The key is read server-side only (`server/providers.ts`); it never reaches the browser bundle. `.env` is gitignored. Optional `JEV_MODEL` pins a version (default `jev-latest`).

Tip: `http://localhost:5173/?interval=2` runs the decision loop every 2 s (default 4 s).

## How it works
- `server/market.ts` — Coinbase Exchange public REST (1-minute candles + ticker). Binance is geo-blocked from some regions, so Coinbase is used.
- `server/providers.ts` — `DecisionProvider` interface; `JevProvider` (real) and `MockProvider` (demo). Jev is **not** an LLM and **not** OpenAI-compatible: `POST https://api.typesafe.ai/v1/systemone` with `Authorization: Bearer <key>` and `{model, state, questions}`; it returns typed answers with probabilities and confidence, no prose. We send a compact numeric state (returns, RSI, SMA ratio, vol, last 20 closes, position) and three questions in one call: `action` (choice buy/sell/hold), `up_5m` (noul), `volatile` (noul). The "reason" column is composed in code from those probabilities. A confidence below 0.4 is gated to HOLD, and Jev errors surface as HOLD with the error (no silent fallback to the mock).
- `src/lib/broker.ts` — pure paper broker: 0.10% fee, long-only, 20% of equity per buy, 40% per-asset cap. Unit-tested.
- UI — Vite + React + shadcn/ui (nova preset) + recharts. Portfolio state lives in `localStorage` (Reset button).

## Tests / proof
```bash
bun test          # broker + provider contract (fake Jev server)
bun run dev &     # then:
bun run media     # Playwright (system Chrome, headless) → media/*.png + media/demo.webm
```
`media/` holds the screenshots and 18 s video captured in demo mode.

## Not done (deferred)
Live end-to-end run against real Jev (no key on the box yet), WebSocket feeds, order-book features, confidence calibration plots, backtesting, multiple intervals, deployment.
