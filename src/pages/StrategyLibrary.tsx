import { useMemo, useState } from "react";
import { STRATEGIES, defaultParams, type StrategyDef } from "../lib/strategies/library";
import { getDataset, barsPerYear, useDatasets } from "../lib/data/registry";
import { runFull } from "../lib/validation";
import { alignPair, pairDiagnostics, runPairs, type PairsConfig } from "../lib/pairs";
import { simulatePortfolio, type PortfolioConfig } from "../lib/portfolio";
import { EG_CRIT, histogram } from "../lib/stats";
import { realizedVol, atr, closes } from "../lib/indicators";
import { pct, spct, num, money, date, tone, price } from "../lib/format";
import { LineChart, ChartCard, Histogram, Scatter, BarChart } from "../components/charts";
import { PageHead, Callout, Metric, ParamControls, navigate, Field, NumberInput, DatasetSelect, Tabs, Seg } from "../components/ui";
import { setState } from "../store/store";

type View = { kind: "strategy"; id: string } | { kind: "voltool" } | { kind: "pairs" } | { kind: "portfolio" } | null;

export default function StrategyLibrary() {
  const [view, setView] = useState<View>(null);
  const open = (v: View) => {
    setView(v);
    if (v?.kind === "strategy") setState((s) => ({ ...s, progress: { ...s.progress, strategiesViewed: [...new Set([...s.progress.strategiesViewed, v.id])] } }));
    document.querySelector(".main")?.scrollTo(0, 0);
  };
  if (view) {
    return (
      <div className="page">
        <button className="btn ghost sm" onClick={() => setView(null)}>← All strategies</button>
        <div className="mt">
          {view.kind === "strategy" && <StrategyDetail def={STRATEGIES.find((s) => s.id === view.id)!} />}
          {view.kind === "voltool" && <VolSizingModule />}
          {view.kind === "pairs" && <PairsModule />}
          {view.kind === "portfolio" && <PortfolioModule />}
        </div>
      </div>
    );
  }
  return (
    <div className="page">
      <PageHead eyebrow="Research" title="Quant Strategy Library" desc="Well-known systematic approaches, implemented transparently. Each is a hypothesis to test — not a recipe for profit. Published edges decay, crowd and disappear." />
      <Callout kind="warn">No strategy here is claimed to be profitable going forward. Treat every result you see as a starting point for validation.</Callout>
      <div className="grid g3 mt">
        {STRATEGIES.map((s) => (
          <div key={s.id} className="card click" onClick={() => open({ kind: "strategy", id: s.id })}>
            <div className="eyebrow">{s.family}</div>
            <h3>{s.name}</h3>
            <p className="small mt-s" style={{ marginBottom: 0 }}>{s.summary}</p>
          </div>
        ))}
        <div className="card click" onClick={() => open({ kind: "voltool" })}>
          <div className="eyebrow">Volatility / sizing — research module</div>
          <h3>Volatility-Based Position Sizing</h3>
          <p className="small mt-s" style={{ marginBottom: 0 }}>Compare assets by risk, compute ATR and vol-target sizes, and see why the same dollar amount means very different risk.</p>
        </div>
        <div className="card click" onClick={() => open({ kind: "pairs" })}>
          <div className="eyebrow">Statistical arbitrage</div>
          <h3>Pairs Trading (Cointegration)</h3>
          <p className="small mt-s" style={{ marginBottom: 0 }}>Engle–Granger test, rolling hedge ratio, spread z-score and a two-legged simulator with costs.</p>
        </div>
        <div className="card click" onClick={() => open({ kind: "portfolio" })}>
          <div className="eyebrow">Portfolio</div>
          <h3>Portfolio Simulator</h3>
          <p className="small mt-s" style={{ marginBottom: 0 }}>Equal-weight, inverse-volatility (naive risk parity), minimum variance and custom weights with rebalancing.</p>
        </div>
      </div>
    </div>
  );
}

