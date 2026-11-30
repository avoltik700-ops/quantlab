import type { Bar } from "../types";
import { atr as atrFn, realizedVol } from "../indicators";

/**
 * QuantLab event-driven bar backtester (single asset).
 *
 * EXECUTION ASSUMPTIONS (shown to the user in the UI):
 * 1. A strategy emits a target direction (-1 short, 0 flat, +1 long) using data up to and
 *    including the CLOSE of bar i.
 * 2. That target is executed at the OPEN of bar i+1 (default) or the CLOSE of bar i+1.
 *    It is never filled at the close of the bar that produced the signal (that would be
 *    look-ahead: you cannot know the close until it has happened).
 * 3. Market fills pay slippage (adverse, in bps of price) and fees (bps of filled notional).
 * 4. Stop-losses are resting stop orders checked against each bar's low/high. If the bar
 *    OPENS beyond the stop (a gap), the fill is the open — worse than the stop. Stop fills pay slippage.
 * 5. Take-profits are resting limit orders: filled at the limit price (or the open if it gaps
 *    through favourably), no slippage, fees still apply.
 * 6. If both stop and take-profit fall inside the same bar we cannot know which came first
 *    from OHLC data, so we assume the STOP was hit first (conservative).
 * 7. After a stop/take-profit exit the strategy does not re-enter in the same direction until
 *    its signal changes (prevents instant re-entry loops).
 * 8. Position sizes are computed with information available at the decision time.
 * 9. Any open position is closed at the final bar's close so every trade is accounted for.
 */

export type SizingMode = "percent_equity" | "risk_per_trade" | "vol_target";
export type ExecMode = "next_open" | "next_close";

export interface BacktestConfig {
  initialCapital: number;
  feeBps: number;
  slippageBps: number;
  sizing: SizingMode;
  allocationPct: number; // percent_equity: % of equity per position
  riskPct: number; // risk_per_trade: % of equity lost if stop is hit
  volTargetPct: number; // vol_target: annualized target volatility of the position
  volLookback: number;
  maxAllocationPct: number; // hard cap on position notional as % of equity
  maxLeverage: number; // gross notional / equity cap
  allowShort: boolean;
  reinvest: boolean; // size from current equity (true) or from initial capital (false)
  stopType: "none" | "percent" | "atr";
  stopValue: number;
  takeProfitType: "none" | "percent" | "atr" | "rr";
  takeProfitValue: number;
  atrPeriod: number;
  borrowRateAnnualPct: number; // cost of borrowing for shorts
  exec: ExecMode;
  riskFreePct: number;
}

export const DEFAULT_CONFIG: BacktestConfig = {
  initialCapital: 10_000,
  feeBps: 10,
  slippageBps: 5,
  sizing: "percent_equity",
  allocationPct: 100,
  riskPct: 1,
  volTargetPct: 20,
  volLookback: 20,
  maxAllocationPct: 100,
  maxLeverage: 1,
  allowShort: false,
  reinvest: true,
  stopType: "none",
  stopValue: 5,
  takeProfitType: "none",
  takeProfitValue: 10,
  atrPeriod: 14,
  borrowRateAnnualPct: 3,
  exec: "next_open",
  riskFreePct: 0,
};

export type ExitReason = "signal" | "reverse" | "stop_loss" | "take_profit" | "end_of_test";

export interface Trade {
  id: number;
  dir: 1 | -1;
  entryIdx: number;
  exitIdx: number;
  entryTime: number;
  exitTime: number;
  entryPrice: number; // actual fill incl. slippage
  exitPrice: number;
  qty: number; // absolute units
  notional: number; // entry notional
  pnl: number; // net of fees, slippage (implicit in fills) and borrow
  ret: number; // pnl / entry notional
  fees: number;
  slippage: number;
  borrow: number;
  bars: number;
  exitReason: ExitReason;
  stop?: number;
  target?: number;
  mae: number; // max adverse excursion (fraction)
  mfe: number; // max favourable excursion (fraction)
}

export interface BacktestResult {
  config: BacktestConfig;
  startIdx: number;
  endIdx: number;
  times: number[];
  equity: number[]; // mark-to-market at each bar close in range
  benchmark: number[]; // buy & hold with the same costs
  exposure: number[]; // signed notional / equity at close
  returns: number[]; // per-bar simple returns of equity
  trades: Trade[];
  totalFees: number;
  totalSlippage: number;
  totalBorrow: number;
  tradedNotional: number;
  warnings: string[];
  barsPerYear: number;
}

