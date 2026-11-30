import { termsIn } from "../content/glossary";
import { PITFALLS } from "../content/pitfalls";
import { ALL_LESSONS } from "../content/academy";

/**
 * Rule-based tutor used when no AI provider is configured on the server (or it is unreachable).
 * It is deliberately transparent about being offline and only answers from QuantLab's own content.
 */

const ADVICE = /\b(should i (buy|sell|invest|short)|will .{0,40}(go up|go down|rise|fall|crash|moon|pump)|price (prediction|target)|predict (the )?(price|market)|what (stock|coin|crypto) (to|should)|financial advice|best (stock|coin|crypto) to)\b/i;
const BACKTEST = /\b(my (last )?backtest|my results?|my strategy|is (it|this|my strategy) (good|robust|overfit)|review|critique|evaluate)\b/i;

function num(s: string | undefined) {
  if (!s) return NaN;
  return parseFloat(s.replace(/[^\d.\-−]/g, "").replace("−", "-"));
}

export function critiqueBacktest(summary: string): string {
  const get = (re: RegExp) => summary.match(re)?.[1];
  const sharpe = num(get(/Sharpe ([-−\d.]+) \(SE/));
  const se = num(get(/\(SE ([\d.]+)\)/));
  const trades = num(get(/trades (\d+)/));
  const mdd = num(get(/maxDD ([\d.]+)%/));
  const kind = get(/\((synthetic|historical|uploaded) data\)/) ?? "unknown";
  const fees = num(get(/Fees ([\d.]+)bps/));
  const slip = num(get(/slippage ([\d.]+)bps/));
  const bhSharpe = num(get(/Buy&hold:.*Sharpe ([-−\d.]+)/));
  const pf = num(get(/profit factor ([\d.]+)/));
  const pts: string[] = [];
  if (kind === "synthetic") pts.push("• **Data**: this ran on SYNTHETIC data. It tells you how the rules behave on data with known properties — nothing about real markets. Re-run on real data (Market Explorer → Fetch or Upload).");
  if (Number.isFinite(trades)) {
    if (trades < 30) pts.push(`• **Sample size**: only ${trades} trades. Results this small are dominated by luck; aim for 100+ before drawing conclusions.`);
    else if (trades < 100) pts.push(`• **Sample size**: ${trades} trades is modest — treat every metric as having wide error bars.`);
    else pts.push(`• **Sample size**: ${trades} trades is a reasonable sample.`);
  }
  if (Number.isFinite(sharpe) && Number.isFinite(se) && se > 0) {
    const lo = sharpe - 1.96 * se, hi = sharpe + 1.96 * se;
    pts.push(`• **Sharpe ${sharpe.toFixed(2)}** with standard error ≈${se.toFixed(2)} → a rough 95% interval of [${lo.toFixed(2)}, ${hi.toFixed(2)}].${lo < 0 ? " The interval includes zero: you cannot rule out that there is no edge." : ""}`);
    if (sharpe > 2.5) pts.push("• A Sharpe above ~2.5 on daily bars is rare for simple rules. Check for look-ahead, too-low costs, or a lucky period.");
  }
  if (Number.isFinite(bhSharpe) && Number.isFinite(sharpe)) pts.push(sharpe > bhSharpe ? `• Beats buy-and-hold on Sharpe (${sharpe.toFixed(2)} vs ${bhSharpe.toFixed(2)}). Is the difference larger than the uncertainty above?` : `• **Does not beat buy-and-hold** on risk-adjusted terms (${sharpe.toFixed(2)} vs ${bhSharpe.toFixed(2)}). Complexity should earn its keep.`);
  if (Number.isFinite(fees) && fees + (slip || 0) < 5) pts.push(`• **Costs** look optimistic (${fees} bps fee + ${slip} bps slippage). Re-run at 2–3× costs.`);
  if (Number.isFinite(mdd) && mdd > 35) pts.push(`• **Drawdown ${mdd}%** — could you realistically sit through that? Monte Carlo will show worse paths are likely.`);
  if (Number.isFinite(pf) && pf < 1.1 && pf >= 1) pts.push(`• Profit factor ${pf} is thin: small changes in costs or fills could erase it.`);
  pts.push("• **Next steps** in the Validation Lab: (1) in/out-of-sample split, (2) parameter sensitivity — is the result a broad plateau or a sharp peak?, (3) walk-forward, (4) Monte Carlo drawdowns, (5) regime breakdown. Also record how many variants you have tried — that number matters.");
  return `Here's a structured review of your latest backtest (offline mode — rule-based, using the numbers from your session):\n\n${pts.join("\n")}`;
}

export function offlineAnswer(question: string, ctx: { lastBacktest?: string; lastLessonTitle?: string }): string {
  const q = question.trim();
  if (ADVICE.test(q)) {
    return "I can't predict prices or tell you what to buy — nobody can do that reliably, and QuantLab is an educational tool, not an advisor.\n\nWhat I *can* help with is the research process: turn your view into a testable hypothesis (\"assets with X tend to Y over Z days because…\"), backtest it with realistic costs, and validate it out-of-sample. Try the Strategy Builder or ask me how to test a specific idea.";
  }
  if (BACKTEST.test(q) || /backtest/i.test(q)) {
    if (ctx.lastBacktest) return critiqueBacktest(ctx.lastBacktest);
    return "I don't see a backtest in this session yet. Run one in the Backtesting Lab, then come back and ask me to review it — I'll check sample size, uncertainty, costs, drawdowns and what to validate next.";
  }
  const parts: string[] = [];
  const lower = q.toLowerCase();
  for (const p of PITFALLS) {
    const keys = [p.id, ...p.title.toLowerCase().split(/[^a-z-]+/).filter((w) => w.length > 5)];
    if (keys.some((k) => lower.includes(k))) {
      parts.push(`**${p.title}** — ${p.short}\n${p.detail}\n_Example:_ ${p.example}\n_Defence:_ ${p.defence}`);
      if (parts.length >= 2) break;
    }
  }
  const terms = termsIn(q, parts.length ? 2 : 3);
  for (const t of terms) parts.push(`**${t.term}** — ${t.simple}\n_Technically:_ ${t.technical}\n_Example:_ ${t.example}${t.lesson ? `\n→ Lesson: #/academy?lesson=${t.lesson}` : ""}`);
  const words = lower.split(/[^a-z]+/).filter((w) => w.length > 4);
  const lessons = ALL_LESSONS.map((l) => ({ l, s: words.filter((w) => l.title.toLowerCase().includes(w)).length })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3);
  if (parts.length) {
    let out = parts.join("\n\n");
    if (lessons.length) out += `\n\nRelated lessons: ${lessons.map((x) => `“${x.l.title}” (#/academy?lesson=${x.l.id})`).join(", ")}.`;
    return out;
  }
  if (lessons.length) {
    const l = lessons[0].l;
    return `The best match in the Academy is **${l.title}**:\n\n${l.simple.join(" ")}\n\n${l.advanced[0] ?? ""}\n\nKey takeaways: ${l.takeaways.join(" · ")}\n→ #/academy?lesson=${l.id}`;
  }
  return `I'm running in offline mode, so I can only answer from QuantLab's built-in glossary, lessons and pitfalls${ctx.lastLessonTitle ? ` (you were last reading “${ctx.lastLessonTitle}”)` : ""}. Try asking about a specific concept — e.g. "What is a Sharpe ratio?", "Explain look-ahead bias", "What is cointegration?" — or ask me to "review my backtest".\n\nFor open-ended conversation, an administrator can enable the AI mentor by setting ANTHROPIC_API_KEY on the server (see Settings).`;
}
