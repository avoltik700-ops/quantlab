import type { BacktestResult, Trade } from "./engine";
import { mean, std, normCdf } from "../stats";

/**
 * Metric definitions (also displayed in the UI glossary for each metric):
 * - Per-bar return r_t = E_t / E_{t-1} - 1 (first bar uses initial capital as E_{-1}).
 * - Annualization factor A = bars per year, estimated from the calendar span of the data.
 * - CAGR = (E_end / E_start)^(1 / years) - 1, years = calendar time from first to last bar.
 * - Annualized (arithmetic) return = mean(r) * A.
 * - Annualized volatility = sample std(r) * sqrt(A).
 * - Sharpe = (mean(r) - rf/A) / std(r) * sqrt(A); rf is the annual risk-free rate.
 * - Sortino = (mean(r) - rf/A) / downside deviation * sqrt(A), where downside deviation =
 *   sqrt(mean(min(r - rf/A, 0)^2)) over ALL bars.
 * - Max drawdown = min over t of (E_t / max_{s<=t} E_s - 1).
 * - Calmar = CAGR / |max drawdown|.
 * - Win rate = winning trades / all closed trades (pnl > 0 net of costs).
 * - Profit factor = gross profit of winners / gross loss of losers.
 * - Exposure = share of bars with a non-zero position at the close.
 * - Turnover (annualized) = total traded notional / average equity / years.
 */
export interface Metrics {
  startEquity: number;
  endEquity: number;
  totalReturn: number;
  cagr: number;
  annReturn: number;
  annVol: number;
  sharpe: number;
  sharpeSE: number;
  sharpePValue: number;
  sortino: number;
  maxDrawdown: number;
  maxDDDurationBars: number;
  calmar: number;
  trades: number;
  winRate: number;
  lossRate: number;
  profitFactor: number;
  avgWin: number;
  avgLoss: number;
  avgTradeReturn: number;
  expectancy: number;
  avgHoldingBars: number;
  exposure: number;
  turnover: number;
  fees: number;
  slippage: number;
  borrow: number;
  costDrag: number;
  years: number;
  bench: { totalReturn: number; cagr: number; sharpe: number; maxDrawdown: number; annVol: number };
  longestLosingStreak: number;
}

export function drawdownSeries(equity: number[]): number[] {
  let peak = -Infinity;
  return equity.map((e) => {
    peak = Math.max(peak, e);
    return peak > 0 ? e / peak - 1 : 0;
  });
}

export function seriesStats(equity: number[], startEquity: number, times: number[], bpy: number, rfPct = 0) {
  const r = equity.map((e, i) => e / (i === 0 ? startEquity : equity[i - 1]) - 1);
  const rf = rfPct / 100 / bpy;
  const ex = r.map((x) => x - rf);
  const sd = std(r);
  const m = mean(ex);
  const sharpe = sd > 0 ? (m / sd) * Math.sqrt(bpy) : 0;
  const down = Math.sqrt(mean(ex.map((x) => Math.min(x, 0) ** 2)));
  const sortino = down > 0 ? (m / down) * Math.sqrt(bpy) : 0;
  const years = times.length > 1 ? (times[times.length - 1] - times[0]) / (365.25 * 86_400_000) : 0;
  const end = equity[equity.length - 1] ?? startEquity;
  const totalReturn = end / startEquity - 1;
  const cagr = years > 0 && end > 0 ? Math.pow(end / startEquity, 1 / years) - 1 : end <= 0 ? -1 : 0;
  const dd = drawdownSeries([startEquity, ...equity]).slice(1);
  const maxDrawdown = Math.min(0, ...dd);
  let longest = 0;
  let cur = 0;
  for (const d of dd) {
    cur = d < 0 ? cur + 1 : 0;
    longest = Math.max(longest, cur);
  }
  return { r, sharpe, sortino, totalReturn, cagr, maxDrawdown, years, annVol: sd * Math.sqrt(bpy), annReturn: mean(r) * bpy, dd, maxDDDurationBars: longest };
}

