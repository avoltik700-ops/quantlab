import type { Bar } from "../types";
import * as I from "../indicators";
import type { BacktestConfig } from "../backtest/engine";

export interface ParamSpec {
  key: string;
  label: string;
  type: "int" | "float" | "select" | "bool";
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
  default: number | string | boolean;
  help?: string;
}

export type Params = Record<string, number | string | boolean>;

export interface Overlay {
  name: string;
  values: number[];
  pane?: "price" | "lower";
  dashed?: boolean;
}

export interface SignalOutput {
  target: number[];
  overlays: Overlay[];
}

export interface StrategyDef {
  id: string;
  name: string;
  family: string;
  summary: string;
  hypothesis: string;
  whyItMayWork: string[];
  whyItFails: string[];
  concepts: { term: string; text: string }[];
  rules: (p: Params) => string[];
  params: ParamSpec[];
  /** Config tweaks the strategy recommends (e.g. vol targeting). User can override in the lab. */
  suggestedConfig?: Partial<BacktestConfig>;
  /** Two numeric params suggested for sensitivity heatmaps / walk-forward grids. */
  gridParams: [string, string];
  signal: (bars: Bar[], p: Params, bpy: number) => SignalOutput;
}

const num = (p: Params, k: string) => Number(p[k]);
const bool = (p: Params, k: string) => p[k] === true || p[k] === "true";

