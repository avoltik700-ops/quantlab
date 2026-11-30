import { useMemo, useState } from "react";
import { Callout, Field, Metric, NumberInput, PageHead, Tabs } from "../components/ui";
import { BarChart, Histogram, LineChart } from "../components/charts";
import { mulberry32 } from "../lib/rng";
import { quantile } from "../lib/stats";
import { money, num, pct, spct } from "../lib/format";

type Tab = "size" | "compound" | "drawdown" | "ruin" | "leverage";

export default function RiskManagement() {
  const [tab, setTab] = useState<Tab>("size");
  return (
    <div className="page fade-in">
      <PageHead eyebrow="Practice" title="Risk management" desc="Calculators for the decisions that determine survival: how much to trade, how losses compound, how long losing streaks get, and when leverage liquidates you. All calculations happen locally." />
      <Tabs tabs={[{ id: "size", label: "Position size" }, { id: "compound", label: "Compounding" }, { id: "drawdown", label: "Drawdowns & streaks" }, { id: "ruin", label: "Risk of ruin" }, { id: "leverage", label: "Leverage & liquidation" }]} value={tab} onChange={setTab} />
      {tab === "size" && <PositionSize />}
      {tab === "compound" && <Compounding />}
      {tab === "drawdown" && <Drawdowns />}
      {tab === "ruin" && <Ruin />}
      {tab === "leverage" && <Leverage />}
      <div className="card" style={{ marginTop: 16 }}>
        <div className="eyebrow">Related lessons</div>
        <div className="row small">
          <a href="#/academy?lesson=l6-sizing">Position sizing & risk of ruin</a>·
          <a href="#/academy?lesson=l3-ev">Expected value & Kelly</a>·
          <a href="#/academy?lesson=l3-returns">Compounding</a>·
          <a href="#/academy?lesson=l6-portfolio">Diversification</a>·
          <a href="#/academy?lesson=l1-derivatives">Leverage & margin</a>
        </div>
      </div>
    </div>
  );
}

