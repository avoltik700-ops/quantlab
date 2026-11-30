import { useMemo, useState } from "react";
import { Callout, DatasetInfo, DatasetSelect, download, Field, Metric, navigate, PageHead, ProvenanceBadge, Tabs, toast, useRoute } from "../components/ui";
import { CandleChart, LineChart } from "../components/charts";
import { addDataset, barsPerYear, DEFAULT_DATASET, getDataset, getSaveError, isUserDataset, removeDataset, useDatasets } from "../lib/data/registry";
import { makeDataset, PROVIDER_NOTES, PROVIDERS } from "../lib/data/providers";
import { barsToCSV, inferTimeframe, parseOHLCV, type ValidationReport } from "../lib/data/csv";
import { atr, bollinger, ema, efficiencyRatio, macd, realizedVol, rsi, simpleReturns, sma } from "../lib/indicators";
import { correlation, quantile, std } from "../lib/stats";
import { alignMany } from "../lib/portfolio";
import { setState, useApp } from "../store/store";
import { date, num, pct, price, spct, tone } from "../lib/format";
import type { Bar, Dataset } from "../lib/types";

type Tab = "chart" | "fetch" | "upload" | "compare" | "sources";

export default function MarketExplorer() {
  const route = useRoute();
  const [tab, setTab] = useState<Tab>((route.params.get("tab") as Tab) ?? "chart");
  const [dsId, setDsId] = useState(route.params.get("dataset") ?? DEFAULT_DATASET);
  return (
    <div className="page fade-in">
      <PageHead eyebrow="Research" title="Market explorer" desc="Inspect price data, indicators and regimes; fetch real historical crypto data or upload your own CSV; compare assets. Every dataset shows where it came from." />
      <Tabs tabs={[{ id: "chart", label: "Chart & stats" }, { id: "fetch", label: "Fetch real data" }, { id: "upload", label: "Upload CSV" }, { id: "compare", label: "Compare & correlation" }, { id: "sources", label: "Data sources" }]} value={tab} onChange={setTab} />
      {tab === "chart" && <ChartTab dsId={dsId} setDsId={setDsId} />}
      {tab === "fetch" && <FetchTab onLoaded={(id) => { setDsId(id); setTab("chart"); }} />}
      {tab === "upload" && <UploadTab onLoaded={(id) => { setDsId(id); setTab("chart"); }} />}
      {tab === "compare" && <CompareTab />}
      {tab === "sources" && <SourcesTab />}
    </div>
  );
}

const IND = ["SMA 20", "SMA 50", "SMA 200", "EMA 21", "Bollinger", "RSI", "MACD", "ATR %"] as const;
type Ind = (typeof IND)[number];

function regimeOf(bars: Bar[], bpy: number) {
  const c = bars.map((b) => b.c);
  const s200 = sma(c, Math.min(200, Math.floor(c.length / 3)));
  const vol = realizedVol(c, 20, bpy);
  const er = efficiencyRatio(c, 20);
  const i = c.length - 1;
  const finiteVol = vol.filter(Number.isFinite);
  const volPct = finiteVol.filter((v) => v <= vol[i]).length / Math.max(1, finiteVol.length);
  return {
    trend: Number.isFinite(s200[i]) ? (c[i] > s200[i] ? "Above long-term average (uptrend bias)" : "Below long-term average (downtrend bias)") : "Not enough data",
    up: c[i] > s200[i],
    vol: vol[i], volPct,
    er: er[i],
    character: er[i] > 0.35 ? "Directional / trending" : er[i] < 0.15 ? "Choppy / range-bound" : "Mixed",
  };
}

