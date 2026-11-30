import type { Bar } from "../types";
import * as I from "../indicators";

/** Declarative rule language used by the Strategy Builder. */
export type OperandKind =
  | "close" | "open" | "high" | "low" | "volume"
  | "sma" | "ema" | "rsi" | "atr" | "atr_pct" | "volume_sma"
  | "macd" | "macd_signal" | "bb_upper" | "bb_lower" | "bb_mid"
  | "zscore" | "roc" | "highest" | "lowest" | "realized_vol" | "const";

export interface Operand {
  kind: OperandKind;
  period?: number;
  value?: number; // for const
  mult?: number; // optional multiplier e.g. 1.5 × volume_sma
}

export type Op = ">" | "<" | ">=" | "<=" | "crosses_above" | "crosses_below";

export interface Condition {
  id: string;
  left: Operand;
  op: Op;
  right: Operand;
}

export interface RuleGroup {
  logic: "AND" | "OR";
  conditions: Condition[];
}

export interface RuleStrategy {
  id: string;
  name: string;
  description: string;
  longEntry: RuleGroup;
  longExit: RuleGroup;
  shortEnabled: boolean;
  shortEntry: RuleGroup;
  shortExit: RuleGroup;
  createdAt: string;
  updatedAt: string;
}

export const OPERAND_META: Record<OperandKind, { label: string; hasPeriod: boolean; defaultPeriod?: number; scale: "price" | "osc" | "volume" | "pct" | "const" }> = {
  close: { label: "Close", hasPeriod: false, scale: "price" },
  open: { label: "Open", hasPeriod: false, scale: "price" },
  high: { label: "High", hasPeriod: false, scale: "price" },
  low: { label: "Low", hasPeriod: false, scale: "price" },
  volume: { label: "Volume", hasPeriod: false, scale: "volume" },
  sma: { label: "SMA", hasPeriod: true, defaultPeriod: 50, scale: "price" },
  ema: { label: "EMA", hasPeriod: true, defaultPeriod: 20, scale: "price" },
  rsi: { label: "RSI", hasPeriod: true, defaultPeriod: 14, scale: "osc" },
  atr: { label: "ATR", hasPeriod: true, defaultPeriod: 14, scale: "price" },
  atr_pct: { label: "ATR % of price", hasPeriod: true, defaultPeriod: 14, scale: "pct" },
  volume_sma: { label: "Volume SMA", hasPeriod: true, defaultPeriod: 20, scale: "volume" },
  macd: { label: "MACD line (12,26)", hasPeriod: false, scale: "osc" },
  macd_signal: { label: "MACD signal (9)", hasPeriod: false, scale: "osc" },
  bb_upper: { label: "Bollinger upper (2σ)", hasPeriod: true, defaultPeriod: 20, scale: "price" },
  bb_lower: { label: "Bollinger lower (2σ)", hasPeriod: true, defaultPeriod: 20, scale: "price" },
  bb_mid: { label: "Bollinger mid", hasPeriod: true, defaultPeriod: 20, scale: "price" },
  zscore: { label: "Z-score of close", hasPeriod: true, defaultPeriod: 20, scale: "osc" },
  roc: { label: "Rate of change %", hasPeriod: true, defaultPeriod: 20, scale: "pct" },
  highest: { label: "Highest high (prior N)", hasPeriod: true, defaultPeriod: 20, scale: "price" },
  lowest: { label: "Lowest low (prior N)", hasPeriod: true, defaultPeriod: 20, scale: "price" },
  realized_vol: { label: "Realized vol % (ann.)", hasPeriod: true, defaultPeriod: 20, scale: "pct" },
  const: { label: "Number", hasPeriod: false, scale: "const" },
};

export function operandLabel(o: Operand): string {
  if (o.kind === "const") return String(o.value ?? 0);
  const m = OPERAND_META[o.kind];
  const base = m.hasPeriod ? `${m.label.replace(/ \(.*\)/, "")}(${o.period ?? m.defaultPeriod})` : m.label;
  return o.mult && o.mult !== 1 ? `${o.mult} × ${base}` : base;
}

const OP_TEXT: Record<Op, string> = { ">": "is above", "<": "is below", ">=": "is at or above", "<=": "is at or below", crosses_above: "crosses above", crosses_below: "crosses below" };

export function conditionText(c: Condition) {
  return `${operandLabel(c.left)} ${OP_TEXT[c.op]} ${operandLabel(c.right)}`;
}

export function groupText(g: RuleGroup) {
  if (!g.conditions.length) return "(no conditions — never true)";
  return g.conditions.map(conditionText).join(` ${g.logic} `);
}

export function strategyText(s: RuleStrategy): string {
  const lines = [
    `ENTER LONG when: ${groupText(s.longEntry)}`,
    `EXIT LONG when: ${groupText(s.longExit)}`,
  ];
  if (s.shortEnabled) {
    lines.push(`ENTER SHORT when: ${groupText(s.shortEntry)}`, `EXIT SHORT when: ${groupText(s.shortExit)}`);
  }
  lines.push("Signals are evaluated at each bar's close and executed on the next bar (see Backtesting Lab for execution settings). Stops / take-profits / sizing are configured in the lab.");
  return lines.join("\n");
}

