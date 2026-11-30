import type { Bar } from "./types";
import { runBacktest, type BacktestConfig, type BacktestResult } from "./backtest/engine";
import { computeMetrics, type Metrics } from "./backtest/metrics";
import { getStrategy, type Params, type SignalOutput } from "./strategies/library";
import { ruleSignals, type RuleStrategy } from "./strategies/rules";
import { mulberry32 } from "./rng";
import { mean, quantile, std } from "./stats";
import * as I from "./indicators";

export type StrategyRef =
  | { kind: "library"; id: string; params: Params }
  | { kind: "rules"; rules: RuleStrategy };

export function signalsFor(ref: StrategyRef, bars: Bar[], bpy: number): SignalOutput {
  if (ref.kind === "rules") {
    const r = ruleSignals(ref.rules, bars, bpy);
    return { target: r.target, overlays: r.overlays };
  }
  const def = getStrategy(ref.id);
  if (!def) throw new Error(`Unknown strategy ${ref.id}`);
  return def.signal(bars, ref.params, bpy);
}

export function runFull(ref: StrategyRef, bars: Bar[], cfg: BacktestConfig, bpy: number, range?: { start?: number; end?: number }) {
  const sig = signalsFor(ref, bars, bpy);
  const res = runBacktest(bars, sig.target, cfg, bpy, range);
  return { sig, res, metrics: computeMetrics(res) };
}

export type Objective = "sharpe" | "cagr" | "calmar" | "totalReturn" | "sortino";
export const objectiveValue = (m: Metrics, o: Objective) =>
  o === "sharpe" ? m.sharpe : o === "cagr" ? m.cagr : o === "calmar" ? m.calmar : o === "sortino" ? m.sortino : m.totalReturn;

export function gridValues(min: number, max: number, steps: number, integer: boolean): number[] {
  if (steps <= 1 || min === max) return [min];
  const out: number[] = [];
  for (let k = 0; k < steps; k++) {
    const v = min + ((max - min) * k) / (steps - 1);
    out.push(integer ? Math.round(v) : Math.round(v * 100) / 100);
  }
  return [...new Set(out)];
}

export interface GridResult {
  xKey: string;
  yKey: string;
  xs: number[];
  ys: number[];
  values: number[][]; // [yIndex][xIndex]
  trades: number[][];
  smoothed: number[][];
  best: { x: number; y: number; v: number };
  robust: { x: number; y: number; v: number; raw: number };
  tested: number;
}

/** Evaluate every (x, y) combination on a bar range. Also computes a 3×3 neighbourhood mean to find robust regions. */
export function parameterGrid(
  strategyId: string, baseParams: Params, xKey: string, xs: number[], yKey: string, ys: number[],
  bars: Bar[], cfg: BacktestConfig, bpy: number, objective: Objective, range?: { start?: number; end?: number },
): GridResult {
  const values: number[][] = [];
  const trades: number[][] = [];
  const oneD = yKey === xKey || !yKey;
  const yList = oneD ? [0] : ys;
  for (const y of yList) {
    const row: number[] = [];
    const trow: number[] = [];
    for (const x of xs) {
      const p = { ...baseParams, [xKey]: x, ...(oneD ? {} : { [yKey]: y }) };
      const { metrics } = runFull({ kind: "library", id: strategyId, params: p }, bars, cfg, bpy, range);
      const invalid = metrics.trades === 0;
      row.push(invalid ? NaN : objectiveValue(metrics, objective));
      trow.push(metrics.trades);
    }
    values.push(row);
    trades.push(trow);
  }
  const smoothed = values.map((row, yi) =>
    row.map((_, xi) => {
      const nb: number[] = [];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const v = values[yi + dy]?.[xi + dx];
          if (v !== undefined && Number.isFinite(v)) nb.push(v);
        }
      // Penalize cells whose neighbourhood is incomplete or inconsistent
      return nb.length ? mean(nb) - 0.5 * (nb.length > 1 ? std(nb) : 0) : NaN;
    }),
  );
  let best = { x: xs[0], y: yList[0], v: -Infinity };
  let robust = { x: xs[0], y: yList[0], v: -Infinity, raw: NaN };
  values.forEach((row, yi) =>
    row.forEach((v, xi) => {
      if (Number.isFinite(v) && v > best.v) best = { x: xs[xi], y: yList[yi], v };
      const s = smoothed[yi][xi];
      if (Number.isFinite(s) && s > robust.v) robust = { x: xs[xi], y: yList[yi], v: s, raw: v };
    }),
  );
  return { xKey, yKey: oneD ? "" : yKey, xs, ys: yList, values, trades, smoothed, best, robust, tested: xs.length * yList.length };
}