export function computeMetrics(res: BacktestResult): Metrics {
  const cap = res.config.initialCapital;
  const s = seriesStats(res.equity, cap, res.times, res.barsPerYear, res.config.riskFreePct);
  const b = seriesStats(res.benchmark, cap, res.times, res.barsPerYear, res.config.riskFreePct);
  const t = res.trades;
  const wins = t.filter((x) => x.pnl > 0);
  const losses = t.filter((x) => x.pnl <= 0);
  const grossWin = wins.reduce((a, x) => a + x.pnl, 0);
  const grossLoss = -losses.reduce((a, x) => a + x.pnl, 0);
  const n = s.r.length;
  // Sharpe standard error (Lo 2002, iid approximation), per-period Sharpe scaled
  const srPer = s.sharpe / Math.sqrt(res.barsPerYear);
  const sePer = Math.sqrt((1 + 0.5 * srPer * srPer) / Math.max(n, 1));
  const sharpeSE = sePer * Math.sqrt(res.barsPerYear);
  const z = sePer > 0 ? srPer / sePer : 0;
  let streak = 0;
  let longestLosingStreak = 0;
  for (const x of t) {
    streak = x.pnl <= 0 ? streak + 1 : 0;
    longestLosingStreak = Math.max(longestLosingStreak, streak);
  }
  const avgEq = mean(res.equity);
  const costs = res.totalFees + res.totalSlippage + res.totalBorrow;
  return {
    startEquity: cap,
    endEquity: res.equity[res.equity.length - 1] ?? cap,
    totalReturn: s.totalReturn,
    cagr: s.cagr,
    annReturn: s.annReturn,
    annVol: s.annVol,
    sharpe: s.sharpe,
    sharpeSE,
    sharpePValue: 1 - normCdf(z),
    sortino: s.sortino,
    maxDrawdown: s.maxDrawdown,
    maxDDDurationBars: s.maxDDDurationBars,
    calmar: s.maxDrawdown < 0 ? s.cagr / Math.abs(s.maxDrawdown) : 0,
    trades: t.length,
    winRate: t.length ? wins.length / t.length : 0,
    lossRate: t.length ? losses.length / t.length : 0,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0,
    avgWin: wins.length ? mean(wins.map((x) => x.ret)) : 0,
    avgLoss: losses.length ? mean(losses.map((x) => x.ret)) : 0,
    avgTradeReturn: t.length ? mean(t.map((x) => x.ret)) : 0,
    expectancy: t.length ? mean(t.map((x) => x.pnl)) : 0,
    avgHoldingBars: t.length ? mean(t.map((x) => x.bars)) : 0,
    exposure: res.exposure.filter((e) => Math.abs(e) > 1e-9).length / Math.max(1, res.exposure.length),
    turnover: s.years > 0 && avgEq > 0 ? res.tradedNotional / avgEq / s.years : 0,
    fees: res.totalFees,
    slippage: res.totalSlippage,
    borrow: res.totalBorrow,
    costDrag: cap > 0 ? costs / cap : 0,
    years: s.years,
    bench: { totalReturn: b.totalReturn, cagr: b.cagr, sharpe: b.sharpe, maxDrawdown: b.maxDrawdown, annVol: b.annVol },
    longestLosingStreak,
  };
}