function ChartTab({ dsId, setDsId }: { dsId: string; setDsId: (id: string) => void }) {
  const all = useDatasets();
  const ds = getDataset(dsId) ?? all[0];
  const watch = useApp((s) => s.watchlist);
  const [ind, setInd] = useState<Ind[]>(["SMA 50", "SMA 200"]);
  const bars = ds.bars;
  const bpy = barsPerYear(ds);
  const c = useMemo(() => bars.map((b) => b.c), [bars]);
  const has = (x: Ind) => ind.includes(x);
  const overlays = useMemo(() => {
    const o: { name: string; values: number[]; color?: string; dashed?: boolean }[] = [];
    if (has("SMA 20")) o.push({ name: "SMA 20", values: sma(c, 20) });
    if (has("SMA 50")) o.push({ name: "SMA 50", values: sma(c, 50) });
    if (has("SMA 200")) o.push({ name: "SMA 200", values: sma(c, 200) });
    if (has("EMA 21")) o.push({ name: "EMA 21", values: ema(c, 21), dashed: true });
    if (has("Bollinger")) { const b = bollinger(c, 20, 2); o.push({ name: "BB upper", values: b.upper, color: "var(--c5)", dashed: true }, { name: "BB lower", values: b.lower, color: "var(--c5)", dashed: true }); }
    return o;
  }, [c, ind]); // eslint-disable-line react-hooks/exhaustive-deps
  const lower = useMemo(() => {
    const l: { name: string; values: number[]; color?: string; refLines?: number[] }[] = [];
    if (has("RSI")) l.push({ name: "RSI 14", values: rsi(c, 14), refLines: [30, 70] });
    if (has("MACD")) { const m = macd(c); l.push({ name: "MACD hist", values: m.hist, refLines: [0] }); }
    if (has("ATR %")) { const a = atr(bars, 14); l.push({ name: "ATR % of price", values: a.map((v, i) => (v / c[i]) * 100) }); }
    return l;
  }, [c, bars, ind]); // eslint-disable-line react-hooks/exhaustive-deps
  const rets = simpleReturns(c).filter(Number.isFinite);
  let peak = -Infinity, mdd = 0;
  for (const v of c) { peak = Math.max(peak, v); mdd = Math.max(mdd, 1 - v / peak); }
  const reg = regimeOf(bars, bpy);
  const starred = watch.includes(ds.id);
  const toggleWatch = () => setState((s) => ({ ...s, watchlist: starred ? s.watchlist.filter((x) => x !== ds.id) : [...s.watchlist, ds.id] }));
  return (
    <div className="side-layout">
      <div className="stack sticky">
        <div className="card stack">
          <Field label="Dataset"><DatasetSelect value={ds.id} onChange={setDsId} /></Field>
          <DatasetInfo ds={ds} />
          <div className="row">
            <button className="btn sm" onClick={toggleWatch}>{starred ? "★ In watchlist" : "☆ Add to watchlist"}</button>
            <button className="btn sm ghost" onClick={() => download(`${ds.symbol}_${ds.timeframe}.csv`, barsToCSV(bars), "text/csv")}>Export CSV</button>
            {isUserDataset(ds.id) && <button className="btn sm danger" onClick={() => { if (confirm(`Remove ${ds.symbol} from this browser?`)) { removeDataset(ds.id); setDsId(DEFAULT_DATASET); } }}>Remove</button>}
          </div>
          <div className="row">
            <button className="btn sm primary" onClick={() => navigate("backtest", { dataset: ds.id })}>Backtest on this data</button>
          </div>
        </div>
        <div className="card">
          <div className="eyebrow">Indicators</div>
          <div className="pill-list">{IND.map((x) => <button key={x} className={`btn sm ${has(x) ? "primary" : "ghost"}`} onClick={() => setInd(has(x) ? ind.filter((y) => y !== x) : [...ind, x])}>{x}</button>)}</div>
        </div>
        <div className="card">
          <div className="eyebrow">Watchlist</div>
          {watch.map((id) => { const d = getDataset(id); if (!d) return null; const l = d.bars[d.bars.length - 1], p = d.bars[d.bars.length - 2]; return (
            <div key={id} className={`list-item ${id === ds.id ? "on" : ""}`} onClick={() => setDsId(id)}>
              <b className="small">{d.symbol}</b><ProvenanceBadge ds={d} /><span className="spacer" />
              <span className="mono small">{price(l.c)}</span><span className={`mono small ${tone(l.c - p.c)}`}>{spct(l.c / p.c - 1)}</span>
            </div>); })}
          {!watch.length && <div className="muted small">Empty.</div>}
        </div>
      </div>
      <div className="stack">
        <div className="grid g4">
          <Metric label="Last close" value={price(c[c.length - 1])} sub={date(bars[bars.length - 1].t)} />
          <Metric label="Total change" value={spct(c[c.length - 1] / c[0] - 1)} tone={tone(c[c.length - 1] - c[0])} sub={`${date(bars[0].t)} → ${date(bars[bars.length - 1].t)}`} />
          <Metric label="Annualized volatility" value={pct(std(rets) * Math.sqrt(bpy))} sub={`${num(bpy, 0)} bars/year`} />
          <Metric label="Max drawdown" value={pct(mdd)} tone="neg" />
        </div>
        <div className="card">
          <CandleChart bars={bars} overlays={overlays} lower={lower} height={420} initialWindow={250} />
          <div className="small muted">Scroll to zoom · drag to pan · hover for OHLC. {ds.provenance.kind === "synthetic" && <b className="warn-t">Synthetic data — not a real market.</b>}</div>
        </div>
        <div className="grid g3">
          <div className="card"><div className="eyebrow">Trend regime</div><b className={reg.up ? "pos" : "neg"}>{reg.trend}</b><div className="small muted">Close vs 200-bar SMA</div></div>
          <div className="card"><div className="eyebrow">Volatility regime</div><b>{pct(reg.vol)}</b> annualized <span className="muted small">— higher than {pct(reg.volPct, 0)} of history</span><div className="small muted">20-bar realized volatility</div></div>
          <div className="card"><div className="eyebrow">Market character</div><b>{reg.character}</b><div className="small muted">20-bar efficiency ratio {num(reg.er)}</div></div>
        </div>
        <Callout>Regime labels describe the <i>recent past</i>. They are not forecasts. <a href="#/validation">Use the Validation Lab</a> to see how strategies performed in each regime.</Callout>
      </div>
    </div>
  );
}

