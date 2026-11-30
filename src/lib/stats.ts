/** Descriptive and inferential statistics used across the app. NaNs are ignored where noted. */

export const finite = (x: number[]) => x.filter((v) => Number.isFinite(v));

export function mean(x: number[]): number {
  const f = finite(x);
  return f.length ? f.reduce((a, b) => a + b, 0) / f.length : NaN;
}

export function median(x: number[]): number {
  const f = finite(x).sort((a, b) => a - b);
  if (!f.length) return NaN;
  const m = Math.floor(f.length / 2);
  return f.length % 2 ? f[m] : (f[m - 1] + f[m]) / 2;
}

export function variance(x: number[], sample = true): number {
  const f = finite(x);
  if (f.length < 2) return NaN;
  const m = mean(f);
  return f.reduce((a, v) => a + (v - m) ** 2, 0) / (f.length - (sample ? 1 : 0));
}

export const std = (x: number[], sample = true) => Math.sqrt(variance(x, sample));

export function skewness(x: number[]): number {
  const f = finite(x);
  const m = mean(f);
  const s = std(f, false);
  return f.reduce((a, v) => a + ((v - m) / s) ** 3, 0) / f.length;
}

/** Excess kurtosis (normal = 0). */
export function kurtosis(x: number[]): number {
  const f = finite(x);
  const m = mean(f);
  const s = std(f, false);
  return f.reduce((a, v) => a + ((v - m) / s) ** 4, 0) / f.length - 3;
}

export function quantile(x: number[], q: number): number {
  const f = finite(x).sort((a, b) => a - b);
  if (!f.length) return NaN;
  const pos = (f.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return f[lo] + (f[hi] - f[lo]) * (pos - lo);
}

export function covariance(a: number[], b: number[]): number {
  const pairs = a.map((v, i) => [v, b[i]]).filter(([u, w]) => Number.isFinite(u) && Number.isFinite(w));
  if (pairs.length < 2) return NaN;
  const ma = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
  const mb = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
  return pairs.reduce((s, [u, w]) => s + (u - ma) * (w - mb), 0) / (pairs.length - 1);
}

export function correlation(a: number[], b: number[]): number {
  const pairs = a.map((v, i) => [v, b[i]]).filter(([u, w]) => Number.isFinite(u) && Number.isFinite(w));
  const x = pairs.map((p) => p[0]);
  const y = pairs.map((p) => p[1]);
  return covariance(x, y) / (std(x) * std(y));
}

/** Ordinary least squares y = a + b x. Returns coefficients, residuals and standard errors. */
export function ols(x: number[], y: number[]) {
  const n = x.length;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (x[i] - mx) ** 2;
    sxy += (x[i] - mx) * (y[i] - my);
  }
  const b = sxy / sxx;
  const a = my - b * mx;
  const resid = y.map((v, i) => v - a - b * x[i]);
  const sse = resid.reduce((s, r) => s + r * r, 0);
  const sigma2 = sse / (n - 2);
  const seB = Math.sqrt(sigma2 / sxx);
  const sst = y.reduce((s, v) => s + (v - my) ** 2, 0);
  return { a, b, resid, seB, tB: b / seB, r2: 1 - sse / sst };
}