export function runBacktest(
  bars: Bar[],
  target: number[],
  cfg: BacktestConfig,
  barsPerYear: number,
  range?: { start?: number; end?: number },
): BacktestResult {
  const warnings: string[] = [];
  const start = Math.max(1, range?.start ?? 1);
  const end = Math.min(bars.length - 1, range?.end ?? bars.length - 1);
  const fee = cfg.feeBps / 10_000;
  const slip = cfg.slippageBps / 10_000;
  const atrS = cfg.stopType === "atr" || cfg.takeProfitType === "atr" ? atrFn(bars, cfg.atrPeriod) : [];
  const vol = cfg.sizing === "vol_target" ? realizedVol(bars.map((b) => b.c), cfg.volLookback, barsPerYear) : [];
  if (cfg.sizing === "risk_per_trade" && cfg.stopType === "none") warnings.push("Risk-per-trade sizing needs a stop-loss; fell back to percent-of-equity sizing.");
  if (cfg.feeBps === 0 && cfg.slippageBps === 0) warnings.push("Zero fees and zero slippage is unrealistic — results are optimistic.");

  let cash = cfg.initialCapital;
  let qty = 0; // signed units
  let open: (Trade & { _entryFeeSlip: number }) | null = null;
  let lockout = 0;
  let pending = sanitize(target[start - 1], cfg.allowShort);
  const trades: Trade[] = [];
  const times: number[] = [];
  const equity: number[] = [];
  const exposure: number[] = [];
  const returns: number[] = [];
  let totalFees = 0;
  let totalSlip = 0;
  let totalBorrow = 0;
  let traded = 0;
  let prevEquity = cfg.initialCapital;
  let tradeId = 0;

  const markEquity = (price: number) => cash + qty * price;

  const closePosition = (i: number, refPrice: number, reason: ExitReason, isLimit = false) => {
    if (!open || qty === 0) return;
    const dir = open.dir;
    const units = Math.abs(qty);
    const fill = isLimit ? refPrice : dir === 1 ? refPrice * (1 - slip) : refPrice * (1 + slip);
    const notional = units * fill;
    const f = notional * fee;
    const s = isLimit ? 0 : units * refPrice * slip;
    if (dir === 1) cash += notional - f;
    else cash -= notional + f;
    totalFees += f;
    totalSlip += s;
    traded += notional;
    const gross = dir * units * (fill - open.entryPrice);
    const pnl = gross - open.fees - f - open.borrow;
    trades.push({
      ...open,
      exitIdx: i,
      exitTime: bars[i].t,
      exitPrice: fill,
      fees: open.fees + f,
      slippage: open.slippage + s,
      pnl,
      ret: pnl / open.notional,
      bars: i - open.entryIdx,
      exitReason: reason,
    });
    qty = 0;
    open = null;
  };

  const openPosition = (i: number, refPrice: number, dir: 1 | -1, decisionIdx: number) => {
    const eq = markEquity(refPrice);
    if (eq <= 0) return;
    const base = cfg.reinvest ? eq : Math.min(cfg.initialCapital, eq);
    const fillRef = dir === 1 ? refPrice * (1 + slip) : refPrice * (1 - slip);
    const a = atrS[decisionIdx];
    let stop: number | undefined;
    if (cfg.stopType === "percent") stop = fillRef * (1 - (dir * cfg.stopValue) / 100);
    else if (cfg.stopType === "atr" && Number.isFinite(a)) stop = fillRef - dir * cfg.stopValue * a;
    let tp: number | undefined;
    if (cfg.takeProfitType === "percent") tp = fillRef * (1 + (dir * cfg.takeProfitValue) / 100);
    else if (cfg.takeProfitType === "atr" && Number.isFinite(a)) tp = fillRef + dir * cfg.takeProfitValue * a;
    else if (cfg.takeProfitType === "rr" && stop !== undefined) tp = fillRef + dir * cfg.takeProfitValue * Math.abs(fillRef - stop);

    let notional: number;
    if (cfg.sizing === "risk_per_trade" && stop !== undefined) {
      const dist = Math.abs(fillRef - stop) + fillRef * (fee * 2 + slip);
      notional = ((base * cfg.riskPct) / 100 / dist) * fillRef;
    } else if (cfg.sizing === "vol_target") {
      const v = vol[decisionIdx];
      notional = Number.isFinite(v) && v > 0 ? base * (cfg.volTargetPct / 100 / v) : 0;
    } else {
      notional = (base * cfg.allocationPct) / 100;
    }
    const cap = eq * Math.min(cfg.maxAllocationPct / 100, cfg.maxLeverage);
    notional = Math.min(notional, cap);
    const units = notional / (fillRef * (1 + fee));
    if (!(units > 0)) return;
    const n = units * fillRef;
    const f = n * fee;
    const s = units * refPrice * slip;
    if (dir === 1) cash -= n + f;
    else cash += n - f;
    qty = dir * units;
    totalFees += f;
    totalSlip += s;
    traded += n;
    open = {
      id: ++tradeId, dir, entryIdx: i, exitIdx: i, entryTime: bars[i].t, exitTime: bars[i].t,
      entryPrice: fillRef, exitPrice: fillRef, qty: units, notional: n, pnl: 0, ret: 0,
      fees: f, slippage: s, borrow: 0, bars: 0, exitReason: "signal", stop, target: tp,
      mae: 0, mfe: 0, _entryFeeSlip: f + s,
    };
  };

  const execute = (i: number, price: number) => {
    const cur = qty > 0 ? 1 : qty < 0 ? -1 : 0;
    if (pending === cur) return;
    if (cur !== 0) closePosition(i, price, pending === 0 ? "signal" : "reverse");
    if (pending !== 0) openPosition(i, price, pending as 1 | -1, i - 1);
  };

  const checkStops = (i: number, allowGap: boolean) => {
    if (!open) return;
    const b = bars[i];
    const d = open.dir;
    const st = open.stop;
    const tp = open.target;
    if (d === 1) {
      if (st !== undefined && allowGap && b.o <= st) return exitBy(i, b.o, "stop_loss");
      if (tp !== undefined && allowGap && b.o >= tp) return exitBy(i, b.o, "take_profit", true);
      if (st !== undefined && b.l <= st) return exitBy(i, st, "stop_loss");
      if (tp !== undefined && b.h >= tp) return exitBy(i, tp, "take_profit", true);
    } else {
      if (st !== undefined && allowGap && b.o >= st) return exitBy(i, b.o, "stop_loss");
      if (tp !== undefined && allowGap && b.o <= tp) return exitBy(i, b.o, "take_profit", true);
      if (st !== undefined && b.h >= st) return exitBy(i, st, "stop_loss");
      if (tp !== undefined && b.l <= tp) return exitBy(i, tp, "take_profit", true);
    }
  };
  const exitBy = (i: number, price: number, reason: ExitReason, limit = false) => {
    const d = open!.dir;
    closePosition(i, price, reason, limit);
    lockout = d;
    // the pending order for this bar (if any) was already processed; stay flat until signal changes
  };

  for (let i = start; i <= end; i++) {
    const b = bars[i];
    const heldBefore = open !== null;
    if (cfg.exec === "next_open") {
      execute(i, b.o);
      // Stops apply to positions held into this bar (gap check) and to positions opened at this open.
      checkStops(i, heldBefore);
    } else {
      checkStops(i, heldBefore);
      execute(i, b.c);
    }
    if (open) {
      const o = open as Trade;
      const openedAtClose = cfg.exec === "next_close" && o.entryIdx === i;
      if (!openedAtClose) {
        const adverse = o.dir === 1 ? b.l / o.entryPrice - 1 : o.entryPrice / b.h - 1;
        const fav = o.dir === 1 ? b.h / o.entryPrice - 1 : o.entryPrice / b.l - 1;
        o.mae = Math.min(o.mae, adverse);
        o.mfe = Math.max(o.mfe, fav);
      }
      // Financing: shorts pay a borrow fee; leveraged longs (negative cash) pay margin interest.
      let cost = 0;
      if (qty < 0) cost = (Math.abs(qty) * b.c * cfg.borrowRateAnnualPct) / 100 / barsPerYear;
      else if (cash < 0) cost = (-cash * cfg.borrowRateAnnualPct) / 100 / barsPerYear;
      if (cost > 0) {
        cash -= cost;
        o.borrow += cost;
        totalBorrow += cost;
      }
    }
    if (i === end && open) closePosition(i, b.c, "end_of_test");
    const eq = markEquity(b.c);
    times.push(b.t);
    equity.push(eq);
    exposure.push(eq > 0 ? (qty * b.c) / eq : 0);
    returns.push(prevEquity > 0 ? eq / prevEquity - 1 : 0);
    prevEquity = eq;
    if (eq <= 0) {
      warnings.push(`Account equity reached zero on ${new Date(b.t).toISOString().slice(0, 10)} — simulation stopped (ruin).`);
      break;
    }
    // Decide the order for the next bar using information up to this close.
    let t = sanitize(target[i], cfg.allowShort);
    if (lockout !== 0) {
      if (t === lockout) t = 0;
      else lockout = 0;
    }
    pending = t;
  }

  // Buy & hold benchmark with identical cost assumptions
  const benchmark: number[] = [];
  {
    const refOpen = bars[start].o;
    const fill = refOpen * (1 + slip);
    const units = cfg.initialCapital / (fill * (1 + fee));
    const rest = cfg.initialCapital - units * fill * (1 + fee);
    for (let i = start; i < start + equity.length; i++) benchmark.push(rest + units * bars[i].c);
  }

  return {
    config: cfg, startIdx: start, endIdx: start + equity.length - 1, times, equity, benchmark, exposure, returns,
    trades, totalFees, totalSlippage: totalSlip, totalBorrow, tradedNotional: traded, warnings, barsPerYear,
  };
}

function sanitize(t: number | undefined, allowShort: boolean): number {
  if (t === undefined || !Number.isFinite(t)) return 0;
  const s = t > 0 ? 1 : t < 0 ? -1 : 0;
  return s < 0 && !allowShort ? 0 : s;
}
