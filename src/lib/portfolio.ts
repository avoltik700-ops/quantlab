import type { Dataset } from "./types";
import { mean, std, covariance, correlation } from "./stats";

/**
 * Multi-asset portfolio simulator with periodic rebalancing.
 * Assets are aligned on common timestamps. Weights are computed at a rebalance date using
 * only trailing returns, then held (drifting with prices) until the next rebalance.
 * Rebalancing trades pay fees on traded notional.
 */
export type WeightScheme = "equal" | "inverse_vol" | "custom" | "min_var_2";
export type Rebalance = "none" | "monthly" | "quarterly" | "yearly";

export interface PortfolioConfig {
  scheme: WeightScheme;
  custom: number[]; // percentages, used when scheme=custom
  rebalance: Rebalance;
  volLookback: number;
  feeBps: number;
  capital: number;
}

export function alignMany(ds: Dataset[]) {
  const sets = ds.map((d) => new Map(d.bars.map((b) => [b.t, b.c])));
  const times = ds[0].bars.map((b) => b.t).filter((t) => sets.every((s) => s.has(t)));
  const prices = ds.map((_, k) => times.map((t) => sets[k].get(t)!));
  return { times, prices };
}

function periodKey(t: number, r: Rebalance) {
  const d = new Date(t);
  if (r === "monthly") return `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
  if (r === "quarterly") return `${d.getUTCFullYear()}-${Math.floor(d.getUTCMonth() / 3)}`;
  if (r === "yearly") return `${d.getUTCFullYear()}`;
  return "";
}

export function simulatePortfolio(ds: Dataset[], cfg: PortfolioConfig, bpy: number) {
  const { times, prices } = alignMany(ds);
  const k = ds.length;
  const n = times.length;
  const rets = prices.map((p) => p.map((v, i) => (i === 0 ? 0 : v / p[i - 1] - 1)));
  const targetWeights = (i: number): number[] => {
    if (cfg.scheme === "custom") {
      const s = cfg.custom.reduce((a, b) => a + b, 0) || 1;
      return cfg.custom.map((w) => w / s);
    }
    if (cfg.scheme === "equal" || i < cfg.volLookback + 1) return new Array(k).fill(1 / k);
    const win = rets.map((r) => r.slice(i - cfg.volLookback, i)); // trailing, excludes bar i
    if (cfg.scheme === "inverse_vol") {
      const inv = win.map((r) => 1 / Math.max(std(r), 1e-6));
      const s = inv.reduce((a, b) => a + b, 0);
      return inv.map((v) => v / s);
    }
    // min_var_2: closed form for 2 assets, else inverse variance
    if (k === 2) {
      const v1 = std(win[0]) ** 2;
      const v2 = std(win[1]) ** 2;
      const c = covariance(win[0], win[1]);
      let w1 = (v2 - c) / (v1 + v2 - 2 * c);
      w1 = Math.min(1, Math.max(0, w1));
      return [w1, 1 - w1];
    }
    const iv = win.map((r) => 1 / Math.max(std(r) ** 2, 1e-8));
    const s = iv.reduce((a, b) => a + b, 0);
    return iv.map((v) => v / s);
  };
  let holdings = new Array(k).fill(0); // currency value per asset
  let equity = cfg.capital;
  let fees = 0;
  let turnover = 0;
  const eq: number[] = [];
  const weightsHist: number[][] = [];
  let lastKey = "";
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      holdings = holdings.map((h, a) => h * (1 + rets[a][i]));
      equity = holdings.reduce((a, b) => a + b, 0);
    }
    const key = periodKey(times[i], cfg.rebalance);
    const doRebal = i === 0 || (cfg.rebalance !== "none" && key !== lastKey);
    lastKey = key;
    if (doRebal) {
      const w = targetWeights(i);
      const target = w.map((x) => x * equity);
      const traded = target.reduce((a, t, j) => a + Math.abs(t - holdings[j]), 0);
      const f = (traded * cfg.feeBps) / 1e4;
      fees += f;
      turnover += traded;
      equity -= f;
      holdings = w.map((x) => x * equity);
    }
    eq.push(equity);
    weightsHist.push(holdings.map((h) => h / equity));
  }
  const r = eq.map((e, i) => (i === 0 ? e / cfg.capital - 1 : e / eq[i - 1] - 1));
  let peak = cfg.capital;
  let mdd = 0;
  for (const e of eq) {
    peak = Math.max(peak, e);
    mdd = Math.min(mdd, e / peak - 1);
  }
  const years = (times[n - 1] - times[0]) / (365.25 * 86_400_000);
  const corr = rets.map((a) => rets.map((b) => correlation(a.slice(1), b.slice(1))));
  const assetStats = ds.map((d, a) => {
    const rr = rets[a].slice(1);
    return { symbol: d.symbol, annVol: std(rr) * Math.sqrt(bpy), annRet: mean(rr) * bpy, total: prices[a][n - 1] / prices[a][0] - 1 };
  });
  // Risk contribution at the final weights using full-sample covariance
  const w = weightsHist[n - 1];
  const cov = rets.map((a) => rets.map((b) => covariance(a.slice(1), b.slice(1))));
  const portVar = w.reduce((s, wi, i) => s + w.reduce((t, wj, j) => t + wi * wj * cov[i][j], 0), 0);
  const rc = w.map((wi, i) => (wi * w.reduce((t, wj, j) => t + wj * cov[i][j], 0)) / portVar);
  return {
    times, equity: eq, weightsHist, corr, assetStats, riskContrib: rc,
    metrics: {
      totalReturn: eq[n - 1] / cfg.capital - 1,
      cagr: Math.pow(eq[n - 1] / cfg.capital, 1 / years) - 1,
      annVol: std(r) * Math.sqrt(bpy),
      sharpe: std(r) > 0 ? (mean(r) / std(r)) * Math.sqrt(bpy) : 0,
      maxDrawdown: mdd,
      fees,
      turnoverAnn: turnover / mean(eq) / years,
    },
  };
}
