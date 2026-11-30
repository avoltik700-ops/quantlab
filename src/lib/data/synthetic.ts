import { mulberry32, normal, fatTail, type Rng } from "../rng";
import { DAY_MS, type Bar, type Dataset } from "../types";

/**
 * Synthetic market generator.
 * Price follows a regime-switching process: each regime has its own drift, volatility and
 * mean-reversion strength. Intrabar highs/lows come from a simulated sub-path, so OHLC is
 * internally consistent (l <= o,c <= h). Everything is seeded and reproducible.
 *
 * THIS IS NOT REAL MARKET DATA. It exists so the app works offline and so that lessons can
 * show known, controlled behaviour (e.g. a strongly trending or strongly ranging series).
 */
export interface Regime {
  name: string;
  driftAnnual: number; // e.g. 0.4 = +40%/yr expected log drift
  volAnnual: number;
  meanRevert: number; // 0 = random walk, >0 pulls log price toward an anchor
  avgLengthBars: number;
}

export interface SynthSpec {
  id: string;
  symbol: string;
  name: string;
  market: Dataset["market"];
  seed: number;
  bars: number;
  startPrice: number;
  start: string; // ISO date
  weekdaysOnly: boolean;
  regimes: Regime[];
  baseVolume: number;
}

function nextTime(t: number, weekdaysOnly: boolean): number {
  let n = t + DAY_MS;
  if (weekdaysOnly) {
    while ([0, 6].includes(new Date(n).getUTCDay())) n += DAY_MS;
  }
  return n;
}

export function generateSynthetic(spec: SynthSpec): Dataset {
  const rng: Rng = mulberry32(spec.seed);
  const bpy = spec.weekdaysOnly ? 252 : 365;
  const bars: Bar[] = [];
  let t = Date.parse(spec.start + "T00:00:00Z");
  if (spec.weekdaysOnly) while ([0, 6].includes(new Date(t).getUTCDay())) t += DAY_MS;
  let logP = Math.log(spec.startPrice);
  let anchor = logP;
  let regime = spec.regimes[0];
  let remaining = Math.max(5, Math.round(regime.avgLengthBars * (0.5 + rng())));
  let volState = 1; // slow-moving vol multiplier (vol clustering)

  for (let i = 0; i < spec.bars; i++) {
    if (remaining-- <= 0) {
      regime = spec.regimes[Math.floor(rng() * spec.regimes.length)];
      remaining = Math.max(5, Math.round(regime.avgLengthBars * (0.5 + rng())));
      anchor = logP;
    }
    const sigma = regime.volAnnual / Math.sqrt(bpy);
    const mu = regime.driftAnnual / bpy;
    // GARCH-like vol clustering on the multiplier
    const shock = Math.abs(normal(rng));
    volState = Math.min(3, Math.max(0.5, 0.94 * volState + 0.06 * shock * 1.25));
    const s = sigma * volState;

    const open = Math.exp(logP + normal(rng) * s * 0.15); // small overnight gap
    let p = Math.log(open);
    let hi = p;
    let lo = p;
    const steps = 8;
    for (let k = 0; k < steps; k++) {
      const pull = -regime.meanRevert * (p - anchor) / steps;
      p += mu / steps + pull + (fatTail(rng) * s) / Math.sqrt(steps);
      if (p > hi) hi = p;
      if (p < lo) lo = p;
    }
    logP = p;
    const o = open;
    const c = Math.exp(p);
    const h = Math.max(Math.exp(hi), o, c);
    const l = Math.min(Math.exp(lo), o, c);
    const range = (h - l) / c;
    const v = spec.baseVolume * (0.6 + rng() * 0.8) * (1 + 8 * range / Math.max(sigma, 1e-6) * 0.1);
    bars.push({ t, o: round(o), h: round(h), l: round(l), c: round(c), v: Math.round(v) });
    t = nextTime(t, spec.weekdaysOnly);
  }
  return {
    id: spec.id,
    symbol: spec.symbol,
    name: spec.name,
    market: spec.market,
    timeframe: "1d",
    bars,
    provenance: {
      kind: "synthetic",
      source: "QuantLab regime-switching generator",
      obtainedAt: new Date().toISOString(),
      notes: `Seed ${spec.seed}. Regimes: ${spec.regimes.map((r) => r.name).join(", ")}. Not real market data — generated for education and offline use.`,
      latency: "simulated",
    },
  };
}

