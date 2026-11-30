import { useEffect, useMemo, useState } from "react";
import { getDataset, barsPerYear } from "../lib/data/registry";
import { runFull } from "../lib/validation";
import { diagnose, drawdownSeries, periodReturns, rollingSharpe, rollingVol, type Metrics } from "../lib/backtest/metrics";
import type { BacktestResult, Trade } from "../lib/backtest/engine";
import { getStrategy, defaultParams } from "../lib/strategies/library";
import { histogram } from "../lib/stats";
import { pct, spct, num, money, date, price, tone } from "../lib/format";
import { CandleChart, LineChart, BarChart, Histogram, ChartCard, type Marker } from "../components/charts";
import { PageHead, Tabs, Metric, Callout, navigate, toast, Field } from "../components/ui";
import { DataPicker, ExecutionConfig, StrategyPicker, useLabSetup, rangeIdx, strategyLabel, type LabSetup } from "../components/StrategyConfig";
import { useApp, setState, uid, type SavedBacktest } from "../store/store";

type Tab = "overview" | "trades" | "returns" | "rolling" | "assumptions";

export default function BacktestLab() {
  const [setup, setSetup] = useLabSetup();
  const [tab, setTab] = useState<Tab>("overview");
  const presets = useApp((s) => s.presets);
  const rules = useApp((s) => s.ruleStrategies);

  // Deep links: #/backtest?strategy=id&dataset=id | ?rules=id | ?preset=id
  useEffect(() => {
    const q = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
    const sid = q.get("strategy");
    const did = q.get("dataset");
    const rid = q.get("rules");
    const pid = q.get("preset");
    let next: LabSetup | null = null;
    if (sid && getStrategy(sid)) {
      const d = getStrategy(sid)!;
      next = { ...setup, ref: { kind: "library", id: sid, params: defaultParams(d) }, config: { ...setup.config, ...(d.suggestedConfig ?? {}) } };
    }
    if (rid) {
      const r = rules.find((x) => x.id === rid);
      if (r) next = { ...(next ?? setup), ref: { kind: "rules", rules: r } };
    }
    if (pid) {
      const p = presets.find((x) => x.id === pid);
      if (p) next = { datasetId: p.datasetId, ref: p.ref, config: p.config, range: p.range };
    }
    if (did && getDataset(did)) next = { ...(next ?? setup), datasetId: did, range: { startPct: 0, endPct: 100 } };
    if (next) {
      setSetup(next);
      history.replaceState(null, "", "#/backtest");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // keep a rule strategy reference in sync with edits made in the builder
  const ref = setup.ref.kind === "rules" ? { kind: "rules" as const, rules: rules.find((r) => r.id === (setup.ref as any).rules.id) ?? setup.ref.rules } : setup.ref;
  const ds = getDataset(setup.datasetId)!;
  const bpy = barsPerYear(ds);
  const range = rangeIdx(ds.bars.length, setup.range);

  const out = useMemo(() => {
    try {
      const t0 = performance.now();
      const r = runFull(ref, ds.bars, setup.config, bpy, range);
      return { ...r, ms: performance.now() - t0, error: null as string | null };
    } catch (e) {
      return { error: (e as Error).message } as any;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(ref), setup.datasetId, JSON.stringify(setup.config), range.start, range.end]);

  useEffect(() => {
    if (!out.error) {
      const m: Metrics = out.metrics;
      const summary = `Backtest: ${strategyLabel(ref)} on ${ds.symbol} (${ds.provenance.kind} data), ${date(ds.bars[range.start].t)}→${date(ds.bars[range.end].t)}. Fees ${setup.config.feeBps}bps, slippage ${setup.config.slippageBps}bps, sizing ${setup.config.sizing}, stop ${setup.config.stopType}. Results: total ${pct(m.totalReturn)}, CAGR ${pct(m.cagr)}, Sharpe ${num(m.sharpe)} (SE ${num(m.sharpeSE)}), maxDD ${pct(m.maxDrawdown)}, trades ${m.trades}, win rate ${pct(m.winRate)}, profit factor ${num(m.profitFactor)}, exposure ${pct(m.exposure)}. Buy&hold: total ${pct(m.bench.totalReturn)}, Sharpe ${num(m.bench.sharpe)}, maxDD ${pct(m.bench.maxDrawdown)}.`;
      setState((s) => (s.context.lastBacktest === summary ? s : { ...s, context: { ...s.context, lastBacktest: summary } }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [out]);

  const save = () => {
    if (out.error) return;
    const res: BacktestResult = out.res;
    const m: Metrics = out.metrics;
    const sample = (x: number[]) => x.filter((_, i) => i % Math.max(1, Math.floor(x.length / 200)) === 0);
    const entry: SavedBacktest = {
      id: uid("bt"), name: strategyLabel(ref), at: new Date().toISOString(), datasetId: ds.id, datasetLabel: ds.symbol, datasetKind: ds.provenance.kind,
      strategyLabel: strategyLabel(ref), ref, config: setup.config, period: `${date(res.times[0])} → ${date(res.times[res.times.length - 1])}`,
      metrics: { totalReturn: m.totalReturn, cagr: m.cagr, sharpe: m.sharpe, sortino: m.sortino, maxDrawdown: m.maxDrawdown, trades: m.trades, winRate: m.winRate, profitFactor: m.profitFactor, exposure: m.exposure, benchReturn: m.bench.totalReturn, benchSharpe: m.bench.sharpe },
      equitySample: sample(res.equity), benchSample: sample(res.benchmark),
    };
    setState((s) => ({ ...s, backtests: [entry, ...s.backtests].slice(0, 100) }));
    toast("Backtest saved — find it in the Research Notebook and Dashboard.");
  };
  const savePreset = () => {
    const name = prompt("Preset name", strategyLabel(ref).slice(0, 50));
    if (!name) return;
    setState((s) => ({ ...s, presets: [...s.presets, { id: uid("p"), name, datasetId: setup.datasetId, ref, config: setup.config, range: setup.range }] }));
    toast("Preset saved.");
  };

  return (
    <div className="page">
      <PageHead
        eyebrow="Research"
        title="Backtesting Lab"
        desc="Choose a strategy and dataset, set realistic costs and sizing, and simulate. Signals use only data available at each bar's close and are filled on the next bar."
        right={
          <>
            {presets.length > 0 && (
              <select className="select" style={{ width: 200 }} value="" onChange={(e) => { const p = presets.find((x) => x.id === e.target.value); if (p) setSetup({ datasetId: p.datasetId, ref: p.ref, config: p.config, range: p.range }); }}>
                <option value="">Load preset…</option>
                {presets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
            <button className="btn" onClick={savePreset}>Save preset</button>
            <button className="btn primary" onClick={save} disabled={!!out.error}>Save result</button>
          </>
        }
      />
      <div className="side-layout">
        <div className="card sticky" style={{ maxHeight: "calc(100vh - 32px)", overflowY: "auto" }}>
          <div className="section-label" style={{ marginTop: 0 }}>Data</div>
          <DataPicker setup={setup} onChange={setSetup} />
          <div className="section-label">Strategy</div>
          <StrategyPicker setup={setup} onChange={setSetup} />
          <ExecutionConfig cfg={setup.config} onChange={(c) => setSetup({ ...setup, config: c })} />
          <div className="tiny muted mt">Results recompute automatically. {out.ms !== undefined && `Last run: ${out.ms.toFixed(0)} ms.`}</div>
        </div>
        <div>
          {out.error ? (
            <Callout kind="bad" title="Backtest failed:">{out.error}</Callout>
          ) : (
            <Results res={out.res} metrics={out.metrics} sig={out.sig} bars={ds.bars} tab={tab} setTab={setTab} setup={setup} isSynthetic={ds.provenance.kind === "synthetic"} />
          )}
        </div>
      </div>
    </div>
  );
}

function Results({ res, metrics: m, sig, bars, tab, setTab, setup, isSynthetic }: { res: BacktestResult; metrics: Metrics; sig: any; bars: any[]; tab: Tab; setTab: (t: Tab) => void; setup: LabSetup; isSynthetic: boolean }) {
  const [logScale, setLogScale] = useState(false);
  const dd = useMemo(() => drawdownSeries(res.equity), [res]);
  const bdd = useMemo(() => drawdownSeries(res.benchmark), [res]);
  const diag = useMemo(() => diagnose(m, res), [m, res]);
  return (
    <div className="fade-in">
      {isSynthetic && <Callout kind="warn" title="Synthetic data.">These results come from generated prices. They demonstrate mechanics; they say nothing about real markets.</Callout>}
      {res.warnings.map((w) => <Callout key={w} kind="warn">{w}</Callout>)}
      <div className="grid g6 mt">
        <Metric label="Total return" value={spct(m.totalReturn)} tone={tone(m.totalReturn)} sub={`B&H ${spct(m.bench.totalReturn)}`} help="End equity / start equity − 1, after all costs." />
        <Metric label="CAGR" value={pct(m.cagr)} tone={tone(m.cagr)} sub={`${m.years.toFixed(1)} years`} help="Compound annual growth rate over calendar time." />
        <Metric label="Sharpe" value={num(m.sharpe)} sub={`± ${num(m.sharpeSE)} SE · B&H ${num(m.bench.sharpe)}`} help="Annualized mean excess return / volatility of per-bar returns. SE from Lo (2002) iid approximation." />
        <Metric label="Max drawdown" value={pct(m.maxDrawdown)} tone="neg" sub={`B&H ${pct(m.bench.maxDrawdown)}`} help="Largest peak-to-trough decline of the equity curve." />
        <Metric label="Trades" value={m.trades} sub={`Win ${pct(m.winRate, 0)} · PF ${num(m.profitFactor)}`} help="Closed round-trip trades." />
        <Metric label="Exposure" value={pct(m.exposure, 0)} sub={`Turnover ${num(m.turnover, 1)}×/yr`} help="Share of bars holding a position." />
      </div>
      <div className="mt">
        <Tabs<Tab> value={tab} onChange={setTab} tabs={[{ id: "overview", label: "Overview" }, { id: "trades", label: `Chart & trades (${m.trades})` }, { id: "returns", label: "Return analysis" }, { id: "rolling", label: "Rolling metrics" }, { id: "assumptions", label: "Assumptions & definitions" }]} />
      </div>
      {tab === "overview" && (
        <div className="stack">
          <ChartCard title="Equity curve vs buy & hold" sub="Same capital, same fee & slippage assumptions" right={<label className="check small"><input type="checkbox" checked={logScale} onChange={(e) => setLogScale(e.target.checked)} /> Log scale</label>}>
            <LineChart times={res.times} log={logScale} height={300} yFormat={(v) => money(v)} series={[{ name: "Strategy", values: res.equity, color: "var(--c1)", width: 1.8 }, { name: "Buy & hold", values: res.benchmark, color: "var(--muted)" }]} />
          </ChartCard>
          <ChartCard title="Drawdown" sub="Percent below the running equity peak">
            <LineChart times={res.times} height={160} yFormat={(v) => pct(v, 0)} series={[{ name: "Strategy", values: dd, color: "var(--neg)", area: true }, { name: "Buy & hold", values: bdd, color: "var(--muted)", dashed: true }]} />
          </ChartCard>
          <div className="grid g2">
            <div className="card">
              <div className="card-head"><h3>Is this result credible?</h3><button className="btn sm" onClick={() => navigate("mentor", { ask: "backtest" })}>Ask the mentor</button></div>
              {diag.map((d, i) => <Callout key={i} kind={d.level === "ok" ? "ok" : d.level === "bad" ? "bad" : "warn"}>{d.text}</Callout>)}
              <div className="row mt"><button className="btn" onClick={() => navigate("validation")}>Open Validation Lab →</button></div>
            </div>
            <div className="card">
              <h3>All metrics</h3>
              <div className="metrics-table mt">
                {[
                  ["Annualized return (arith.)", pct(m.annReturn), "mean bar return × bars/yr"],
                  ["Annualized volatility", pct(m.annVol), "std of bar returns × √(bars/yr)"],
                  ["Sortino", num(m.sortino), "excess return / downside dev."],
                  ["Calmar", num(m.calmar), "CAGR / |max DD|"],
                  ["Sharpe p-value (H0: ≤0)", num(m.sharpePValue, 3), "single-test, iid approx."],
                  ["Max DD duration", `${m.maxDDDurationBars} bars`, "longest time under water"],
                  ["Win rate / loss rate", `${pct(m.winRate, 0)} / ${pct(m.lossRate, 0)}`, "net of costs"],
                  ["Profit factor", num(m.profitFactor), "gross wins / gross losses"],
                  ["Avg win / avg loss", `${spct(m.avgWin)} / ${spct(m.avgLoss)}`, "per-trade return"],
                  ["Avg trade return", spct(m.avgTradeReturn, 2), "mean of trade returns"],
                  ["Expectancy", money(m.expectancy, 2), "mean P&L per trade"],
                  ["Avg holding period", `${num(m.avgHoldingBars, 1)} bars`, "entry to exit"],
                  ["Longest losing streak", `${m.longestLosingStreak} trades`, "consecutive losers"],
                  ["Fees paid", money(m.fees), "commission estimate"],
                  ["Slippage cost", money(m.slippage), "vs reference price"],
                  ["Borrow / financing", money(m.borrow), "shorts & leverage"],
                  ["Total cost drag", pct(m.costDrag), "costs / initial capital"],
                  ["Final equity", money(m.endEquity), `from ${money(m.startEquity)}`],
                ].map(([k, v, d]) => (
                  <div key={k}><div className="k">{k}</div><div className="v">{v}</div><div className="d">{d}</div></div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {tab === "trades" && <TradesView res={res} sig={sig} bars={bars} />}
      {tab === "returns" && <ReturnsView res={res} />}
      {tab === "rolling" && <RollingView res={res} />}
      {tab === "assumptions" && <Assumptions setup={setup} />}
    </div>
  );
}

function TradesView({ res, sig, bars }: { res: BacktestResult; sig: any; bars: any[] }) {
  const [sort, setSort] = useState<{ k: keyof Trade; dir: 1 | -1 }>({ k: "entryTime", dir: 1 });
  const [filter, setFilter] = useState<"all" | "win" | "loss" | "long" | "short" | "stop_loss" | "take_profit">("all");
  const [sel, setSel] = useState<Trade | null>(null);
  const markers: Marker[] = res.trades.flatMap((t) => [
    { idx: t.entryIdx, y: t.dir === 1 ? bars[t.entryIdx].l : bars[t.entryIdx].h, kind: t.dir === 1 ? "buy" : "sell" },
    { idx: t.exitIdx, y: t.dir === 1 ? bars[t.exitIdx].h : bars[t.exitIdx].l, kind: "exit" },
  ] as Marker[]);
  const priceOverlays = (sig.overlays ?? []).filter((o: any) => o.pane !== "lower");
  const lower = (sig.overlays ?? []).filter((o: any) => o.pane === "lower");
  const rows = res.trades
    .filter((t) => filter === "all" || (filter === "win" ? t.pnl > 0 : filter === "loss" ? t.pnl <= 0 : filter === "long" ? t.dir === 1 : filter === "short" ? t.dir === -1 : t.exitReason === filter))
    .sort((a, b) => ((a[sort.k] as number) > (b[sort.k] as number) ? 1 : -1) * sort.dir);
  const th = (k: keyof Trade, label: string) => (
    <th className="sortable" onClick={() => setSort({ k, dir: sort.k === k ? (-sort.dir as 1 | -1) : -1 })}>{label}{sort.k === k ? (sort.dir === 1 ? " ▲" : " ▼") : ""}</th>
  );
  return (
    <div className="stack">
      <ChartCard title="Price, indicators and trades" sub="▲ long entry · ▼ short entry · ○ exit">
        <CandleChart bars={bars} overlays={priceOverlays} lower={lower} markers={markers} height={lower.length ? 440 : 380} />
      </ChartCard>
      {sel && <TradeInspector trade={sel} bars={bars} overlays={priceOverlays} onClose={() => setSel(null)} />}
      <div className="card">
        <div className="card-head">
          <h3>Trade history</h3>
          <select className="select" style={{ width: 180 }} value={filter} onChange={(e) => setFilter(e.target.value as any)}>
            <option value="all">All trades</option><option value="win">Winners</option><option value="loss">Losers</option>
            <option value="long">Long</option><option value="short">Short</option><option value="stop_loss">Stopped out</option><option value="take_profit">Take-profit</option>
          </select>
        </div>
        {rows.length === 0 ? <div className="empty">No trades match.</div> : (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr>{th("id", "#")}{th("entryTime", "Entry")}{th("exitTime", "Exit")}{th("dir", "Dir")}{th("entryPrice", "Entry px")}{th("exitPrice", "Exit px")}{th("qty", "Size")}{th("pnl", "P&L")}{th("ret", "Return")}{th("bars", "Bars")}{th("fees", "Fees")}{th("mae", "MAE")}<th>Exit reason</th></tr></thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id} onClick={() => setSel(t)} className={sel?.id === t.id ? "sel" : ""}>
                    <td>{t.id}</td><td>{date(t.entryTime)}</td><td>{date(t.exitTime)}</td>
                    <td><span className={`badge ${t.dir === 1 ? "pos" : "neg"}`}>{t.dir === 1 ? "LONG" : "SHORT"}</span></td>
                    <td>{price(t.entryPrice)}</td><td>{price(t.exitPrice)}</td><td>{num(t.qty, 4)}</td>
                    <td className={tone(t.pnl)}>{money(t.pnl, 2)}</td><td className={tone(t.ret)}>{spct(t.ret, 2)}</td>
                    <td>{t.bars}</td><td>{money(t.fees, 2)}</td><td className="neg">{pct(t.mae, 1)}</td><td>{t.exitReason.replace("_", " ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="tiny muted mt-s">Click a row to inspect the trade. MAE = maximum adverse excursion (worst unrealized move against the position).</div>
      </div>
    </div>
  );
}

function TradeInspector({ trade: t, bars, overlays, onClose }: { trade: Trade; bars: any[]; overlays: any[]; onClose: () => void }) {
  const a = Math.max(0, t.entryIdx - 40);
  const b = Math.min(bars.length - 1, t.exitIdx + 20);
  const slice = bars.slice(a, b + 1);
  const ov = overlays.map((o: any) => ({ ...o, values: o.values.slice(a, b + 1) }));
  const levels = [
    { y: t.entryPrice, label: `entry ${price(t.entryPrice)}`, color: "var(--accent)" },
    ...(t.stop ? [{ y: t.stop, label: `stop ${price(t.stop)}`, color: "var(--neg)" }] : []),
    ...(t.target ? [{ y: t.target, label: `target ${price(t.target)}`, color: "var(--pos)" }] : []),
  ];
  return (
    <div className="card fade-in">
      <div className="card-head">
        <h3>Trade #{t.id} — {t.dir === 1 ? "long" : "short"} {date(t.entryTime)} → {date(t.exitTime)}</h3>
        <button className="btn sm ghost" onClick={onClose}>Close</button>
      </div>
      <div className="grid g4" style={{ marginBottom: 10 }}>
        <Metric sm label="Net P&L" value={money(t.pnl, 2)} tone={tone(t.pnl)} sub={spct(t.ret, 2)} />
        <Metric sm label="Best / worst unrealized" value={`${spct(t.mfe)} / ${spct(t.mae)}`} />
        <Metric sm label="Costs" value={money(t.fees + t.slippage + t.borrow, 2)} sub={`fees ${money(t.fees, 2)} · slip ${money(t.slippage, 2)}`} />
        <Metric sm label="Exit" value={t.exitReason.replace("_", " ")} sub={`${t.bars} bars held`} />
      </div>
      <CandleChart bars={slice} overlays={ov} levels={levels} initialWindow={slice.length}
        markers={[{ idx: t.entryIdx - a, y: t.dir === 1 ? slice[t.entryIdx - a].l : slice[t.entryIdx - a].h, kind: t.dir === 1 ? "buy" : "sell" }, { idx: t.exitIdx - a, y: t.exitPrice, kind: "exit" }]} height={300} />
      {t.mfe > 0.05 && t.ret < 0 && <Callout kind="warn">This trade was up {pct(t.mfe)} at its best but closed at a loss. Exit rules that give back large open profits are a common weakness of slow trend systems.</Callout>}
    </div>
  );
}

function ReturnsView({ res }: { res: BacktestResult }) {
  const months = periodReturns(res.times, res.equity, res.config.initialCapital, "month");
  const years = periodReturns(res.times, res.equity, res.config.initialCapital, "year");
  const byear = periodReturns(res.times, res.benchmark, res.config.initialCapital, "year");
  const yrs = [...new Set(months.map((m) => m.year))];
  const tr = res.trades.map((t) => t.ret * 100);
  const daily = res.returns.map((r) => r * 100);
  const cell = (v?: number) => {
    if (v === undefined) return { background: "transparent" };
    const a = Math.min(1, Math.abs(v) / 0.15);
    return { background: v >= 0 ? `rgba(60,207,145,${0.12 + a * 0.6})` : `rgba(240,97,109,${0.12 + a * 0.6})` };
  };
  return (
    <div className="stack">
      <div className="card">
        <h3>Monthly returns</h3>
        <div style={{ overflowX: "auto" }} className="mt">
          <table className="tbl static heat" style={{ width: "auto" }}>
            <thead><tr><th>Year</th>{["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((x) => <th key={x}>{x}</th>)}<th>Year</th></tr></thead>
            <tbody>
              {yrs.map((y) => (
                <tr key={y}>
                  <th>{y}</th>
                  {Array.from({ length: 12 }, (_, mo) => {
                    const v = months.find((x) => x.year === y && x.month === mo)?.ret;
                    return <td key={mo} style={cell(v)}>{v === undefined ? "" : (v * 100).toFixed(1)}</td>;
                  })}
                  <td style={cell(years.find((x) => x.year === y)?.ret)}><b>{((years.find((x) => x.year === y)?.ret ?? 0) * 100).toFixed(1)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="tiny muted mt-s">Partial first/last months and years are measured from the start / to the end of the test.</div>
      </div>
      <div className="grid g2">
        <ChartCard title="Annual returns: strategy vs buy & hold">
          <BarChart labels={years.flatMap((y) => [`${y.key} S`, `${y.key} B`])} values={years.flatMap((y, i) => [y.ret, byear[i]?.ret ?? 0])} format={(v) => pct(v, 0)} color={(v, i) => (i % 2 ? "var(--muted)" : v >= 0 ? "var(--pos)" : "var(--neg)")} />
        </ChartCard>
        <ChartCard title="Distribution of trade returns" sub={`${tr.length} trades`}>
          <Histogram bins={histogram(tr, Math.min(40, Math.max(8, Math.round(Math.sqrt(tr.length) * 2))))} format={(v) => `${v.toFixed(1)}%`} markers={[{ x: 0, label: "0" }]} />
        </ChartCard>
      </div>
      <ChartCard title="Distribution of per-bar strategy returns" sub="Fat tails and skew are normal in markets — compare the extremes with a normal distribution">
        <Histogram bins={histogram(daily.filter((x) => x !== 0), 60)} format={(v) => `${v.toFixed(1)}%`} />
      </ChartCard>
    </div>
  );
}

function RollingView({ res }: { res: BacktestResult }) {
  const [w, setW] = useState(Math.round(res.barsPerYear / 2));
  const rs = rollingSharpe(res.returns, w, res.barsPerYear);
  const bret = res.benchmark.map((e, i) => (i === 0 ? e / res.config.initialCapital - 1 : e / res.benchmark[i - 1] - 1));
  const rbs = rollingSharpe(bret, w, res.barsPerYear);
  const rv = rollingVol(res.returns, w, res.barsPerYear);
  const rbv = rollingVol(bret, w, res.barsPerYear);
  return (
    <div className="stack">
      <div className="card row">
        <Field label={`Rolling window: ${w} bars (~${(w / res.barsPerYear * 12).toFixed(0)} months)`}><input type="range" min={20} max={Math.max(40, Math.round(res.barsPerYear * 2))} value={w} onChange={(e) => setW(Number(e.target.value))} style={{ width: 300 }} /></Field>
        <div className="muted small" style={{ maxWidth: 520 }}>A strategy whose rolling Sharpe swings between strongly positive and negative is regime-dependent. Long stretches below zero are what living through the strategy actually feels like.</div>
      </div>
      <ChartCard title="Rolling Sharpe ratio">
        <LineChart times={res.times} zeroLine series={[{ name: "Strategy", values: rs, color: "var(--c1)" }, { name: "Buy & hold", values: rbs, color: "var(--muted)", dashed: true }]} yFormat={(v) => v.toFixed(1)} />
      </ChartCard>
      <ChartCard title="Rolling annualized volatility">
        <LineChart times={res.times} series={[{ name: "Strategy", values: rv, color: "var(--c2)" }, { name: "Buy & hold", values: rbv, color: "var(--muted)", dashed: true }]} yFormat={(v) => pct(v, 0)} />
      </ChartCard>
      <ChartCard title="Exposure over time" sub="Signed position notional ÷ equity (1 = fully invested long)">
        <LineChart times={res.times} zeroLine series={[{ name: "Exposure", values: res.exposure, color: "var(--c3)", area: true }]} yFormat={(v) => v.toFixed(2)} />
      </ChartCard>
    </div>
  );
}

function Assumptions({ setup }: { setup: LabSetup }) {
  const c = setup.config;
  return (
    <div className="grid g2">
      <div className="card lesson-body">
        <h3 style={{ marginTop: 0 }}>Execution model used for this run</h3>
        <ul>
          <li><b>No same-bar fills.</b> Signals are computed from the close of bar <i>t</i> and filled at the {c.exec === "next_open" ? "open" : "close"} of bar <i>t+1</i>. Filling at the signal bar's close would use a price you could not have known in time — a classic look-ahead bias.</li>
          <li><b>Slippage:</b> {c.slippageBps} bps adverse on every market fill (buys fill higher, sells lower).</li>
          <li><b>Fees:</b> {c.feeBps} bps of traded notional per side ({(c.feeBps * 2) / 100}% round trip).</li>
          <li><b>Stop-losses</b> are resting stop orders checked against each bar's low/high. A bar that gaps through the stop fills at its open (worse than the stop). Stop fills pay slippage.</li>
          <li><b>Take-profits</b> are resting limit orders, filled at the limit (no slippage) or at the open if it gaps through favourably.</li>
          <li><b>Ambiguous bars:</b> if a bar touches both stop and target, the stop is assumed to have been hit first (conservative). Intrabar order is unknowable from OHLC data.</li>
          <li><b>After a stop or target exit</b> the strategy waits for its signal to change before re-entering in the same direction.</li>
          <li><b>Shorts</b> pay {c.borrowRateAnnualPct}% p.a. borrow on short notional; leveraged longs pay the same rate on borrowed cash.</li>
          <li><b>Sizing</b> uses equity and indicator values known at the decision bar.</li>
          <li><b>Not modelled:</b> partial fills, market impact beyond fixed slippage, exchange outages, funding-rate swings on perpetual futures, dividends, corporate actions, taxes. Liquidity is assumed sufficient for every order.</li>
          <li><b>Benchmark:</b> buy at the first bar's open with the same slippage and fee, hold to the end.</li>
          <li><b>Survivorship bias:</b> single-asset tests cannot detect it. If you only test assets that still exist today, results are biased upward.</li>
        </ul>
      </div>
      <div className="card lesson-body">
        <h3 style={{ marginTop: 0 }}>Metric definitions</h3>
        <ul>
          <li><b>Per-bar return</b> r = equity<sub>t</sub> / equity<sub>t−1</sub> − 1, marked to market at each close.</li>
          <li><b>Bars per year</b> is estimated from the calendar span of the data (≈252 for weekday data, ≈365 for 24/7 crypto).</li>
          <li><b>CAGR</b> = (end / start)<sup>1/years</sup> − 1 using calendar years.</li>
          <li><b>Annualized volatility</b> = sample std(r) × √(bars per year).</li>
          <li><b>Sharpe</b> = (mean(r) − rf per bar) / std(r) × √(bars per year). <b>SE</b> ≈ √((1 + ½·SR²)/N) per bar, scaled; assumes independent returns.</li>
          <li><b>Sortino</b> uses downside deviation √(mean(min(r − rf, 0)²)) over all bars.</li>
          <li><b>Max drawdown</b> = worst decline from a running peak. <b>Calmar</b> = CAGR / |max DD|.</li>
          <li><b>Win rate</b> counts trades with positive net P&L (after all costs) — a trade that made money before fees but lost after counts as a loss.</li>
          <li><b>Profit factor</b> = sum of winning P&L / |sum of losing P&L|.</li>
          <li><b>Exposure</b> = fraction of bars with an open position. <b>Turnover</b> = traded notional / average equity per year.</li>
        </ul>
      </div>
    </div>
  );
}