function FetchTab({ onLoaded }: { onLoaded: (id: string) => void }) {
  const [pid, setPid] = useState(PROVIDERS[0].id);
  const prov = PROVIDERS.find((p) => p.id === pid)!;
  const [symbol, setSymbol] = useState(prov.exampleSymbols[0]);
  const [interval, setInterval] = useState("1d");
  const [start, setStart] = useState(new Date(Date.now() - 4 * 365 * 86400000).toISOString().slice(0, 10));
  const [end, setEnd] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [err, setErr] = useState("");
  const go = async () => {
    setErr(""); setBusy(true); setProgress(0);
    try {
      const s = Date.parse(start + "T00:00:00Z"), e = Math.min(Date.now(), Date.parse(end + "T23:59:59Z"));
      if (!(s < e)) throw new Error("Start date must be before end date.");
      if (!/^[A-Za-z0-9-]{3,20}$/.test(symbol)) throw new Error("Symbol looks invalid. Examples: " + prov.exampleSymbols.join(", "));
      const bars = await prov.fetch({ symbol, interval, start: s, end: e }, setProgress);
      if (bars.length < 30) throw new Error(`Only ${bars.length} bars returned — check the symbol and date range.`);
      const ds = makeDataset(prov, symbol, interval, bars);
      addDataset(ds);
      const se = getSaveError();
      toast(`Loaded ${bars.length} real ${interval} bars for ${ds.symbol}${se ? " (session only: storage full)" : ""}.`);
      onLoaded(ds.id);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid g2">
      <div className="card stack">
        <Field label="Provider">
          <select className="select" value={pid} onChange={(e) => { setPid(e.target.value); const p = PROVIDERS.find((x) => x.id === e.target.value)!; setSymbol(p.exampleSymbols[0]); if (!p.intervals.includes(interval)) setInterval(p.intervals[p.intervals.length - 1]); }}>
            {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <div className="form-grid">
          <Field label="Symbol"><input className="input" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} list="sym-ex" /></Field>
          <datalist id="sym-ex">{prov.exampleSymbols.map((s) => <option key={s} value={s} />)}</datalist>
          <Field label="Interval"><select className="select" value={interval} onChange={(e) => setInterval(e.target.value)}>{prov.intervals.map((i) => <option key={i}>{i}</option>)}</select></Field>
          <Field label="Start (UTC)"><input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="End (UTC)"><input className="input" type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        <button className="btn primary" disabled={busy} onClick={go}>{busy ? <><span className="spinner" /> Fetching… {progress} bars</> : "Fetch historical data"}</button>
        {err && <Callout kind="bad" title="Could not load data.">{err} You can always download a CSV from a source you have access to and use “Upload CSV”.</Callout>}
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>{prov.name}</h3>
        <p className="small"><b>Markets:</b> {prov.markets}</p>
        <p className="small"><b>Limitations:</b> {prov.limitations}</p>
        <Callout>Requests go directly from your browser to the provider’s public endpoint. No API key is used or stored. Fetched data is labelled <span className="badge hist">REAL · HISTORICAL</span> with the source and fetch time; it is historical, not a live feed.</Callout>
      </div>
    </div>
  );
}

function UploadTab({ onLoaded }: { onLoaded: (id: string) => void }) {
  const [text, setText] = useState("");
  const [fname, setFname] = useState("");
  const [symbol, setSymbol] = useState("");
  const [market, setMarket] = useState<Dataset["market"]>("equity");
  const parsed = useMemo(() => (text ? parseOHLCV(text) : null), [text]);
  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) return toast("File too large (25 MB max).");
    setFname(f.name);
    setSymbol(f.name.replace(/\.(csv|txt)$/i, "").toUpperCase().slice(0, 20));
    setText(await f.text());
  };
  const save = () => {
    if (!parsed || parsed.report.errors.length) return;
    const id = `upload:${symbol || "DATA"}:${Date.now().toString(36)}`;
    const ds: Dataset = {
      id, symbol: symbol || "UPLOAD", name: `${symbol || "Upload"} · ${fname}`, market, timeframe: inferTimeframe(parsed.bars), bars: parsed.bars,
      provenance: { kind: "uploaded", source: `CSV upload: ${fname}`, obtainedAt: new Date().toISOString(), notes: `User-uploaded file. QuantLab cannot verify its accuracy, adjustments or licensing. Validation: ${parsed.report.rowsKept}/${parsed.report.rowsRead} rows kept.`, latency: "user supplied" },
    };
    addDataset(ds);
    toast(`Saved ${ds.bars.length} bars as ${ds.symbol}${getSaveError() ? " (session only: storage full)" : ""}.`);
    onLoaded(id);
  };
  return (
    <div className="grid g2">
      <div className="card stack">
        <Field label="CSV file (columns: date/timestamp, open, high, low, close, volume)">
          <input className="input" type="file" accept=".csv,.txt,text/csv" onChange={(e) => onFile(e.target.files?.[0])} />
        </Field>
        <div className="form-grid">
          <Field label="Symbol / name"><input className="input" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} /></Field>
          <Field label="Market"><select className="select" value={market} onChange={(e) => setMarket(e.target.value as Dataset["market"])}>{(["equity", "crypto", "fx", "other"] as const).map((m) => <option key={m}>{m}</option>)}</select></Field>
        </div>
        <div className="small muted">Accepted: ISO dates, “YYYY-MM-DD HH:MM”, epoch seconds or milliseconds; comma, semicolon or tab separated; header names like Date/Open/High/Low/Close/Adj Close/Volume. Volume is optional. The file is parsed locally and never uploaded to a server.</div>
        {parsed && <button className="btn primary" disabled={!!parsed.report.errors.length} onClick={save}>Save dataset ({parsed.bars.length} bars)</button>}
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Validation report</h3>
        {!parsed ? <div className="muted small">Choose a file to see its validation report.</div> : <Report r={parsed.report} bars={parsed.bars} />}
      </div>
    </div>
  );
}

