// Engine correctness tests. Run: npm test (bundles with esbuild, runs in Node).
import { runBacktest, DEFAULT_CONFIG, type BacktestConfig } from "../src/lib/backtest/engine";
import { computeMetrics, drawdownSeries } from "../src/lib/backtest/metrics";
import { generateSynthetic, SYNTH_SPECS, generatePair } from "../src/lib/data/synthetic";
import { STRATEGIES, defaultParams } from "../src/lib/strategies/library";
import { engleGranger } from "../src/lib/stats";
import { parseOHLCV } from "../src/lib/data/csv";
import { sma, ema, rsi } from "../src/lib/indicators";
import type { Bar } from "../src/lib/types";
import { ALL_LESSONS, buildExam } from "../src/content/academy";
import { ROADMAP, CHALLENGES, PROJECTS } from "../src/content/paths";
import { GLOSSARY } from "../src/content/glossary";
import { offlineAnswer } from "../src/lib/offlineMentor";

let failed = 0;
let passed = 0;
function check(name: string, cond: boolean, detail = "") {
  if (cond) passed++;
  else {
    failed++;
    console.error(`FAIL: ${name} ${detail}`);
  }
}
const close = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const mk = (prices: [number, number, number, number][]): Bar[] =>
  prices.map(([o, h, l, c], i) => ({ t: Date.UTC(2020, 0, 1) + i * 86400000, o, h, l, c, v: 1000 }));
const free: BacktestConfig = { ...DEFAULT_CONFIG, feeBps: 0, slippageBps: 0 };

// 1. Signal at close i executes at open i+1
{
  const bars = mk([[100, 101, 99, 100], [100, 102, 99, 101], [105, 110, 104, 108], [108, 112, 107, 110], [111, 113, 109, 112]]);
  const target = [0, 1, 1, 1, 1]; // signal on bar 1 close
  const res = runBacktest(bars, target, free, 252);
  check("entry at next open", res.trades[0]?.entryPrice === 105, JSON.stringify(res.trades[0]));
  check("entry index is bar 2", res.trades[0]?.entryIdx === 2);
  check("closed at end", res.trades[0]?.exitReason === "end_of_test" && res.trades[0].exitPrice === 112);
  check("final equity", close(res.equity[res.equity.length - 1], 10000 * 112 / 105));
}

// 2. Gap through stop fills at open, not at the stop
{
  const bars = mk([[100, 100, 100, 100], [100, 101, 99, 100], [100, 101, 99, 100], [90, 92, 88, 91], [91, 92, 90, 91]]);
  const cfg = { ...free, stopType: "percent" as const, stopValue: 5 };
  const res = runBacktest(bars, [1, 1, 1, 1, 1], cfg, 252);
  const t = res.trades[0];
  check("gap stop reason", t?.exitReason === "stop_loss", JSON.stringify(t));
  check("gap stop fills at open (90), not at stop (95)", t?.exitPrice === 90);
  check("no re-entry after stop while signal unchanged", res.trades.length === 1);
}

// 3. Same-bar stop & target => stop assumed first
{
  const bars = mk([[100, 100, 100, 100], [100, 100, 100, 100], [100, 120, 80, 100], [100, 100, 100, 100]]);
  const cfg = { ...free, stopType: "percent" as const, stopValue: 10, takeProfitType: "percent" as const, takeProfitValue: 10 };
  const res = runBacktest(bars, [1, 1, 1, 1], cfg, 252);
  check("ambiguous bar => stop first", res.trades[0]?.exitReason === "stop_loss" && close(res.trades[0].exitPrice, 90));
}

// 4. Costs: round trip with 10bps fee and 5bps slippage
{
  const bars = mk([[100, 100, 100, 100], [100, 100, 100, 100], [100, 100, 100, 100], [100, 100, 100, 100]]);
  const cfg = { ...DEFAULT_CONFIG, feeBps: 10, slippageBps: 5 };
  const res = runBacktest(bars, [1, 1, 0, 0], cfg, 252);
  const t = res.trades[0];
  check("buy fill includes slippage", close(t.entryPrice, 100.05));
  check("sell fill includes slippage", close(t.exitPrice, 99.95));
  check("pnl negative from costs only", t.pnl < 0 && t.pnl > -40, String(t.pnl));
  check("cash conserved", close(res.equity[res.equity.length - 1], 10000 + t.pnl, 1e-9));
}

// 5. Short P&L
{
  const bars = mk([[100, 100, 100, 100], [100, 100, 100, 100], [100, 100, 80, 80], [80, 80, 80, 80]]);
  const res = runBacktest(bars, [-1, -1, -1, -1], { ...free, allowShort: true, borrowRateAnnualPct: 0 }, 252);
  check("short profits when price falls", close(res.equity[res.equity.length - 1], 12000), String(res.equity));
}

// 6. No look-ahead: changing future bars must not change past equity
{
  const ds = generateSynthetic(SYNTH_SPECS[0]);
  const def = STRATEGIES.find((s) => s.id === "trend_ma")!;
  const p = defaultParams(def);
  const bars1 = ds.bars;
  const bars2 = ds.bars.map((b, i) => (i > 1000 ? { ...b, o: b.o * 3, h: b.h * 3, l: b.l * 3, c: b.c * 3 } : b));
  const r1 = runBacktest(bars1, def.signal(bars1, p, 365).target, DEFAULT_CONFIG, 365);
  const r2 = runBacktest(bars2, def.signal(bars2, p, 365).target, DEFAULT_CONFIG, 365);
  let same = true;
  for (let k = 0; k < 990; k++) if (!close(r1.equity[k], r2.equity[k], 1e-12)) same = false;
  check("no look-ahead across all bars before the change", same);
  for (const s of STRATEGIES) {
    const pp = defaultParams(s);
    const a = s.signal(bars1, pp, 365).target;
    const b = s.signal(bars2, pp, 365).target;
    let ok = true;
    for (let k = 0; k <= 1000; k++) if (a[k] !== b[k]) ok = false;
    check(`strategy ${s.id} signals use only past data`, ok);
  }
}

