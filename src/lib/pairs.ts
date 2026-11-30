import type { Bar } from "./types";
import { ols, engleGranger, correlation, mean, std } from "./stats";
import { logReturns } from "./indicators";

/**
 * Educational pairs-trading simulator.
 * - Hedge ratio β is estimated by OLS of A on B over a trailing window using ONLY past closes.
 * - Spread_t = A_t − β_t·B_t; z_t = (spread − rolling mean) / rolling std (same trailing window).
 * - Long spread (buy A, sell β·B) when z < −entry; short spread when z > entry; exit when |z| < exit;
 *   emergency stop when |z| > stopZ (divergence).
 * - Orders decided at close t fill at the next open with slippage and fees on BOTH legs.
 */
export interface PairsConfig {
  lookback: number;
  entryZ: number;
  exitZ: number;
  stopZ: number;
  capital: number;
  grossLeverage: number; // gross notional (|A| + |B|) as a multiple of equity
  feeBps: number;
  slippageBps: number;
  borrowPct: number;
}

export interface PairTrade {
  entryTime: number;
  exitTime: number;
  dir: 1 | -1;
  entryZ: number;
  exitZ: number;
  pnl: number;
  ret: number;
  bars: number;
  reason: "revert" | "stop" | "end";
}

export function alignPair(a: Bar[], b: Bar[]) {
  const mb = new Map(b.map((x) => [x.t, x]));
  const A: Bar[] = [];
  const B: Bar[] = [];
  for (const x of a) {
    const y = mb.get(x.t);
    if (y) {
      A.push(x);
      B.push(y);
    }
  }
  return { A, B };
}

export function pairDiagnostics(A: Bar[], B: Bar[], formationFrac = 0.5) {
  const n = Math.floor(A.length * formationFrac);
  const a = A.map((x) => x.c);
  const b = B.map((x) => x.c);
  const eg = engleGranger(a.slice(0, n), b.slice(0, n));
  const egFull = engleGranger(a, b);
  return {
    priceCorr: correlation(a, b),
    returnCorr: correlation(logReturns(a), logReturns(b)),
    formation: eg,
    full: egFull,
    formationBars: n,
  };
}

