import { useMemo, useState } from "react";
import { getDataset, barsPerYear } from "../lib/data/registry";
import { getStrategy } from "../lib/strategies/library";
import {
  runFull, inOutSample, parameterGrid, walkForward, monteCarlo, regimeAnalysis, gridValues, expectedMaxSharpe, objectiveValue,
  type Objective, type GridResult, type WalkForwardResult, type MonteCarloResult,
} from "../lib/validation";
import { histogram, quantile } from "../lib/stats";
import { pct, spct, num, money, date, tone } from "../lib/format";
import { LineChart, Histogram, ChartCard } from "../components/charts";
import { PageHead, Tabs, Metric, Callout, Field, NumberInput, Seg } from "../components/ui";
import { DataPicker, ExecutionConfig, StrategyPicker, useLabSetup, rangeIdx } from "../components/StrategyConfig";
import { PITFALLS } from "../content/pitfalls";

type Tab = "guide" | "split" | "sensitivity" | "walkforward" | "montecarlo" | "regimes";

export default function ValidationLab() {
  const [setup, setSetup] = useLabSetup();
  const [tab, setTab] = useState<Tab>("guide");
  const ds = getDataset(setup.datasetId)!;
  const bpy = barsPerYear(ds);
  return (
    <div className="page">
      <PageHead eyebrow="Research" title="Is Your Strategy Actually Good?" desc="The Validation Lab tries to break your backtest: out-of-sample tests, parameter sensitivity, walk-forward optimization, Monte Carlo resampling and regime analysis. A strategy you cannot break here is not proven — it has merely survived." />
      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        { id: "guide", label: "Pitfalls guide" }, { id: "split", label: "Train / test split" }, { id: "sensitivity", label: "Parameter sensitivity" },
        { id: "walkforward", label: "Walk-forward" }, { id: "montecarlo", label: "Monte Carlo" }, { id: "regimes", label: "Regime analysis" },
      ]} />
      {tab === "guide" ? <Guide /> : (
        <div className="side-layout">
          <div className="card sticky" style={{ maxHeight: "calc(100vh - 32px)", overflowY: "auto" }}>
            <div className="section-label" style={{ marginTop: 0 }}>Data</div>
            <DataPicker setup={setup} onChange={setSetup} />
            <div className="section-label">Strategy</div>
            <StrategyPicker setup={setup} onChange={setSetup} libraryOnly={tab === "sensitivity" || tab === "walkforward"} />
            <details className="mt">
              <summary className="small muted" style={{ cursor: "pointer" }}>Costs, sizing & execution</summary>
              <ExecutionConfig cfg={setup.config} onChange={(c) => setSetup({ ...setup, config: c })} />
            </details>
            <div className="tiny muted mt">Shared with the Backtesting Lab.</div>
          </div>
          <div>
            {tab === "split" && <SplitTab setup={setup} bpy={bpy} />}
            {tab === "sensitivity" && <SensitivityTab key={(setup.ref as any).id ?? "rules"} setup={setup} bpy={bpy} />}
            {tab === "walkforward" && <WalkForwardTab key={`${(setup.ref as any).id ?? "rules"}-${setup.datasetId}`} setup={setup} bpy={bpy} />}
            {tab === "montecarlo" && <MonteCarloTab setup={setup} bpy={bpy} />}
            {tab === "regimes" && <RegimeTab setup={setup} bpy={bpy} />}
          </div>
        </div>
      )}
    </div>
  );
}

