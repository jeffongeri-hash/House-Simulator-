import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { START_CASH } from '@/lib/broker'
import { useTrader } from '@/lib/useTrader'
import type { Action } from '@/lib/types'

const usd = (n: number, d = 2) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: d, minimumFractionDigits: d })
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${usd(Math.abs(n))}`
const time = (t: number) => new Date(t).toLocaleTimeString('en-US', { hour12: false })
const tone = (n: number) => (n > 0 ? 'text-emerald-400' : n < 0 ? 'text-rose-400' : 'text-muted-foreground')

const actionClass: Record<Action, string> = {
  buy: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  sell: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
  hold: 'bg-zinc-500/15 text-zinc-300 border-zinc-500/40',
}
const ActionBadge = ({ a }: { a: Action }) => (
  <Badge variant="outline" className={cn('font-mono uppercase', actionClass[a])}>{a}</Badge>
)

const chartConfig = { pnl: { label: 'P&L', color: 'var(--chart-2)' } } satisfies ChartConfig

export default function App() {
  const params = new URLSearchParams(location.search)
  const intervalMs = Math.max(1, Number(params.get('interval') ?? 4)) * 1000
  const t = useTrader(intervalMs)
  const pnl = t.equity - START_CASH
  const isJev = t.config?.provider === 'jev'

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4 md:p-6">
      {/* The always-visible safety banner */}
      <div className="flex flex-col items-center justify-between gap-3 rounded-xl border-2 border-amber-400 bg-amber-400/10 px-5 py-4 md:flex-row">
        <div className="flex items-center gap-4">
          <span className="rounded-md bg-amber-400 px-4 py-2 text-xl font-black tracking-wider text-black md:text-3xl" data-testid="paper-badge">
            PAPER TRADING – simulated
          </span>
          <p className="max-w-md text-sm text-amber-100/80">No real money, no exchange keys, no real orders. Prices are real (Coinbase public data); every fill is simulated.</p>
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          <Badge className={cn('px-3 py-1 text-sm', isJev ? 'bg-emerald-500 text-black' : 'bg-sky-500 text-black')} data-testid="provider-badge">
            {t.config ? t.config.label : '…'}
          </Badge>
          <span className="font-mono text-xs text-muted-foreground">model: {t.config?.model ?? '…'} · {t.status} · cycle {t.cycles}</span>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {t.symbols.map((s) => {
          const d = t.latest[s]
          const pos = t.portfolio.positions[s]
          const px = t.prices[s]
          return (
            <Card key={s}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <span>{s.replace('-USD', '')}</span>
                  <span className="font-mono text-2xl">{px ? usd(px, px < 10 ? 3 : 2) : '—'}</span>
                </CardTitle>
                <CardDescription>
                  {pos && px ? `Long ${pos.qty.toPrecision(4)} @ ${usd(pos.avgCost)} · ${signed((px - pos.avgCost) * pos.qty)}` : 'Flat'}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-3">
                {d ? (
                  <>
                    <div className="flex items-center gap-3">
                      <ActionBadge a={d.action} />
                      <span className="font-mono text-sm text-muted-foreground">conf {(d.confidence * 100).toFixed(0)}%</span>
                    </div>
                    <span className="font-mono text-sm" data-testid={`latency-${s}`}>
                      <span className="text-2xl font-semibold">{d.latencyMs}</span> ms
                    </span>
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">waiting for first decision…</span>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Paper portfolio</CardTitle>
            <CardDescription>Starts at {usd(START_CASH, 0)} · 0.10% fee per fill · long-only</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div>
              <div className="text-xs text-muted-foreground">Total equity</div>
              <div className="font-mono text-3xl font-semibold">{usd(t.equity)}</div>
              <div className={cn('font-mono text-lg', tone(pnl))}>{signed(pnl)} ({((pnl / START_CASH) * 100).toFixed(2)}%)</div>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-sm">
              <dt className="text-muted-foreground">Cash</dt><dd className="text-right">{usd(t.portfolio.cash)}</dd>
              <dt className="text-muted-foreground">Realized P&L</dt><dd className={cn('text-right', tone(t.portfolio.realizedPnl))}>{signed(t.portfolio.realizedPnl)}</dd>
              <dt className="text-muted-foreground">Fees paid</dt><dd className="text-right">{usd(t.portfolio.feesPaid)}</dd>
              <dt className="text-muted-foreground">Fills</dt><dd className="text-right">{t.portfolio.fills.length}</dd>
            </dl>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => t.setPaused(!t.paused)}>{t.paused ? 'Resume' : 'Pause'} loop</Button>
              <Button size="sm" variant="outline" onClick={t.reset}>Reset portfolio</Button>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>P&L (simulated)</CardTitle>
            <CardDescription>Total equity minus {usd(START_CASH, 0)}, sampled every {intervalMs / 1000}s</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={chartConfig} className="h-56 w-full">
              <AreaChart data={t.curve} margin={{ left: 8, right: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="t" tickFormatter={time} minTickGap={48} tickLine={false} axisLine={false} />
                <YAxis width={64} tickFormatter={(v: number) => `${v < 0 ? "−" : ""}$${Math.abs(v).toFixed(2)}`} domain={['auto', 'auto']} tickLine={false} axisLine={false} />
                <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeDasharray="4 4" />
                <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, p) => time(p?.[0]?.payload?.t ?? 0)} />} />
                <Area dataKey="pnl" type="monotone" stroke="var(--color-pnl)" fill="var(--color-pnl)" fillOpacity={0.2} isAnimationActive={false} />
              </AreaChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Decision log</CardTitle>
          <CardDescription>
            Newest first. {isJev ? 'Jev returns typed probabilities, not prose — the reason column is composed from them in code.' : 'Demo mode: decisions come from a simple mock heuristic, not Jev. Latency is simulated.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead><TableHead>Asset</TableHead><TableHead>Call</TableHead>
                <TableHead className="text-right">Conf</TableHead><TableHead className="text-right">Latency</TableHead>
                <TableHead className="text-right">Price</TableHead><TableHead>Paper fill</TableHead><TableHead>Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody data-testid="log">
              {t.log.slice(0, 14).map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="font-mono text-xs">{time(e.t)}</TableCell>
                  <TableCell className="font-medium">{e.decision.symbol.replace('-USD', '')}</TableCell>
                  <TableCell><ActionBadge a={e.decision.action} /></TableCell>
                  <TableCell className="text-right font-mono">{(e.decision.confidence * 100).toFixed(0)}%</TableCell>
                  <TableCell className="text-right font-mono">{e.decision.latencyMs} ms</TableCell>
                  <TableCell className="text-right font-mono">{usd(e.price, e.price < 10 ? 3 : 2)}</TableCell>
                  <TableCell className="font-mono text-xs">
                    {e.fill ? `${e.fill.side.toUpperCase()} ${e.fill.qty.toPrecision(4)} (fee ${usd(e.fill.fee)}${e.fill.side === 'sell' ? `, ${signed(e.fill.realizedPnl)}` : ''})` : e.note ? `skipped: ${e.note}` : '—'}
                  </TableCell>
                  <TableCell className="max-w-md truncate text-xs text-muted-foreground" title={e.decision.reason}>{e.decision.reason}</TableCell>
                </TableRow>
              ))}
              {t.log.length === 0 && <TableRow><TableCell colSpan={8} className="text-center text-muted-foreground">No decisions yet…</TableCell></TableRow>}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