function StrategyDetail({ def }: { def: StrategyDef }) {
  const [params, setParams] = useState(defaultParams(def));
  const [dsId, setDsId] = useState("syn-coin");
  const ds = getDataset(dsId)!;
  const bpy = barsPerYear(ds);
  const r = useMemo(() => runFull({ kind: "library", id: def.id, params }, ds.bars, { ...defaultCfg(), ...(def.suggestedConfig ?? {}) }, bpy), [def.id, JSON.stringify(params), dsId]);
  const toLab = () => {
    setState((s) => ({ ...s, context: { ...s.context, labSetup: { datasetId: dsId, ref: { kind: "library", id: def.id, params }, config: { ...defaultCfg(), ...(def.suggestedConfig ?? {}) }, range: { startPct: 0, endPct: 100 } } } as any }));
    navigate("backtest");
  };
  return (
    <div className="stack">
      <PageHead eyebrow={def.family} title={def.name} desc={def.summary} right={<button className="btn primary" onClick={toLab}>Open in Backtesting Lab →</button>} />
      <div className="grid g2">
        <div className="card lesson-body">
          <h3 style={{ marginTop: 0 }}>Hypothesis</h3>
          <p>{def.hypothesis}</p>
          <h3>Exact rules</h3>
          <ol className="small" style={{ color: "var(--text-2)", paddingLeft: 18 }}>{def.rules(params).map((x, i) => <li key={i}>{x}</li>)}</ol>
          <h3>Why it may work</h3>
          <ul>{def.whyItMayWork.map((x) => <li key={x}>{x}</li>)}</ul>
          <h3>Why it can fail</h3>
          <ul>{def.whyItFails.map((x) => <li key={x}>{x}</li>)}</ul>
          <h3>Key concepts</h3>
          {def.concepts.map((c) => <p key={c.term} className="small"><b style={{ color: "var(--text)" }}>{c.term}.</b> {c.text}</p>)}
        </div>
        <div className="stack">
          <div className="card">
            <div className="card-head"><h3>Quick experiment</h3><span className="small muted">10 bps fee · 5 bps slippage · next-open fills</span></div>
            <Field label="Dataset"><DatasetSelect value={dsId} onChange={setDsId} /></Field>
            <div className="mt-s"><ParamControls specs={def.params} values={params} onChange={setParams} /></div>
          </div>
          <div className="grid g3">
            <Metric sm label="Total return" value={spct(r.metrics.totalReturn)} tone={tone(r.metrics.totalReturn)} sub={`B&H ${spct(r.metrics.bench.totalReturn)}`} />
            <Metric sm label="Sharpe" value={num(r.metrics.sharpe)} sub={`B&H ${num(r.metrics.bench.sharpe)}`} />
            <Metric sm label="Max DD" value={pct(r.metrics.maxDrawdown)} sub={`${r.metrics.trades} trades`} />
          </div>
          <ChartCard title="Equity vs buy & hold">
            <LineChart times={r.res.times} height={220} log series={[{ name: "Strategy", values: r.res.equity }, { name: "Buy & hold", values: r.res.benchmark, color: "var(--muted)" }]} yFormat={(v) => money(v)} />
          </ChartCard>
          {ds.provenance.kind === "synthetic" && <div className="tiny warn-t">Synthetic data — illustrative only.</div>}
        </div>
      </div>
    </div>
  );
}

function defaultCfg() {
  return { initialCapital: 10000, feeBps: 10, slippageBps: 5, sizing: "percent_equity" as const, allocationPct: 100, riskPct: 1, volTargetPct: 20, volLookback: 20, maxAllocationPct: 100, maxLeverage: 1, allowShort: true, reinvest: true, stopType: "none" as const, stopValue: 5, takeProfitType: "none" as const, takeProfitValue: 10, atrPeriod: 14, borrowRateAnnualPct: 3, exec: "next_open" as const, riskFreePct: 0 };
}

