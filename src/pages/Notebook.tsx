import { useState } from "react";
import { download, Empty, navigate, PageHead, Tabs, toast, useRoute } from "../components/ui";
import { LineChart } from "../components/charts";
import { getState, setState, uid, useApp, type NotebookEntry, type SavedBacktest } from "../store/store";
import { num, pct, spct, tone } from "../lib/format";

const FIELDS: { key: string; label: string; hint: string }[] = [
  { key: "hypothesis", label: "Hypothesis", hint: "What exactly do you expect, and in which market?" },
  { key: "rationale", label: "Economic rationale", hint: "Why should this effect exist? Risk premium, behavioural bias, structural flow?" },
  { key: "rules", label: "Rules", hint: "Precise entry, exit, sizing and execution assumptions." },
  { key: "data", label: "Data", hint: "Source, provenance (real/synthetic), period, timeframe, known issues." },
  { key: "parameters", label: "Parameters", hint: "Which parameters, which values tested, how many trials in total." },
  { key: "validation", label: "Validation method", hint: "Out-of-sample split, walk-forward, Monte Carlo, sensitivity, regimes." },
  { key: "results", label: "Results", hint: "Key metrics in- and out-of-sample, vs benchmark, after costs." },
  { key: "limitations", label: "Limitations", hint: "What could make these results wrong?" },
  { key: "conclusion", label: "Conclusion", hint: "Accept, reject or needs more work — and why." },
  { key: "next", label: "Next steps", hint: "What would you test next?" },
];
const STATUSES: NotebookEntry["status"][] = ["idea", "testing", "promising", "rejected", "concluded"];

export default function Notebook() {
  const route = useRoute();
  const [tab, setTab] = useState<"entries" | "backtests">(route.params.get("backtest") ? "backtests" : "entries");
  return (
    <div className="page fade-in">
      <PageHead eyebrow="Practice" title="Research notebook" desc="Document every experiment — including the failures. Structured templates, folders, attached backtests and comparisons. Everything is stored locally and can be exported." />
      <Tabs tabs={[{ id: "entries", label: "Experiments" }, { id: "backtests", label: "Saved backtests & comparison" }]} value={tab} onChange={setTab} />
      {tab === "entries" ? <Entries /> : <Backtests focus={route.params.get("backtest")} />}
    </div>
  );
}

