import type { Bar } from "../types";

export interface ValidationReport {
  rowsRead: number;
  rowsKept: number;
  missingDropped: number;
  duplicatesDropped: number;
  invalidPriceDropped: number;
  ohlcRepaired: number;
  unsorted: boolean;
  warnings: string[];
  errors: string[];
}

const ALIASES: Record<keyof Omit<Bar, never>, string[]> = {
  t: ["timestamp", "time", "date", "datetime", "open_time", "opentime", "unix"],
  o: ["open", "o"],
  h: ["high", "h"],
  l: ["low", "l"],
  c: ["close", "c", "adj close", "adj_close", "price"],
  v: ["volume", "vol", "v"],
};

/** Parses a timestamp: ISO date/datetime, epoch seconds or epoch milliseconds. */
export function parseTimestamp(raw: string): number | null {
  const s = raw.trim().replace(/^"|"$/g, "");
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (n > 1e14) return Math.round(n / 1000); // microseconds
    if (n > 1e11) return Math.round(n); // ms
    if (n > 1e8) return Math.round(n * 1000); // seconds
    return null;
  }
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(s) ? s + "T00:00:00Z" : s;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function splitLine(line: string, delim: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === delim && !q) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

/**
 * Parse and validate OHLCV CSV text.
 * Rules: rows with missing/non-numeric prices are dropped (never forward-filled silently);
 * duplicate timestamps keep the first occurrence; non-positive prices are dropped;
 * inconsistent OHLC (e.g. high < close) is repaired by widening high/low and counted.
 */
export function parseOHLCV(text: string): { bars: Bar[]; report: ValidationReport } {
  const report: ValidationReport = {
    rowsRead: 0, rowsKept: 0, missingDropped: 0, duplicatesDropped: 0,
    invalidPriceDropped: 0, ohlcRepaired: 0, unsorted: false, warnings: [], errors: [],
  };
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    report.errors.push("File needs a header row and at least one data row.");
    return { bars: [], report };
  }
  const delim = [",", ";", "\t"].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0];
  const header = splitLine(lines[0], delim).map((h) => h.toLowerCase().replace(/^"|"$/g, ""));
  const idx: Partial<Record<keyof Bar, number>> = {};
  (Object.keys(ALIASES) as (keyof Bar)[]).forEach((k) => {
    const i = header.findIndex((h) => ALIASES[k].includes(h));
    if (i >= 0) idx[k] = i;
  });
  // Prefer "close" over "adj close" if both exist
  const closeIdx = header.indexOf("close");
  if (closeIdx >= 0) idx.c = closeIdx;
  for (const k of ["t", "o", "h", "l", "c"] as const) {
    if (idx[k] === undefined) report.errors.push(`Missing required column for ${({ t: "timestamp", o: "open", h: "high", l: "low", c: "close" })[k]}. Found: ${header.join(", ")}`);
  }
  if (report.errors.length) return { bars: [], report };
  if (idx.v === undefined) report.warnings.push("No volume column — volume set to 0; volume-based rules will not work.");
  if (header.includes("adj close")) report.warnings.push("Using unadjusted 'close'. If the asset paid dividends/splits, consider whether adjusted prices are more appropriate.");

  const seen = new Set<number>();
  const bars: Bar[] = [];
  let lastT = -Infinity;
  for (let r = 1; r < lines.length; r++) {
    report.rowsRead++;
    const cells = splitLine(lines[r], delim);
    const t = parseTimestamp(cells[idx.t!] ?? "");
    const nums = (["o", "h", "l", "c"] as const).map((k) => Number(cells[idx[k]!]));
    const v = idx.v !== undefined ? Number(cells[idx.v]) : 0;
    if (t === null || nums.some((x) => !Number.isFinite(x)) || cells.some((x, i) => [idx.o, idx.h, idx.l, idx.c].includes(i) && x === "")) {
      report.missingDropped++;
      continue;
    }
    let [o, h, l, c] = nums;
    if ([o, h, l, c].some((x) => x <= 0)) {
      report.invalidPriceDropped++;
      continue;
    }
    if (seen.has(t)) {
      report.duplicatesDropped++;
      continue;
    }
    if (h < Math.max(o, c) || l > Math.min(o, c) || h < l) {
      report.ohlcRepaired++;
      h = Math.max(o, h, l, c);
      l = Math.min(o, h, l, c);
    }
    if (t < lastT) report.unsorted = true;
    lastT = t;
    seen.add(t);
    bars.push({ t, o, h, l, c, v: Number.isFinite(v) && v >= 0 ? v : 0 });
  }
  bars.sort((a, b) => a.t - b.t);
  report.rowsKept = bars.length;
  if (report.unsorted) report.warnings.push("Rows were not in chronological order — sorted ascending.");
  if (report.missingDropped) report.warnings.push(`${report.missingDropped} rows had missing or non-numeric values and were dropped (not filled).`);
  if (report.duplicatesDropped) report.warnings.push(`${report.duplicatesDropped} duplicate timestamps dropped (kept first occurrence).`);
  if (report.invalidPriceDropped) report.warnings.push(`${report.invalidPriceDropped} rows with zero/negative prices dropped.`);
  if (report.ohlcRepaired) report.warnings.push(`${report.ohlcRepaired} rows had inconsistent OHLC (e.g. high below close) and were repaired by widening high/low.`);
  // Gap check
  if (bars.length > 10) {
    const deltas = bars.slice(1).map((b, i) => b.t - bars[i].t).sort((a, b) => a - b);
    const med = deltas[Math.floor(deltas.length / 2)];
    const big = deltas.filter((d) => d > med * 4).length;
    if (big) report.warnings.push(`${big} gaps larger than 4× the typical bar spacing (weekends/holidays are normal for equities).`);
  }
  if (bars.length < 100) report.warnings.push("Fewer than 100 bars — most indicators and statistics will be unreliable.");
  return { bars, report };
}

export function barsToCSV(bars: Bar[]): string {
  const rows = bars.map((b) => `${new Date(b.t).toISOString()},${b.o},${b.h},${b.l},${b.c},${b.v}`);
  return ["timestamp,open,high,low,close,volume", ...rows].join("\n");
}

export function inferTimeframe(bars: Bar[]): string {
  if (bars.length < 3) return "?";
  const d = bars.slice(1, 50).map((b, i) => b.t - bars[i].t).sort((a, b) => a - b);
  const med = d[Math.floor(d.length / 2)];
  const h = med / 3_600_000;
  if (h >= 20) return med >= 6 * 86_400_000 ? "1w" : "1d";
  if (h >= 1) return `${Math.round(h)}h`;
  return `${Math.round(med / 60_000)}m`;
}
