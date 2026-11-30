import { useState } from "react";
import { ALL_LESSONS, LESSONS_BY_LEVEL, LEVELS, topicLabel } from "../content/academy";
import { challengeForDay, ROADMAP } from "../content/paths";
import { Empty, Metric, navigate, PageHead, Progress } from "../components/ui";
import { LineChart } from "../components/charts";
import { recordAnswers, setState, streak, today, uid, useApp } from "../store/store";
import { num, pct, spct, tone } from "../lib/format";

export default function Dashboard() {
  const p = useApp((s) => s.progress);
  const backtests = useApp((s) => s.backtests);
  const rules = useApp((s) => s.ruleStrategies);
  const notebook = useApp((s) => s.notebook.entries);
  const name = useApp((s) => s.settings.userName);
  const done = p.completedLessons;
  const next = ALL_LESSONS.find((l) => !done.includes(l.id));
  const stage = ROADMAP.find((st) => st.lessons.some((l) => !done.includes(l)));
  const quizTotals = Object.values(p.topicStats).reduce((a, [c, n]) => [a[0] + c, a[1] + n], [0, 0]);
  const weakest = Object.entries(p.topicStats).filter(([, [, n]]) => n >= 3).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0];
  return (
    <div className="page fade-in">
      <PageHead eyebrow={new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} title={name ? `Welcome back, ${name}` : "Welcome to QuantLab"}
        desc="Learn the foundations, research ideas with honest tools, and test them like a professional. Everything runs locally in your browser." />
      <div className="grid g4">
        <Metric label="Learning streak" value={`🔥 ${streak(p.activeDays)} day${streak(p.activeDays) === 1 ? "" : "s"}`} sub={`${p.activeDays.length} active days total`} />
        <Metric label="Lessons completed" value={`${done.length}/${ALL_LESSONS.length}`} sub={<Progress value={done.length / ALL_LESSONS.length} tone="pos" />} />
        <Metric label="Quiz accuracy" value={quizTotals[1] ? pct(quizTotals[0] / quizTotals[1], 0) : "—"} sub={`${quizTotals[1]} answers${weakest ? ` · weakest: ${topicLabel(weakest[0])}` : ""}`} />
        <Metric label="Research" value={`${backtests.length} backtests`} sub={`${rules.length} custom strategies · ${notebook.length} notebook entries`} />
      </div>

      <div className="grid g3 mt-s" style={{ marginTop: 14 }}>
        <div className="card">
          <div className="eyebrow">Continue learning</div>
          {next ? (
            <>
              <h3 style={{ margin: "4px 0" }}>{next.title}</h3>
              <div className="muted small">Level {next.level} · {LEVELS[next.level - 1].title} · {next.minutes} min</div>
              <button className="btn primary mt-s" onClick={() => navigate("academy", { lesson: next.id })}>Start lesson</button>
            </>
          ) : <div className="pos">Every lesson complete. Try the final exam.</div>}
          {stage && <div className="small muted mt-s">Roadmap: stage {stage.n} of 10 — <a href="#/roadmap">{stage.title}</a></div>}
        </div>
        <DailyChallenge />
        <Goals />
      </div>

      <div className="grid g2" style={{ marginTop: 14 }}>
        <div className="card">
          <div className="card-head"><h3>Recent backtests</h3><a className="small" href="#/backtest">Open lab →</a></div>
          {!backtests.length ? <Empty>No saved backtests yet. Run one in the <a href="#/backtest">Backtesting Lab</a> and press “Save result”.</Empty> : (
            <div className="stack">
              {backtests.slice(0, 4).map((b) => (
                <div key={b.id} className="list-item" onClick={() => navigate("notebook", { backtest: b.id })}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 550, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.name}</div>
                    <div className="small muted">{b.datasetLabel} · {b.datasetKind === "synthetic" ? "synthetic data" : b.datasetKind} · {b.at.slice(0, 10)}</div>
                  </div>
                  <div style={{ width: 110 }}><LineChart height={40} legend={false} series={[{ name: "eq", values: b.equitySample, width: 1.4 }]} /></div>
                  <div className="right" style={{ width: 90 }}>
                    <div className={`mono ${tone(b.metrics.totalReturn)}`}>{spct(b.metrics.totalReturn)}</div>
                    <div className="small muted">SR {num(b.metrics.sharpe)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="card">
          <div className="card-head"><h3>Level progress</h3><a className="small" href="#/academy">Academy →</a></div>
          {LEVELS.map((lv) => {
            const ls = LESSONS_BY_LEVEL[lv.n];
            const d = ls.filter((l) => done.includes(l.id)).length;
            return (
              <div key={lv.n} className="level-row" onClick={() => navigate("academy")}>
                <span className="mono muted">L{lv.n}</span>
                <span style={{ flex: 1 }} className="small">{lv.title}</span>
                <div style={{ width: 120 }}><Progress value={d / ls.length} tone="pos" /></div>
                <span className="small muted" style={{ width: 36, textAlign: "right" }}>{d}/{ls.length}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid g3" style={{ marginTop: 14 }}>
        {[
          { t: "Backtest a strategy", d: "Realistic fills, costs, stops and a full report.", h: "backtest" },
          { t: "Is it actually good?", d: "Out-of-sample, walk-forward, Monte Carlo, sensitivity.", h: "validation" },
          { t: "Ask the AI mentor", d: "Explanations grounded in your own results.", h: "mentor" },
        ].map((x) => (
          <div key={x.h} className="card list-item" style={{ display: "block" }} onClick={() => navigate(x.h)}>
            <b>{x.t} →</b><div className="small muted">{x.d}</div>
          </div>
        ))}
      </div>
      <p className="muted small" style={{ marginTop: 18 }}>QuantLab is educational software. It does not place real trades and nothing in it is financial advice. Synthetic datasets are clearly labelled and are not real market data.</p>
    </div>
  );
}

function DailyChallenge() {
  const d = today();
  const ch = challengeForDay(d);
  const rec = useApp((s) => s.progress.challenges[d]);
  const [pick, setPick] = useState<number | null>(null);
  const answered = rec ? (rec.correct ? ch.answer : pick ?? -1) : pick;
  const choose = (i: number) => {
    if (rec) return;
    setPick(i);
    const correct = i === ch.answer;
    recordAnswers(ch.topic, correct ? 1 : 0, 1);
    setState((s) => ({ ...s, progress: { ...s.progress, challenges: { ...s.progress.challenges, [d]: { id: ch.id, correct } } } }));
  };
  const solvedDays = useApp((s) => s.progress.challenges);
  const nCorrect = Object.values(solvedDays).filter((c) => c.correct).length;
  return (
    <div className="card">
      <div className="card-head"><div className="eyebrow" style={{ margin: 0 }}>Today’s quant challenge</div><span className="badge">{topicLabel(ch.topic)}</span></div>
      <div style={{ fontWeight: 550 }}>{ch.q}</div>
      {ch.options.map((o, i) => {
        const cls = rec || pick !== null ? (i === ch.answer ? "right" : i === answered ? "wrong" : "") : "";
        return <button key={i} className={`quiz-opt ${cls}`} disabled={!!rec} onClick={() => choose(i)}>{o}</button>;
      })}
      {rec && <div className={`small ${rec.correct ? "pos" : "neg"}`}>{rec.correct ? "Correct! " : "Not this time. "}<span className="muted">{ch.explain}</span></div>}
      <div className="small muted mt-s">{nCorrect} challenges solved · a new one every day</div>
    </div>
  );
}

function Goals() {
  const goals = useApp((s) => s.progress.goals);
  const [txt, setTxt] = useState("");
  const set = (g: typeof goals) => setState((s) => ({ ...s, progress: { ...s.progress, goals: g } }));
  return (
    <div className="card">
      <div className="eyebrow">Your goals</div>
      {goals.map((g) => (
        <div key={g.id} className="row" style={{ padding: "3px 0", flexWrap: "nowrap" }}>
          <label className="check" style={{ flex: 1 }}><input type="checkbox" checked={g.done} onChange={() => set(goals.map((x) => (x.id === g.id ? { ...x, done: !x.done } : x)))} /><span style={g.done ? { textDecoration: "line-through", color: "var(--muted)" } : undefined}>{g.text}</span></label>
          <button className="btn sm ghost" aria-label="Remove goal" onClick={() => set(goals.filter((x) => x.id !== g.id))}>×</button>
        </div>
      ))}
      <form className="row mt-s" onSubmit={(e) => { e.preventDefault(); if (txt.trim()) { set([...goals, { id: uid("g"), text: txt.trim(), done: false }]); setTxt(""); } }}>
        <input className="input" style={{ flex: 1 }} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Add a goal…" aria-label="New goal" />
        <button className="btn sm" type="submit">Add</button>
      </form>
    </div>
  );
}