function Report({ r, bars }: { r: ValidationReport; bars: Bar[] }) {
  return (
    <div className="stack">
      <div className="metrics-table">
        {[["Rows read", r.rowsRead], ["Rows kept", r.rowsKept], ["Missing values dropped", r.missingDropped], ["Duplicate timestamps dropped", r.duplicatesDropped], ["Invalid prices dropped", r.invalidPriceDropped], ["OHLC inconsistencies repaired", r.ohlcRepaired], ["Input was unsorted", r.unsorted ? "yes (sorted)" : "no"]].map(([k, v]) => (
          <div key={String(k)}><div className="k">{k}</div><div className="v">{String(v)}</div></div>
        ))}
      </div>
      {r.errors.map((e, i) => <Callout key={i} kind="bad">{e}</Callout>)}
      {r.warnings.map((w, i) => <Callout key={i} kind="warn">{w}</Callout>)}
      {!r.errors.length && bars.length > 0 && (
        <>
          <div className="small">Range: {date(bars[0].t)} → {date(bars[bars.length - 1].t)} · inferred timeframe {inferTimeframe(bars)}</div>
          <LineChart height={160} legend={false} series={[{ name: "Close", values: bars.map((b) => b.c) }]} xFormat={(i) => date(bars[i].t)} />
          <Callout>Check whether prices are adjusted for splits and dividends. Unadjusted prices create fake crashes on split dates.</Callout>
        </>
      )}
    </div>
  );
}

