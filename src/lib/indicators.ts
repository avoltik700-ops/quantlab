import type { Bar } from "./types";

/**
 * Indicator library. Every output value at index i uses ONLY inputs at indices <= i.
 * Warm-up values are NaN. Indicators are deterministic transformations of past data —
 * they describe, they do not predict.
 */
export type Series = number[];

export const closes = (b: Bar[]) => b.map((x) => x.c);

export function sma(x: Series, n: number): Series {
  const out = new Array(x.length).fill(NaN);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < x.length; i++) {
    sum += x[i];
    count++;
    if (i >= n) {
      sum -= x[i - n];
      count--;
    }
    if (count === n) out[i] = sum / n;
  }
  return out;
}

export function ema(x: Series, n: number): Series {
  const out = new Array(x.length).fill(NaN);
  const k = 2 / (n + 1);
  let prev = NaN;
  let seed = 0;
  for (let i = 0; i < x.length; i++) {
    if (!Number.isFinite(x[i])) continue;
    if (Number.isNaN(prev)) {
      seed += x[i];
      if (i === n - 1) {
        prev = seed / n; // seed with SMA of first n values
        out[i] = prev;
      }
      continue;
    }
    prev = x[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

export function wma(x: Series, n: number): Series {
  const out = new Array(x.length).fill(NaN);
  const denom = (n * (n + 1)) / 2;
  for (let i = n - 1; i < x.length; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += x[i - j] * (n - j);
    out[i] = s / denom;
  }
  return out;
}

export function movingAverage(x: Series, n: number, type: string): Series {
  return type === "ema" ? ema(x, n) : type === "wma" ? wma(x, n) : sma(x, n);
}

export function rollingStd(x: Series, n: number, sample = true): Series {
  const out = new Array(x.length).fill(NaN);
  for (let i = n - 1; i < x.length; i++) {
    let m = 0;
    for (let j = i - n + 1; j <= i; j++) m += x[j];
    m /= n;
    let v = 0;
    for (let j = i - n + 1; j <= i; j++) v += (x[j] - m) ** 2;
    out[i] = Math.sqrt(v / (sample ? n - 1 : n));
  }
  return out;
}

export function zscore(x: Series, n: number): Series {
  const m = sma(x, n);
  const s = rollingStd(x, n);
  return x.map((v, i) => (s[i] > 0 ? (v - m[i]) / s[i] : NaN));
}

/** Wilder RSI. */
export function rsi(x: Series, n = 14): Series {
  const out = new Array(x.length).fill(NaN);
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < x.length; i++) {
    const d = x[i] - x[i - 1];
    const g = Math.max(d, 0);
    const l = Math.max(-d, 0);
    if (i <= n) {
      gain += g;
      loss += l;
      if (i === n) {
        gain /= n;
        loss /= n;
        out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
      }
    } else {
      gain = (gain * (n - 1) + g) / n;
      loss = (loss * (n - 1) + l) / n;
      out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
    }
  }
  return out;
}

export function trueRange(b: Bar[]): Series {
  return b.map((x, i) => (i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - b[i - 1].c), Math.abs(x.l - b[i - 1].c))));
}

/** Wilder ATR. */
export function atr(b: Bar[], n = 14): Series {
  const tr = trueRange(b);
  const out = new Array(b.length).fill(NaN);
  let prev = NaN;
  for (let i = 0; i < b.length; i++) {
    if (i === n - 1) {
      prev = tr.slice(0, n).reduce((a, c) => a + c, 0) / n;
      out[i] = prev;
    } else if (i >= n) {
      prev = (prev * (n - 1) + tr[i]) / n;
      out[i] = prev;
    }
  }
  return out;
}

export function macd(x: Series, fast = 12, slow = 26, signal = 9) {
  const f = ema(x, fast);
  const s = ema(x, slow);
  const line = x.map((_, i) => f[i] - s[i]);
  const firstValid = line.findIndex((v) => Number.isFinite(v));
  const sig = new Array(x.length).fill(NaN);
  if (firstValid >= 0) {
    const sub = ema(line.slice(firstValid), signal);
    sub.forEach((v, i) => (sig[firstValid + i] = v));
  }
  const hist = line.map((v, i) => v - sig[i]);
  return { line, signal: sig, hist };
}

export function bollinger(x: Series, n = 20, k = 2) {
  const mid = sma(x, n);
  const sd = rollingStd(x, n, false);
  return { mid, upper: mid.map((m, i) => m + k * sd[i]), lower: mid.map((m, i) => m - k * sd[i]) };
}

/** Highest high of the PREVIOUS n bars (excludes the current bar) — used for breakout levels. */
export function priorHighest(b: Bar[], n: number): Series {
  const out = new Array(b.length).fill(NaN);
  for (let i = n; i < b.length; i++) {
    let m = -Infinity;
    for (let j = i - n; j < i; j++) m = Math.max(m, b[j].h);
    out[i] = m;
  }
  return out;
}

export function priorLowest(b: Bar[], n: number): Series {
  const out = new Array(b.length).fill(NaN);
  for (let i = n; i < b.length; i++) {
    let m = Infinity;
    for (let j = i - n; j < i; j++) m = Math.min(m, b[j].l);
    out[i] = m;
  }
  return out;
}

/** Rate of change over n bars, as a fraction. */
export function roc(x: Series, n: number): Series {
  return x.map((v, i) => (i >= n ? v / x[i - n] - 1 : NaN));
}

export function logReturns(x: Series): Series {
  return x.map((v, i) => (i === 0 ? NaN : Math.log(v / x[i - 1])));
}

export function simpleReturns(x: Series): Series {
  return x.map((v, i) => (i === 0 ? NaN : v / x[i - 1] - 1));
}

/** Annualized realized volatility from log returns over n bars. */
export function realizedVol(x: Series, n: number, barsPerYear: number): Series {
  const r = logReturns(x).map((v) => (Number.isFinite(v) ? v : 0));
  const sd = rollingStd(r, n);
  return sd.map((s, i) => (i >= n ? s * Math.sqrt(barsPerYear) : NaN));
}

/** Kaufman efficiency ratio: |net move| / sum of |moves|. ~1 = clean trend, ~0 = noise/range. */
export function efficiencyRatio(x: Series, n: number): Series {
  const out = new Array(x.length).fill(NaN);
  for (let i = n; i < x.length; i++) {
    let path = 0;
    for (let j = i - n + 1; j <= i; j++) path += Math.abs(x[j] - x[j - 1]);
    out[i] = path > 0 ? Math.abs(x[i] - x[i - n]) / path : 0;
  }
  return out;
}

export function crossesAbove(a: Series, b: Series, i: number) {
  return i > 0 && a[i] > b[i] && a[i - 1] <= b[i - 1];
}
export function crossesBelow(a: Series, b: Series, i: number) {
  return i > 0 && a[i] < b[i] && a[i - 1] >= b[i - 1];
}
