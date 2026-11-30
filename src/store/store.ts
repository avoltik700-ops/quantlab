import { useSyncExternalStore } from "react";
import type { RuleStrategy } from "../lib/strategies/rules";
import { exampleRuleStrategy } from "../lib/strategies/rules";
import type { StrategyRef } from "../lib/validation";
import type { BacktestConfig } from "../lib/backtest/engine";

/** Persistent app state (localStorage). Everything the user creates lives here. */
export interface SavedBacktest {
  id: string;
  name: string;
  at: string;
  datasetId: string;
  datasetLabel: string;
  datasetKind: string;
  strategyLabel: string;
  ref: StrategyRef;
  config: BacktestConfig;
  period: string;
  metrics: Record<string, number>;
  equitySample: number[];
  benchSample: number[];
}

export interface NotebookEntry {
  id: string;
  folderId: string;
  title: string;
  status: "idea" | "testing" | "promising" | "rejected" | "concluded";
  tags: string[];
  createdAt: string;
  updatedAt: string;
  fields: Record<string, string>;
  backtestIds: string[];
  log: { at: string; text: string }[];
}

export interface PaperOrder {
  id: string;
  side: "buy" | "sell";
  type: "market" | "limit" | "stop";
  qty: number;
  price?: number;
  placedIdx: number;
  status: "open" | "filled" | "cancelled";
  fillPrice?: number;
  fillIdx?: number;
  fee?: number;
  note?: string;
  /** P&L realized by this fill when it reduced or closed a position. */
  realized?: number;
}

export interface PaperSession {
  id: string;
  name: string;
  datasetId: string;
  startIdx: number;
  cursor: number;
  cash: number;
  qty: number;
  avgPrice: number;
  realized: number;
  fees: number;
  feeBps: number;
  slippageBps: number;
  initialCash: number;
  orders: PaperOrder[];
  equity: { idx: number; eq: number }[];
  journal: { at: number; text: string }[];
  closed: boolean;
  createdAt: string;
}

export interface Preset {
  id: string;
  name: string;
  datasetId: string;
  ref: StrategyRef;
  config: BacktestConfig;
  range: { startPct: number; endPct: number };
}

export interface AppState {
  version: 1;
  progress: {
    completedLessons: string[];
    quiz: Record<string, { correct: number; total: number; at: string }>;
    exercises: string[];
    exams: Record<string, { score: number; total: number; at: string; byTopic: Record<string, [number, number]> }[]>;
    topicStats: Record<string, [number, number]>;
    activeDays: string[];
    challenges: Record<string, { id: string; correct: boolean }>;
    projects: Record<string, { checked: number[]; status: "not_started" | "in_progress" | "done"; notes: string }>;
    goals: { id: string; text: string; done: boolean }[];
    lastLesson?: string;
    strategiesViewed: string[];
  };
  ruleStrategies: RuleStrategy[];
  presets: Preset[];
  backtests: SavedBacktest[];
  notebook: { folders: { id: string; name: string }[]; entries: NotebookEntry[] };
  paper: PaperSession[];
  watchlist: string[];
  settings: { riskFreePct: number; defaultFeeBps: number; defaultSlippageBps: number; reducedMotion: boolean; userName: string };
  mentor: { messages: { role: "user" | "assistant"; content: string; offline?: boolean }[] };
  /** Cross-page context: the mentor reads lastBacktest/lastLessonTitle; labSetup is the Backtest/Validation lab setup (see StrategyConfig). */
  context: { lastBacktest?: string; lastLessonTitle?: string; labSetup?: unknown };
}

const KEY = "quantlab.state.v1";

export const today = () => new Date().toISOString().slice(0, 10);
export const uid = (p = "id") => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

function initial(): AppState {
  const now = new Date().toISOString();
  return {
    version: 1,
    progress: {
      completedLessons: [], quiz: {}, exercises: [], exams: {}, topicStats: {}, activeDays: [], challenges: {}, projects: {},
      goals: [
        { id: uid("g"), text: "Finish Level 1 — Financial Markets from Zero", done: false },
        { id: uid("g"), text: "Run my first backtest and read every metric", done: false },
        { id: uid("g"), text: "Validate one strategy out-of-sample", done: false },
      ],
      strategiesViewed: [],
    },
    ruleStrategies: [exampleRuleStrategy()],
    presets: [],
    backtests: [],
    notebook: {
      folders: [{ id: "f_inbox", name: "Inbox" }, { id: "f_trend", name: "Trend research" }, { id: "f_failed", name: "Failed ideas" }],
      entries: [
        {
          id: "n_example", folderId: "f_trend", title: "Example: Does a 20/50 MA filter reduce drawdowns on SYN-INDEX?",
          status: "testing", tags: ["trend", "example"], createdAt: now, updatedAt: now, backtestIds: [], log: [{ at: now, text: "Created from the sample research project." }],
          fields: {
            hypothesis: "Holding the index only while the 20-day SMA is above the 50-day SMA reduces maximum drawdown versus buy-and-hold, at the cost of some return.",
            rationale: "Large equity drawdowns tend to unfold over weeks, so a slow trend filter may exit before the worst of them.",
            rules: "Long when SMA20 > SMA50, else cash. Signal at close, fill next open. 10 bps fee, 5 bps slippage.",
            data: "SYN-INDEX synthetic daily data (NOT real). Repeat on real data via CSV upload before concluding anything.",
            parameters: "fast ∈ {10, 20, 30}, slow ∈ {50, 100, 150}",
            validation: "70/30 chronological split; compare max drawdown and Sharpe vs buy-and-hold in both halves; sensitivity heatmap.",
            results: "", limitations: "", conclusion: "", next: "",
          },
        },
      ],
    },
    paper: [],
    watchlist: ["syn-coin", "syn-index", "syn-gold"],
    settings: { riskFreePct: 0, defaultFeeBps: 10, defaultSlippageBps: 5, reducedMotion: false, userName: "" },
    mentor: { messages: [] },
    context: {},
  };
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return initial();
    const parsed = JSON.parse(raw);
    const base = initial();
    return { ...base, ...parsed, progress: { ...base.progress, ...parsed.progress }, settings: { ...base.settings, ...parsed.settings } };
  } catch {
    return initial();
  }
}

let state: AppState = load();
const listeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;

export function getState() {
  return state;
}

export function setState(fn: (s: AppState) => AppState) {
  state = fn(state);
  listeners.forEach((l) => l());
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      console.warn("QuantLab: could not save state (storage full?)");
    }
  }, 250);
}

export function useApp<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => sel(state),
  );
}

export function resetAll() {
  state = initial();
  localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

export function importState(json: string) {
  const parsed = JSON.parse(json);
  if (parsed?.version !== 1) throw new Error("Not a QuantLab export file.");
  setState(() => ({ ...initial(), ...parsed }));
}

// ---- progress helpers ----
export function markActive() {
  const d = today();
  if (!state.progress.activeDays.includes(d)) setState((s) => ({ ...s, progress: { ...s.progress, activeDays: [...s.progress.activeDays, d].slice(-400) } }));
}

export function streak(days: string[]): number {
  const set = new Set(days);
  let n = 0;
  const d = new Date();
  if (!set.has(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() - 1);
  while (set.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return n;
}

export function recordAnswers(topic: string, correct: number, total: number) {
  setState((s) => {
    const cur = s.progress.topicStats[topic] ?? [0, 0];
    return { ...s, progress: { ...s.progress, topicStats: { ...s.progress.topicStats, [topic]: [cur[0] + correct, cur[1] + total] } } };
  });
}