/** Expected maximum Sharpe among N independent strategies with true Sharpe 0 (Bailey & López de Prado approx). */
export function expectedMaxSharpe(nTrials: number, years: number): number {
  if (nTrials <= 1 || years <= 0) return 0;
  const g = 0.5772156649;
  const { normInv } = statsInv;
  const z = (1 - g) * normInv(1 - 1 / nTrials) + g * normInv(1 - 1 / (nTrials * Math.E));
  return z / Math.sqrt(years); // annualized Sharpe noise level ~ 1/sqrt(years)
}
import { normInv } from "./stats";
const statsInv = { normInv };

export interface SplitResult {
  splitIdx: number;
  inSample: { res: BacktestResult; metrics: Metrics };
  outSample: { res: BacktestResult; metrics: Metrics };
}

export function inOutSample(ref: StrategyRef, bars: Bar[], cfg: BacktestConfig, bpy: number, splitFrac: number): SplitResult {
  const splitIdx = Math.floor(bars.length * splitFrac);
  const a = runFull(ref, bars, cfg, bpy, { start: 1, end: splitIdx - 1 });
  const b = runFull(ref, bars, cfg, bpy, { start: splitIdx, end: bars.length - 1 });
  return { splitIdx, inSample: { res: a.res, metrics: a.metrics }, outSample: { res: b.res, metrics: b.metrics } };
}

export interface WFFold {
  trainStart: number;
  trainEnd: number;
  testStart: number;
  testEnd: number;
  chosen: Params;
  trainScore: number;
  testMetrics: Metrics;
  testRes: BacktestResult;
}

export interface WalkForwardResult {
  folds: WFFold[];
  times: number[];
  equity: number[];
  benchmark: number[];
  combined: { totalReturn: number; sharpe: number; maxDrawdown: number; cagr: number };
  avgTrainScore: number;
  avgTestScore: number;
}

/**
 * Rolling walk-forward: optimize on [train window], apply the chosen parameters to the
 * following [test window], roll forward by the test length. Test equity curves are chained
 * so the final curve contains ONLY out-of-sample periods.
 */