function PositionSize() {
  const [acct, setAcct] = useState(25000);
  const [riskPct, setRiskPct] = useState(1);
  const [entry, setEntry] = useState(50);
  const [stop, setStop] = useState(47.5);
  const [target, setTarget] = useState(57.5);
  const [maxPos, setMaxPos] = useState(100);
  const [feeBps, setFeeBps] = useState(10);
  const dir = stop < entry ? "long" : stop > entry ? "short" : "invalid";
  const perUnit = Math.abs(entry - stop);
  const riskAmt = acct * (riskPct / 100);
  const rawQty = perUnit > 0 ? riskAmt / perUnit : 0;
  const capQty = (acct * (maxPos / 100)) / entry;
  const qty = Math.floor(Math.min(rawQty, capQty) * 1e6) / 1e6;
  const notional = qty * entry;
  const fees = notional * (feeBps / 1e4) * 2;
  const rr = perUnit > 0 ? Math.abs(target - entry) / perUnit : NaN;
  const capped = capQty < rawQty;
  return (
    <div className="side-layout">
      <div className="card stack">
        <Field label="Account equity ($)"><NumberInput value={acct} onChange={setAcct} min={0} /></Field>
        <Field label="Risk per trade (%)"><NumberInput value={riskPct} onChange={setRiskPct} min={0} max={100} step={0.1} /></Field>
        <div className="form-grid">
          <Field label="Entry price"><NumberInput value={entry} onChange={setEntry} min={0} step={0.01} /></Field>
          <Field label="Stop price"><NumberInput value={stop} onChange={setStop} min={0} step={0.01} /></Field>
          <Field label="Target price"><NumberInput value={target} onChange={setTarget} min={0} step={0.01} /></Field>
          <Field label="Max position (% equity)"><NumberInput value={maxPos} onChange={setMaxPos} min={1} max={1000} /></Field>
        </div>
        <Field label="Fee + slippage per side (bps)"><NumberInput value={feeBps} onChange={setFeeBps} min={0} /></Field>
      </div>
      <div className="stack">
        {dir === "invalid" ? <Callout kind="bad">Stop must differ from entry.</Callout> : (
          <>
            <div className="grid g3">
              <Metric label="Position size" value={`${num(qty, qty < 10 ? 4 : 0)} units`} sub={`${dir.toUpperCase()} · notional ${money(notional)}`} />
              <Metric label="Dollar risk at stop" value={money(qty * perUnit)} sub={`${pct((qty * perUnit) / acct, 2)} of equity (+ ${money(fees)} costs)`} />
              <Metric label="Reward : risk" value={Number.isFinite(rr) ? `${num(rr, 2)} : 1` : "—"} sub={`Break-even win rate ${Number.isFinite(rr) ? pct(1 / (1 + rr), 0) : "—"}`} />
            </div>
            <div className="grid g3">
              <Metric sm label="Position as % of equity" value={pct(notional / acct, 1)} />
              <Metric sm label="Stop distance" value={pct(perUnit / entry, 2)} />
              <Metric sm label="Profit at target" value={money(qty * Math.abs(target - entry) - fees)} tone="pos" />
            </div>
            {capped && <Callout kind="warn">Position capped by the max-position limit — actual risk is below your {riskPct}% target. Very tight stops imply very large positions; the cap protects against that.</Callout>}
            {riskPct > 3 && <Callout kind="warn">Risking more than 2–3% per trade makes long losing streaks very damaging. Ten losses at {riskPct}% = {pct(1 - Math.pow(1 - riskPct / 100, 10), 0)} drawdown.</Callout>}
            <Callout title="Formula:">quantity = (equity × risk%) ÷ |entry − stop| = ({money(acct)} × {riskPct}%) ÷ {num(perUnit, 4)} = {num(rawQty, 2)}. The stop is a plan, not a guarantee: gaps can fill beyond it.</Callout>
          </>
        )}
      </div>
    </div>
  );
}

function Compounding() {
  const [start, setStart] = useState(10000);
  const [contrib, setContrib] = useState(200);
  const [ret, setRet] = useState(8);
  const [vol, setVol] = useState(15);
  const [years, setYears] = useState(20);
  const months = years * 12;
  const sim = useMemo(() => {
    const rm = ret / 100 / 12;
    const det: number[] = [start];
    const contribOnly: number[] = [start];
    for (let m = 1; m <= months; m++) {
      det.push(det[m - 1] * (1 + rm) + contrib);
      contribOnly.push(contribOnly[m - 1] + contrib);
    }
    // Monte Carlo of lognormal monthly returns with the same arithmetic mean
    const paths: number[][] = [];
    const r = mulberry32(99);
    const sm = vol / 100 / Math.sqrt(12);
    const mu = Math.log(1 + rm) - (sm * sm) / 2;
    for (let k = 0; k < 400; k++) {
      let v = start;
      const p = [v];
      for (let m = 1; m <= months; m++) {
        const u1 = Math.max(r(), 1e-12), u2 = r();
        const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        v = v * Math.exp(mu + sm * z) + contrib;
        p.push(v);
      }
      paths.push(p);
    }
    const q = (qq: number) => det.map((_, m) => quantile(paths.map((p) => p[m]), qq));
    return { det, contribOnly, p10: q(0.1), p50: q(0.5), p90: q(0.9) };
  }, [start, contrib, ret, vol, years, months]);
  const last = months;
  return (
    <div className="side-layout">
      <div className="card stack">
        <Field label="Starting capital ($)"><NumberInput value={start} onChange={setStart} min={0} /></Field>
        <Field label="Monthly contribution ($)"><NumberInput value={contrib} onChange={setContrib} min={0} /></Field>
        <Field label="Expected annual return (%)"><NumberInput value={ret} onChange={setRet} step={0.5} /></Field>
        <Field label="Annual volatility (%)"><NumberInput value={vol} onChange={setVol} min={0} step={1} /></Field>
        <Field label="Years"><NumberInput value={years} onChange={(v) => setYears(Math.max(1, Math.min(60, Math.round(v))))} min={1} max={60} /></Field>
      </div>
      <div className="stack">
        <div className="grid g4">
          <Metric label="Smooth projection" value={money(sim.det[last])} sub="constant return every month" />
          <Metric label="Median outcome" value={money(sim.p50[last])} sub="with volatility (400 simulations)" />
          <Metric label="10th percentile" value={money(sim.p10[last])} tone="neg" />
          <Metric label="Total contributed" value={money(sim.contribOnly[last])} />
        </div>
        <div className="card">
          <LineChart height={300} series={[{ name: "Smooth", values: sim.det, dashed: true }, { name: "Median", values: sim.p50 }, { name: "Contributions only", values: sim.contribOnly, color: "var(--muted)" }]} bands={[{ lo: sim.p10, hi: sim.p90, color: "var(--c2)", opacity: 0.15 }]} yFormat={(v) => money(v)} xFormat={(i) => `month ${i}`} />
          <div className="small muted">Shaded band: 10th–90th percentile of simulated outcomes. The median falls below the smooth line because of volatility drag. These are hypothetical scenarios, not forecasts.</div>
        </div>
      </div>
    </div>
  );
}