export function runPairs(A: Bar[], B: Bar[], cfg: PairsConfig, bpy: number) {
  const n = A.length;
  const L = cfg.lookback;
  const beta = new Array(n).fill(NaN);
  const spread = new Array(n).fill(NaN);
  const z = new Array(n).fill(NaN);
  for (let i = L; i < n; i++) {
    const xs = B.slice(i - L + 1, i + 1).map((x) => x.c);
    const ys = A.slice(i - L + 1, i + 1).map((x) => x.c);
    const r = ols(xs, ys);
    beta[i] = r.b;
    const window = ys.map((y, k) => y - r.b * xs[k]);
    const m = mean(window);
    const s = std(window);
    spread[i] = A[i].c - r.b * B[i].c;
    z[i] = s > 0 ? (spread[i] - m) / s : NaN;
  }
  const fee = cfg.feeBps / 1e4;
  const slip = cfg.slippageBps / 1e4;
  let cash = cfg.capital;
  let qa = 0;
  let qb = 0;
  let pending = 0;
  let pos = 0;
  let entry: { t: number; z: number; eq: number; i: number; dir: 1 | -1 } | null = null;
  const trades: PairTrade[] = [];
  const equity: number[] = [];
  const times: number[] = [];
  let fees = 0;
  let pendingReason: PairTrade["reason"] = "revert";
  let stopLock = false;
  const fill = (qty: number, px: number) => {
    const f = qty > 0 ? px * (1 + slip) : px * (1 - slip);
    const cost = Math.abs(qty) * f * fee;
    cash -= qty * f + cost;
    fees += cost;
  };
  for (let i = L + 1; i < n; i++) {
    // execute decision from previous close
    if (pending !== pos) {
      const eqNow = cash + qa * A[i].o + qb * B[i].o;
      if (pos !== 0) {
        fill(-qa, A[i].o);
        fill(-qb, B[i].o);
        qa = 0;
        qb = 0;
        const eqAfter = cash;
        if (entry) trades.push({ entryTime: entry.t, exitTime: A[i].t, dir: entry.dir, entryZ: entry.z, exitZ: z[i - 1], pnl: eqAfter - entry.eq, ret: eqAfter / entry.eq - 1, bars: i - entry.i, reason: pendingReason });
        entry = null;
      }
      if (pending !== 0) {
        const eq = cash;
        const bt = beta[i - 1];
        const gross = eq * cfg.grossLeverage;
        // units: qa = dir*k, qb = -dir*β*k ; gross = k*(A + |β|B)
        const k = gross / (A[i].o + Math.abs(bt) * B[i].o);
        entry = { t: A[i].t, z: z[i - 1], eq, i, dir: pending as 1 | -1 };
        fill(pending * k, A[i].o);
        fill(-pending * bt * k, B[i].o);
        qa = pending * k;
        qb = -pending * bt * k;
      }
      void eqNow;
      pos = pending;
    }
    // borrow cost on the short leg
    const shortNotional = (qa < 0 ? -qa * A[i].c : 0) + (qb < 0 ? -qb * B[i].c : 0);
    const borrow = (shortNotional * cfg.borrowPct) / 100 / bpy;
    cash -= borrow;
    const eq = cash + qa * A[i].c + qb * B[i].c;
    equity.push(eq);
    times.push(A[i].t);
    // decide for next bar
    const zi = z[i];
    let next = pos;
    if (Number.isFinite(zi)) {
      if (pos === 0) {
        if (zi < -cfg.entryZ) next = 1;
        else if (zi > cfg.entryZ) next = -1;
      } else if (Math.abs(zi) > cfg.stopZ) {
        next = 0;
        pendingReason = "stop";
      } else if ((pos === 1 && zi > -cfg.exitZ) || (pos === -1 && zi < cfg.exitZ)) {
        next = 0;
        pendingReason = "revert";
      }
    }
    // after a stop, wait until z returns inside the entry band before re-entering
    if (pos !== 0 && next === 0 && pendingReason === "stop") stopLock = true;
    if (stopLock && pos === 0 && Math.abs(zi) <= cfg.entryZ) stopLock = false;
    if (stopLock && pos === 0) next = 0;
    pending = next;
    if (i === n - 1 && pos !== 0 && entry) {
      trades.push({ entryTime: entry.t, exitTime: A[i].t, dir: entry.dir, entryZ: entry.z, exitZ: zi, pnl: eq - entry.eq, ret: eq / entry.eq - 1, bars: i - entry.i, reason: "end" });
    }
  }
  const r = equity.map((e, k) => e / (k === 0 ? cfg.capital : equity[k - 1]) - 1);
  const sd = std(r);
  let peak = cfg.capital;
  let mdd = 0;
  for (const e of equity) {
    peak = Math.max(peak, e);
    mdd = Math.min(mdd, e / peak - 1);
  }
  const end = equity[equity.length - 1] ?? cfg.capital;
  const years = times.length > 1 ? (times[times.length - 1] - times[0]) / (365.25 * 86_400_000) : 1;
  return {
    beta, spread, z, equity, times, trades, fees,
    metrics: {
      totalReturn: end / cfg.capital - 1,
      cagr: end > 0 ? Math.pow(end / cfg.capital, 1 / years) - 1 : -1,
      sharpe: sd > 0 ? (mean(r) / sd) * Math.sqrt(bpy) : 0,
      maxDrawdown: mdd,
      trades: trades.length,
      winRate: trades.length ? trades.filter((t) => t.pnl > 0).length / trades.length : 0,
      stops: trades.filter((t) => t.reason === "stop").length,
    },
  };
}