function round(x: number) {
  return Math.round(x * 10000) / 10000;
}

const TREND: Regime = { name: "bull trend", driftAnnual: 0.9, volAnnual: 0.55, meanRevert: 0, avgLengthBars: 140 };
const BEAR: Regime = { name: "bear trend", driftAnnual: -0.8, volAnnual: 0.7, meanRevert: 0, avgLengthBars: 90 };
const CHOP: Regime = { name: "range", driftAnnual: 0, volAnnual: 0.45, meanRevert: 0.08, avgLengthBars: 120 };
const CALM: Regime = { name: "calm drift", driftAnnual: 0.12, volAnnual: 0.16, meanRevert: 0, avgLengthBars: 200 };
const STRESS: Regime = { name: "stress", driftAnnual: -0.6, volAnnual: 0.45, meanRevert: 0, avgLengthBars: 40 };
const EQ_RANGE: Regime = { name: "range", driftAnnual: 0.02, volAnnual: 0.18, meanRevert: 0.06, avgLengthBars: 120 };

export const SYNTH_SPECS: SynthSpec[] = [
  {
    id: "syn-coin", symbol: "SYN-COIN", name: "Synthetic Coin (crypto-like, 24/7)", market: "crypto",
    seed: 1337, bars: 1800, startPrice: 9000, start: "2019-01-01", weekdaysOnly: false,
    regimes: [TREND, CHOP, BEAR, TREND, CHOP], baseVolume: 25000,
  },
  {
    id: "syn-index", symbol: "SYN-INDEX", name: "Synthetic Equity Index (weekdays)", market: "equity",
    seed: 4242, bars: 1500, startPrice: 3000, start: "2019-01-02", weekdaysOnly: true,
    regimes: [CALM, CALM, EQ_RANGE, STRESS, CALM], baseVolume: 2_000_000,
  },
  {
    id: "syn-range", symbol: "SYN-RANGE", name: "Synthetic Range-Bound Asset", market: "other",
    seed: 777, bars: 1500, startPrice: 100, start: "2019-01-02", weekdaysOnly: true,
    regimes: [
      { name: "tight range", driftAnnual: 0, volAnnual: 0.25, meanRevert: 0.12, avgLengthBars: 250 },
      { name: "wide range", driftAnnual: 0, volAnnual: 0.35, meanRevert: 0.06, avgLengthBars: 200 },
    ],
    baseVolume: 500_000,
  },
  {
    id: "syn-trend", symbol: "SYN-TREND", name: "Synthetic Strong-Trend Asset", market: "other",
    seed: 9001, bars: 1500, startPrice: 50, start: "2019-01-02", weekdaysOnly: true,
    regimes: [
      { name: "up trend", driftAnnual: 0.5, volAnnual: 0.3, meanRevert: 0, avgLengthBars: 260 },
      { name: "down trend", driftAnnual: -0.45, volAnnual: 0.35, meanRevert: 0, avgLengthBars: 160 },
    ],
    baseVolume: 300_000,
  },
  {
    id: "syn-bond", symbol: "SYN-BOND", name: "Synthetic Bond Fund (low vol)", market: "other",
    seed: 31415, bars: 1500, startPrice: 100, start: "2019-01-02", weekdaysOnly: true,
    regimes: [
      { name: "carry", driftAnnual: 0.03, volAnnual: 0.06, meanRevert: 0, avgLengthBars: 300 },
      { name: "rate shock", driftAnnual: -0.1, volAnnual: 0.1, meanRevert: 0, avgLengthBars: 80 },
    ],
    baseVolume: 800_000,
  },
  {
    id: "syn-gold", symbol: "SYN-GOLD", name: "Synthetic Commodity (gold-like)", market: "other",
    seed: 2718, bars: 1500, startPrice: 1500, start: "2019-01-02", weekdaysOnly: true,
    regimes: [
      { name: "drift", driftAnnual: 0.08, volAnnual: 0.15, meanRevert: 0, avgLengthBars: 200 },
      { name: "range", driftAnnual: 0, volAnnual: 0.14, meanRevert: 0.05, avgLengthBars: 150 },
    ],
    baseVolume: 150_000,
  },
];

