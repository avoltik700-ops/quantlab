import { ROADMAP } from "../content/paths";
import { getLesson } from "../content/academy";
import { PageHead, Progress } from "../components/ui";
import { useApp } from "../store/store";

export default function Roadmap() {
  const done = useApp((s) => s.progress.completedLessons);
  const stages = ROADMAP.map((st) => ({ ...st, frac: st.lessons.filter((l) => done.includes(l)).length / st.lessons.length }));
  const current = stages.find((s) => s.frac < 1);
  return (
    <div className="page fade-in">
      <PageHead eyebrow="Learn" title="Learning roadmap" desc="Ten stages from beginner to independent quant researcher. Stage progress follows your completed lessons; tasks link to the tools where you practise." />
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row"><b>Overall</b><span className="muted small">{stages.filter((s) => s.frac === 1).length}/10 stages complete</span>{current && <span className="small">· You are at <b>Stage {current.n}: {current.title}</b></span>}</div>
        <div className="mt-s"><Progress value={stages.reduce((a, s) => a + s.frac, 0) / stages.length} tone="pos" /></div>
      </div>
      <div className="stack">
        {stages.map((st) => (
          <div key={st.n} className="card stage" style={current?.n === st.n ? { borderColor: "var(--accent)" } : undefined}>
            <div className={`stage-n ${st.frac === 1 ? "done" : ""}`}>{st.frac === 1 ? "✓" : st.n}</div>
            <div>
              <div className="row"><h3 style={{ margin: 0, fontSize: 15 }}>{st.title}</h3><span className="spacer" /><span className="muted small">{Math.round(st.frac * 100)}%</span></div>
              <p className="muted small" style={{ margin: "4px 0 8px" }}>{st.goal}</p>
              <Progress value={st.frac} tone="pos" />
              <div className="grid g2 mt-s">
                <div>
                  <div className="eyebrow">Lessons</div>
                  {st.lessons.map((id) => {
                    const l = getLesson(id);
                    return l ? <div key={id} className="small" style={{ padding: "2px 0" }}><span className={`dot ${done.includes(id) ? "done" : ""}`} style={{ display: "inline-block", marginRight: 6 }} /><a href={`#/academy?lesson=${id}`}>{l.title}</a></div> : null;
                  })}
                </div>
                <div>
                  <div className="eyebrow">Practice</div>
                  {st.tasks.map((t, i) => <div key={i} className="small" style={{ padding: "2px 0" }}>• {t.href ? <a href={t.href}>{t.text}</a> : t.text}</div>)}
                  <div className="eyebrow mt-s">Milestone</div>
                  <div className="small">{st.milestone}</div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