function evalOperand(o: Operand, bars: Bar[], cache: Map<string, number[]>, bpy: number): number[] {
  const key = `${o.kind}:${o.period ?? ""}:${o.value ?? ""}:${o.mult ?? 1}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = I.closes(bars);
  const p = o.period ?? OPERAND_META[o.kind].defaultPeriod ?? 14;
  let s: number[];
  switch (o.kind) {
    case "close": s = c; break;
    case "open": s = bars.map((b) => b.o); break;
    case "high": s = bars.map((b) => b.h); break;
    case "low": s = bars.map((b) => b.l); break;
    case "volume": s = bars.map((b) => b.v); break;
    case "sma": s = I.sma(c, p); break;
    case "ema": s = I.ema(c, p); break;
    case "rsi": s = I.rsi(c, p); break;
    case "atr": s = I.atr(bars, p); break;
    case "atr_pct": { const a = I.atr(bars, p); s = a.map((v, i) => (100 * v) / c[i]); break; }
    case "volume_sma": s = I.sma(bars.map((b) => b.v), p); break;
    case "macd": s = I.macd(c).line; break;
    case "macd_signal": s = I.macd(c).signal; break;
    case "bb_upper": s = I.bollinger(c, p).upper; break;
    case "bb_lower": s = I.bollinger(c, p).lower; break;
    case "bb_mid": s = I.bollinger(c, p).mid; break;
    case "zscore": s = I.zscore(c, p); break;
    case "roc": s = I.roc(c, p).map((v) => v * 100); break;
    case "highest": s = I.priorHighest(bars, p); break;
    case "lowest": s = I.priorLowest(bars, p); break;
    case "realized_vol": s = I.realizedVol(c, p, bpy).map((v) => v * 100); break;
    case "const": s = new Array(bars.length).fill(o.value ?? 0); break;
  }
  if (o.mult && o.mult !== 1) s = s.map((v) => v * o.mult!);
  cache.set(key, s);
  return s;
}

function evalCondition(c: Condition, i: number, bars: Bar[], cache: Map<string, number[]>, bpy: number): boolean {
  const a = evalOperand(c.left, bars, cache, bpy);
  const b = evalOperand(c.right, bars, cache, bpy);
  if (!Number.isFinite(a[i]) || !Number.isFinite(b[i])) return false;
  switch (c.op) {
    case ">": return a[i] > b[i];
    case "<": return a[i] < b[i];
    case ">=": return a[i] >= b[i];
    case "<=": return a[i] <= b[i];
    case "crosses_above": return I.crossesAbove(a, b, i);
    case "crosses_below": return I.crossesBelow(a, b, i);
  }
}

function evalGroup(g: RuleGroup, i: number, bars: Bar[], cache: Map<string, number[]>, bpy: number) {
  if (!g.conditions.length) return false;
  return g.logic === "AND"
    ? g.conditions.every((c) => evalCondition(c, i, bars, cache, bpy))
    : g.conditions.some((c) => evalCondition(c, i, bars, cache, bpy));
}

/** Stateful evaluation: entries only from flat, exits only from the matching position. */
export function ruleSignals(s: RuleStrategy, bars: Bar[], bpy: number) {
  const cache = new Map<string, number[]>();
  const target = new Array(bars.length).fill(0);
  let pos = 0;
  for (let i = 0; i < bars.length; i++) {
    if (pos === 1 && evalGroup(s.longExit, i, bars, cache, bpy)) pos = 0;
    else if (pos === -1 && evalGroup(s.shortExit, i, bars, cache, bpy)) pos = 0;
    if (pos === 0) {
      if (evalGroup(s.longEntry, i, bars, cache, bpy)) pos = 1;
      else if (s.shortEnabled && evalGroup(s.shortEntry, i, bars, cache, bpy)) pos = -1;
    }
    target[i] = pos;
  }
  // Overlays: show price-scale operands used in the rules
  const overlays: { name: string; values: number[] }[] = [];
  const seen = new Set<string>();
  for (const g of [s.longEntry, s.longExit, ...(s.shortEnabled ? [s.shortEntry, s.shortExit] : [])])
    for (const c of g.conditions)
      for (const o of [c.left, c.right]) {
        const lbl = operandLabel(o);
        if (OPERAND_META[o.kind].scale === "price" && !["close", "open", "high", "low"].includes(o.kind) && !seen.has(lbl)) {
          seen.add(lbl);
          overlays.push({ name: lbl, values: evalOperand(o, bars, cache, bpy) });
        }
      }
  return { target, overlays };
}

let n = 0;
export const cid = () => `c${Date.now().toString(36)}${(n++).toString(36)}`;

export function exampleRuleStrategy(): RuleStrategy {
  const now = new Date().toISOString();
  return {
    id: "rs-example",
    name: "EMA trend + RSI + volume filter (example)",
    description: "Long when the short EMA is above the long EMA, momentum (RSI) is positive and volume is above average. Exit when the trend flips.",
    longEntry: {
      logic: "AND",
      conditions: [
        { id: cid(), left: { kind: "ema", period: 20 }, op: ">", right: { kind: "ema", period: 50 } },
        { id: cid(), left: { kind: "rsi", period: 14 }, op: ">", right: { kind: "const", value: 50 } },
        { id: cid(), left: { kind: "volume" }, op: ">", right: { kind: "volume_sma", period: 20 } },
      ],
    },
    longExit: { logic: "OR", conditions: [{ id: cid(), left: { kind: "ema", period: 20 }, op: "crosses_below", right: { kind: "ema", period: 50 } }] },
    shortEnabled: false,
    shortEntry: { logic: "AND", conditions: [] },
    shortExit: { logic: "OR", conditions: [] },
    createdAt: now,
    updatedAt: now,
  };
}
