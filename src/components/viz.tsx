import { useMemo, useState, type ReactNode } from "react";
import type { VizId } from "../content/types";
import { BarChart, Histogram, LineChart, Scatter } from "./charts";
import { Seg } from "./ui";
import { mulberry32, normal, fatTail } from "../lib/rng";
import { quickSeries } from "../lib/data/synthetic";
import { bollinger, efficiencyRatio, ema, rsi, sma } from "../lib/indicators";
import { autocorrelation, correlation, kurtosis, mean, ols, quantile, skewness, std } from "../lib/stats";
import { num, pct, spct } from "../lib/format";

/** Interactive teaching widgets embedded in lessons. All data here is simulated and labelled as such. */

function Slider({ label, value, min, max, step, onChange, fmt = (v: number) => String(v) }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <label className="field">
      <span>{label} <b className="mono">{fmt(value)}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
    </label>
  );
}

function Frame({ title, children, note }: { title: string; children: ReactNode; note?: ReactNode }) {
  return (
    <div className="card viz">
      <div className="card-head"><h3>{title}</h3><span className="badge syn">SIMULATED</span></div>
      {children}
      {note && <div className="muted small mt-s">{note}</div>}
    </div>
  );
}

const idx = (n: number) => Array.from({ length: n }, (_, i) => i);

