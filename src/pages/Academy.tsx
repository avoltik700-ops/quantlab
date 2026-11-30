import { useEffect, useState } from "react";
import { ALL_LESSONS, buildExam, EXAMS, getLesson, LESSONS_BY_LEVEL, LEVELS, topicLabel, type ExamQ } from "../content/academy";
import type { Lesson, QuizQ } from "../content/types";
import { Callout, CodeBlock, Empty, navigate, PageHead, Progress, Tabs, toast, useRoute } from "../components/ui";
import { Viz } from "../components/viz";
import { getState, recordAnswers, setState, today, useApp } from "../store/store";
import { pct } from "../lib/format";

export const PY_HANDOFF_KEY = "quantlab.pyhandoff";

export default function Academy() {
  const route = useRoute();
  const lessonId = route.params.get("lesson");
  const view = (route.params.get("view") as "levels" | "exams" | "weak") ?? "levels";
  const lesson = lessonId ? getLesson(lessonId) : undefined;
  if (lesson) return <LessonView lesson={lesson} />;
  return (
    <div className="page fade-in">
      <PageHead eyebrow="Learn" title="Academy" desc="Six levels from zero to research-grade validation. Every lesson has a simple and an advanced explanation, a worked example, an interactive visualization or code, an exercise, a quiz, common mistakes and key takeaways." />
      <Tabs tabs={[{ id: "levels", label: "Levels & lessons" }, { id: "exams", label: "Exams" }, { id: "weak", label: "Weak areas" }]} value={view} onChange={(v) => navigate("academy", v === "levels" ? undefined : { view: v })} />
      {view === "levels" && <LevelsView />}
      {view === "exams" && <ExamsView />}
      {view === "weak" && <WeakAreas />}
    </div>
  );
}