/** Standard normal CDF (Abramowitz–Stegun 7.1.26). */
export function normCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** Inverse normal CDF (Acklam's approximation). */
export function normInv(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) return -normInv(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** Two-sided p-value for a t/z statistic using the normal approximation (fine for n > ~30). */
export const pValueTwoSided = (z: number) => 2 * (1 - normCdf(Math.abs(z)));

export function autocorrelation(x: number[], lag: number): number {
  const f = finite(x);
  const m = mean(f);
  let num = 0;
  let den = 0;
  for (let i = 0; i < f.length; i++) {
    den += (f[i] - m) ** 2;
    if (i >= lag) num += (f[i] - m) * (f[i - lag] - m);
  }
  return num / den;
}

/**
 * Augmented Dickey–Fuller test with constant, fixed lag order p.
 * Δy_t = α + γ y_{t-1} + Σ φ_j Δy_{t-j} + ε. H0: γ = 0 (unit root, non-stationary).
 * Solved by OLS via normal equations. Returns the t-stat of γ.
 */
export function adfTest(y: number[], lags = 1) {
  const dy = y.slice(1).map((v, i) => v - y[i]);
  const rows: number[][] = [];
  const target: number[] = [];
  for (let t = lags; t < dy.length; t++) {
    const row = [1, y[t]]; // y[t] is y_{t-1} relative to dy[t] = y[t+1]-y[t]
    for (let j = 1; j <= lags; j++) row.push(dy[t - j]);
    rows.push(row);
    target.push(dy[t]);
  }
  const k = rows[0].length;
  const XtX = Array.from({ length: k }, () => new Array(k).fill(0));
  const Xty = new Array(k).fill(0);
  for (let r = 0; r < rows.length; r++) {
    for (let i = 0; i < k; i++) {
      Xty[i] += rows[r][i] * target[r];
      for (let j = 0; j < k; j++) XtX[i][j] += rows[r][i] * rows[r][j];
    }
  }
  const inv = invert(XtX);
  const beta = inv.map((row) => row.reduce((s, v, j) => s + v * Xty[j], 0));
  let sse = 0;
  for (let r = 0; r < rows.length; r++) {
    const fit = rows[r].reduce((s, v, j) => s + v * beta[j], 0);
    sse += (target[r] - fit) ** 2;
  }
  const s2 = sse / (rows.length - k);
  const se = Math.sqrt(s2 * inv[1][1]);
  const tStat = beta[1] / se;
  const halfLife = beta[1] < 0 ? -Math.log(2) / Math.log(1 + beta[1]) : Infinity;
  return { tStat, gamma: beta[1], n: rows.length, halfLife };
}

function invert(m: number[][]): number[][] {
  const n = m.length;
  const a = m.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    const d = a[c][c] || 1e-12;
    for (let j = 0; j < 2 * n; j++) a[c][j] /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = a[r][c];
      for (let j = 0; j < 2 * n; j++) a[r][j] -= f * a[c][j];
    }
  }
  return a.map((row) => row.slice(n));
}

/** ADF critical values (constant, no trend), large-sample, single series. */
export const ADF_CRIT = { "1%": -3.43, "5%": -2.86, "10%": -2.57 };
/** Engle–Granger critical values for residuals of a 2-variable cointegrating regression (MacKinnon). */
export const EG_CRIT = { "1%": -3.9, "5%": -3.34, "10%": -3.04 };

/** Engle–Granger two-step cointegration test: regress A on B, ADF on residuals vs EG critical values. */
export function engleGranger(a: number[], b: number[], lags = 1) {
  const reg = ols(b, a);
  const adf = adfTest(reg.resid, lags);
  const level = adf.tStat < EG_CRIT["1%"] ? "1%" : adf.tStat < EG_CRIT["5%"] ? "5%" : adf.tStat < EG_CRIT["10%"] ? "10%" : null;
  return { hedgeRatio: reg.b, intercept: reg.a, adfT: adf.tStat, halfLife: adf.halfLife, cointegratedAt: level, resid: reg.resid };
}

export function histogram(x: number[], bins = 30) {
  const f = finite(x);
  if (!f.length) return [] as { x0: number; x1: number; count: number }[];
  let lo = Math.min(...f);
  let hi = Math.max(...f);
  if (lo === hi) {
    lo -= 0.5;
    hi += 0.5;
  }
  const w = (hi - lo) / bins;
  const out = Array.from({ length: bins }, (_, i) => ({ x0: lo + i * w, x1: lo + (i + 1) * w, count: 0 }));
  for (const v of f) out[Math.min(bins - 1, Math.floor((v - lo) / w))].count++;
  return out;
}