function Entries() {
  const nb = useApp((s) => s.notebook);
  const [folder, setFolder] = useState<string>("all");
  const [sel, setSel] = useState<string | null>(nb.entries[0]?.id ?? null);
  const [q, setQ] = useState("");
  const entries = nb.entries
    .filter((e) => (folder === "all" || e.folderId === folder) && (!q || (e.title + " " + Object.values(e.fields).join(" ") + " " + e.tags.join(" ")).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const entry = nb.entries.find((e) => e.id === sel);
  const newEntry = () => {
    const now = new Date().toISOString();
    const e: NotebookEntry = { id: uid("n"), folderId: folder === "all" ? nb.folders[0]?.id ?? "f_inbox" : folder, title: "Untitled experiment", status: "idea", tags: [], createdAt: now, updatedAt: now, fields: {}, backtestIds: [], log: [{ at: now, text: "Created." }] };
    setState((s) => ({ ...s, notebook: { ...s.notebook, entries: [e, ...s.notebook.entries] } }));
    setSel(e.id);
  };
  const addFolder = () => {
    const name = prompt("Folder name");
    if (name?.trim()) setState((s) => ({ ...s, notebook: { ...s.notebook, folders: [...s.notebook.folders, { id: uid("f"), name: name.trim() }] } }));
  };
  const delFolder = (id: string) => {
    if (nb.folders.length <= 1) return toast("Keep at least one folder.");
    if (!confirm("Delete this folder? Its entries move to the first remaining folder.")) return;
    setState((s) => {
      const folders = s.notebook.folders.filter((f) => f.id !== id);
      return { ...s, notebook: { folders, entries: s.notebook.entries.map((e) => (e.folderId === id ? { ...e, folderId: folders[0].id } : e)) } };
    });
    setFolder("all");
  };
  return (
    <div className="side-layout">
      <div className="card sticky">
        <div className="row"><button className="btn primary sm" onClick={newEntry}>+ New experiment</button><span className="spacer" /><button className="btn sm ghost" onClick={addFolder}>+ Folder</button></div>
        <input className="input mt-s" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search notebook" />
        <div className="mt-s">
          <div className={`list-item ${folder === "all" ? "on" : ""}`} onClick={() => setFolder("all")}>📚 All <span className="spacer" /><span className="muted small">{nb.entries.length}</span></div>
          {nb.folders.map((f) => (
            <div key={f.id} className={`list-item ${folder === f.id ? "on" : ""}`} onClick={() => setFolder(f.id)}>
              📁 {f.name}<span className="spacer" /><span className="muted small">{nb.entries.filter((e) => e.folderId === f.id).length}</span>
              {folder === f.id && <button className="btn sm ghost" style={{ padding: "0 6px" }} aria-label="Delete folder" onClick={(e) => { e.stopPropagation(); delFolder(f.id); }}>×</button>}
            </div>
          ))}
        </div>
        <div className="eyebrow mt-s">Entries</div>
        {!entries.length && <div className="muted small">No entries.</div>}
        {entries.map((e) => (
          <div key={e.id} className={`list-item ${sel === e.id ? "on" : ""}`} onClick={() => setSel(e.id)} style={{ display: "block" }}>
            <div className="small" style={{ fontWeight: 550 }}>{e.title}</div>
            <div className="small muted"><StatusBadge s={e.status} /> {e.updatedAt.slice(0, 10)}</div>
          </div>
        ))}
      </div>
      {entry ? <EntryEditor key={entry.id} entry={entry} onDeleted={() => setSel(null)} /> : <Empty>Select or create an experiment.</Empty>}
    </div>
  );
}

function StatusBadge({ s }: { s: NotebookEntry["status"] }) {
  const cls = s === "promising" || s === "concluded" ? "pos" : s === "rejected" ? "neg" : "";
  return <span className={`badge ${cls}`}>{s}</span>;
}

function EntryEditor({ entry, onDeleted }: { entry: NotebookEntry; onDeleted: () => void }) {
  const folders = useApp((s) => s.notebook.folders);
  const backtests = useApp((s) => s.backtests);
  const [note, setNote] = useState("");
  const [attach, setAttach] = useState("");
  const patch = (p: Partial<NotebookEntry>, logText?: string) => setState((s) => ({
    ...s,
    notebook: { ...s.notebook, entries: s.notebook.entries.map((e) => (e.id === entry.id ? { ...e, ...p, updatedAt: new Date().toISOString(), log: logText ? [...e.log, { at: new Date().toISOString(), text: logText }] : e.log } : e)) },
  }));
  const attached = entry.backtestIds.map((id) => backtests.find((b) => b.id === id)).filter(Boolean) as SavedBacktest[];
  const exportMd = () => {
    const lines = [`# ${entry.title}`, "", `Status: ${entry.status} · Tags: ${entry.tags.join(", ") || "—"} · Created ${entry.createdAt.slice(0, 10)} · Updated ${entry.updatedAt.slice(0, 10)}`, ""];
    for (const f of FIELDS) lines.push(`## ${f.label}`, "", entry.fields[f.key] || "_(empty)_", "");
    if (attached.length) {
      lines.push("## Attached backtests", "", "| Backtest | Data | Return | CAGR | Sharpe | Max DD | Trades |", "|---|---|---|---|---|---|---|");
      for (const b of attached) lines.push(`| ${b.name} | ${b.datasetLabel} (${b.datasetKind}) | ${spct(b.metrics.totalReturn)} | ${pct(b.metrics.cagr)} | ${num(b.metrics.sharpe)} | ${pct(b.metrics.maxDrawdown)} | ${b.metrics.trades} |`);
      lines.push("");
    }
    lines.push("## Log", "", ...entry.log.map((l) => `- ${l.at.slice(0, 16).replace("T", " ")} — ${l.text}`), "", "_Exported from QuantLab. Educational research; not investment advice._");
    download(`${entry.title.replace(/[^\w-]+/g, "_").slice(0, 60)}.md`, lines.join("\n"), "text/markdown");
  };
  return (
    <div className="stack">
      <div className="card">
        <input className="input" style={{ fontSize: 18, fontWeight: 600 }} value={entry.title} onChange={(e) => patch({ title: e.target.value })} aria-label="Title" />
        <div className="row mt-s">
          <select className="select" style={{ width: "auto" }} value={entry.status} onChange={(e) => patch({ status: e.target.value as NotebookEntry["status"] }, `Status → ${e.target.value}`)} aria-label="Status">
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select className="select" style={{ width: "auto" }} value={entry.folderId} onChange={(e) => patch({ folderId: e.target.value })} aria-label="Folder">
            {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <input className="input" style={{ flex: 1, minWidth: 160 }} placeholder="tags, comma separated" defaultValue={entry.tags.join(", ")} onBlur={(e) => patch({ tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} aria-label="Tags" />
          <button className="btn sm" onClick={exportMd}>Export .md</button>
          <button className="btn sm danger" onClick={() => { if (confirm("Delete this experiment? This cannot be undone.")) { setState((s) => ({ ...s, notebook: { ...s.notebook, entries: s.notebook.entries.filter((e) => e.id !== entry.id) } })); onDeleted(); } }}>Delete</button>
        </div>
      </div>
      <div className="card">
        <div className="grid g2">
          {FIELDS.map((f) => (
            <label key={f.key} className="field">
              <span>{f.label}</span>
              <textarea className="input textarea" placeholder={f.hint} value={entry.fields[f.key] ?? ""} onChange={(e) => patch({ fields: { ...entry.fields, [f.key]: e.target.value } })} />
            </label>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="card-head"><h3>Attached backtests</h3></div>
        <div className="row">
          <select className="select" style={{ flex: 1 }} value={attach} onChange={(e) => setAttach(e.target.value)} aria-label="Backtest to attach">
            <option value="">{backtests.length ? "Choose a saved backtest…" : "No saved backtests yet — save one in the Backtesting Lab"}</option>
            {backtests.filter((b) => !entry.backtestIds.includes(b.id)).map((b) => <option key={b.id} value={b.id}>{b.name} · {b.at.slice(0, 10)}</option>)}
          </select>
          <button className="btn sm" disabled={!attach} onClick={() => { const b = backtests.find((x) => x.id === attach); patch({ backtestIds: [...entry.backtestIds, attach] }, `Attached backtest: ${b?.name}`); setAttach(""); }}>Attach</button>
        </div>
        {attached.length > 0 && <BacktestTable list={attached} onRemove={(id) => patch({ backtestIds: entry.backtestIds.filter((x) => x !== id) })} />}
      </div>
      <div className="card">
        <div className="card-head"><h3>Research log</h3></div>
        {entry.log.slice().reverse().map((l, i) => <div key={i} className="small" style={{ padding: "3px 0" }}><span className="muted mono">{l.at.slice(0, 16).replace("T", " ")}</span> — {l.text}</div>)}
        <form className="row mt-s" onSubmit={(e) => { e.preventDefault(); if (note.trim()) { patch({}, note.trim()); setNote(""); } }}>
          <input className="input" style={{ flex: 1 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a dated note (e.g. 'Tried 3× costs — edge disappears')" aria-label="Log note" />
          <button className="btn sm" type="submit">Add</button>
        </form>
      </div>
    </div>
  );
}

function BacktestTable({ list, onRemove, selected, onToggle, focus }: { list: SavedBacktest[]; onRemove?: (id: string) => void; selected?: string[]; onToggle?: (id: string) => void; focus?: string | null }) {
  return (
    <div className="table-wrap mt-s">
      <table className="tbl">
        <thead><tr>{onToggle && <th></th>}<th>Backtest</th><th>Data</th><th>Return</th><th>CAGR</th><th>Sharpe</th><th>Max DD</th><th>Trades</th><th>vs B&H</th><th></th></tr></thead>
        <tbody>
          {list.map((b) => (
            <tr key={b.id} className={focus === b.id || selected?.includes(b.id) ? "sel" : ""} onClick={() => onToggle?.(b.id)}>
              {onToggle && <td><input type="checkbox" readOnly checked={!!selected?.includes(b.id)} aria-label="Select for comparison" /></td>}
              <td title={b.name} style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis" }}>{b.name}<div className="small muted">{b.at.slice(0, 16).replace("T", " ")} · {b.period}</div></td>
              <td>{b.datasetLabel} <span className={`badge ${b.datasetKind === "synthetic" ? "syn" : b.datasetKind === "historical" ? "hist" : "up"}`}>{b.datasetKind}</span></td>
              <td className={tone(b.metrics.totalReturn)}>{spct(b.metrics.totalReturn)}</td>
              <td>{pct(b.metrics.cagr)}</td>
              <td>{num(b.metrics.sharpe)}</td>
              <td className="neg">{pct(b.metrics.maxDrawdown)}</td>
              <td>{b.metrics.trades}</td>
              <td className={tone(b.metrics.totalReturn - b.metrics.benchReturn)}>{spct(b.metrics.totalReturn - b.metrics.benchReturn)}</td>
              <td onClick={(e) => e.stopPropagation()}>
                <button className="btn sm ghost" onClick={() => reopen(b)}>Open</button>
                {onRemove && <button className="btn sm ghost" onClick={() => onRemove(b.id)} aria-label="Remove">×</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function reopen(b: SavedBacktest) {
  setState((s) => ({ ...s, context: { ...s.context, labSetup: { datasetId: b.datasetId, ref: b.ref, config: b.config, range: { startPct: 0, endPct: 100 } } } as typeof s.context }));
  navigate("backtest");
}

function Backtests({ focus }: { focus: string | null }) {
  const list = useApp((s) => s.backtests);
  const [sel, setSel] = useState<string[]>(focus ? [focus] : list.slice(0, 2).map((b) => b.id));
  if (!list.length) return <Empty>No saved backtests yet. Run a backtest in the <a href="#/backtest">Backtesting Lab</a> and click “Save result”.</Empty>;
  const chosen = sel.map((id) => list.find((b) => b.id === id)).filter(Boolean) as SavedBacktest[];
  const toggle = (id: string) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id].slice(-5));
  const len = Math.max(0, ...chosen.map((b) => b.equitySample.length));
  const resample = (v: number[]) => Array.from({ length: len }, (_, i) => v[Math.min(v.length - 1, Math.round((i / Math.max(1, len - 1)) * (v.length - 1)))] / v[0]);
  return (
    <div className="stack">
      <div className="card">
        <div className="card-head"><h3>Compare ({chosen.length} selected, max 5)</h3>
          <button className="btn sm danger" disabled={!sel.length} onClick={() => { if (confirm(`Delete ${sel.length} saved backtest(s)? This cannot be undone.`)) { setState((s) => ({ ...s, backtests: s.backtests.filter((b) => !sel.includes(b.id)), notebook: { ...s.notebook, entries: s.notebook.entries.map((e) => ({ ...e, backtestIds: e.backtestIds.filter((x) => !sel.includes(x)) })) } })); setSel([]); } }}>Delete selected</button>
        </div>
        {chosen.length ? (
          <>
            <LineChart height={260} log series={chosen.map((b) => ({ name: b.name.slice(0, 40), values: resample(b.equitySample) }))} yFormat={(v) => `×${v.toFixed(2)}`} xFormat={(i) => `${Math.round((i / Math.max(1, len - 1)) * 100)}% of period`} />
            <div className="small muted">Equity normalized to 1 at the start of each test. Tests may cover different periods and datasets — compare like with like.</div>
            {new Set(chosen.map((b) => b.datasetKind)).size > 1 && <div className="callout warn mt-s">You are comparing backtests on different data types (synthetic vs real). Their numbers are not comparable.</div>}
          </>
        ) : <div className="muted small">Select backtests in the table below.</div>}
      </div>
      <BacktestTable list={list} selected={sel} onToggle={toggle} focus={focus} />
      <div className="small muted">Tip: attach backtests to an experiment in the Experiments tab to keep evidence with its hypothesis. Total saved: {getState().backtests.length}.</div>
    </div>
  );
}