export function walkForward(
  strategyId: string, baseParams: Params, xKey: string, xs: number[], yKey: string, ys: number[],
  bars: Bar[], cfg: BacktestConfig, bpy: number, objective: Objective, trainBars: number, testBars: number, anchored: boolean,
): WalkForwardResult {
  const folds: WFFold[] = [];
  const times: number[] = [];
  const equity: number[] = [];
  const benchmark: number[] = [];
  let capital = cfg.initialCapital;
  let benchCap = cfg.initialCapital;
  for (let ts = trainBars; ts + 5 < bars.length; ts += testBars) {
    const trStart = anchored ? 1 : ts - trainBars;
    const trEnd = ts - 1;
    const teEnd = Math.min(bars.length - 1, ts + testBars - 1);
    const g = parameterGrid(strategyId, baseParams, xKey, xs, yKey, ys, bars, cfg, bpy, objective, { start: Math.max(1, trStart), end: trEnd });
    const oneD = !g.yKey;
    const chosen = { ...baseParams, [xKey]: g.best.x, ...(oneD ? {} : { [yKey]: g.best.y }) };
    const test = runFull({ kind: "library", id: strategyId, params: chosen }, bars, { ...cfg, initialCapital: capital }, bpy, { start: ts, end: teEnd });
    const scale = benchCap / cfg.initialCapital;
    test.res.times.forEach((t, k) => {
      times.push(t);
      equity.push(test.res.equity[k]);
      benchmark.push(test.res.benchmark[k] * (benchCap / capital));
    });
    void scale;
    capital = test.res.equity[test.res.equity.length - 1] ?? capital;
    benchCap = benchmark[benchmark.length - 1] ?? benchCap;
    folds.push({ trainStart: trStart, trainEnd: trEnd, testStart: ts, testEnd: teEnd, chosen, trainScore: g.best.v, testMetrics: test.metrics, testRes: test.res });
    if (capital <= 0) break;
  }
  const r = equity.map((e, i) => e / (i === 0 ? cfg.initialCapital : equity[i - 1]) - 1);
  const sd = std(r);
  let peak = cfg.initialCapital;
  let mdd = 0;
  for (const e of equity) {
    peak = Math.max(peak, e);
    mdd = Math.min(mdd, e / peak - 1);
  }
  const years = times.length > 1 ? (times[times.length - 1] - times[0]) / (365.25 * 86_400_000) : 0;
  const end = equity[equity.length - 1] ?? cfg.initialCapital;
  return {
    folds, times, equity, benchmark,
    combined: {
      totalReturn: end / cfg.initialCapital - 1,
      sharpe: sd > 0 ? (mean(r) / sd) * Math.sqrt(bpy) : 0,
      maxDrawdown: mdd,
      cagr: years > 0 && end > 0 ? Math.pow(end / cfg.initialCapital, 1 / years) - 1 : 0,
    },
    avgTrainScore: mean(folds.map((f) => f.trainScore)),
    avgTestScore: mean(folds.map((f) => objectiveValue(f.testMetrics, objective))),
  };
}

export interface MonteCarloResult {
  paths: number[][]; // sampled subset for plotting
  bands: { p5: number[]; p25: number[]; p50: number[]; p75: number[]; p95: number[] };
  finalReturns: number[];
  maxDDs: number[];
  losingStreaks: number[];
  probLoss: number;
  probDDBeyond: number;
  riskOfRuin: number;
  ddThreshold: number;
  ruinThreshold: number;
}

/**
 * Trade-sequence Monte Carlo. Each simulated path draws trade returns from the observed
 * trades — with replacement (bootstrap) or as a random permutation (shuffle) — and compounds
 * them at the given fraction of equity per trade. Assumes trades are independent and that the
 * historical trade distribution is representative of the future; both are strong assumptions.
 */
export function monteCarlo(tradeRets: number[], nPaths: number, method: "bootstrap" | "shuffle", fractionPerTrade: number, ddThreshold: number, ruinThreshold: number, seed = 7): MonteCarloResult {
  const rng = mulberry32(seed);
  const n = tradeRets.length;
  const all: number[][] = [];
  const finalReturns: number[] = [];
  const maxDDs: number[] = [];
  const streaks: number[] = [];
  let ruined = 0;
  for (let p = 0; p < nPaths; p++) {
    let seq: number[];
    if (method === "shuffle") {
      seq = [...tradeRets];
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [seq[i], seq[j]] = [seq[j], seq[i]];
      }
    } else seq = Array.from({ length: n }, () => tradeRets[Math.floor(rng() * n)]);
    let e = 1;
    let peak = 1;
    let mdd = 0;
    let s = 0;
    let ls = 0;
    let hitRuin = false;
    const path = [1];
    for (const r of seq) {
      e *= 1 + r * fractionPerTrade;
      if (e <= 0) e = 0;
      peak = Math.max(peak, e);
      mdd = Math.min(mdd, peak > 0 ? e / peak - 1 : -1);
      if (e <= 1 - ruinThreshold) hitRuin = true;
      s = r <= 0 ? s + 1 : 0;
      ls = Math.max(ls, s);
      path.push(e);
    }
    if (hitRuin) ruined++;
    all.push(path);
    finalReturns.push(e - 1);
    maxDDs.push(mdd);
    streaks.push(ls);
  }
  const bands = { p5: [] as number[], p25: [] as number[], p50: [] as number[], p75: [] as number[], p95: [] as number[] };
  for (let k = 0; k <= n; k++) {
    const col = all.map((p) => p[k]);
    bands.p5.push(quantile(col, 0.05));
    bands.p25.push(quantile(col, 0.25));
    bands.p50.push(quantile(col, 0.5));
    bands.p75.push(quantile(col, 0.75));
    bands.p95.push(quantile(col, 0.95));
  }
  return {
    paths: all.slice(0, 40),
    bands,
    finalReturns,
    maxDDs,
    losingStreaks: streaks,
    probLoss: finalReturns.filter((r) => r < 0).length / nPaths,
    probDDBeyond: maxDDs.filter((d) => d <= -ddThreshold).length / nPaths,
    riskOfRuin: ruined / nPaths,
    ddThreshold,
    ruinThreshold,
  };
}