// ---------------------------------------------------------------- order book
function OrderBookViz() {
  const [size, setSize] = useState(600);
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const mid = 100;
  const book = useMemo(() => {
    const r = mulberry32(11);
    const asks = idx(8).map((i) => ({ p: +(mid + 0.02 + i * 0.02).toFixed(2), q: Math.round(80 + r() * 220 + i * 25) }));
    const bids = idx(8).map((i) => ({ p: +(mid - 0.02 - i * 0.02).toFixed(2), q: Math.round(80 + r() * 220 + i * 25) }));
    return { asks, bids };
  }, []);
  const levels = side === "buy" ? book.asks : book.bids;
  let left = size;
  let cost = 0;
  const fills: { p: number; q: number }[] = [];
  for (const l of levels) {
    if (left <= 0) break;
    const q = Math.min(left, l.q);
    fills.push({ p: l.p, q });
    cost += q * l.p;
    left -= q;
  }
  const filled = size - left;
  const avg = filled ? cost / filled : NaN;
  const best = levels[0].p;
  const slip = side === "buy" ? avg / best - 1 : 1 - avg / best;
  const maxQ = Math.max(...book.asks.map((a) => a.q), ...book.bids.map((b) => b.q));
  const row = (l: { p: number; q: number }, kind: "ask" | "bid") => {
    const hit = (kind === "ask" && side === "buy") || (kind === "bid" && side === "sell") ? fills.find((f) => f.p === l.p) : undefined;
    return (
      <div key={kind + l.p} className="ob-row">
        <span className={kind === "ask" ? "neg" : "pos"}>{l.p.toFixed(2)}</span>
        <div className="ob-bar"><div className={kind} style={{ width: `${(l.q / maxQ) * 100}%` }} />{hit && <div className="hit" style={{ width: `${(hit.q / maxQ) * 100}%` }} />}</div>
        <span className="mono">{l.q}</span>
      </div>
    );
  };
  return (
    <Frame title="Order book: walk the book with a market order" note="Highlighted volume is consumed by your order. Larger orders consume deeper levels at worse prices — this is market impact.">
      <div className="grid g2">
        <div>
          <div className="ob">
            {[...book.asks].reverse().map((a) => row(a, "ask"))}
            <div className="ob-mid muted small">mid {mid.toFixed(2)} · spread {(book.asks[0].p - book.bids[0].p).toFixed(2)} ({num(((book.asks[0].p - book.bids[0].p) / mid) * 1e4, 1)} bps)</div>
            {book.bids.map((b) => row(b, "bid"))}
          </div>
        </div>
        <div className="stack">
          <Seg options={[{ id: "buy", label: "Market buy" }, { id: "sell", label: "Market sell" }]} value={side} onChange={setSide} />
          <Slider label="Order size (shares)" value={size} min={50} max={2500} step={50} onChange={setSize} />
          <div className="metrics-table">
            <div><div className="k">Filled</div><div className="v">{filled} / {size}</div></div>
            <div><div className="k">Average fill</div><div className="v">{num(avg, 4)}</div></div>
            <div><div className="k">Best price</div><div className="v">{best.toFixed(2)}</div></div>
            <div><div className="k">Slippage vs best</div><div className={`v ${slip > 0.0005 ? "neg" : ""}`}>{num(slip * 1e4, 1)} bps</div></div>
            <div><div className="k">Levels consumed</div><div className="v">{fills.length}</div></div>
          </div>
          {left > 0 && <div className="callout warn">Not enough visible liquidity: {left} shares unfilled. In a real market the price would move further.</div>}
        </div>
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------- indicators
function IndicatorsViz() {
  const [n, setN] = useState(20);
  const [show, setShow] = useState<"ma" | "bb" | "rsi">("ma");
  const px = useMemo(() => quickSeries(3, 300, 0.0004, 0.015, 0.02), []);
  const s = sma(px, n);
  const e = ema(px, n);
  const bb = bollinger(px, n, 2);
  const r = rsi(px, Math.max(2, Math.round(n / 1.5)));
  return (
    <Frame title="Indicators on a simulated price series" note="Every indicator here uses only past and current bars. Notice how longer windows lag more.">
      <div className="row" style={{ marginBottom: 10 }}>
        <Seg options={[{ id: "ma", label: "SMA vs EMA" }, { id: "bb", label: "Bollinger" }, { id: "rsi", label: "RSI" }]} value={show} onChange={setShow} />
        <div style={{ minWidth: 220, flex: 1 }}><Slider label="Window" value={n} min={5} max={100} step={1} onChange={setN} /></div>
      </div>
      {show === "rsi" ? (
        <>
          <LineChart height={180} series={[{ name: "Price", values: px }]} />
          <LineChart height={140} series={[{ name: "RSI", values: r }]} yDomain={[0, 100]} refLines={[{ y: 70, label: "70" }, { y: 30, label: "30" }]} />
        </>
      ) : show === "bb" ? (
        <LineChart height={280} series={[{ name: "Price", values: px }, { name: "Middle", values: bb.mid, dashed: true }, { name: "Upper", values: bb.upper, color: "var(--c4)" }, { name: "Lower", values: bb.lower, color: "var(--c4)" }]} />
      ) : (
        <LineChart height={280} series={[{ name: "Price", values: px }, { name: `SMA ${n}`, values: s }, { name: `EMA ${n}`, values: e }]} />
      )}
    </Frame>
  );
}

// ---------------------------------------------------------------- compounding
function CompoundingViz() {
  const [mu, setMu] = useState(0.08);
  const [vol, setVol] = useState(0.2);
  const [years, setYears] = useState(30);
  const arith = idx(years + 1).map((y) => Math.pow(1 + mu, y));
  const geo = mu - (vol * vol) / 2;
  const median = idx(years + 1).map((y) => Math.exp(geo * y));
  const losses = [0.1, 0.2, 0.3, 0.5, 0.75, 0.9];
  return (
    <Frame title="Compounding and volatility drag" note="'Typical path' uses the geometric growth rate μ − σ²/2 of a lognormal model. Higher volatility lowers it even with the same average return.">
      <div className="grid g3">
        <Slider label="Average annual return μ" value={mu} min={0} max={0.25} step={0.01} onChange={setMu} fmt={(v) => pct(v, 0)} />
        <Slider label="Volatility σ" value={vol} min={0} max={0.8} step={0.01} onChange={setVol} fmt={(v) => pct(v, 0)} />
        <Slider label="Years" value={years} min={1} max={50} step={1} onChange={setYears} />
      </div>
      <LineChart height={240} log series={[{ name: "Compounding μ each year (no vol)", values: arith }, { name: "Typical path with volatility", values: median }]} yFormat={(v) => `×${v.toFixed(1)}`} xFormat={(i) => `year ${i}`} />
      <div className="row mt-s small"><span>Geometric growth ≈ <b>{pct(geo, 2)}</b>/yr</span><span className="muted">·</span><span>Drag σ²/2 = <b className="neg">{pct((vol * vol) / 2, 2)}</b></span><span className="muted">·</span><span>After {years}y: ×{num(arith[years], 1)} vs ×{num(median[years], 1)}</span></div>
      <table className="tbl mt-s"><thead><tr><th>Loss</th>{losses.map((l) => <th key={l}>−{pct(l, 0)}</th>)}</tr></thead><tbody><tr><td>Gain to recover</td>{losses.map((l) => <td key={l} className="mono">+{pct(1 / (1 - l) - 1, 0)}</td>)}</tr></tbody></table>
    </Frame>
  );
}

// ---------------------------------------------------------------- expected value
function EVViz() {
  const [p, setP] = useState(0.45);
  const [win, setWin] = useState(2);
  const [loss, setLoss] = useState(1);
  const [risk, setRisk] = useState(0.02);
  const [seed, setSeed] = useState(1);
  const ev = p * win - (1 - p) * loss;
  const paths = useMemo(() => {
    const out: number[][] = [];
    for (let k = 0; k < 20; k++) {
      const r = mulberry32(seed * 1000 + k);
      let eq = 1;
      const v = [1];
      for (let t = 0; t < 200; t++) {
        eq *= r() < p ? 1 + risk * win : 1 - risk * loss;
        v.push(eq);
      }
      out.push(v);
    }
    return out;
  }, [p, win, loss, risk, seed]);
  const finals = paths.map((v) => v[v.length - 1]);
  const kelly = Math.max(0, p - (1 - p) / (win / loss));
  return (
    <Frame title="Expected value and bet sizing: 20 simulated traders, 200 trades each" note={`Each trade risks the chosen fraction of equity (1R = that fraction). Growth-optimal (Kelly) risk for these odds ≈ ${pct(kelly * 1, 1)} of equity per R — practitioners use a fraction of it.`}>
      <div className="grid g4">
        <Slider label="Win probability" value={p} min={0.1} max={0.9} step={0.01} onChange={setP} fmt={(v) => pct(v, 0)} />
        <Slider label="Avg win (R)" value={win} min={0.2} max={5} step={0.1} onChange={setWin} />
        <Slider label="Avg loss (R)" value={loss} min={0.2} max={5} step={0.1} onChange={setLoss} />
        <Slider label="Risk per trade" value={risk} min={0.005} max={0.25} step={0.005} onChange={setRisk} fmt={(v) => pct(v, 1)} />
      </div>
      <LineChart height={240} log legend={false} series={paths.map((v, i) => ({ name: `Trader ${i + 1}`, values: v, width: 1 }))} yFormat={(v) => `×${v.toFixed(2)}`} xFormat={(i) => `trade ${i}`} />
      <div className="row small mt-s">
        <span>EV per trade: <b className={ev > 0 ? "pos" : "neg"}>{num(ev, 2)}R</b></span>
        <span>Median final: <b>×{num(quantile(finals, 0.5), 2)}</b></span>
        <span>Losing traders: <b>{finals.filter((f) => f < 1).length}/20</b></span>
        <button className="btn sm ghost" onClick={() => setSeed(seed + 1)}>Re-roll luck</button>
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------- distribution
function DistributionViz() {
  const [df, setDf] = useState(3);
  const [seed, setSeed] = useState(1);
  const { a, b } = useMemo(() => {
    const r = mulberry32(seed);
    const a = idx(5000).map(() => normal(r));
    const r2 = mulberry32(seed + 99);
    const raw = idx(5000).map(() => fatTail(r2, df));
    const s = std(raw);
    return { a, b: raw.map((x) => x / s) };
  }, [df, seed]);
  const bins = (x: number[]) => {
    const lo = -6, hi = 6, k = 48, w = (hi - lo) / k;
    const out = idx(k).map((i) => ({ x0: lo + i * w, x1: lo + (i + 1) * w, count: 0 }));
    for (const v of x) if (v >= lo && v < hi) out[Math.floor((v - lo) / w)].count++;
    return out;
  };
  const beyond = (x: number[], k: number) => x.filter((v) => Math.abs(v) > k).length;
  return (
    <Frame title="Normal vs fat-tailed returns (both scaled to σ = 1)" note="Fat-tailed samples have more tiny moves AND many more extreme moves. A normal model badly underestimates crash frequency.">
      <div className="row">
        <div style={{ flex: 1, minWidth: 220 }}><Slider label="Tail heaviness (Student-t degrees of freedom; lower = fatter)" value={df} min={2.5} max={30} step={0.5} onChange={setDf} /></div>
        <button className="btn sm ghost" onClick={() => setSeed(seed + 1)}>New sample</button>
      </div>
      <div className="grid g2">
        <div><div className="small muted">Normal</div><Histogram bins={bins(a)} height={170} /></div>
        <div><div className="small muted">Fat-tailed (t, df={df})</div><Histogram bins={bins(b)} height={170} /></div>
      </div>
      <table className="tbl mt-s">
        <thead><tr><th></th><th>Skew</th><th>Excess kurtosis</th><th>|move| &gt; 3σ</th><th>|move| &gt; 5σ</th></tr></thead>
        <tbody>
          <tr><td>Normal</td><td className="mono">{num(skewness(a))}</td><td className="mono">{num(kurtosis(a))}</td><td className="mono">{beyond(a, 3)}</td><td className="mono">{beyond(a, 5)}</td></tr>
          <tr><td>Fat-tailed</td><td className="mono">{num(skewness(b))}</td><td className="mono">{num(kurtosis(b))}</td><td className="mono">{beyond(b, 3)}</td><td className="mono">{beyond(b, 5)}</td></tr>
        </tbody>
      </table>
    </Frame>
  );
}

// ---------------------------------------------------------------- correlation
function CorrelationViz() {
  const [rho, setRho] = useState(0.5);
  const [w, setW] = useState(0.5);
  const pts = useMemo(() => {
    const r = mulberry32(5);
    return idx(300).map(() => {
      const z1 = normal(r), z2 = normal(r);
      return [z1, rho * z1 + Math.sqrt(1 - rho * rho) * z2] as [number, number];
    });
  }, [rho]);
  const fit = ols(pts.map((p) => p[0]), pts.map((p) => p[1]));
  const s1 = 0.2, s2 = 0.2;
  const pv = Math.sqrt(w * w * s1 * s1 + (1 - w) * (1 - w) * s2 * s2 + 2 * w * (1 - w) * rho * s1 * s2);
  const curve = idx(21).map((i) => {
    const r = -1 + i * 0.1;
    return Math.sqrt(0.25 * s1 * s1 + 0.25 * s2 * s2 + 2 * 0.25 * r * s1 * s2);
  });
  return (
    <Frame title="Correlation and diversification" note="Two assets each with 20% volatility. Lower correlation → lower portfolio volatility for the same weights.">
      <div className="grid g2">
        <Slider label="Correlation ρ" value={rho} min={-0.95} max={0.95} step={0.05} onChange={setRho} fmt={(v) => v.toFixed(2)} />
        <Slider label="Weight in asset A" value={w} min={0} max={1} step={0.05} onChange={setW} fmt={(v) => pct(v, 0)} />
      </div>
      <div className="grid g2">
        <div><Scatter points={pts} height={220} xLabel="Asset A return (z)" yLabel="Asset B return (z)" fit={{ a: fit.a, b: fit.b }} /><div className="small muted">Sample ρ = {num(correlation(pts.map((p) => p[0]), pts.map((p) => p[1])))}, slope = {num(fit.b)}</div></div>
        <div>
          <BarChart labels={idx(21).map((i) => (-1 + i * 0.1).toFixed(1))} values={curve} height={220} format={(v) => pct(v, 1)} highlight={Math.round((rho + 1) * 10)} />
          <div className="small muted">50/50 portfolio volatility by correlation. At your settings: <b>{pct(pv, 1)}</b></div>
        </div>
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------- sampling
function SamplingViz() {
  const [trueSR, setTrueSR] = useState(0.5);
  const [years, setYears] = useState(5);
  const sims = useMemo(() => {
    const r = mulberry32(17);
    const out: number[] = [];
    const n = Math.round(years * 252);
    const mu = trueSR / Math.sqrt(252) * 0.01, sd = 0.01;
    for (let k = 0; k < 400; k++) {
      let s = 0, s2 = 0;
      for (let t = 0; t < n; t++) {
        const x = mu + sd * normal(r);
        s += x; s2 += x * x;
      }
      const m = s / n;
      const v = s2 / n - m * m;
      out.push((m / Math.sqrt(v)) * Math.sqrt(252));
    }
    return out;
  }, [trueSR, years]);
  const lo = quantile(sims, 0.025), hi = quantile(sims, 0.975);
  const bins = (() => {
    const a = -2.5, b = 3.5, k = 40, w = (b - a) / k;
    const out = idx(k).map((i) => ({ x0: a + i * w, x1: a + (i + 1) * w, count: 0 }));
    for (const v of sims) if (v >= a && v < b) out[Math.floor((v - a) / w)].count++;
    return out;
  })();
  return (
    <Frame title="How noisy is a measured Sharpe ratio? 400 simulated backtests" note="Every simulated backtest uses the SAME true strategy. The spread of measured Sharpe ratios is pure sampling luck.">
      <div className="grid g2">
        <Slider label="True Sharpe ratio" value={trueSR} min={0} max={2} step={0.1} onChange={setTrueSR} />
        <Slider label="Backtest length (years)" value={years} min={1} max={30} step={1} onChange={setYears} />
      </div>
      <Histogram bins={bins} height={200} markers={[{ x: trueSR, label: "true", color: "var(--accent)" }, { x: 0, label: "0", color: "var(--muted)" }]} />
      <div className="row small mt-s">
        <span>95% of measured Sharpes fall in <b>[{num(lo)}, {num(hi)}]</b></span>
        <span>Backtests showing Sharpe &lt; 0: <b>{pct(sims.filter((s) => s < 0).length / sims.length, 0)}</b></span>
        <span>Theory: SE ≈ 1/√years = {num(1 / Math.sqrt(years))}</span>
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------- random walk
function RandomWalkViz() {
  const [seed, setSeed] = useState(1);
  const [drift, setDrift] = useState(0);
  const paths = useMemo(() => idx(12).map((k) => {
    const r = mulberry32(seed * 100 + k);
    let p = 100;
    const v = [p];
    for (let t = 0; t < 250; t++) { p *= Math.exp(drift / 252 - 0.0002 + 0.02 * normal(r)); v.push(p); }
    return v;
  }), [seed, drift]);
  return (
    <Frame title="Random walks: patterns from pure noise" note="These paths have no memory — yet many show 'trends', 'support levels' and 'double tops'. Your eyes find patterns in randomness.">
      <div className="row">
        <div style={{ flex: 1, minWidth: 220 }}><Slider label="Annual drift" value={drift} min={-0.3} max={0.3} step={0.05} onChange={setDrift} fmt={(v) => spct(v, 0)} /></div>
        <button className="btn sm" onClick={() => setSeed(seed + 1)}>Generate new paths</button>
      </div>
      <LineChart height={260} legend={false} series={paths.map((v, i) => ({ name: `Path ${i + 1}`, values: v, width: 1.2 }))} />
    </Frame>
  );
}

// ---------------------------------------------------------------- ACF / AR(1)
function ACFViz() {
  const [phi, setPhi] = useState(0.9);
  const x = useMemo(() => {
    const r = mulberry32(23);
    let v = 0;
    return idx(500).map(() => (v = phi * v + normal(r)));
  }, [phi]);
  const acf = idx(20).map((k) => autocorrelation(x, k + 1));
  const hl = phi > 0 && phi < 1 ? Math.log(0.5) / Math.log(phi) : NaN;
  return (
    <Frame title="AR(1) process: persistence, autocorrelation and half-life" note="φ near 1 → slow mean reversion (close to a random walk). φ < 0 → the series flips sign — fast oscillation.">
      <Slider label="AR coefficient φ" value={phi} min={-0.9} max={0.995} step={0.005} onChange={setPhi} fmt={(v) => v.toFixed(3)} />
      <div className="grid g2">
        <LineChart height={200} series={[{ name: "x", values: x }]} zeroLine legend={false} />
        <BarChart labels={idx(20).map((k) => String(k + 1))} values={acf} height={200} format={(v) => v.toFixed(2)} />
      </div>
      <div className="small mt-s">Half-life: <b>{Number.isFinite(hl) ? `${num(hl, 1)} bars` : "n/a"}</b> · lag-1 sample autocorrelation {num(acf[0])}</div>
    </Frame>
  );
}

// ---------------------------------------------------------------- trend vs range
function TrendRangeViz() {
  const [n, setN] = useState(20);
  const trend = useMemo(() => quickSeries(8, 300, 0.0015, 0.012, 0), []);
  const range = useMemo(() => quickSeries(9, 300, 0, 0.012, 0.08), []);
  const er1 = efficiencyRatio(trend, n), er2 = efficiencyRatio(range, n);
  return (
    <Frame title="Trending vs range-bound markets" note="Efficiency ratio = |net move| / sum of |bar moves| over the window. Near 1 = directional; near 0 = choppy.">
      <Slider label="Window" value={n} min={5} max={60} step={1} onChange={setN} />
      <div className="grid g2">
        <div><div className="small muted">Trending (drift, no reversion)</div><LineChart height={170} series={[{ name: "Price", values: trend }, { name: "SMA", values: sma(trend, n), dashed: true }]} legend={false} /><LineChart height={90} series={[{ name: "ER", values: er1 }]} yDomain={[0, 1]} legend={false} /></div>
        <div><div className="small muted">Range-bound (mean reverting)</div><LineChart height={170} series={[{ name: "Price", values: range }, { name: "SMA", values: sma(range, n), dashed: true }]} legend={false} /><LineChart height={90} series={[{ name: "ER", values: er2 }]} yDomain={[0, 1]} legend={false} /></div>
      </div>
      <div className="small mt-s">Average efficiency ratio — trending: <b>{num(mean(er1.filter(Number.isFinite)))}</b>, range: <b>{num(mean(er2.filter(Number.isFinite)))}</b></div>
    </Frame>
  );
}

// ---------------------------------------------------------------- log returns
function LogReturnsViz() {
  const [move, setMove] = useState(0.2);
  const xs = idx(81).map((i) => -0.8 + i * 0.025);
  const simple = xs;
  const logr = xs.map((x) => Math.log(1 + x));
  return (
    <Frame title="Simple vs log returns" note="They agree for small moves and diverge for large ones. A −100% simple return is −∞ in log terms (total loss).">
      <Slider label="Price change" value={move} min={-0.8} max={1.2} step={0.01} onChange={setMove} fmt={(v) => spct(v, 0)} />
      <LineChart height={220} series={[{ name: "Simple return", values: simple }, { name: "Log return", values: logr }]} xFormat={(i) => spct(xs[i], 0)} yFormat={(v) => spct(v, 0)} zeroLine />
      <div className="row small mt-s"><span>Simple: <b>{spct(move, 2)}</b></span><span>Log: <b>{spct(Math.log(1 + move), 2)}</b></span><span>Difference: <b>{pct(Math.abs(move - Math.log(1 + move)), 2)}</b></span></div>
    </Frame>
  );
}

// ---------------------------------------------------------------- GARCH
function GarchViz() {
  const [alpha, setAlpha] = useState(0.08);
  const [beta, setBeta] = useState(0.9);
  const sim = useMemo(() => {
    const r = mulberry32(31);
    const longVar = 0.0001;
    const persist = Math.min(0.999, alpha + beta);
    const omega = longVar * (1 - persist);
    let v = longVar;
    const rets: number[] = [], vols: number[] = [];
    for (let t = 0; t < 750; t++) {
      const e = Math.sqrt(v) * normal(r);
      rets.push(e);
      vols.push(Math.sqrt(v) * Math.sqrt(252));
      v = omega + alpha * e * e + beta * v;
    }
    return { rets, vols };
  }, [alpha, beta]);
  return (
    <Frame title="Volatility clustering: a GARCH(1,1) simulation" note={`Persistence α + β = ${num(alpha + beta, 3)}${alpha + beta >= 1 ? " — at or above 1 the model is non-stationary (clamped here)" : ""}. Long-run daily vol fixed at 1%.`}>
      <div className="grid g2">
        <Slider label="α (reaction to shocks)" value={alpha} min={0} max={0.3} step={0.01} onChange={setAlpha} />
        <Slider label="β (persistence)" value={beta} min={0} max={0.98} step={0.01} onChange={setBeta} />
      </div>
      <LineChart height={160} series={[{ name: "Daily return", values: sim.rets }]} yFormat={(v) => pct(v, 1)} legend={false} zeroLine />
      <LineChart height={140} series={[{ name: "Conditional vol (annualized)", values: sim.vols, color: "var(--c3)" }]} yFormat={(v) => pct(v, 0)} legend={false} />
    </Frame>
  );
}

// ---------------------------------------------------------------- gradient descent
function GradientViz() {
  const [lr, setLr] = useState(0.1);
  const [start, setStart] = useState(-2.5);
  const f = (x: number) => 0.1 * x ** 4 - 0.6 * x ** 2 + 0.3 * x + 1.2;
  const df = (x: number) => 0.4 * x ** 3 - 1.2 * x + 0.3;
  const steps: number[] = [start];
  for (let i = 0; i < 40; i++) {
    const nx = steps[steps.length - 1] - lr * df(steps[steps.length - 1]);
    if (!Number.isFinite(nx) || Math.abs(nx) > 50) break;
    steps.push(nx);
  }
  const xs = idx(121).map((i) => -3 + i * 0.05);
  const pts: [number, number][] = steps.filter((x) => Math.abs(x) <= 3).map((x) => [x, f(x)]);
  const last = steps[steps.length - 1];
  const diverged = Math.abs(last) > 3;
  return (
    <Frame title="Gradient descent on a loss with two minima" note="Where you start and the learning rate decide which minimum you find — or whether you diverge. Optimizers find *a* minimum, not necessarily a meaningful one.">
      <div className="grid g2">
        <Slider label="Learning rate η" value={lr} min={0.01} max={1.2} step={0.01} onChange={setLr} />
        <Slider label="Start x₀" value={start} min={-3} max={3} step={0.1} onChange={setStart} />
      </div>
      <div className="grid g2">
        <LineChart height={220} series={[{ name: "Loss L(x)", values: xs.map(f) }]} xFormat={(i) => xs[i].toFixed(2)} legend={false} />
        <Scatter points={pts} height={220} xLabel="x (iterates)" yLabel="L(x)" />
      </div>
      <div className="small mt-s">After {steps.length - 1} steps: x = <b>{diverged ? "diverged" : num(last, 3)}</b>, loss = <b>{diverged ? "—" : num(f(last), 3)}</b></div>
    </Frame>
  );
}

// ---------------------------------------------------------------- costs
function CostsViz() {
  const [edge, setEdge] = useState(0.25);
  const [trades, setTrades] = useState(50);
  const [cost, setCost] = useState(15);
  const costs = idx(41).map((i) => i * 2.5);
  const net = costs.map((c) => trades * (edge / 100 - (2 * c) / 1e4));
  const myNet = trades * (edge / 100 - (2 * cost) / 1e4);
  const be = (edge / 100 / 2) * 1e4;
  return (
    <Frame title="How costs eat an edge" note="Annual net ≈ trades × (gross edge per trade − round-trip cost). Costs per side apply on entry and exit.">
      <div className="grid g3">
        <Slider label="Gross edge per trade" value={edge} min={0} max={2} step={0.05} onChange={setEdge} fmt={(v) => `${v.toFixed(2)}%`} />
        <Slider label="Trades per year" value={trades} min={1} max={500} step={1} onChange={setTrades} />
        <Slider label="Cost per side (bps)" value={cost} min={0} max={100} step={1} onChange={setCost} />
      </div>
      <LineChart height={200} series={[{ name: "Annual net return (simple sum)", values: net }]} xFormat={(i) => `${costs[i]} bps/side`} yFormat={(v) => spct(v, 0)} zeroLine legend={false} refLines={[]} />
      <div className="row small mt-s"><span>At your settings: <b className={myNet >= 0 ? "pos" : "neg"}>{spct(myNet, 1)}</b>/yr</span><span>Break-even cost: <b>{num(be, 1)} bps per side</b></span></div>
    </Frame>
  );
}

// ---------------------------------------------------------------- overfitting
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) M[c][c] = 1e-12;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}
function polyFit(x: number[], y: number[], deg: number, ridge = 1e-6) {
  const m = deg + 1;
  const A = idx(m).map(() => new Array(m).fill(0));
  const b = new Array(m).fill(0);
  for (let i = 0; i < x.length; i++) {
    const pw = idx(m).map((k) => x[i] ** k);
    for (let r = 0; r < m; r++) {
      b[r] += pw[r] * y[i];
      for (let c = 0; c < m; c++) A[r][c] += pw[r] * pw[c];
    }
  }
  for (let r = 0; r < m; r++) A[r][r] += ridge;
  return solve(A, b);
}
const polyEval = (c: number[], x: number) => c.reduce((s, ck, k) => s + ck * x ** k, 0);

function OverfitViz() {
  const [deg, setDeg] = useState(3);
  const [noise, setNoise] = useState(0.4);
  const data = useMemo(() => {
    const r = mulberry32(41);
    const truth = (x: number) => Math.sin(2 * x);
    const train = idx(24).map(() => { const x = -1 + 2 * r(); return [x, truth(x) + noise * normal(r)] as [number, number]; });
    const test = idx(200).map(() => { const x = -1 + 2 * r(); return [x, truth(x) + noise * normal(r)] as [number, number]; });
    return { train, test };
  }, [noise]);
  const errs = useMemo(() => idx(15).map((d) => {
    const c = polyFit(data.train.map((p) => p[0]), data.train.map((p) => p[1]), d);
    const mse = (s: [number, number][]) => mean(s.map(([x, y]) => (polyEval(c, x) - y) ** 2));
    return { tr: mse(data.train), te: mse(data.test) };
  }), [data]);
  const coef = polyFit(data.train.map((p) => p[0]), data.train.map((p) => p[1]), deg);
  const xs = idx(101).map((i) => -1 + i * 0.02);
  return (
    <Frame title="Overfitting: model complexity vs out-of-sample error" note="24 noisy training points from a smooth curve. More parameters always reduce training error; test error falls, then rises. Strategy parameters behave the same way.">
      <div className="grid g2">
        <Slider label="Model complexity (polynomial degree)" value={deg} min={0} max={14} step={1} onChange={setDeg} />
        <Slider label="Noise" value={noise} min={0.05} max={1} step={0.05} onChange={setNoise} />
      </div>
      <div className="grid g2">
        <div>
          <LineChart height={220} series={[{ name: "Fitted model", values: xs.map((x) => polyEval(coef, x)) }, { name: "True signal", values: xs.map((x) => Math.sin(2 * x)), dashed: true }]} yDomain={[-2.5, 2.5]} xFormat={(i) => xs[i].toFixed(2)} />
          <Scatter points={data.train} height={120} xLabel="x" yLabel="training data" />
        </div>
        <div>
          <LineChart height={220} log series={[{ name: "Training error", values: errs.map((e) => e.tr) }, { name: "Test error", values: errs.map((e) => e.te) }]} xFormat={(i) => `degree ${i}`} yFormat={(v) => v.toFixed(3)} highlightRange={[deg, deg]} />
          <div className="small mt-s">Degree {deg}: train MSE <b>{num(errs[deg].tr, 3)}</b>, test MSE <b className={errs[deg].te > 2 * errs[deg].tr ? "neg" : ""}>{num(errs[deg].te, 3)}</b></div>
        </div>
      </div>
    </Frame>
  );
}

const MAP: Record<VizId, () => JSX.Element> = {
  orderbook: OrderBookViz, indicators: IndicatorsViz, compounding: CompoundingViz, ev: EVViz, distribution: DistributionViz,
  correlation: CorrelationViz, sampling: SamplingViz, randomwalk: RandomWalkViz, acf: ACFViz, trendrange: TrendRangeViz,
  logreturns: LogReturnsViz, garch: GarchViz, gradient: GradientViz, costs: CostsViz, overfit: OverfitViz,
};

export function Viz({ id }: { id: VizId }) {
  const C = MAP[id];
  return C ? <C /> : null;
}