function streakProb(n: number, k: number, pLoss: number): number {
  // P(at least one run of >= k consecutive losses in n independent trades)
  if (k <= 0) return 1;
  let state = new Array(k).fill(0); // state[j] = prob current run length j and no run >= k yet
  state[0] = 1;
  let hit = 0;
  for (let t = 0; t < n; t++) {
    const next = new Array(k).fill(0);
    for (let j = 0; j < k; j++) {
      const s = state[j];
      if (!s) continue;
      next[0] += s * (1 - pLoss);
      if (j + 1 >= k) hit += s * pLoss;
      else next[j + 1] += s * pLoss;
    }
    state = next;
  }
  return hit;
}

function Drawdowns() {
  const [dd, setDd] = useState(30);
  const [win, setWin] = useState(45);
  const [trades, setTrades] = useState(200);
  const [risk, setRisk] = useState(1);
  const lv = [5, 10, 20, 30, 40, 50, 60, 75, 90];
  const ks = Array.from({ length: 15 }, (_, i) => i + 2);
  const probs = ks.map((k) => streakProb(trades, k, 1 - win / 100));
  const expectedMax = ks.reduce((best, k, i) => (probs[i] >= 0.5 ? k : best), 1);
  return (
    <div className="grid g2">
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Drawdown → required recovery</h3>
        <Field label="Drawdown (%)"><NumberInput value={dd} onChange={(v) => setDd(Math.max(0, Math.min(99, v)))} min={0} max={99} /></Field>
        <div className="stat-big mt-s">+{pct(1 / (1 - dd / 100) - 1, 1)}</div>
        <div className="muted small">gain needed to get back to the previous peak</div>
        <BarChart labels={lv.map((x) => `−${x}%`)} values={lv.map((x) => 1 / (1 - x / 100) - 1)} format={(v) => pct(v, 0)} height={200} color={() => "var(--neg)"} />
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Losing streaks</h3>
        <div className="form-grid">
          <Field label="Win rate (%)"><NumberInput value={win} onChange={(v) => setWin(Math.max(1, Math.min(99, v)))} min={1} max={99} /></Field>
          <Field label="Number of trades"><NumberInput value={trades} onChange={(v) => setTrades(Math.max(10, Math.min(5000, Math.round(v))))} min={10} max={5000} /></Field>
          <Field label="Risk per trade (%)"><NumberInput value={risk} onChange={setRisk} min={0.1} max={50} step={0.1} /></Field>
        </div>
        <BarChart labels={ks.map(String)} values={probs} format={(v) => pct(v, 0)} height={180} highlight={ks.indexOf(expectedMax)} />
        <div className="small muted">Probability of at least one losing streak of length ≥ k during {trades} trades (independent trades assumed).</div>
        <Callout>A streak of <b>{expectedMax}</b> losses is more likely than not. At {risk}% risk per trade that is a <b>{pct(1 - Math.pow(1 - risk / 100, expectedMax), 1)}</b> drawdown from the streak alone.</Callout>
      </div>
    </div>
  );
}