function CompareTab() {
  const all = useDatasets();
  const watch = useApp((s) => s.watchlist);
  const [sel, setSel] = useState<string[]>(watch.filter((id) => getDataset(id)).slice(0, 4));
  const [win, setWin] = useState(60);
  const ds = sel.map((id) => getDataset(id)).filter(Boolean) as Dataset[];
  const data = useMemo(() => {
    if (ds.length < 2) return null;
    const { times, prices } = alignMany(ds);
    if (times.length < 30) return { times, prices, rets: [], corr: [], roll: [] as number[] };
    const rets = prices.map((p) => p.slice(1).map((v, i) => v / p[i] - 1));
    const corr = rets.map((a) => rets.map((b) => correlation(a, b)));
    const roll = rets[0].map((_, i) => (i < win ? NaN : correlation(rets[0].slice(i - win, i), rets[1].slice(i - win, i))));
    return { times, prices, rets, corr, roll };
  }, [sel.join(","), win]); // eslint-disable-line react-hooks/exhaustive-deps
  const color = (v: number) => (v >= 0 ? `rgba(90,169,255,${Math.abs(v) * 0.85})` : `rgba(240,97,109,${Math.abs(v) * 0.85})`);
  return (
    <div className="stack">
      <div className="card">
        <div className="eyebrow">Choose 2–6 datasets</div>
        <div className="pill-list">{all.map((d) => <button key={d.id} className={`btn sm ${sel.includes(d.id) ? "primary" : "ghost"}`} onClick={() => setSel(sel.includes(d.id) ? sel.filter((x) => x !== d.id) : [...sel, d.id].slice(-6))}>{d.symbol}</button>)}</div>
        {new Set(ds.map((d) => d.provenance.kind)).size > 1 && <Callout kind="warn">You are mixing synthetic and real data. Correlations between them are meaningless — synthetic series are generated independently.</Callout>}
      </div>
      {!data ? <div className="muted">Select at least two datasets.</div> : data.times.length < 30 ? <Callout kind="warn">These datasets share only {data.times.length} timestamps. Correlation needs overlapping periods and the same bar times (e.g. 24/7 crypto vs weekday equities overlap only on weekdays).</Callout> : (
        <>
          <div className="grid g2">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Return correlation matrix</h3>
              <table className="heat"><thead><tr><th></th>{ds.map((d) => <th key={d.id}>{d.symbol}</th>)}</tr></thead>
                <tbody>{ds.map((d, i) => <tr key={d.id}><th>{d.symbol}</th>{data.corr[i].map((v, j) => <td key={j} style={{ background: color(v) }}>{num(v)}</td>)}</tr>)}</tbody></table>
              <div className="small muted mt-s">{data.times.length} common bars, {date(data.times[0])} → {date(data.times[data.times.length - 1])}. Pearson correlation of simple returns.</div>
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Rolling correlation: {ds[0].symbol} vs {ds[1].symbol}</h3>
              <Field label={`Window: ${win} bars`}><input type="range" min={20} max={250} value={win} onChange={(e) => setWin(Number(e.target.value))} /></Field>
              <LineChart height={180} legend={false} series={[{ name: "Rolling ρ", values: data.roll }]} yDomain={[-1, 1]} zeroLine xFormat={(i) => date(data.times[i + 1])} />
              <div className="small muted">Range {num(quantile(data.roll.filter(Number.isFinite), 0.05))} to {num(quantile(data.roll.filter(Number.isFinite), 0.95))} (5th–95th pct). Correlations are unstable — especially in crises.</div>
            </div>
          </div>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Normalized performance (log scale)</h3>
            <LineChart height={260} log series={ds.map((d, i) => ({ name: d.symbol, values: data.prices[i].map((v) => v / data.prices[i][0]) }))} xFormat={(i) => date(data.times[i])} yFormat={(v) => `×${v.toFixed(2)}`} />
          </div>
        </>
      )}
    </div>
  );
}

function SourcesTab() {
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>Data sources and their status</h3>
      <table className="tbl static"><thead><tr><th>Source</th><th>Status</th><th>Notes</th></tr></thead>
        <tbody>{PROVIDER_NOTES.map((p) => <tr key={p.name}><td>{p.name}</td><td><span className={`badge ${p.status === "Implemented" ? "pos" : p.status.startsWith("Via") ? "" : "neg"}`}>{p.status}</span></td><td style={{ whiteSpace: "normal" }} className="small">{p.notes}</td></tr>)}</tbody></table>
      <Callout title="Built-in synthetic datasets:">generated offline with a seeded regime-switching model (trends, ranges, volatility clusters, fat tails). They are always labelled <span className="badge syn">SYNTHETIC</span>. They are perfect for learning mechanics and for testing whether a strategy works on data with known properties — and useless for conclusions about real markets.</Callout>
      <Callout kind="warn" title="No live data:">QuantLab never claims data is live or real-time. Fetched data is historical as of the fetch time shown on each dataset.</Callout>
    </div>
  );
}
