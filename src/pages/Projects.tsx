import { useState } from "react";
import { PROJECTS, type Project } from "../content/paths";
import { PageHead, Progress, Seg } from "../components/ui";
import { setState, useApp } from "../store/store";

type P = { checked: number[]; status: "not_started" | "in_progress" | "done"; notes: string };
const EMPTY: P = { checked: [], status: "not_started", notes: "" };

export default function Projects() {
  const prog = useApp((s) => s.progress.projects);
  const [filter, setFilter] = useState<"all" | "Beginner" | "Intermediate" | "Advanced">("all");
  const [open, setOpen] = useState<string | null>(null);
  const list = PROJECTS.filter((p) => filter === "all" || p.difficulty === filter);
  const doneN = PROJECTS.filter((p) => prog[p.id]?.status === "done").length;
  return (
    <div className="page fade-in">
      <PageHead eyebrow="Practice" title="Quant projects" desc="Fifteen guided projects, from return calculations to a full research report. Each lists the skills, steps, deliverable and evaluation criteria. Progress and notes are saved locally."
        right={<span className="badge">{doneN}/15 completed</span>} />
      <div className="row" style={{ marginBottom: 14 }}>
        <Seg options={[{ id: "all", label: "All" }, { id: "Beginner", label: "Beginner" }, { id: "Intermediate", label: "Intermediate" }, { id: "Advanced", label: "Advanced" }]} value={filter} onChange={setFilter} />
      </div>
      <div className="stack">
        {list.map((p) => <ProjectCard key={p.id} p={p} st={prog[p.id] ?? EMPTY} open={open === p.id} toggle={() => setOpen(open === p.id ? null : p.id)} />)}
      </div>
    </div>
  );
}

function ProjectCard({ p, st, open, toggle }: { p: Project; st: P; open: boolean; toggle: () => void }) {
  const update = (patch: Partial<P>) => setState((s) => {
    const cur = s.progress.projects[p.id] ?? EMPTY;
    const next = { ...cur, ...patch };
    if (patch.checked) next.status = patch.checked.length === p.steps.length ? "done" : patch.checked.length ? "in_progress" : cur.status === "done" ? "in_progress" : cur.status;
    return { ...s, progress: { ...s.progress, projects: { ...s.progress.projects, [p.id]: next } } };
  });
  const tone = p.difficulty === "Beginner" ? "pos" : p.difficulty === "Advanced" ? "neg" : "";
  return (
    <div className="card">
      <div className="row" style={{ cursor: "pointer" }} onClick={toggle}>
        <span className="mono muted">#{String(p.n).padStart(2, "0")}</span>
        <h3 style={{ margin: 0, fontSize: 15 }}>{p.title}</h3>
        <span className={`badge ${tone}`}>{p.difficulty}</span>
        {st.status !== "not_started" && <span className={`badge ${st.status === "done" ? "pos" : ""}`}>{st.status === "done" ? "Done" : "In progress"}</span>}
        <span className="spacer" />
        <div style={{ width: 120 }}><Progress value={st.checked.length / p.steps.length} tone="pos" /></div>
        <span className="muted">{open ? "▾" : "▸"}</span>
      </div>
      <p className="muted small" style={{ margin: "6px 0 0" }}>{p.objective}</p>
      {open && (
        <div className="grid g2 mt-s">
          <div>
            <div className="eyebrow">Steps</div>
            {p.steps.map((s, i) => (
              <label key={i} className="check" style={{ padding: "3px 0" }}>
                <input type="checkbox" checked={st.checked.includes(i)} onChange={(e) => update({ checked: e.target.checked ? [...st.checked, i] : st.checked.filter((x) => x !== i) })} />
                {s}
              </label>
            ))}
            <div className="eyebrow mt-s">Skills</div>
            <div className="pill-list">{p.skills.map((s) => <span key={s} className="badge">{s}</span>)}</div>
            <div className="eyebrow mt-s">Tools</div>
            <div className="row">{p.links.map((l) => <a key={l.href} className="btn sm" href={l.href}>{l.label} →</a>)}</div>
          </div>
          <div>
            <div className="eyebrow">Deliverable</div>
            <div className="small">{p.deliverable}</div>
            <div className="eyebrow mt-s">Evaluation criteria</div>
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{p.criteria.map((c) => <li key={c}>{c}</li>)}</ul>
            <div className="eyebrow mt-s">Notes</div>
            <textarea className="input textarea" value={st.notes} placeholder="Findings, links to notebook entries…" onChange={(e) => update({ notes: e.target.value })} />
          </div>
        </div>
      )}
    </div>
  );
}