function Ruin() {
  const [win, setWin] = useState(45);
  const [payoff, setPayoff] = useState(1.5);
  const [risk, setRisk] = useState(2);
  const [trades, setTrades] = useState(250);
  const [ruinAt, setRuinAt] = useState(50);
  const [seed, setSeed] = useState(1);
  const sim = useMemo(() => {
    const r = mulberry32(seed * 7919);
    const N = 2000;
    const finals: number[] = [];
    const maxDDs: number[] = [];
    let ruined = 0;
    const sample: number[][] = [];
    for (let k = 0; k < N; k++) {
      let eq = 1, peak = 1, mdd = 0, dead = false;
      const path = k < 25 ? [1] : null;
      for (let t = 0; t < trades; t++) {
        if (!dead) {
          eq *= r() < win / 100 ? 1 + (risk / 100) * payoff : 1 - risk / 100;
          peak = Math.max(peak, eq);
          mdd = Math.max(mdd, 1 - eq / peak);
          if (eq <= 1 - ruinAt / 100) dead = true;
        }
        path?.push(eq);
      }
      if (dead) ruined++;
      finals.push(eq);
      maxDDs.push(mdd);
      if (path) sample.push(path);
    }
    return { finals, maxDDs, ruin: ruined / N, sample };
  }, [win, payoff, risk, trades, ruinAt, seed]);
  const ev = (win / 100) * payoff - (1 - win / 100);
  const kelly = Math.max(0, win / 100 - (1 - win / 100) / payoff);
  return (
    <div className="side-layout">
      <div className="card stack">
        <Field label="Win rate (%)"><NumberInput value={win} onChange={(v) => setWin(Math.max(1, Math.min(99, v)))} min={1} max={99} /></Field>
        <Field label="Payoff ratio (avg win ÷ avg loss)"><NumberInput value={payoff} onChange={setPayoff} min={0.1} step={0.1} /></Field>
        <Field label="Risk per trade (%)"><NumberInput value={risk} onChange={setRisk} min={0.1} max={100} step={0.1} /></Field>
        <Field label="Trades simulated"><NumberInput value={trades} onChange={(v) => setTrades(Math.max(10, Math.min(2000, Math.round(v))))} min={10} max={2000} /></Field>
        <Field label="'Ruin' = drawdown from start of (%)"><NumberInput value={ruinAt} onChange={(v) => setRuinAt(Math.max(5, Math.min(99, v)))} min={5} max={99} /></Field>
        <button className="btn ghost" onClick={() => setSeed(seed + 1)}>Re-run with new random seed</button>
      </div>
      <div className="stack">
        <div className="grid g4">
          <Metric label="Risk of ruin" value={pct(sim.ruin, 1)} tone={sim.ruin > 0.05 ? "neg" : "pos"} sub={`equity falls ${ruinAt}% below start`} />
          <Metric label="Edge per trade" value={`${num(ev, 2)}R`} tone={ev > 0 ? "pos" : "neg"} sub={ev <= 0 ? "no edge — ruin is a matter of time" : "before costs"} />
          <Metric label="Median final equity" value={spct(quantile(sim.finals, 0.5) - 1)} sub={`5th pct ${spct(quantile(sim.finals, 0.05) - 1)}`} />
          <Metric label="Median max drawdown" value={pct(quantile(sim.maxDDs, 0.5), 1)} sub={`95th pct ${pct(quantile(sim.maxDDs, 0.95), 1)}`} />
        </div>
        <div className="card">
          <LineChart height={240} log legend={false} series={sim.sample.map((p, i) => ({ name: `Path ${i + 1}`, values: p, width: 1 }))} refLines={[{ y: 1 - ruinAt / 100, label: "ruin", color: "var(--neg)" }]} yFormat={(v) => `×${v.toFixed(2)}`} xFormat={(i) => `trade ${i}`} />
          <div className="small muted">25 of 2,000 simulated paths. Kelly fraction for these odds: {pct(kelly, 1)} risk per trade; half-Kelly ≈ {pct(kelly / 2, 1)}. Real trades are not independent and edges are uncertain — treat these as optimistic.</div>
        </div>
        <div className="card"><div className="small muted">Distribution of maximum drawdown</div><Histogram bins={hist(sim.maxDDs)} format={(v) => pct(v, 0)} height={150} /></div>
      </div>
    </div>
  );
}