export const STRATEGIES: StrategyDef[] = [
  {
    id: "trend_ma",
    name: "Moving-Average Trend Following",
    family: "Trend following",
    summary: "Be long while a fast moving average is above a slow one; step aside (or go short) when it is below.",
    hypothesis: "Prices exhibit trend persistence over weeks to months, so a lagging trend filter captures part of large moves while cutting losses in sustained declines.",
    whyItMayWork: [
      "Behavioural effects: investors under-react to news, then herd — moves continue for longer than a random walk would suggest.",
      "Risk transfer: trend followers are paid for providing liquidity to hedgers and for bearing crash risk in reversals.",
      "Positive skew: cutting losers and riding winners produces a few large wins that pay for many small losses.",
    ],
    whyItFails: [
      "Whipsaws: in sideways markets the averages cross repeatedly, each cross costing fees and slippage.",
      "Lag: by construction the signal confirms a trend late and exits late — part of every move is surrendered.",
      "Regime dependence: long trendless periods can produce multi-year drawdowns.",
      "Crowding and costs: on fast timeframes, transaction costs can eat the entire edge.",
    ],
    concepts: [
      { term: "Whipsaw", text: "A signal that reverses shortly after it fires, producing a small loss plus costs." },
      { term: "Lag", text: "A 50-bar SMA reflects prices centred ~25 bars ago. Faster averages lag less but whipsaw more." },
      { term: "Trend persistence", text: "Positive autocorrelation of returns over the holding horizon — the property the strategy needs." },
    ],
    rules: (p) => [
      `Fast MA = ${String(p.maType).toUpperCase()}(${p.fast}); Slow MA = ${String(p.maType).toUpperCase()}(${p.slow}) of the close.`,
      `Go long when fast MA crosses above slow MA (state: fast > slow).`,
      bool(p, "short") ? "Go short when fast MA is below slow MA." : "Exit to cash when fast MA crosses below slow MA.",
      "Signal at close → executed next bar.",
    ],
    params: [
      { key: "fast", label: "Fast MA period", type: "int", min: 2, max: 200, step: 1, default: 20 },
      { key: "slow", label: "Slow MA period", type: "int", min: 5, max: 400, step: 1, default: 50 },
      { key: "maType", label: "MA type", type: "select", default: "sma", options: [{ value: "sma", label: "Simple (SMA)" }, { value: "ema", label: "Exponential (EMA)" }, { value: "wma", label: "Weighted (WMA)" }] },
      { key: "short", label: "Short when trend is down", type: "bool", default: false },
    ],
    gridParams: ["fast", "slow"],
    signal: (bars, p) => {
      const c = I.closes(bars);
      const f = I.movingAverage(c, num(p, "fast"), String(p.maType));
      const s = I.movingAverage(c, num(p, "slow"), String(p.maType));
      const target = c.map((_, i) => (!Number.isFinite(f[i]) || !Number.isFinite(s[i]) ? 0 : f[i] > s[i] ? 1 : bool(p, "short") ? -1 : 0));
      if (num(p, "fast") >= num(p, "slow")) target.fill(0);
      return { target, overlays: [{ name: `Fast ${p.fast}`, values: f }, { name: `Slow ${p.slow}`, values: s }] };
    },
  },
  {
    id: "momentum",
    name: "Time-Series Momentum",
    family: "Momentum",
    summary: "Hold the asset when its own trailing return over a lookback window is positive (optionally beyond a threshold).",
    hypothesis: "An asset's past return over 1–12 months is positively related to its next-period return (time-series momentum).",
    whyItMayWork: [
      "Slow diffusion of information and under-reaction to news.",
      "Institutional flows (rebalancing, trend-following funds) reinforce existing moves.",
      "Documented across many asset classes in academic research — though weaker in recent decades.",
    ],
    whyItFails: [
      "Momentum crashes: sharp reversals after bear markets (e.g. 2009 equity rebound) hurt momentum badly.",
      "Lookback choice matters and is easy to overfit.",
      "Single-asset momentum is far less diversified than the multi-asset versions studied academically.",
    ],
    concepts: [
      { term: "Time-series vs cross-sectional", text: "Time-series momentum compares an asset to its own past; cross-sectional ranks many assets and buys the relative winners." },
      { term: "Skip period", text: "Skipping the most recent bars avoids short-term reversal effects that contaminate the signal." },
      { term: "Relative strength", text: "Performance of one asset relative to another or to a benchmark — the basis of cross-sectional momentum." },
    ],
    rules: (p) => [
      `Momentum = close[t-${p.skip}] / close[t-${p.skip}-${p.lookback}] - 1.`,
      `Long if momentum > ${p.threshold}%.`,
      bool(p, "short") ? `Short if momentum < -${p.threshold}%.` : "Otherwise flat.",
    ],
    params: [
      { key: "lookback", label: "Lookback (bars)", type: "int", min: 5, max: 400, step: 1, default: 90 },
      { key: "skip", label: "Skip most recent (bars)", type: "int", min: 0, max: 40, step: 1, default: 0 },
      { key: "threshold", label: "Threshold %", type: "float", min: 0, max: 50, step: 0.5, default: 0 },
      { key: "short", label: "Allow short", type: "bool", default: false },
    ],
    gridParams: ["lookback", "threshold"],
    signal: (bars, p) => {
      const c = I.closes(bars);
      const lb = num(p, "lookback");
      const sk = num(p, "skip");
      const th = num(p, "threshold") / 100;
      const mom = c.map((_, i) => (i - sk - lb >= 0 ? c[i - sk] / c[i - sk - lb] - 1 : NaN));
      const target = mom.map((m) => (!Number.isFinite(m) ? 0 : m > th ? 1 : m < -th && bool(p, "short") ? -1 : 0));
      return { target, overlays: [{ name: `Momentum ${lb} (%)`, values: mom.map((m) => m * 100), pane: "lower" }] };
    },
  },
  {
    id: "mean_reversion",
    name: "Z-Score Mean Reversion",
    family: "Mean reversion",
    summary: "Buy when price is far below its rolling mean (in standard deviations); exit as it reverts toward the mean.",
    hypothesis: "Short-term deviations from a local average are partly noise or liquidity-driven overreactions that tend to reverse.",
    whyItMayWork: [
      "Liquidity provision: buying from forced sellers earns a premium when prices snap back.",
      "Range-bound assets (or spreads) have a stable anchor that prices oscillate around.",
    ],
    whyItFails: [
      "Catching falling knives: in a trending decline, 'cheap' keeps getting cheaper.",
      "The rolling mean and standard deviation themselves move — the 'mean' you revert to is not fixed.",
      "Negative skew: many small wins and occasional large losses; stops are essential but reduce win rate.",
      "Assumes stationarity that price levels rarely have.",
    ],
    concepts: [
      { term: "Z-score", text: "(price − rolling mean) / rolling std. A z of −2 means price is two standard deviations below its recent average." },
      { term: "Stationarity", text: "A series whose statistical properties are stable over time. Mean reversion strategies implicitly assume it." },
      { term: "Regime dependence", text: "Mean reversion works in ranges and fails in trends — the opposite of trend following." },
    ],
    rules: (p) => [
      `z = (close − SMA(${p.window})) / STD(${p.window}).`,
      `Enter long when z < −${p.entryZ}; exit when z > −${p.exitZ}.`,
      bool(p, "short") ? `Enter short when z > ${p.entryZ}; exit when z < ${p.exitZ}.` : "No shorts.",
      Number(p.trendFilter) > 0 ? `Only trade longs when close > SMA(${p.trendFilter}) (trend filter).` : "No trend filter.",
    ],
    params: [
      { key: "window", label: "Rolling window", type: "int", min: 5, max: 200, step: 1, default: 20 },
      { key: "entryZ", label: "Entry |z|", type: "float", min: 0.5, max: 4, step: 0.1, default: 2 },
      { key: "exitZ", label: "Exit |z|", type: "float", min: -1, max: 2, step: 0.1, default: 0 },
      { key: "trendFilter", label: "Trend filter SMA (0 = off)", type: "int", min: 0, max: 400, step: 10, default: 0 },
      { key: "short", label: "Allow short", type: "bool", default: false },
    ],
    gridParams: ["window", "entryZ"],
    signal: (bars, p) => {
      const c = I.closes(bars);
      const w = num(p, "window");
      const z = I.zscore(c, w);
      const tf = num(p, "trendFilter");
      const trend = tf > 0 ? I.sma(c, tf) : null;
      const eZ = num(p, "entryZ");
      const xZ = num(p, "exitZ");
      const target = new Array(c.length).fill(0);
      let pos = 0;
      for (let i = 0; i < c.length; i++) {
        const zi = z[i];
        if (!Number.isFinite(zi)) { target[i] = 0; continue; }
        if (pos === 1 && zi > -xZ) pos = 0;
        if (pos === -1 && zi < xZ) pos = 0;
        if (pos === 0) {
          const trendOk = !trend || (Number.isFinite(trend[i]) && c[i] > trend[i]);
          if (zi < -eZ && trendOk) pos = 1;
          else if (bool(p, "short") && zi > eZ && (!trend || c[i] < trend[i])) pos = -1;
        }
        target[i] = pos;
      }
      const m = I.sma(c, w);
      const sd = I.rollingStd(c, w);
      return {
        target,
        overlays: [
          { name: `SMA ${w}`, values: m },
          { name: `−${eZ}σ band`, values: m.map((v, i) => v - eZ * sd[i]), dashed: true },
          { name: `+${eZ}σ band`, values: m.map((v, i) => v + eZ * sd[i]), dashed: true },
          { name: "z-score", values: z, pane: "lower" },
        ],
      };
    },
  },
  {
    id: "breakout",
    name: "Donchian Channel Breakout",
    family: "Breakout",
    summary: "Buy when the close exceeds the highest high of the prior N bars; exit when it falls below the lowest low of the prior M bars.",
    hypothesis: "A move beyond a well-watched range signals new information or a shift in supply/demand that tends to continue.",
    whyItMayWork: [
      "Stop orders cluster beyond obvious highs/lows; triggering them can fuel continuation.",
      "Breakouts from low-volatility ranges often precede volatility expansion.",
      "It is a form of trend following with a clear, objective entry level.",
    ],
    whyItFails: [
      "False breakouts: price pokes through the level and immediately reverses.",
      "Slippage on breakout bars is typically worse than average — everyone is buying at once.",
      "Long exit channels give back a lot of open profit.",
    ],
    concepts: [
      { term: "False breakout", text: "A break of a level that fails to follow through. Volume or volatility filters try to reduce these." },
      { term: "Volume confirmation", text: "Requiring above-average volume on the breakout bar, on the theory that real breakouts attract participation." },
      { term: "Donchian channel", text: "The band formed by the highest high and lowest low of the last N bars." },
    ],
    rules: (p) => [
      `Upper = highest high of the previous ${p.entryN} bars (current bar excluded).`,
      `Enter long when close > Upper${Number(p.volMult) > 0 ? ` and volume > ${p.volMult} × SMA20(volume)` : ""}.`,
      `Exit when close < lowest low of the previous ${p.exitN} bars.`,
      bool(p, "short") ? "Mirror rules for shorts." : "Long only.",
    ],
    params: [
      { key: "entryN", label: "Entry channel (bars)", type: "int", min: 5, max: 250, step: 1, default: 55 },
      { key: "exitN", label: "Exit channel (bars)", type: "int", min: 3, max: 200, step: 1, default: 20 },
      { key: "volMult", label: "Volume confirm × avg (0 = off)", type: "float", min: 0, max: 3, step: 0.1, default: 0 },
      { key: "short", label: "Allow short", type: "bool", default: false },
    ],
    gridParams: ["entryN", "exitN"],
    signal: (bars, p) => {
      const up = I.priorHighest(bars, num(p, "entryN"));
      const dn = I.priorLowest(bars, num(p, "entryN"));
      const exL = I.priorLowest(bars, num(p, "exitN"));
      const exS = I.priorHighest(bars, num(p, "exitN"));
      const vs = I.sma(bars.map((b) => b.v), 20);
      const vm = num(p, "volMult");
      const target = new Array(bars.length).fill(0);
      let pos = 0;
      for (let i = 0; i < bars.length; i++) {
        const c = bars[i].c;
        const volOk = vm <= 0 || (Number.isFinite(vs[i]) && bars[i].v > vm * vs[i]);
        if (pos === 1 && c < exL[i]) pos = 0;
        if (pos === -1 && c > exS[i]) pos = 0;
        if (pos === 0 && Number.isFinite(up[i])) {
          if (c > up[i] && volOk) pos = 1;
          else if (bool(p, "short") && c < dn[i] && volOk) pos = -1;
        }
        target[i] = pos;
      }
      return { target, overlays: [{ name: `High ${p.entryN}`, values: up }, { name: `Low ${p.exitN}`, values: exL, dashed: true }] };
    },
  },
  {
    id: "vol_target_trend",
    name: "Volatility-Targeted Trend",
    family: "Volatility / sizing",
    summary: "A trend filter decides direction; position size is set so that each position targets the same annualized volatility.",
    hypothesis: "Normalizing exposure by volatility keeps risk roughly constant across calm and turbulent periods, improving risk-adjusted returns and making drawdowns more predictable.",
    whyItMayWork: [
      "Volatility clusters: recent volatility is a decent forecast of near-term volatility.",
      "Equal risk per position stops a volatile asset from dominating results.",
      "Reducing exposure in high-vol periods often avoids the worst of crashes (which are high-vol).",
    ],
    whyItFails: [
      "Volatility forecasts lag — sudden jumps from a calm regime still hit at full size.",
      "In calm periods sizing increases, possibly with leverage, right before a vol spike.",
      "It does not create an edge — it reshapes risk. The trend filter still has to work.",
    ],
    concepts: [
      { term: "Volatility targeting", text: "Position notional = equity × (target vol ÷ realized vol). A 40%-vol asset gets half the size of a 20%-vol asset." },
      { term: "Exposure normalization", text: "Comparing positions by risk contribution rather than by dollars." },
      { term: "ATR sizing", text: "A related approach: units = risk budget ÷ (k × ATR), used by classic turtle-style systems." },
    ],
    rules: (p) => [
      `Direction: long when close > SMA(${p.trend})${bool(p, "short") ? ", short when below" : ", otherwise flat"}.`,
      "Sizing: notional = equity × target vol ÷ realized vol (set in the lab's sizing panel; defaults applied when you load this strategy).",
      "Size is fixed at entry using volatility known at the decision bar.",
    ],
    params: [
      { key: "trend", label: "Trend SMA", type: "int", min: 10, max: 400, step: 5, default: 100 },
      { key: "short", label: "Allow short", type: "bool", default: false },
    ],
    suggestedConfig: { sizing: "vol_target", volTargetPct: 20, volLookback: 20, maxAllocationPct: 200, maxLeverage: 2 },
    gridParams: ["trend", "trend"],
    signal: (bars, p, bpy) => {
      const c = I.closes(bars);
      const s = I.sma(c, num(p, "trend"));
      const target = c.map((v, i) => (!Number.isFinite(s[i]) ? 0 : v > s[i] ? 1 : bool(p, "short") ? -1 : 0));
      return { target, overlays: [{ name: `SMA ${p.trend}`, values: s }, { name: "Realized vol 20 (%)", values: I.realizedVol(c, 20, bpy).map((v) => v * 100), pane: "lower" }] };
    },
  },
  {
    id: "rsi_reversion",
    name: "RSI Oversold Bounce (with trend filter)",
    family: "Mean reversion",
    summary: "Buy short-term oversold conditions (low RSI) only while the long-term trend is up; exit when RSI recovers.",
    hypothesis: "Short-term pullbacks within an uptrend are more likely to recover than pullbacks in a downtrend.",
    whyItMayWork: ["Combines a slow trend filter (avoid falling knives) with fast mean reversion.", "Pullbacks in strong assets attract dip buyers."],
    whyItFails: ["Trend filters react late at major tops.", "Short holding periods make it cost-sensitive.", "RSI thresholds are popular — and thus easy to overfit."],
    concepts: [{ term: "RSI", text: "Relative Strength Index: ratio of average gains to average losses mapped to 0–100. Below 30 is conventionally 'oversold'." }],
    rules: (p) => [`Long when RSI(${p.rsiN}) < ${p.entry} and close > SMA(${p.trend}).`, `Exit when RSI > ${p.exit}.`],
    params: [
      { key: "rsiN", label: "RSI period", type: "int", min: 2, max: 30, step: 1, default: 3 },
      { key: "entry", label: "Entry RSI below", type: "float", min: 5, max: 50, step: 1, default: 20 },
      { key: "exit", label: "Exit RSI above", type: "float", min: 40, max: 95, step: 1, default: 65 },
      { key: "trend", label: "Trend SMA (0 = off)", type: "int", min: 0, max: 400, step: 10, default: 200 },
    ],
    gridParams: ["rsiN", "entry"],
    signal: (bars, p) => {
      const c = I.closes(bars);
      const r = I.rsi(c, num(p, "rsiN"));
      const tN = num(p, "trend");
      const t = tN > 0 ? I.sma(c, tN) : null;
      const target = new Array(c.length).fill(0);
      let pos = 0;
      for (let i = 0; i < c.length; i++) {
        if (!Number.isFinite(r[i])) continue;
        if (pos === 1 && r[i] > num(p, "exit")) pos = 0;
        if (pos === 0 && r[i] < num(p, "entry") && (!t || (Number.isFinite(t[i]) && c[i] > t[i]))) pos = 1;
        target[i] = pos;
      }
      return { target, overlays: [...(t ? [{ name: `SMA ${tN}`, values: t }] : []), { name: `RSI ${p.rsiN}`, values: r, pane: "lower" as const }] };
    },
  },
  {
    id: "buy_hold",
    name: "Buy & Hold (benchmark)",
    family: "Benchmark",
    summary: "Always long. Every strategy should be compared against simply holding the asset with the same costs.",
    hypothesis: "The asset has a positive long-run expected return (a risk premium).",
    whyItMayWork: ["Lowest possible turnover and costs.", "Captures the full risk premium if it exists."],
    whyItFails: ["Full exposure to every drawdown.", "Single-asset risk: the asset could go to zero."],
    concepts: [{ term: "Benchmark", text: "The do-nothing alternative. A strategy that cannot beat it after costs and risk adjustment is not adding value." }],
    rules: () => ["Long from the first tradable bar to the last."],
    params: [],
    gridParams: ["", ""],
    signal: (bars) => ({ target: bars.map(() => 1), overlays: [] }),
  },
];

export const getStrategy = (id: string) => STRATEGIES.find((s) => s.id === id);

export function defaultParams(def: StrategyDef): Params {
  return Object.fromEntries(def.params.map((p) => [p.key, p.default]));
}