function LevelsView() {
  const done = useApp((s) => s.progress.completedLessons);
  const quiz = useApp((s) => s.progress.quiz);
  const last = useApp((s) => s.progress.lastLesson);
  const total = ALL_LESSONS.length;
  const next = ALL_LESSONS.find((l) => !done.includes(l.id));
  return (
    <div className="stack">
      <div className="grid g3">
        <div className="card"><div className="muted small">Lessons completed</div><div className="stat-big">{done.length}/{total}</div><Progress value={done.length / total} tone="pos" /></div>
        <div className="card"><div className="muted small">Continue</div>{last && getLesson(last) ? <a href={`#/academy?lesson=${last}`}><b>{getLesson(last)!.title}</b></a> : <span className="muted">No lesson opened yet</span>}</div>
        <div className="card"><div className="muted small">Next recommended</div>{next ? <a href={`#/academy?lesson=${next.id}`}><b>{next.title}</b></a> : <b className="pos">All lessons complete 🎉</b>}</div>
      </div>
      {LEVELS.map((lv) => {
        const ls = LESSONS_BY_LEVEL[lv.n];
        const d = ls.filter((l) => done.includes(l.id)).length;
        return (
          <div key={lv.n} className="card">
            <div className="card-head">
              <div><div className="eyebrow">Level {lv.n}</div><h3 style={{ fontSize: 16 }}>{lv.title}</h3><div className="muted small">{lv.subtitle}</div></div>
              <div style={{ width: 160 }}><div className="small muted right">{d}/{ls.length}</div><Progress value={d / ls.length} tone="pos" /></div>
            </div>
            <div className="grid g2">
              {ls.map((l, i) => {
                const q = quiz[l.id];
                return (
                  <a key={l.id} href={`#/academy?lesson=${l.id}`} className="level-row" style={{ color: "inherit" }}>
                    <span className={`dot ${done.includes(l.id) ? "done" : q ? "part" : ""}`} />
                    <span style={{ flex: 1 }}><span className="muted mono">{lv.n}.{i + 1}</span> {l.title}</span>
                    <span className="muted small">{q ? `${q.correct}/${q.total}` : `${l.minutes}m`}</span>
                  </a>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ lesson
function LessonView({ lesson }: { lesson: Lesson }) {
  const done = useApp((s) => s.progress.completedLessons.includes(lesson.id));
  const [depth, setDepth] = useState<"simple" | "advanced" | "both">("both");
  const i = ALL_LESSONS.findIndex((l) => l.id === lesson.id);
  const prev = ALL_LESSONS[i - 1], next = ALL_LESSONS[i + 1];
  const levelLessons = LESSONS_BY_LEVEL[lesson.level];
  const n = levelLessons.findIndex((l) => l.id === lesson.id) + 1;
  useEffect(() => {
    setState((s) => ({ ...s, progress: { ...s.progress, lastLesson: lesson.id }, context: { ...s.context, lastLessonTitle: lesson.title } }));
    document.querySelector(".main")?.scrollTo(0, 0);
  }, [lesson.id, lesson.title]);
  const complete = () => {
    setState((s) => ({ ...s, progress: { ...s.progress, completedLessons: done ? s.progress.completedLessons.filter((x) => x !== lesson.id) : [...s.progress.completedLessons, lesson.id] } }));
    if (!done) toast("Lesson marked complete");
  };
  return (
    <div className="page fade-in">
      <div className="row small muted" style={{ marginBottom: 8 }}>
        <a href="#/academy">Academy</a> / <span>Level {lesson.level}: {LEVELS[lesson.level - 1].title}</span>
      </div>
      <PageHead eyebrow={`Lesson ${lesson.level}.${n} · ${lesson.minutes} min · ${topicLabel(lesson.topic)}`} title={lesson.title}
        right={<>
          <button className="btn sm ghost" onClick={() => navigate("mentor", { ask: `Explain "${lesson.title}" in simple terms with an example.` })}>Ask the mentor</button>
          <button className={`btn sm ${done ? "pos-b" : "primary"}`} onClick={complete}>{done ? "✓ Completed" : "Mark complete"}</button>
        </>} />
      <div className="side-layout" style={{ gridTemplateColumns: "minmax(0, 1fr) 280px" }}>
        <div className="lesson-body stack">
          <div className="card">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h3 style={{ margin: 0 }}>Explanation</h3>
              <div className="btn-group">
                {(["simple", "advanced", "both"] as const).map((d) => <button key={d} className={depth === d ? "on" : ""} onClick={() => setDepth(d)}>{d === "simple" ? "Beginner" : d === "advanced" ? "Advanced" : "Both"}</button>)}
              </div>
            </div>
            {depth !== "advanced" && <><h3>In plain language</h3>{lesson.simple.map((p, k) => <p key={k}>{p}</p>)}</>}
            {depth !== "simple" && <><h3>Going deeper</h3>{lesson.advanced.map((p, k) => <p key={k}>{p}</p>)}</>}
            <h3>Worked example</h3>
            <Callout>{lesson.example}</Callout>
          </div>
          {lesson.viz && <Viz id={lesson.viz} />}
          {lesson.code && (
            <div className="card">
              <div className="card-head"><h3>Python</h3>
                <button className="btn sm" onClick={() => { sessionStorage.setItem(PY_HANDOFF_KEY, lesson.code!); navigate("python", { from: "lesson" }); }}>Run in Python Lab</button>
              </div>
              <CodeBlock code={lesson.code} />
            </div>
          )}
          {lesson.exercise && <ExerciseCard lesson={lesson} />}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Quiz</h3>
            <QuizBlock key={lesson.id} questions={lesson.quiz} onDone={(c, t) => {
              recordAnswers(lesson.topic, c, t);
              setState((s) => ({ ...s, progress: { ...s.progress, quiz: { ...s.progress.quiz, [lesson.id]: { correct: c, total: t, at: today() } } } }));
              if (c === t && !getState().progress.completedLessons.includes(lesson.id)) {
                setState((s) => ({ ...s, progress: { ...s.progress, completedLessons: [...s.progress.completedLessons, lesson.id] } }));
                toast("Perfect score — lesson completed");
              }
            }} />
          </div>
          <div className="grid g2">
            <div className="card"><h3 style={{ marginTop: 0 }}>Common mistakes</h3><ul>{lesson.mistakes.map((m, k) => <li key={k}>{m}</li>)}</ul></div>
            <div className="card"><h3 style={{ marginTop: 0 }}>Key takeaways</h3><ul>{lesson.takeaways.map((m, k) => <li key={k}>{m}</li>)}</ul></div>
          </div>
          <div className="row">
            {prev && <a className="btn ghost" href={`#/academy?lesson=${prev.id}`}>← {prev.title}</a>}
            <span className="spacer" />
            {next && <a className="btn" href={`#/academy?lesson=${next.id}`}>{next.title} →</a>}
          </div>
        </div>
        <div className="sticky stack">
          <div className="card">
            <div className="eyebrow">Level {lesson.level}</div>
            {levelLessons.map((l, k) => (
              <a key={l.id} href={`#/academy?lesson=${l.id}`} className={`level-row ${l.id === lesson.id ? "on" : ""}`} style={{ color: "inherit", padding: "6px 8px" }}>
                <ProgressDot id={l.id} /><span className="small">{lesson.level}.{k + 1} {l.title}</span>
              </a>
            ))}
          </div>
          {lesson.links && <div className="card"><div className="eyebrow">Practice</div>{lesson.links.map((l) => <div key={l.href}><a href={l.href}>{l.label} →</a></div>)}</div>}
        </div>
      </div>
    </div>
  );
}

function ProgressDot({ id }: { id: string }) {
  const done = useApp((s) => s.progress.completedLessons.includes(id));
  const q = useApp((s) => s.progress.quiz[id]);
  return <span className={`dot ${done ? "done" : q ? "part" : ""}`} />;
}

function ExerciseCard({ lesson }: { lesson: Lesson }) {
  const ex = lesson.exercise!;
  const solved = useApp((s) => s.progress.exercises.includes(lesson.id));
  const [v, setV] = useState("");
  const [res, setRes] = useState<null | boolean>(null);
  const [show, setShow] = useState(false);
  const check = () => {
    const x = Number(v.replace(/[%,$\s]/g, ""));
    if (!Number.isFinite(x)) return setRes(false);
    // tolerance is relative to the answer; the absolute floor accepts answers rounded to 2 decimals
    const tol = Math.max(Math.abs(ex.answer) * ex.tolerance, 0.005);
    const ok = Math.abs(x - ex.answer) <= tol;
    setRes(ok);
    recordAnswers(lesson.topic, ok ? 1 : 0, 1);
    if (ok && !solved) setState((s) => ({ ...s, progress: { ...s.progress, exercises: [...s.progress.exercises, lesson.id] } }));
  };
  return (
    <div className="card">
      <div className="card-head"><h3>Exercise</h3>{solved && <span className="badge pos">Solved</span>}</div>
      <p style={{ marginTop: 0 }}>{ex.prompt}</p>
      <div className="row">
        <input className="input" style={{ maxWidth: 200 }} value={v} onChange={(e) => { setV(e.target.value); setRes(null); }} onKeyDown={(e) => e.key === "Enter" && check()} placeholder={`Your answer${ex.unit ? ` (${ex.unit})` : ""}`} aria-label="Exercise answer" />
        <button className="btn primary" onClick={check}>Check</button>
        <button className="btn ghost" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"} solution</button>
      </div>
      {res === true && <div className="callout ok mt-s">Correct.</div>}
      {res === false && <div className="callout bad mt-s">Not quite — try again or open the solution.</div>}
      {show && <div className="callout mt-s">{ex.solution}</div>}
    </div>
  );
}

export function QuizBlock({ questions, onDone }: { questions: QuizQ[]; onDone?: (correct: number, total: number) => void }) {
  const [ans, setAns] = useState<(number | null)[]>(questions.map(() => null));
  const [reported, setReported] = useState(false);
  const answered = ans.filter((a) => a !== null).length;
  const correct = ans.filter((a, i) => a === questions[i].answer).length;
  const pick = (qi: number, oi: number) => {
    if (ans[qi] !== null) return;
    const next = ans.map((a, i) => (i === qi ? oi : a));
    setAns(next);
    if (next.every((a) => a !== null) && !reported) {
      setReported(true);
      onDone?.(next.filter((a, i) => a === questions[i].answer).length, questions.length);
    }
  };
  return (
    <div>
      {questions.map((q, qi) => (
        <div key={qi} className="quiz-q">
          <div style={{ fontWeight: 550, marginBottom: 4 }}>{qi + 1}. {q.q}</div>
          {q.options.map((o, oi) => {
            const a = ans[qi];
            const cls = a === null ? "" : oi === q.answer ? "right" : a === oi ? "wrong" : "";
            return <button key={oi} className={`quiz-opt ${cls}`} disabled={a !== null} onClick={() => pick(qi, oi)}>{o}</button>;
          })}
          {ans[qi] !== null && <div className={`small ${ans[qi] === q.answer ? "pos" : "neg"}`}>{ans[qi] === q.answer ? "Correct. " : "Incorrect. "}<span className="muted">{q.explain}</span></div>}
        </div>
      ))}
      <div className="row mt-s">
        <span className="small muted">{answered}/{questions.length} answered · {correct} correct</span>
        <span className="spacer" />
        {answered === questions.length && <button className="btn sm ghost" onClick={() => { setAns(questions.map(() => null)); setReported(false); }}>Retry</button>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ exams
function ExamsView() {
  const history = useApp((s) => s.progress.exams);
  const [active, setActive] = useState<{ id: string; qs: ExamQ[] } | null>(null);
  if (active) return <ExamRun key={active.id + active.qs.length} exam={EXAMS.find((e) => e.id === active.id)!} qs={active.qs} onExit={() => setActive(null)} />;
  return (
    <div className="grid g2">
      {EXAMS.map((e) => {
        const h = history[e.id] ?? [];
        const best = h.length ? Math.max(...h.map((x) => x.score / x.total)) : null;
        return (
          <div key={e.id} className="card">
            <div className="card-head"><h3>{e.title}</h3>{best !== null && <span className={`badge ${best >= 0.75 ? "pos" : "neg"}`}>Best {pct(best, 0)}</span>}</div>
            <p className="muted small" style={{ marginTop: 0 }}>{e.desc} {e.count} questions, levels {e.levels.join(", ")}. Questions are drawn and shuffled from the lesson quizzes.</p>
            <div className="row">
              <button className="btn primary" onClick={() => setActive({ id: e.id, qs: buildExam(e.levels, e.count, Date.now() % 100000) })}>Start exam</button>
              <span className="muted small">{h.length} attempt{h.length === 1 ? "" : "s"}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ExamRun({ exam, qs, onExit }: { exam: (typeof EXAMS)[number]; qs: ExamQ[]; onExit: () => void }) {
  const [ans, setAns] = useState<(number | null)[]>(qs.map(() => null));
  const [submitted, setSubmitted] = useState(false);
  const byTopic: Record<string, [number, number]> = {};
  qs.forEach((q, i) => {
    const t = byTopic[q.topic] ?? [0, 0];
    byTopic[q.topic] = [t[0] + (ans[i] === q.answer ? 1 : 0), t[1] + 1];
  });
  const score = qs.filter((q, i) => ans[i] === q.answer).length;
  const submit = () => {
    setSubmitted(true);
    Object.entries(byTopic).forEach(([t, [c, n]]) => recordAnswers(t, c, n));
    setState((s) => ({ ...s, progress: { ...s.progress, exams: { ...s.progress.exams, [exam.id]: [...(s.progress.exams[exam.id] ?? []), { score, total: qs.length, at: today(), byTopic }] } } }));
    window.scrollTo?.(0, 0);
    document.querySelector(".main")?.scrollTo(0, 0);
  };
  const weak = Object.entries(byTopic).filter(([, [c, n]]) => c / n < 0.7);
  return (
    <div className="stack">
      <div className="row"><button className="btn sm ghost" onClick={onExit}>← All exams</button><h3 style={{ margin: 0 }}>{exam.title}</h3></div>
      {submitted && (
        <div className="card">
          <div className="row"><div className="stat-big">{score}/{qs.length}</div><span className={`badge ${score / qs.length >= 0.75 ? "pos" : "neg"}`}>{score / qs.length >= 0.75 ? "PASSED" : "NOT YET"} · {pct(score / qs.length, 0)}</span></div>
          <table className="tbl static mt-s"><thead><tr><th>Topic</th><th>Score</th></tr></thead><tbody>
            {Object.entries(byTopic).map(([t, [c, n]]) => <tr key={t}><td>{topicLabel(t)}</td><td className={c / n >= 0.7 ? "pos" : "neg"}>{c}/{n}</td></tr>)}
          </tbody></table>
          {weak.length > 0 && <Callout kind="warn" title="Review:">{weak.map(([t]) => topicLabel(t)).join(", ")}. See the recommended lessons in <a href="#/academy?view=weak">Weak areas</a>.</Callout>}
        </div>
      )}
      {qs.map((q, qi) => (
        <div key={qi} className="card quiz-q">
          <div className="small muted">{topicLabel(q.topic)}</div>
          <div style={{ fontWeight: 550, margin: "4px 0" }}>{qi + 1}. {q.q}</div>
          {q.options.map((o, oi) => {
            const cls = !submitted ? (ans[qi] === oi ? "right" : "") : oi === q.answer ? "right" : ans[qi] === oi ? "wrong" : "";
            return <button key={oi} className={`quiz-opt ${cls}`} style={!submitted && ans[qi] === oi ? { background: "var(--accent-soft)", borderColor: "var(--accent)" } : undefined} disabled={submitted} onClick={() => setAns(ans.map((a, i) => (i === qi ? oi : a)))}>{o}</button>;
          })}
          {submitted && <div className="small muted">{q.explain} <a href={`#/academy?lesson=${q.lessonId}`}>Lesson →</a></div>}
        </div>
      ))}
      {!submitted && (
        <div className="row">
          <span className="muted small">{ans.filter((a) => a !== null).length}/{qs.length} answered</span>
          <span className="spacer" />
          <button className="btn primary" disabled={ans.some((a) => a === null)} onClick={submit}>Submit exam</button>
        </div>
      )}
    </div>
  );
}

function WeakAreas() {
  const stats = useApp((s) => s.progress.topicStats);
  const done = useApp((s) => s.progress.completedLessons);
  const rows = Object.entries(stats).map(([t, [c, n]]) => ({ t, c, n, r: n ? c / n : 0 })).sort((a, b) => a.r - b.r);
  if (!rows.length) return <Empty>Answer some quiz questions or take an exam — your accuracy by topic will appear here with recommended lessons.</Empty>;
  return (
    <div className="stack">
      <div className="card">
        <table className="tbl static"><thead><tr><th>Topic</th><th>Accuracy</th><th style={{ width: "40%" }}></th><th>Answers</th></tr></thead><tbody>
          {rows.map((r) => <tr key={r.t}><td>{topicLabel(r.t)}</td><td className={r.r >= 0.75 ? "pos" : r.r >= 0.5 ? "warn-t" : "neg"}>{pct(r.r, 0)}</td><td><Progress value={r.r} tone={r.r >= 0.75 ? "pos" : undefined} /></td><td className="muted">{r.c}/{r.n}</td></tr>)}
        </tbody></table>
      </div>
      {rows.filter((r) => r.r < 0.75).map((r) => {
        const rec = ALL_LESSONS.filter((l) => l.topic === r.t).sort((a, b) => Number(done.includes(a.id)) - Number(done.includes(b.id))).slice(0, 4);
        return (
          <div key={r.t} className="card">
            <h3 style={{ marginTop: 0 }}>Strengthen: {topicLabel(r.t)} <span className="muted small">({pct(r.r, 0)})</span></h3>
            {rec.map((l) => <div key={l.id} className="level-row" onClick={() => navigate("academy", { lesson: l.id })}><span className={`dot ${done.includes(l.id) ? "done" : ""}`} />{l.title}<span className="spacer" /><span className="muted small">{done.includes(l.id) ? "review" : "not completed"}</span></div>)}
          </div>
        );
      })}
    </div>
  );
}
