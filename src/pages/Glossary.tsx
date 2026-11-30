import { useMemo, useState } from "react";
import { GLOSSARY, GLOSSARY_CATS } from "../content/glossary";
import { navigate, PageHead, useRoute } from "../components/ui";

export default function Glossary() {
  const route = useRoute();
  const [q, setQ] = useState(route.params.get("q") ?? "");
  const [cat, setCat] = useState("all");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return GLOSSARY.filter((t) => (cat === "all" || t.cat === cat) && (!s || t.term.toLowerCase().includes(s) || t.simple.toLowerCase().includes(s) || t.technical.toLowerCase().includes(s)));
  }, [q, cat]);
  const letters = [...new Set(list.map((t) => t.term[0].toUpperCase()))];
  return (
    <div className="page fade-in">
      <PageHead eyebrow="Reference" title="Glossary" desc={`${GLOSSARY.length} terms, each with a simple definition, a technical definition, an example and related concepts.`} />
      <div className="row" style={{ marginBottom: 14 }}>
        <input className="input" style={{ maxWidth: 340 }} placeholder="Search terms…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search glossary" autoFocus />
        <select className="select" style={{ maxWidth: 220 }} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
          <option value="all">All categories</option>
          {GLOSSARY_CATS.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <span className="muted small">{list.length} shown</span>
      </div>
      <div className="card">
        {!list.length && <div className="muted">No matching terms. <a href="#/mentor" onClick={(e) => { e.preventDefault(); navigate("mentor", { ask: `What does "${q}" mean in quantitative trading?` }); }}>Ask the mentor →</a></div>}
        {letters.map((L) => (
          <div key={L}>
            <div className="eyebrow" style={{ marginTop: 14 }}>{L}</div>
            {list.filter((t) => t.term[0].toUpperCase() === L).map((t) => (
              <div key={t.term} className="term" id={`term-${t.term}`}>
                <div className="row"><h4>{t.term}</h4><span className="badge">{t.cat}</span>{t.lesson && <a className="small" href={`#/academy?lesson=${t.lesson}`}>Lesson →</a>}</div>
                <div className="grid g2" style={{ gap: 6 }}>
                  <div className="small"><span className="muted">Simple: </span>{t.simple}</div>
                  <div className="small"><span className="muted">Technical: </span>{t.technical}</div>
                </div>
                <div className="small mt-s"><span className="muted">Example: </span>{t.example}</div>
                <div className="small mt-s"><span className="muted">Related: </span>{t.related.map((r, i) => <span key={r}>{i > 0 && ", "}<a href="#/glossary" onClick={(e) => { e.preventDefault(); setQ(r); setCat("all"); }}>{r}</a></span>)}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