function Guide() {
  const [open, setOpen] = useState<string | null>(PITFALLS[0].id);
  return (
    <div className="grid g2">
      {PITFALLS.map((p) => (
        <div key={p.id} className="card click" onClick={() => setOpen(open === p.id ? null : p.id)}>
          <div className="row between"><h3>{p.title}</h3><span className={`badge ${p.severity === "critical" ? "neg" : "syn"}`}>{p.severity}</span></div>
          <p className="mt-s" style={{ marginBottom: 0 }}>{p.short}</p>
          {open === p.id && (
            <div className="lesson-body mt fade-in">
              <p>{p.detail}</p>
              <div className="small"><b>Example:</b> <span className="muted">{p.example}</span></div>
              <div className="small mt-s"><b>Defence:</b> <span className="muted">{p.defence}</span></div>
              {p.tool && <div className="small mt-s"><b>Try it here:</b> <span className="muted">{p.tool}</span></div>}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function SplitTab({ setup, bpy }: { setup: any; bpy: number }) {
  const [split, setSplit] = useState(70);
  const ds = getDataset(setup.datasetId)!;
  const r = useMemo(() => inOutSample(setup.ref, ds.bars, setup.config, bpy, split / 100), [JSON.stringify(setup), split]);
  const a = r.inSample.metrics;
  const b = r.outSample.metrics;
  const eq = [...r.inSample.res.equity.map((e) => e / setup.config.initialCapital), ...r.outSample.res.equity.map((e) => e / setup.config.initialCapital * (r.inSample.res.equity.at(-1)! / setup.config.initialCapital))];
  const times = [...r.inSample.res.times, ...r.outSample.res.times];
  const decay = a.sharpe !== 0 ? 1 - b.sharpe / a.sharpe : 0;
  const row = (k: string, f: (m: typeof a) => string) => <tr><td>{k}</td><td>{f(a)}</td><td>{f(b)}</td></tr>;
  return (
    <div className="stack">
      <div className="card">
        <Field label={`Chronological split: first ${split}% in-sample (develop), last ${100 - split}% out-of-sample (test once) — split at ${date(ds.bars[r.splitIdx].t)}`}>
          <input type="range" min={30} max={90} value={split} onChange={(e) => setSplit(Number(e.target.value))} />
        </Field>
        <div className="small muted mt-s">Never split randomly: shuffled time series leak future information into training. The OOS period also starts flat — no position is carried over.</div>
      </div>
      <ChartCard title="Growth of $1 — in-sample then out-of-sample" sub="Shaded region is in-sample">
        <LineChart times={times} highlightRange={[0, r.inSample.res.equity.length - 1]} series={[{ name: "Strategy", values: eq, color: "var(--c1)" }]} yFormat={(v) => v.toFixed(2)} />
      </ChartCard>
      <div className="card">
        <table className="tbl static">
          <thead><tr><th>Metric</th><th>In-sample</th><th>Out-of-sample</th></tr></thead>
          <tbody>
            {row("Period", (m) => `${m.years.toFixed(1)} yrs`)}
            {row("CAGR", (m) => pct(m.cagr))}
            {row("Sharpe", (m) => num(m.sharpe))}
            {row("Max drawdown", (m) => pct(m.maxDrawdown))}
            {row("Trades", (m) => String(m.trades))}
            {row("Win rate", (m) => pct(m.winRate, 0))}
            {row("Buy & hold Sharpe", (m) => num(m.bench.sharpe))}
          </tbody>
        </table>
        <div className="mt">
          {b.trades < 15 ? <Callout kind="warn">Only {b.trades} out-of-sample trades — too few to judge. Use a longer dataset or walk-forward analysis.</Callout>
            : decay > 0.5 ? <Callout kind="bad" title="Large degradation.">Out-of-sample Sharpe is {pct(decay, 0)} lower than in-sample. Typical of overfitting or a regime change.</Callout>
            : b.sharpe < 0 ? <Callout kind="bad">Out-of-sample Sharpe is negative.</Callout>
            : <Callout kind="ok">Out-of-sample performance held up reasonably ({num(b.sharpe)} vs {num(a.sharpe)} Sharpe). Remember: the moment you tweak the strategy after looking at these OOS results, the OOS period becomes in-sample.</Callout>}
        </div>
      </div>
    </div>
  );
}

function SensitivityTab({ setup, bpy }: { setup: any; bpy: number }) {
  const def = setup.ref.kind === "library" ? getStrategy(setup.ref.id) : null;
  const numeric = def?.params.filter((p) => p.type === "int" || p.type === "float") ?? [];
  const [xKey, setX] = useState(def?.gridParams[0] || numeric[0]?.key || "");
  const [yKey, setY] = useState(def?.gridParams[1] || numeric[1]?.key || "");
  const spec = (k: string) => numeric.find((p) => p.key === k);
  const [xr, setXr] = useState<[number, number, number]>(() => defaultRange(spec(xKey)));
  const [yr, setYr] = useState<[number, number, number]>(() => defaultRange(spec(yKey)));
  const [obj, setObj] = useState<Objective>("sharpe");
  const [res, setRes] = useState<GridResult | null>(null);
  const [busy, setBusy] = useState(false);
  if (!def || numeric.length === 0) return <Callout>Parameter sensitivity needs a library strategy with numeric parameters. Pick one on the left.</Callout>;
  const ds = getDataset(setup.datasetId)!;
  const range = rangeIdx(ds.bars.length, setup.range);
  const run = () => {
    setBusy(true);
    setTimeout(() => {
      const xs = gridValues(xr[0], xr[1], xr[2], spec(xKey)?.type === "int");
      const ys = gridValues(yr[0], yr[1], yr[2], spec(yKey)?.type === "int");
      setRes(parameterGrid(def.id, setup.ref.params, xKey, xs, yKey, ys, ds.bars, setup.config, bpy, obj, range));
      setBusy(false);
    }, 30);
  };
  const flat = res ? res.values.flat().filter(Number.isFinite) : [];
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  const color = (v: number) => {
    if (!Number.isFinite(v)) return "var(--surface-3)";
    const t = hi === lo ? 0.5 : (v - lo) / (hi - lo);
    const neg = obj === "sharpe" || obj === "sortino" ? v < 0 : v < 0;
    return neg ? `rgba(240,97,109,${0.25 + 0.6 * (1 - t)})` : `rgba(60,207,145,${0.2 + 0.7 * t})`;
  };
  const frac = res ? flat.filter((v) => v > 0).length / Math.max(1, flat.length) : 0;
  const m = ds.bars.length / bpy;
  const emax = res ? expectedMaxSharpe(res.tested, (range.end - range.start) / bpy) : 0;
  void m;
  return (
    <div className="stack">
      <div className="card">
        <div className="form-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
          <Field label="X parameter"><select className="select" value={xKey} onChange={(e) => { setX(e.target.value); setXr(defaultRange(spec(e.target.value))); }}>{numeric.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select></Field>
          <Field label="X from / to / steps"><RangeInputs v={xr} onChange={setXr} /></Field>
          <Field label="Y parameter"><select className="select" value={yKey} onChange={(e) => { setY(e.target.value); setYr(defaultRange(spec(e.target.value))); }}>{numeric.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}</select></Field>
          <Field label="Y from / to / steps"><RangeInputs v={yr} onChange={setYr} disabled={xKey === yKey} /></Field>
        </div>
        <div className="row mt">
          <Field label="Objective"><Seg<Objective> value={obj} onChange={setObj} options={[{ id: "sharpe", label: "Sharpe" }, { id: "cagr", label: "CAGR" }, { id: "calmar", label: "Calmar" }, { id: "sortino", label: "Sortino" }]} /></Field>
          <div className="spacer" />
          <button className="btn primary" onClick={run} disabled={busy}>{busy ? <span className="spinner" /> : null} Run {xr[2] * (xKey === yKey ? 1 : yr[2])} backtests</button>
        </div>
      </div>
      {res && (
        <>
          <div className="card" style={{ overflowX: "auto" }}>
            <div className="card-head"><h3>{obj} by {res.xKey}{res.yKey ? ` × ${res.yKey}` : ""}</h3><span className="small muted">white outline = best single cell · dashed = most robust neighbourhood</span></div>
            <table className="heat" style={{ borderCollapse: "collapse" }}>
              <thead><tr><th>{res.yKey || ""} ↓ / {res.xKey} →</th>{res.xs.map((x) => <th key={x}>{x}</th>)}</tr></thead>
              <tbody>
                {res.values.map((row, yi) => (
                  <tr key={yi}>
                    <th>{res.yKey ? res.ys[yi] : ""}</th>
                    {row.map((v, xi) => {
                      const isBest = res.xs[xi] === res.best.x && res.ys[yi] === res.best.y;
                      const isRob = res.xs[xi] === res.robust.x && res.ys[yi] === res.robust.y;
                      return <td key={xi} className={`${isBest ? "best" : ""} ${isRob ? "robust" : ""}`} style={{ background: color(v) }} title={`${res.trades[yi][xi]} trades`}>{Number.isFinite(v) ? (obj === "cagr" ? (v * 100).toFixed(0) + "%" : v.toFixed(2)) : "—"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid g3">
            <Metric label="Best single combination" value={obj === "cagr" ? pct(res.best.v) : num(res.best.v)} sub={`${res.xKey}=${res.best.x}${res.yKey ? `, ${res.yKey}=${res.best.y}` : ""}`} />
            <Metric label="Most robust region (centre)" value={obj === "cagr" ? pct(res.robust.raw) : num(res.robust.raw)} sub={`${res.xKey}=${res.robust.x}${res.yKey ? `, ${res.yKey}=${res.robust.y}` : ""} · neighbourhood score ${num(res.robust.v)}`} />
            <Metric label="Combinations with positive result" value={pct(frac, 0)} sub={`${res.tested} tested`} />
          </div>
          <Callout kind="warn" title="Multiple testing:">
            You tested {res.tested} combinations. Even if the strategy had zero true edge, the best of {res.tested} random variants would be expected to show a Sharpe of roughly <b>{num(emax)}</b> over this {((range.end - range.start) / bpy).toFixed(1)}-year period purely by luck (Bailey & López de Prado approximation). {obj === "sharpe" && res.best.v < emax ? "The best Sharpe here does not clear that bar." : obj === "sharpe" ? "The best Sharpe exceeds that bar, which is encouraging but not proof." : ""}
          </Callout>
          <Callout>
            <b>How to read this:</b> prefer broad plateaus of good results over isolated peaks. If the best cell is surrounded by poor cells, its performance is probably noise fitted to this particular history. Choosing the robust region instead of the best cell usually gives up some in-sample performance in exchange for more believable out-of-sample behaviour.
          </Callout>
        </>
      )}
    </div>
  );
}

function defaultRange(p?: { min?: number; max?: number; default: any; type: string }): [number, number, number] {
  if (!p) return [1, 10, 5];
  const d = Number(p.default);
  const lo = Math.max(p.min ?? 0, p.type === "int" ? Math.round(d * 0.4) : +(d * 0.5).toFixed(2));
  const hi = Math.min(p.max ?? d * 3, p.type === "int" ? Math.round(d * 2) : +(d * 1.75).toFixed(2));
  return [lo, Math.max(hi, lo + (p.type === "int" ? 4 : 0.5)), 7];
}

function RangeInputs({ v, onChange, disabled }: { v: [number, number, number]; onChange: (v: [number, number, number]) => void; disabled?: boolean }) {
  return (
    <div className="row" style={{ gap: 4, flexWrap: "nowrap", opacity: disabled ? 0.4 : 1 }}>
      <NumberInput value={v[0]} onChange={(x) => onChange([x, v[1], v[2]])} step={0.5} />
      <NumberInput value={v[1]} onChange={(x) => onChange([v[0], x, v[2]])} step={0.5} />
      <NumberInput value={v[2]} min={1} max={12} onChange={(x) => onChange([v[0], v[1], Math.round(x)])} />
    </div>
  );
}

function WalkForwardTab({ setup, bpy }: { setup: any; bpy: number }) {
  const def = setup.ref.kind === "library" ? getStrategy(setup.ref.id) : null;
  const numeric = def?.params.filter((p) => p.type === "int" || p.type === "float") ?? [];
  const ds = getDataset(setup.datasetId)!;
  const [train, setTrain] = useState(Math.round(bpy * 2));
  const [test, setTest] = useState(Math.round(bpy / 2));
  const [anchored, setAnchored] = useState(false);
  const [obj, setObj] = useState<Objective>("sharpe");
  const [res, setRes] = useState<WalkForwardResult | null>(null);
  const [busy, setBusy] = useState(false);
  if (!def || !numeric.length) return <Callout>Walk-forward optimization needs a library strategy with numeric parameters.</Callout>;
  const xKey = def.gridParams[0] || numeric[0].key;
  const yKey = def.gridParams[1] || numeric[1]?.key || xKey;
  const xs = gridValues(...(defaultRange(numeric.find((p) => p.key === xKey)).slice(0, 2) as [number, number]), 5, numeric.find((p) => p.key === xKey)?.type === "int");
  const ys = gridValues(...(defaultRange(numeric.find((p) => p.key === yKey)).slice(0, 2) as [number, number]), 5, numeric.find((p) => p.key === yKey)?.type === "int");
  const folds = Math.max(0, Math.floor((ds.bars.length - train) / test));
  const run = () => {
    setBusy(true);
    setTimeout(() => {
      setRes(walkForward(def.id, setup.ref.params, xKey, xs, yKey, ys, ds.bars, setup.config, bpy, obj, train, test, anchored));
      setBusy(false);
    }, 30);
  };
  return (
    <div className="stack">
      <div className="card">
        <div className="form-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
          <Field label="Training window (bars)"><NumberInput value={train} min={100} max={ds.bars.length - 50} onChange={(v) => setTrain(Math.round(v))} /></Field>
          <Field label="Test window (bars)"><NumberInput value={test} min={20} max={ds.bars.length} onChange={(v) => setTest(Math.round(v))} /></Field>
          <Field label="Window type"><Seg value={anchored ? "a" : "r"} onChange={(v) => setAnchored(v === "a")} options={[{ id: "r", label: "Rolling" }, { id: "a", label: "Anchored" }]} /></Field>
          <Field label="Optimize for"><Seg<Objective> value={obj} onChange={setObj} options={[{ id: "sharpe", label: "Sharpe" }, { id: "cagr", label: "CAGR" }, { id: "calmar", label: "Calmar" }]} /></Field>
        </div>
        <div className="small muted mt">In each fold the {xs.length * (xKey === yKey ? 1 : ys.length)}-combination grid over <b>{xKey}</b> {xs.join("/")}{xKey !== yKey && <> × <b>{yKey}</b> {ys.join("/")}</>} is re-optimized on the training window, and the winner trades the following unseen test window. ≈{folds} folds.</div>
        <div className="row mt"><div className="spacer" /><button className="btn primary" onClick={run} disabled={busy || folds < 1}>{busy && <span className="spinner" />} Run walk-forward</button></div>
      </div>
      {res && (
        <>
          <div className="grid g4">
            <Metric label="OOS total return" value={spct(res.combined.totalReturn)} tone={tone(res.combined.totalReturn)} sub="stitched test windows only" />
            <Metric label="OOS Sharpe" value={num(res.combined.sharpe)} />
            <Metric label="OOS max drawdown" value={pct(res.combined.maxDrawdown)} tone="neg" />
            <Metric label={`Avg ${obj}: train → test`} value={`${num(res.avgTrainScore)} → ${num(res.avgTestScore)}`} sub={res.avgTestScore < res.avgTrainScore * 0.5 ? "large optimism gap" : "moderate gap"} />
          </div>
          <ChartCard title="Out-of-sample equity (walk-forward)" sub="Every point was produced by parameters chosen without seeing that data">
            <LineChart times={res.times} series={[{ name: "Walk-forward strategy", values: res.equity, color: "var(--c1)" }, { name: "Buy & hold (same windows)", values: res.benchmark, color: "var(--muted)" }]} yFormat={(v) => money(v)} />
          </ChartCard>
          <div className="card">
            <h3>Folds</h3>
            <div className="table-wrap mt">
              <table className="tbl static">
                <thead><tr><th>#</th><th>Train</th><th>Test</th><th>Chosen params</th><th>Train {obj}</th><th>Test {obj}</th><th>Test return</th><th>Trades</th></tr></thead>
                <tbody>
                  {res.folds.map((f, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td><td>{date(ds.bars[f.trainStart].t)} → {date(ds.bars[f.trainEnd].t)}</td><td>{date(ds.bars[f.testStart].t)} → {date(ds.bars[f.testEnd].t)}</td>
                      <td className="mono">{xKey}={String(f.chosen[xKey])}{xKey !== yKey ? `, ${yKey}=${f.chosen[yKey]}` : ""}</td>
                      <td>{num(f.trainScore)}</td><td className={tone(objectiveValue(f.testMetrics, obj))}>{num(objectiveValue(f.testMetrics, obj))}</td>
                      <td className={tone(f.testMetrics.totalReturn)}>{spct(f.testMetrics.totalReturn)}</td><td>{f.testMetrics.trades}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Callout>If the chosen parameters jump around from fold to fold, the "optimal" parameters are mostly noise. Stable choices across folds are a good sign.</Callout>
          </div>
        </>
      )}
    </div>
  );
}

function MonteCarloTab({ setup, bpy }: { setup: any; bpy: number }) {
  const ds = getDataset(setup.datasetId)!;
  const range = rangeIdx(ds.bars.length, setup.range);
  const base = useMemo(() => runFull(setup.ref, ds.bars, setup.config, bpy, range), [JSON.stringify(setup)]);
  const [paths, setPaths] = useState(1000);
  const [method, setMethod] = useState<"bootstrap" | "shuffle">("bootstrap");
  const [frac, setFrac] = useState(100);
  const [ddT, setDdT] = useState(30);
  const [ruin, setRuin] = useState(50);
  const [seed, setSeed] = useState(7);
  const rets = base.res.trades.map((t) => t.ret);
  const mc: MonteCarloResult | null = useMemo(() => (rets.length >= 5 ? monteCarlo(rets, paths, method, frac / 100, ddT / 100, ruin / 100, seed) : null), [rets.join(), paths, method, frac, ddT, ruin, seed]);
  if (!mc) return <Callout kind="warn">This configuration produced only {rets.length} trades — Monte Carlo needs at least 5 (and many more to be meaningful).</Callout>;
  return (
    <div className="stack">
      <div className="card">
        <div className="form-grid" style={{ gridTemplateColumns: "repeat(6, 1fr)" }}>
          <Field label="Method"><select className="select" value={method} onChange={(e) => setMethod(e.target.value as any)}><option value="bootstrap">Bootstrap (resample)</option><option value="shuffle">Shuffle order</option></select></Field>
          <Field label="Paths"><NumberInput value={paths} min={100} max={5000} step={100} onChange={(v) => setPaths(Math.round(v))} /></Field>
          <Field label="Trade return scale %" hint="100 = as tested"><NumberInput value={frac} min={10} max={300} step={10} onChange={setFrac} /></Field>
          <Field label="Drawdown threshold %"><NumberInput value={ddT} min={5} max={90} onChange={setDdT} /></Field>
          <Field label="Ruin = loss of %"><NumberInput value={ruin} min={10} max={100} onChange={setRuin} /></Field>
          <Field label="Seed"><NumberInput value={seed} min={1} onChange={(v) => setSeed(Math.round(v))} /></Field>
        </div>
        <div className="small muted mt">Uses the {rets.length} trade returns from the current backtest. Shuffling keeps the same trades (final return unchanged) and only varies the order — revealing how lucky the drawdown path was. Bootstrapping also varies which trades occur.</div>
      </div>
      <div className="grid g4">
        <Metric label="Median final return" value={spct(quantile(mc.finalReturns, 0.5))} sub={`5th–95th: ${spct(quantile(mc.finalReturns, 0.05))} … ${spct(quantile(mc.finalReturns, 0.95))}`} />
        <Metric label="Probability of a loss" value={pct(mc.probLoss, 1)} />
        <Metric label={`P(drawdown ≥ ${ddT}%)`} value={pct(mc.probDDBeyond, 1)} sub={`median max DD ${pct(quantile(mc.maxDDs, 0.5))} · tested ${pct(base.metrics.maxDrawdown)}`} />
        <Metric label={`Risk of ruin (−${ruin}%)`} value={pct(mc.riskOfRuin, 1)} sub={`95th pct losing streak: ${quantile(mc.losingStreaks, 0.95)} trades`} />
      </div>
      <ChartCard title="Simulated equity paths (per trade)" sub="Shaded: 5–95% and 25–75% bands; line: median; faint: sample paths">
        <LineChart series={[...mc.paths.slice(0, 25).map((p, i) => ({ name: `path ${i}`, values: p, color: "var(--border-2)", width: 1 })), { name: "Median", values: mc.bands.p50, color: "var(--c1)", width: 2 }]}
          bands={[{ lo: mc.bands.p5, hi: mc.bands.p95, color: "var(--c1)", opacity: 0.08 }, { lo: mc.bands.p25, hi: mc.bands.p75, color: "var(--c1)", opacity: 0.14 }]}
          legend={false} xFormat={(i) => `trade ${i}`} yFormat={(v) => v.toFixed(2)} height={300} />
      </ChartCard>
      <div className="grid g2">
        <ChartCard title="Distribution of maximum drawdown"><Histogram bins={histogram(mc.maxDDs.map((x) => x * 100), 30)} format={(v) => `${v.toFixed(0)}%`} markers={[{ x: base.metrics.maxDrawdown * 100, label: "backtest", color: "var(--warn)" }]} /></ChartCard>
        <ChartCard title="Distribution of final return"><Histogram bins={histogram(mc.finalReturns.map((x) => x * 100), 30)} format={(v) => `${v.toFixed(0)}%`} markers={[{ x: 0, label: "0" }]} /></ChartCard>
      </div>
      <Callout kind="warn"><b>Assumptions:</b> trades are independent and drawn from the same distribution as the backtest. Real markets have serial correlation, regime changes and fatter tails than any finite sample shows. Monte Carlo cannot fix a biased backtest — it only shows how much luck there is in the path.</Callout>
    </div>
  );
}

function RegimeTab({ setup, bpy }: { setup: any; bpy: number }) {
  const ds = getDataset(setup.datasetId)!;
  const range = rangeIdx(ds.bars.length, setup.range);
  const base = useMemo(() => runFull(setup.ref, ds.bars, setup.config, bpy, range), [JSON.stringify(setup)]);
  const rows = useMemo(() => regimeAnalysis(ds.bars, base.res, bpy), [base]);
  return (
    <div className="stack">
      <div className="card">
        <table className="tbl static">
          <thead><tr><th>Regime</th><th>Definition</th><th>Time in regime</th><th>Strategy ann. return</th><th>Strategy Sharpe</th><th>Buy & hold ann. return</th><th>B&H Sharpe</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.regime}>
                <td><b>{r.regime}</b></td><td className="muted small">{r.definition}</td><td>{pct(r.share, 0)}</td>
                <td className={tone(r.stratAnnRet)}>{pct(r.stratAnnRet)}</td><td>{num(r.stratSharpe)}</td>
                <td className={tone(r.benchAnnRet)}>{pct(r.benchAnnRet)}</td><td>{num(r.benchSharpe)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Callout>
        <b>Method:</b> each bar's return is assigned to a regime using indicators computed up to the <i>previous</i> close (no look-ahead in the labels). Annualized return = mean bar return in that regime × bars per year. Overlapping pairs (bull/bear, trending/ranging, high/low vol) each cover the full period. The efficiency ratio is |net 50-bar move| ÷ sum of absolute bar moves.
      </Callout>
      <Callout kind="warn">A strategy that only makes money in one regime is a bet on that regime continuing. Trend strategies typically earn in "trending" and lose in "ranging"; mean reversion is the reverse. Choosing regime definitions after looking at results is itself data snooping.</Callout>
    </div>
  );
}