// 7. Metrics
{
  check("drawdown series", JSON.stringify(drawdownSeries([100, 120, 90, 130]).map((x) => +x.toFixed(4))) === JSON.stringify([0, 0, -0.25, 0]));
  const ds = generateSynthetic(SYNTH_SPECS[1]);
  const res = runBacktest(ds.bars, ds.bars.map(() => 1), free, 252);
  const m = computeMetrics(res);
  check("buy&hold strategy equals benchmark", close(m.totalReturn, m.bench.totalReturn, 1e-9), `${m.totalReturn} vs ${m.bench.totalReturn}`);
  check("exposure ~100%", m.exposure > 0.99);
}

// 8. Indicators
{
  const x = [1, 2, 3, 4, 5, 6];
  check("sma", close(sma(x, 3)[5], 5) && Number.isNaN(sma(x, 3)[1]));
  check("ema seed", close(ema(x, 3)[2], 2));
  const up = Array.from({ length: 30 }, (_, i) => i + 1);
  check("rsi all-up = 100", rsi(up, 14)[29] === 100);
}

// 9. Cointegration test discriminates the two synthetic pairs
{
  const [a, b] = generatePair(2024, true);
  const [c, d] = generatePair(99, false);
  const e1 = engleGranger(a.bars.map((x) => x.c), b.bars.map((x) => x.c));
  const e2 = engleGranger(c.bars.map((x) => x.c), d.bars.map((x) => x.c));
  check("cointegrated pair detected", e1.cointegratedAt !== null, String(e1.adfT));
  check("non-cointegrated pair rejected", e2.cointegratedAt === null, String(e2.adfT));
  check("hedge ratio near 1.6", Math.abs(e1.hedgeRatio - 1.6) < 0.15, String(e1.hedgeRatio));
}

// 10. CSV validation
{
  const csv = "Date,Open,High,Low,Close,Volume\n2020-01-03,10,11,9,10.5,100\n2020-01-02,10,11,9,10,100\n2020-01-02,10,11,9,10,100\n2020-01-04,,11,9,10,100\n2020-01-05,10,9,9.5,10,100\n2020-01-06,-1,1,1,1,1";
  const { bars, report } = parseOHLCV(csv);
  check("csv rows kept", bars.length === 3, JSON.stringify(report));
  check("csv sorted", bars[0].t < bars[1].t);
  check("csv duplicate", report.duplicatesDropped === 1);
  check("csv missing", report.missingDropped === 1);
  check("csv invalid", report.invalidPriceDropped === 1);
  check("csv repaired", report.ohlcRepaired === 1 && bars[2].h === 10);
}

// 11. Content integrity: quiz answers in range, unique ids, cross-references resolve
{
  const ids = new Set<string>();
  let badQuiz = 0, dup = 0;
  for (const l of ALL_LESSONS) {
    if (ids.has(l.id)) dup++;
    ids.add(l.id);
    for (const q of l.quiz) if (!(q.answer >= 0 && q.answer < q.options.length)) badQuiz++;
    if (l.exercise && !Number.isFinite(l.exercise.answer)) badQuiz++;
  }
  check("lesson ids unique", dup === 0);
  check("quiz answers in range", badQuiz === 0, String(badQuiz));
  check("enough lessons", ALL_LESSONS.length >= 40, String(ALL_LESSONS.length));
  check("roadmap lessons exist", ROADMAP.every((s) => s.lessons.every((id) => ids.has(id))), ROADMAP.flatMap((s) => s.lessons.filter((id) => !ids.has(id))).join(","));
  check("glossary lessons exist", GLOSSARY.every((t) => !t.lesson || ids.has(t.lesson)), GLOSSARY.filter((t) => t.lesson && !ids.has(t.lesson)).map((t) => t.term).join(","));
  check("glossary size", GLOSSARY.length >= 150, String(GLOSSARY.length));
  check("challenge answers in range", CHALLENGES.every((c) => c.answer >= 0 && c.answer < c.options.length));
  check("15 projects", PROJECTS.length === 15);
  check("exam builds", buildExam([1, 2, 3, 4, 5, 6], 30, 7).length === 30);
}

// 12. Offline mentor: declines predictions, critiques backtests from the summary
{
  check("mentor declines prediction", /can't predict/.test(offlineAnswer("Will bitcoin go up next week?", {})));
  const summary = "Backtest: X on SYN (synthetic data), 2020-01-01→2021-01-01. Fees 1bps, slippage 0bps, sizing percent_equity, stop none. Results: total 50.0%, CAGR 50.0%, Sharpe 0.40 (SE 0.50), maxDD 45.0%, trades 12, win rate 40.0%, profit factor 1.05, exposure 50.0%. Buy&hold: total 10.0%, Sharpe 0.80, maxDD 30.0%.";
  const c = offlineAnswer("Review my backtest", { lastBacktest: summary });
  check("mentor flags synthetic", c.includes("SYNTHETIC"));
  check("mentor flags small sample", c.includes("only 12 trades"));
  check("mentor flags CI including zero", c.includes("includes zero"));
  check("mentor flags cheap costs", c.includes("optimistic"));
  check("mentor finds glossary term", /Sharpe ratio/.test(offlineAnswer("What is the Sharpe ratio?", {})));
}

console.log(`${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
