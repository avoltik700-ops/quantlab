import type { Lesson, Level, QuizQ } from "./types";
import { LEVEL1, LEVEL2 } from "./academy1";
import { LEVEL3 } from "./academy2";
import { LEVEL4, LEVEL5, LEVEL6 } from "./academy3";

export const LEVELS: Level[] = [
  { n: 1, title: "Financial Markets from Zero", subtitle: "Markets, assets, order books and order types", topic: "markets" },
  { n: 2, title: "Charts and Market Data", subtitle: "Candles, data quality, indicators", topic: "charts" },
  { n: 3, title: "Mathematics for Quant Trading", subtitle: "Returns, probability, statistics, time series", topic: "math" },
  { n: 4, title: "Python for Quant Trading", subtitle: "From variables to a vectorized backtest", topic: "python" },
  { n: 5, title: "Strategy Research & Backtesting", subtitle: "Hypotheses, execution realism, metrics, costs", topic: "backtesting" },
  { n: 6, title: "Validation, Risk & Advanced Topics", subtitle: "Overfitting, walk-forward, sizing, portfolios, ML", topic: "validation" },
];

export const LESSONS_BY_LEVEL: Record<number, Lesson[]> = { 1: LEVEL1, 2: LEVEL2, 3: LEVEL3, 4: LEVEL4, 5: LEVEL5, 6: LEVEL6 };
export const ALL_LESSONS: Lesson[] = [...LEVEL1, ...LEVEL2, ...LEVEL3, ...LEVEL4, ...LEVEL5, ...LEVEL6];
export const getLesson = (id: string) => ALL_LESSONS.find((l) => l.id === id);

export const TOPIC_LABELS: Record<string, string> = {
  markets: "Markets", charts: "Charts & data", math: "Mathematics", stats: "Statistics", python: "Python",
  backtesting: "Backtesting", validation: "Validation", risk: "Risk management", indicators: "Indicators",
};
export const topicLabel = (t: string) => TOPIC_LABELS[t] ?? t;

export interface ExamQ extends QuizQ { topic: string; lessonId: string }

/** Build an exam from lesson quiz questions. Deterministic per seed so a retake can reshuffle. */
export function buildExam(levels: number[], count: number, seed: number): ExamQ[] {
  const pool: ExamQ[] = [];
  for (const l of ALL_LESSONS) if (levels.includes(l.level)) for (const q of l.quiz) pool.push({ ...q, topic: l.topic, lessonId: l.id });
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}

export const EXAMS = [
  { id: "exam-foundations", title: "Foundations exam", levels: [1, 2], count: 15, desc: "Markets, order books, charts, data and indicators." },
  { id: "exam-quant-math", title: "Quant math exam", levels: [3], count: 15, desc: "Returns, probability, statistics and time series." },
  { id: "exam-research", title: "Research & validation exam", levels: [4, 5, 6], count: 15, desc: "Python, backtesting realism, validation and risk." },
  { id: "exam-final", title: "Final certification exam", levels: [1, 2, 3, 4, 5, 6], count: 30, desc: "Everything. Pass mark 75%." },
];