export function periodReturns(times: number[], equity: number[], startEquity: number, period: "month" | "year") {
  const out: { key: string; year: number; month: number; ret: number }[] = [];
  let prevEnd = startEquity;
  let curKey = "";
  let last = startEquity;
  let y = 0;
  let mo = 0;
  times.forEach((t, i) => {
    const d = new Date(t);
    const key = period === "year" ? `${d.getUTCFullYear()}` : `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    if (key !== curKey) {
      if (curKey) {
        out.push({ key: curKey, year: y, month: mo, ret: last / prevEnd - 1 });
        prevEnd = last;
      }
      curKey = key;
      y = d.getUTCFullYear();
      mo = d.getUTCMonth();
    }
    last = equity[i];
  });
  if (curKey) out.push({ key: curKey, year: y, month: mo, ret: last / prevEnd - 1 });
  return out;
}

export function rollingSharpe(returns: number[], window: number, bpy: number): number[] {
  return returns.map((_, i) => {
    if (i < window) return NaN;
    const w = returns.slice(i - window + 1, i + 1);
    const sd = std(w);
    return sd > 0 ? (mean(w) / sd) * Math.sqrt(bpy) : 0;
  });
}

export function rollingVol(returns: number[], window: number, bpy: number): number[] {
  return returns.map((_, i) => (i < window ? NaN : std(returns.slice(i - window + 1, i + 1)) * Math.sqrt(bpy)));
}

export function tradeReturns(trades: Trade[]) {
  return trades.map((t) => t.ret);
}

/** Plain-language verdicts used by the results page and the offline mentor. */
export function diagnose(m: Metrics, res: BacktestResult): { level: "ok" | "warn" | "bad"; text: string }[] {
  const out: { level: "ok" | "warn" | "bad"; text: string }[] = [];
  if (m.trades < 30) out.push({ level: "bad", text: `Only ${m.trades} trades. With fewer than ~30 independent trades, win rate and average trade are extremely noisy — treat any conclusion as anecdotal.` });
  else if (m.trades < 100) out.push({ level: "warn", text: `${m.trades} trades is a modest sample. Confidence intervals on per-trade statistics are still wide.` });
  if (m.sharpe > 3) out.push({ level: "warn", text: `Sharpe of ${m.sharpe.toFixed(2)} is unusually high for a simple daily strategy. Check for look-ahead bias, unrealistic costs or overfitting before believing it.` });
  if (m.sharpePValue > 0.05) out.push({ level: "warn", text: `The Sharpe ratio is not statistically distinguishable from zero at 5% (one-sided p ≈ ${m.sharpePValue.toFixed(2)}). This result could plausibly be luck.` });
  else out.push({ level: "ok", text: `Sharpe is statistically above zero (p ≈ ${m.sharpePValue.toFixed(3)}) — but this p-value assumes you only tested ONE configuration. Every extra variation you try weakens it.` });
  if (m.totalReturn < m.bench.totalReturn && m.sharpe < m.bench.sharpe) out.push({ level: "warn", text: "The strategy underperformed buy-and-hold on both return and risk-adjusted return over this period." });
  if (m.sharpe > m.bench.sharpe && m.totalReturn < m.bench.totalReturn) out.push({ level: "ok", text: "Lower total return than buy-and-hold but better risk-adjusted return — the strategy spent time out of the market or reduced drawdowns." });
  if (res.config.feeBps + res.config.slippageBps < 5) out.push({ level: "warn", text: "Transaction cost assumptions are very low. Re-run with higher fees/slippage to test cost sensitivity." });
  if (m.costDrag > 0.2) out.push({ level: "warn", text: `Costs consumed ${(m.costDrag * 100).toFixed(0)}% of starting capital. High turnover makes the strategy fragile to cost assumptions.` });
  if (m.maxDrawdown < -0.4) out.push({ level: "bad", text: `Max drawdown of ${(m.maxDrawdown * 100).toFixed(0)}% — most people abandon a strategy long before such a loss. Consider smaller sizing.` });
  if (m.winRate > 0.7 && m.profitFactor < 1.2) out.push({ level: "warn", text: "High win rate but thin profit factor: many small wins, a few large losses. This profile can hide tail risk." });
  if (m.years < 3) out.push({ level: "warn", text: `Only ${m.years.toFixed(1)} years tested. The result likely covers only one or two market regimes.` });
  out.push({ level: "warn", text: "This is an in-sample backtest. Validate out-of-sample and with walk-forward analysis before drawing conclusions." });
  return out;
}