function hist(x: number[]) {
  const lo = 0, hi = Math.min(1, Math.max(...x) + 0.01), k = 30, w = (hi - lo) / k;
  const out = Array.from({ length: k }, (_, i) => ({ x0: lo + i * w, x1: lo + (i + 1) * w, count: 0 }));
  for (const v of x) out[Math.min(k - 1, Math.floor((v - lo) / w))].count++;
  return out;
}

function Leverage() {
  const [equity, setEquity] = useState(10000);
  const [lev, setLev] = useState(5);
  const [mm, setMm] = useState(0.5);
  const [dailyVol, setDailyVol] = useState(3);
  const [side, setSide] = useState<"long" | "short">("long");
  const notional = equity * lev;
  const liqMove = Math.max(0, 1 / lev - mm / 100);
  const days = (liqMove / (dailyVol / 100)) ** 2;
  const levels = [1, 2, 3, 5, 10, 20, 50, 100];
  return (
    <div className="side-layout">
      <div className="card stack">
        <Field label="Equity / margin ($)"><NumberInput value={equity} onChange={setEquity} min={1} /></Field>
        <Field label="Leverage (×)"><NumberInput value={lev} onChange={(v) => setLev(Math.max(1, v))} min={1} max={125} step={0.5} /></Field>
        <Field label="Maintenance margin (% of notional)"><NumberInput value={mm} onChange={setMm} min={0} max={50} step={0.1} /></Field>
        <Field label="Asset daily volatility (%)"><NumberInput value={dailyVol} onChange={setDailyVol} min={0.1} step={0.1} /></Field>
        <div className="btn-group">{(["long", "short"] as const).map((s) => <button key={s} className={side === s ? "on" : ""} onClick={() => setSide(s)}>{s}</button>)}</div>
      </div>
      <div className="stack">
        <div className="grid g3">
          <Metric label="Position notional" value={money(notional)} />
          <Metric label="Liquidation move" value={`${side === "long" ? "−" : "+"}${pct(liqMove, 2)}`} tone="neg" sub="adverse price move that wipes the margin (ignoring fees/funding)" />
          <Metric label="Daily-σ moves to liquidation" value={num(liqMove / (dailyVol / 100), 1)} sub={`a ~1σ-per-day random walk reaches it in ≈ ${days < 1 ? "<1" : num(days, 0)} days (rough)`} />
        </div>
        <div className="card">
          <BarChart labels={levels.map((l) => `${l}×`)} values={levels.map((l) => Math.max(0, 1 / l - mm / 100))} format={(v) => pct(v, 1)} height={200} highlight={levels.indexOf(lev)} color={() => "var(--warn)"} />
          <div className="small muted">Adverse move to liquidation by leverage (maintenance margin {mm}%). P&L scales with leverage both ways: a {pct(dailyVol / 100, 1)} daily move becomes {pct((lev * dailyVol) / 100, 1)} of equity.</div>
        </div>
        <Callout kind="warn">Leverage does not change a strategy’s Sharpe ratio, but it multiplies drawdowns and can turn a survivable loss into a forced liquidation at the worst possible price.</Callout>
      </div>
    </div>
  );
}
