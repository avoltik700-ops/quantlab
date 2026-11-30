/** One OHLCV bar. `t` is the bar OPEN time in epoch milliseconds (UTC). */
export interface Bar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export type ProvenanceKind = "synthetic" | "historical" | "uploaded";

export interface Provenance {
  kind: ProvenanceKind;
  /** Human-readable source, e.g. "Binance public REST /api/v3/klines". */
  source: string;
  /** When the data was generated / fetched / uploaded (ISO string). */
  obtainedAt: string;
  /** Free-form caveats: licensing, delays, adjustments, generator seed. */
  notes: string;
  /** Latency classification shown in the UI. */
  latency: "simulated" | "historical (end of fetched range)" | "user supplied";
}

export interface Dataset {
  id: string;
  symbol: string;
  name: string;
  market: "crypto" | "equity" | "fx" | "other";
  timeframe: string; // "1d", "4h", "1h"
  bars: Bar[];
  provenance: Provenance;
}

export const DAY_MS = 86_400_000;