function VolSizingModule() {
  const all = useDatasets().filter((d) => d.timeframe === "1d" && !d.id.includes("coint"));
  const [equity, setEquity] = useState(100000);
  const [target, setTarget] = useState(10);
  const [riskPct, setRiskPct] = useState(1);
  const [atrMult, setAtrMult] = useState(2);
  const rows = all.map((d) => {
    const c = closes(d.bars);
    const bpy = barsPerYear(d);
    const v = realizedVol(c, 20, bpy).at(-1)!;
    const a = atr(d.bars, 14).at(-1)!;
    const px = c.at(-1)!;
    const volNotional = equity * (target / 100) / v;
    const atrUnits = (equity * riskPct / 100) / (atrMult * a);
    return { d, v, a, px, volNotional, atrNotional: atrUnits * px, atrUnits };
  });
  const [sel, setSel] = useState(all[0]?.id ?? "syn-coin");
  const ds = getDataset(sel)!;
  const bpy = barsPerYear(ds);
  const rv = realizedVol(closes(ds.bars), 20, bpy);
  return (
    <div className="stack">
      <PageHead eyebrow="Research module" title="Volatility-Based Position Sizing" desc="A $10,000 position in a 80%-volatility coin carries roughly four times the risk of $10,000 in a 20%-volatility index. Volatility sizing equalizes risk instead of dollars." />
      <div className="card">
        <div className="form-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
          <Field label="Account equity ($)"><NumberInput value={equity} min={1000} step={10000} onChange={setEquity} /></Field>
          <Field label="Vol target per position (% ann.)"><NumberInput value={target} min={1} max={100} onChange={setTarget} /></Field>
          <Field label="ATR sizing: risk % of equity"><NumberInput value={riskPct} min={0.1} max={10} step={0.25} onChange={setRiskPct} /></Field>
          <Field label="ATR stop multiple"><NumberInput value={atrMult} min={0.5} max={10} step={0.5} onChange={setAtrMult} /></Field>
        </div>
      </div>
      <div className="card">
        <table className="tbl static">
          <thead><tr><th>Asset</th><th>Last price</th><th>20d realized vol (ann.)</th><th>ATR(14)</th><th>Vol-target notional</th><th>% of equity</th><th>ATR-sized notional</th><th>Units</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.d.id}>
                <td><b>{r.d.symbol}</b> {r.d.provenance.kind === "synthetic" && <span className="badge syn">SYN</span>}</td><td>{price(r.px)}</td><td>{pct(r.v)}</td><td>{price(r.a)}</td>
                <td>{money(r.volNotional)}</td><td>{pct(r.volNotional / equity, 0)}</td><td>{money(r.atrNotional)}</td><td>{num(r.atrUnits, 3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="small muted mt">Vol-target notional = equity × target vol ÷ realized vol. ATR units = (equity × risk%) ÷ (multiple × ATR): if price moves against you by {atrMult} ATRs you lose {riskPct}% of equity. Values above 100% of equity would need leverage.</div>
      </div>
      <ChartCard title="Volatility changes over time — so should position size" right={<DatasetSelect value={sel} onChange={setSel} />}>
        <LineChart times={ds.bars.map((b) => b.t)} series={[{ name: "20-day realized vol", values: rv, color: "var(--c2)" }, { name: "Vol-target exposure (× equity, capped 2)", values: rv.map((v) => Math.min(2, target / 100 / v)), color: "var(--c1)" }]} yFormat={(v) => v.toFixed(2)} />
      </ChartCard>
      <Callout>Volatility targeting does not create an edge — it reshapes risk. It tends to cut exposure in turbulent periods (which often contain crashes) and raise it in calm ones (which can precede shocks). Combine it with a strategy that has an edge, and cap leverage. Try the <a href="#/backtest?strategy=vol_target_trend">Volatility-Targeted Trend</a> strategy in the lab.</Callout>
    </div>
  );
}

function PairsModule() {
  const [a, setA] = useState("syn-coint-a");
  const [b, setB] = useState("syn-coint-b");
  const [cfg, setCfg] = useState<PairsConfig>({ lookback: 60, entryZ: 2, exitZ: 0.5, stopZ: 4, capital: 10000, grossLeverage: 1, feeBps: 5, slippageBps: 5, borrowPct: 3 });
  const A0 = getDataset(a)!;
  const B0 = getDataset(b)!;
  const { A, B } = useMemo(() => alignPair(A0.bars, B0.bars), [a, b]);
  const bpy = barsPerYear({ bars: A });
  const diag = useMemo(() => (A.length > 100 ? pairDiagnostics(A, B) : null), [A, B]);
  const res = useMemo(() => (A.length > cfg.lookback + 20 ? runPairs(A, B, cfg, bpy) : null), [A, B, JSON.stringify(cfg)]);
  const set = (k: keyof PairsConfig, v: number) => setCfg({ ...cfg, [k]: v });
  const times = A.map((x) => x.t);
  const [tab, setTab] = useState<"spread" | "equity" | "scatter">("spread");
  return (
    <div className="stack">
      <PageHead eyebrow="Statistical arbitrage" title="Pairs Trading" desc="Two assets whose prices share a long-run equilibrium (cointegration) can be traded as a spread: buy the cheap leg, short the rich leg, and wait for the gap to close. Correlation alone is not enough." />
      <div className="grid g2">
        <div className="card">
          <div className="form-grid">
            <Field label="Leg A (dependent)"><DatasetSelect value={a} onChange={setA} /></Field>
            <Field label="Leg B (hedge)"><DatasetSelect value={b} onChange={setB} /></Field>
          </div>
          <div className="row mt-s">
            <button className="btn sm" onClick={() => { setA("syn-coint-a"); setB("syn-coint-b"); }}>Load cointegrated pair</button>
            <button className="btn sm" onClick={() => { setA("syn-nocoint-a"); setB("syn-nocoint-b"); }}>Load correlated-only pair</button>
          </div>
          <div className="form-grid mt">
            <Field label="Lookback (hedge ratio & z)"><NumberInput value={cfg.lookback} min={20} max={500} onChange={(v) => set("lookback", Math.round(v))} /></Field>
            <Field label="Entry |z|"><NumberInput value={cfg.entryZ} min={0.5} max={5} step={0.1} onChange={(v) => set("entryZ", v)} /></Field>
            <Field label="Exit |z|"><NumberInput value={cfg.exitZ} min={0} max={3} step={0.1} onChange={(v) => set("exitZ", v)} /></Field>
            <Field label="Stop |z| (divergence)"><NumberInput value={cfg.stopZ} min={1} max={10} step={0.5} onChange={(v) => set("stopZ", v)} /></Field>
            <Field label="Gross leverage ×"><NumberInput value={cfg.grossLeverage} min={0.2} max={5} step={0.1} onChange={(v) => set("grossLeverage", v)} /></Field>
            <Field label="Fee + slippage (bps each)"><NumberInput value={cfg.feeBps} min={0} max={50} onChange={(v) => setCfg({ ...cfg, feeBps: v, slippageBps: v })} /></Field>
          </div>
        </div>
        <div className="card">
          <h3>Is this pair cointegrated?</h3>
          {!diag ? <div className="muted mt">Not enough overlapping data.</div> : (
            <>
              <table className="tbl static mt">
                <tbody>
                  <tr><td>Price correlation</td><td>{num(diag.priceCorr)}</td></tr>
                  <tr><td>Return correlation</td><td>{num(diag.returnCorr)}</td></tr>
                  <tr><td>Engle–Granger ADF t-stat (formation: first {diag.formationBars} bars)</td><td><b>{num(diag.formation.adfT)}</b> {diag.formation.cointegratedAt ? <span className="badge pos">cointegrated at {diag.formation.cointegratedAt}</span> : <span className="badge neg">not cointegrated</span>}</td></tr>
                  <tr><td>Critical values (1% / 5% / 10%)</td><td>{EG_CRIT["1%"]} / {EG_CRIT["5%"]} / {EG_CRIT["10%"]}</td></tr>
                  <tr><td>Hedge ratio β (formation OLS)</td><td>{num(diag.formation.hedgeRatio, 3)}</td></tr>
                  <tr><td>Spread half-life</td><td>{Number.isFinite(diag.formation.halfLife) ? `${num(diag.formation.halfLife, 1)} bars` : "∞ (no reversion)"}</td></tr>
                  <tr><td>Full-sample ADF t-stat</td><td>{num(diag.full.adfT)} <span className="tiny muted">(uses future data — for reference only)</span></td></tr>
                </tbody>
              </table>
              <Callout kind={diag.formation.cointegratedAt ? "ok" : "warn"}>{diag.formation.cointegratedAt ? "The residual spread is stationary in the formation period. That does not guarantee it stays stationary." : "The spread looks like a random walk. Mean-reversion trades on it are bets with no statistical anchor — even if the prices are highly correlated."}</Callout>
            </>
          )}
        </div>
      </div>
      {res && (
        <>
          <div className="grid g6">
            <Metric sm label="Total return" value={spct(res.metrics.totalReturn)} tone={tone(res.metrics.totalReturn)} />
            <Metric sm label="CAGR" value={pct(res.metrics.cagr)} />
            <Metric sm label="Sharpe" value={num(res.metrics.sharpe)} />
            <Metric sm label="Max DD" value={pct(res.metrics.maxDrawdown)} />
            <Metric sm label="Trades / win rate" value={`${res.metrics.trades} / ${pct(res.metrics.winRate, 0)}`} />
            <Metric sm label="Divergence stops" value={res.metrics.stops} sub={`fees ${money(res.fees)}`} />
          </div>
          <div className="card">
            <Tabs value={tab} onChange={setTab} tabs={[{ id: "spread", label: "Spread z-score" }, { id: "equity", label: "Equity" }, { id: "scatter", label: "Price scatter" }]} />
            {tab === "spread" && <LineChart times={times} series={[{ name: "z-score (rolling)", values: res.z, color: "var(--c1)", width: 1.2 }]} refLines={[{ y: cfg.entryZ, label: "short spread" }, { y: -cfg.entryZ, label: "long spread" }, { y: cfg.stopZ, color: "var(--neg)" }, { y: -cfg.stopZ, color: "var(--neg)" }]} zeroLine yFormat={(v) => v.toFixed(1)} />}
            {tab === "equity" && <LineChart times={res.times} series={[{ name: "Pairs strategy", values: res.equity }]} yFormat={(v) => money(v)} />}
            {tab === "scatter" && <Scatter points={A.map((x, i) => [B[i].c, x.c])} xLabel={`${B0.symbol} price`} yLabel={`${A0.symbol} price`} fit={diag ? { a: diag.full.intercept, b: diag.full.hedgeRatio } : undefined} />}
          </div>
          <Callout><b>Risks:</b> the relationship can break permanently (mergers, regulation, business changes), so spreads that "can't" diverge further sometimes do. Shorting has borrow costs and recall risk. Hedge ratios estimated on past data are themselves noisy. With real data, also beware of testing hundreds of pairs and keeping the ones that passed — that is multiple testing.</Callout>
        </>
      )}
    </div>
  );
}

function PortfolioModule() {
  const all = useDatasets().filter((d) => d.timeframe === "1d" && d.provenance.kind === "synthetic" && !d.id.includes("coint"));
  const [ids, setIds] = useState<string[]>(["syn-index", "syn-bond", "syn-gold"]);
  const [cfg, setCfg] = useState<PortfolioConfig>({ scheme: "inverse_vol", custom: [60, 40, 0, 0, 0, 0], rebalance: "monthly", volLookback: 60, feeBps: 5, capital: 100000 });
  const ds = ids.map((i) => getDataset(i)!).filter(Boolean);
  const bpy = 252;
  const res = useMemo(() => (ds.length >= 2 ? simulatePortfolio(ds, cfg, bpy) : null), [ids.join(), JSON.stringify(cfg)]);
  const toggle = (id: string) => setIds(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(0, 6));
  const singles = useMemo(() => (res ? ds.map((d) => simulatePortfolio([d, d], { ...cfg, scheme: "equal", rebalance: "none" }, bpy)) : []), [res]);
  return (
    <div className="stack">
      <PageHead eyebrow="Portfolio" title="Portfolio Simulator" desc="Diversification is the closest thing to a free lunch: combining assets (or strategies) that are not perfectly correlated lowers portfolio volatility without proportionally lowering return." />
      <div className="grid g2">
        <div className="card">
          <h3>Assets</h3>
          <div className="pill-list mt-s">
            {all.map((d) => <button key={d.id} className={`btn sm ${ids.includes(d.id) ? "primary" : ""}`} onClick={() => toggle(d.id)}>{d.symbol}</button>)}
          </div>
          <div className="tiny muted mt-s">Mixing 24/7 and weekday assets aligns on common dates only. Only synthetic daily assets are offered here so dates align; all are generated data.</div>
          <div className="form-grid mt">
            <Field label="Weighting">
              <select className="select" value={cfg.scheme} onChange={(e) => setCfg({ ...cfg, scheme: e.target.value as any })}>
                <option value="equal">Equal weight</option><option value="inverse_vol">Inverse volatility (naive risk parity)</option>
                <option value="min_var_2">Minimum variance (2 assets) / inverse variance</option><option value="custom">Custom weights</option>
              </select>
            </Field>
            <Field label="Rebalance"><select className="select" value={cfg.rebalance} onChange={(e) => setCfg({ ...cfg, rebalance: e.target.value as any })}><option value="none">Never (buy & hold)</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select></Field>
            <Field label="Vol lookback (bars)"><NumberInput value={cfg.volLookback} min={10} max={500} onChange={(v) => setCfg({ ...cfg, volLookback: Math.round(v) })} /></Field>
            <Field label="Fee (bps of traded)"><NumberInput value={cfg.feeBps} min={0} max={100} onChange={(v) => setCfg({ ...cfg, feeBps: v })} /></Field>
          </div>
          {cfg.scheme === "custom" && (
            <div className="form-grid mt">
              {ds.map((d, i) => <Field key={d.id} label={`${d.symbol} weight %`}><NumberInput value={cfg.custom[i] ?? 0} min={0} max={100} onChange={(v) => { const c = [...cfg.custom]; c[i] = v; setCfg({ ...cfg, custom: c }); }} /></Field>)}
            </div>
          )}
        </div>
        {res && (
          <div className="card">
            <h3>Correlation of daily returns</h3>
            <table className="heat mt" style={{ borderCollapse: "collapse" }}>
              <thead><tr><th></th>{ds.map((d) => <th key={d.id}>{d.symbol.replace("SYN-", "")}</th>)}</tr></thead>
              <tbody>{res.corr.map((row, i) => <tr key={i}><th>{ds[i].symbol.replace("SYN-", "")}</th>{row.map((v, j) => <td key={j} style={{ background: v >= 0 ? `rgba(90,169,255,${Math.abs(v) * 0.8})` : `rgba(240,97,109,${Math.abs(v) * 0.8})` }}>{v.toFixed(2)}</td>)}</tr>)}</tbody>
            </table>
            <table className="tbl static mt">
              <thead><tr><th>Asset</th><th>Ann. vol</th><th>Total return</th><th>Final weight</th><th>Risk contribution</th></tr></thead>
              <tbody>{res.assetStats.map((a, i) => <tr key={a.symbol}><td>{a.symbol}</td><td>{pct(a.annVol)}</td><td className={tone(a.total)}>{spct(a.total)}</td><td>{pct(res.weightsHist.at(-1)![i])}</td><td>{pct(res.riskContrib[i])}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
      {res ? (
        <>
          <div className="grid g6">
            <Metric sm label="Total return" value={spct(res.metrics.totalReturn)} tone={tone(res.metrics.totalReturn)} />
            <Metric sm label="CAGR" value={pct(res.metrics.cagr)} />
            <Metric sm label="Volatility" value={pct(res.metrics.annVol)} />
            <Metric sm label="Sharpe" value={num(res.metrics.sharpe)} />
            <Metric sm label="Max drawdown" value={pct(res.metrics.maxDrawdown)} />
            <Metric sm label="Fees / turnover" value={money(res.metrics.fees)} sub={`${num(res.metrics.turnoverAnn, 2)}× per year`} />
          </div>
          <ChartCard title="Portfolio vs individual assets (log scale)">
            <LineChart times={res.times} log series={[{ name: "Portfolio", values: res.equity, color: "var(--text)", width: 2 }, ...singles.map((s, i) => ({ name: ds[i].symbol, values: s.equity, width: 1 }))]} yFormat={(v) => money(v)} />
          </ChartCard>
          <Callout>Equal dollar weights let the most volatile asset dominate portfolio risk (see "risk contribution"). Inverse-volatility weighting moves toward equal risk contributions when correlations are similar. Correlations are unstable and tend to rise in crises — exactly when diversification is needed most.</Callout>
        </>
      ) : <Callout>Select at least two assets.</Callout>}
      <div className="tiny muted">Simplifications: no cash drag, fractional units, fees on traded notional only.</div>
    </div>
  );
}