/**
 * A synthetic cointegrated pair: B is a random walk, A = beta*B + OU spread.
 * Used to teach pairs trading where cointegration is TRUE by construction.
 * A second "fake pair" (correlated drift, no cointegration) is also produced.
 */
export function generatePair(seed: number, cointegrated: boolean): [Dataset, Dataset] {
  const rng = mulberry32(seed);
  const n = 1500;
  const beta = 1.6;
  let t = Date.parse("2019-01-02T00:00:00Z");
  let logB = Math.log(40);
  let spread = 0;
  let wander = 0;
  const a: Bar[] = [];
  const b: Bar[] = [];
  for (let i = 0; i < n; i++) {
    while ([0, 6].includes(new Date(t).getUTCDay())) t += DAY_MS;
    const common = normal(rng) * 0.015;
    logB += 0.0002 + common;
    if (cointegrated) spread += -0.06 * spread + normal(rng) * 0.6;
    else {
      wander += normal(rng) * 0.6; // non-stationary spread: random walk
      spread = wander;
    }
    const pB = Math.exp(logB);
    const pA = beta * pB + 5 + spread;
    const mk = (c: number, prev: number | undefined): Bar => {
      const o = prev ?? c;
      const wig = Math.abs(normal(rng)) * 0.006 * c;
      return { t, o: r4(o), h: r4(Math.max(o, c) + wig), l: r4(Math.min(o, c) - wig), c: r4(c), v: Math.round(100000 * (0.6 + rng())) };
    };
    a.push(mk(Math.max(pA, 1), a[i - 1]?.c));
    b.push(mk(pB, b[i - 1]?.c));
    t += DAY_MS;
  }
  const tag = cointegrated ? "coint" : "nocoint";
  const notes = cointegrated
    ? `Constructed so A ≈ ${beta}·B + 5 + stationary OU spread (cointegrated by design). Seed ${seed}.`
    : `Shares a common return shock (highly correlated) but the spread is a random walk — NOT cointegrated. Seed ${seed}.`;
  const prov = (sym: string) => ({
    kind: "synthetic" as const,
    source: "QuantLab pair generator",
    obtainedAt: new Date().toISOString(),
    notes: notes + " Not real market data.",
    latency: "simulated" as const,
  });
  return [
    { id: `syn-${tag}-a`, symbol: `SYN-${tag.toUpperCase()}-A`, name: `Synthetic pair leg A (${cointegrated ? "cointegrated" : "correlated only"})`, market: "other", timeframe: "1d", bars: a, provenance: prov("A") },
    { id: `syn-${tag}-b`, symbol: `SYN-${tag.toUpperCase()}-B`, name: `Synthetic pair leg B (${cointegrated ? "cointegrated" : "correlated only"})`, market: "other", timeframe: "1d", bars: b, provenance: prov("B") },
  ];
}
function r4(x: number) {
  return Math.round(x * 10000) / 10000;
}

/** Short generic series for lesson widgets / challenges. */
export function quickSeries(seed: number, n: number, drift: number, vol: number, meanRevert = 0): number[] {
  const rng = mulberry32(seed);
  const out: number[] = [];
  let x = 0;
  for (let i = 0; i < n; i++) {
    x += drift + vol * normal(rng) - meanRevert * x;
    out.push(100 * Math.exp(x));
  }
  return out;
}
