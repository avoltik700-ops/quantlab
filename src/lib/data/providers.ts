import type { Bar, Dataset } from "../types";

/**
 * Data adapter architecture. Each provider turns (symbol, interval, range) into normalized
 * bars (UTC open-time in ms, ascending, de-duplicated). Providers are called directly from
 * the browser — only keyless PUBLIC endpoints are used, so no secrets are involved.
 */
export interface ProviderInfo {
  id: string;
  name: string;
  markets: string;
  intervals: string[];
  exampleSymbols: string[];
  limitations: string;
}

export interface FetchRequest {
  symbol: string;
  interval: string;
  start: number; // ms
  end: number; // ms
}

export interface Provider extends ProviderInfo {
  fetch(req: FetchRequest, onProgress?: (n: number) => void): Promise<Bar[]>;
}

class ProviderError extends Error {}

async function getJSON(url: string, attempt = 0): Promise<any> {
  let res: Response;
  try {
    res = await fetch(url);
  } catch (e) {
    throw new ProviderError("Network error or request blocked (CORS / region restriction / offline).");
  }
  if (res.status === 429 || res.status === 418) {
    if (attempt < 3) {
      const wait = Number(res.headers.get("retry-after")) * 1000 || 1500 * (attempt + 1);
      await new Promise((r) => setTimeout(r, wait));
      return getJSON(url, attempt + 1);
    }
    throw new ProviderError("Rate limited by the provider. Wait a minute and try again.");
  }
  if (res.status === 451 || res.status === 403) throw new ProviderError(`Provider refused the request (HTTP ${res.status}) — often a regional restriction.`);
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new ProviderError(`HTTP ${res.status}: ${txt.slice(0, 200)}`);
  }
  return res.json();
}

const INTERVAL_MS: Record<string, number> = { "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000, "1w": 604_800_000 };

function normalize(bars: Bar[], interval: string): Bar[] {
  const map = new Map<number, Bar>();
  for (const b of bars) if ([b.o, b.h, b.l, b.c].every((x) => Number.isFinite(x) && x > 0)) map.set(b.t, b);
  const out = [...map.values()].sort((a, b) => a.t - b.t);
  // Drop the still-forming last bar: a bar whose close time is in the future is incomplete.
  const step = INTERVAL_MS[interval] ?? 86_400_000;
  while (out.length && out[out.length - 1].t + step > Date.now()) out.pop();
  return out;
}

export const binance: Provider = {
  id: "binance",
  name: "Binance (public spot klines)",
  markets: "Crypto spot pairs, e.g. BTCUSDT",
  intervals: ["1h", "4h", "1d", "1w"],
  exampleSymbols: ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT"],
  limitations:
    "Free, keyless, max 1000 candles per request (paged automatically). Blocked in some regions (e.g. US users may need Binance.US). Exchange-specific prices; volume is base-asset volume on that venue only. Check Binance's terms before any commercial use.",
  async fetch(req, onProgress) {
    const all: Bar[] = [];
    let start = req.start;
    for (let page = 0; page < 20 && start < req.end; page++) {
      const url = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(req.symbol.toUpperCase())}&interval=${req.interval}&startTime=${start}&endTime=${req.end}&limit=1000`;
      const rows: any[] = await getJSON(url);
      if (!Array.isArray(rows)) throw new ProviderError("Unexpected response from Binance.");
      if (!rows.length) break;
      for (const r of rows) all.push({ t: Number(r[0]), o: +r[1], h: +r[2], l: +r[3], c: +r[4], v: +r[5] });
      onProgress?.(all.length);
      start = Number(rows[rows.length - 1][0]) + 1;
      if (rows.length < 1000) break;
    }
    return normalize(all, req.interval);
  },
};

const CB_GRAN: Record<string, number> = { "1h": 3600, "1d": 86400 };
export const coinbase: Provider = {
  id: "coinbase",
  name: "Coinbase Exchange (public candles)",
  markets: "Crypto spot products, e.g. BTC-USD",
  intervals: ["1h", "1d"],
  exampleSymbols: ["BTC-USD", "ETH-USD", "SOL-USD"],
  limitations:
    "Free, keyless, max 300 candles per request (paged automatically, slower). Only certain granularities (1h, 1d used here). Public endpoints are rate limited (~10 req/s). Prices are Coinbase-venue only.",
  async fetch(req, onProgress) {
    const gran = CB_GRAN[req.interval];
    if (!gran) throw new ProviderError("Coinbase adapter supports 1h and 1d here.");
    const all: Bar[] = [];
    const stepMs = gran * 1000 * 300;
    for (let s = req.start, page = 0; s < req.end && page < 40; s += stepMs, page++) {
      const e = Math.min(req.end, s + stepMs);
      const url = `https://api.exchange.coinbase.com/products/${encodeURIComponent(req.symbol.toUpperCase())}/candles?granularity=${gran}&start=${new Date(s).toISOString()}&end=${new Date(e).toISOString()}`;
      const rows: any[] = await getJSON(url);
      if (!Array.isArray(rows)) throw new ProviderError(rows && (rows as any).message ? (rows as any).message : "Unexpected response from Coinbase.");
      // [time(s), low, high, open, close, volume]
      for (const r of rows) all.push({ t: r[0] * 1000, l: +r[1], h: +r[2], o: +r[3], c: +r[4], v: +r[5] });
      onProgress?.(all.length);
      await new Promise((r) => setTimeout(r, 120));
    }
    return normalize(all, req.interval);
  },
};

export const PROVIDERS: Provider[] = [binance, coinbase];

export const PROVIDER_NOTES: { name: string; status: string; notes: string }[] = [
  { name: "Binance public API", status: "Implemented", notes: "Keyless klines from the browser. Regional restrictions apply." },
  { name: "Coinbase Exchange public API", status: "Implemented", notes: "Keyless candles, 300 per request." },
  { name: "Yahoo Finance", status: "Not implemented", notes: "No official public API; unofficial endpoints break, block CORS and their terms restrict automated use. Download CSVs yourself where permitted and upload them." },
  { name: "Stooq / broker exports / Kaggle", status: "Via CSV upload", notes: "Many free sources offer daily CSVs — upload them in Market Explorer. Check each source's license." },
  { name: "Paid equity data (Polygon, Alpaca, Tiingo, EODHD…)", status: "Not implemented", notes: "Require API keys; keys must live on a server, never in the browser. The adapter interface (Provider) is designed so a server-side adapter can be added." },
  { name: "Survivorship-bias-free equity universes", status: "Not available", notes: "Free data typically only includes currently listed tickers. Any cross-sectional stock backtest on such data overstates returns." },
];

export function makeDataset(provider: ProviderInfo, symbol: string, interval: string, bars: Bar[]): Dataset {
  return {
    id: `${provider.id}:${symbol}:${interval}`,
    symbol: symbol.toUpperCase(),
    name: `${symbol.toUpperCase()} · ${provider.name}`,
    market: "crypto",
    timeframe: interval,
    bars,
    provenance: {
      kind: "historical",
      source: provider.name,
      obtainedAt: new Date().toISOString(),
      notes: `Real historical candles fetched from ${provider.name}. Incomplete (still-forming) last bar removed. ${provider.limitations}`,
      latency: "historical (end of fetched range)",
    },
  };
}