export interface RegimeRow {
  regime: string;
  definition: string;
  bars: number;
  share: number;
  stratAnnRet: number;
  stratSharpe: number;
  benchAnnRet: number;
  benchSharpe: number;
}

/**
 * Ex-post regime classification on the tested range. Regimes are labelled with information
 * available at each bar (trailing windows), so the labels themselves carry no look-ahead —
 * but choosing these definitions after seeing results is still a form of data snooping.
 */
export function regimeAnalysis(bars: Bar[], res: BacktestResult, bpy: number): RegimeRow[] {
  const c = I.closes(bars);
  const sma200 = I.sma(c, 200);
  const er = I.efficiencyRatio(c, 50);
  const vol = I.realizedVol(c, 20, bpy);
  const volMed: number[] = [];
  const hist: number[] = [];
  for (let i = 0; i < c.length; i++) {
    if (Number.isFinite(vol[i])) hist.push(vol[i]);
    volMed.push(hist.length > 60 ? quantile(hist, 0.5) : NaN);
  }
  const benchR = res.benchmark.map((e, k) => (k === 0 ? e / res.config.initialCapital - 1 : e / res.benchmark[k - 1] - 1));
  const defs: { name: string; def: string; test: (i: number) => boolean }[] = [
    { name: "Bull market", def: "Close above its 200-bar SMA", test: (i) => c[i] > sma200[i] },
    { name: "Bear market", def: "Close below its 200-bar SMA", test: (i) => c[i] < sma200[i] },
    { name: "Trending", def: "50-bar efficiency ratio ≥ 0.30", test: (i) => er[i] >= 0.3 },
    { name: "Ranging", def: "50-bar efficiency ratio < 0.30", test: (i) => er[i] < 0.3 },
    { name: "High volatility", def: "20-bar realized vol above its expanding median", test: (i) => vol[i] > volMed[i] },
    { name: "Low volatility", def: "20-bar realized vol at/below its expanding median", test: (i) => vol[i] <= volMed[i] },
  ];
  return defs.map((d) => {
    const sr: number[] = [];
    const br: number[] = [];
    for (let k = 0; k < res.returns.length; k++) {
      const i = res.startIdx + k;
      // Regime is determined at the PREVIOUS close (information available when the bar's return is earned)
      if (i - 1 >= 0 && d.test(i - 1)) {
        sr.push(res.returns[k]);
        br.push(benchR[k]);
      }
    }
    const ann = (x: number[]) => (x.length ? mean(x) * bpy : NaN);
    const sh = (x: number[]) => (x.length > 2 && std(x) > 0 ? (mean(x) / std(x)) * Math.sqrt(bpy) : NaN);
    return { regime: d.name, definition: d.def, bars: sr.length, share: sr.length / Math.max(1, res.returns.length), stratAnnRet: ann(sr), stratSharpe: sh(sr), benchAnnRet: ann(br), benchSharpe: sh(br) };
  });
}
