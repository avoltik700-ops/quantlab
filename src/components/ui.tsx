import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Dataset } from "../lib/types";
import type { ParamSpec, Params } from "../lib/strategies/library";
import { date } from "../lib/format";
import { useDatasets } from "../lib/data/registry";

// ---------------- routing ----------------
export type Route = { page: string; params: URLSearchParams };
function parseHash(): Route {
  const h = window.location.hash.replace(/^#\/?/, "");
  const [page, q] = h.split("?");
  return { page: page || "dashboard", params: new URLSearchParams(q || "") };
}
export function useRoute(): Route {
  const hash = useSyncExternalStore(
    (cb) => {
      window.addEventListener("hashchange", cb);
      return () => window.removeEventListener("hashchange", cb);
    },
    () => window.location.hash,
  );
  void hash;
  return parseHash();
}
export function navigate(page: string, params?: Record<string, string>) {
  const q = params ? `?${new URLSearchParams(params).toString()}` : "";
  window.location.hash = `#/${page}${q}`;
}

// ---------------- toast ----------------
let toastMsg = "";
let toastV = 0;
const toastL = new Set<() => void>();
export function toast(msg: string) {
  toastMsg = msg;
  toastV++;
  toastL.forEach((l) => l());
}
export function Toaster() {
  const v = useSyncExternalStore((cb) => { toastL.add(cb); return () => toastL.delete(cb); }, () => toastV);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!v) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 2600);
    return () => clearTimeout(t);
  }, [v]);
  return show ? <div className="toast" role="status">{toastMsg}</div> : null;
}

// ---------------- primitives ----------------
export function PageHead({ eyebrow, title, desc, right }: { eyebrow?: string; title: string; desc?: ReactNode; right?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {desc && <p>{desc}</p>}
      </div>
      {right && <div className="row">{right}</div>}
    </div>
  );
}

export function Metric({ label, value, sub, tone, help, sm }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string; help?: string; sm?: boolean }) {
  return (
    <div className={`metric ${sm ? "sm" : ""}`} title={help}>
      <div className="label">{label}{help && <span className="muted" aria-hidden>ⓘ</span>}</div>
      <div className={`value ${tone ?? ""}`}>{value}</div>
      {sub && <div className="sub">{sub}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} className={`tab ${value === t.id ? "on" : ""}`} onClick={() => onChange(t.id)}>{t.label}</button>
      ))}
    </div>
  );
}

export function Seg<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="btn-group" role="radiogroup">
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={value === o.id} className={value === o.id ? "on" : ""} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}{hint && <em className="muted" style={{ fontStyle: "normal" }}>{hint}</em>}</span>
      {children}
    </label>
  );
}

export function NumberInput({ value, onChange, min, max, step = 1 }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  const [txt, setTxt] = useState(String(value));
  useEffect(() => setTxt(String(value)), [value]);
  return (
    <input
      className="input"
      type="number"
      value={txt}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        setTxt(e.target.value);
        const v = Number(e.target.value);
        if (e.target.value !== "" && Number.isFinite(v)) onChange(v);
      }}
      onBlur={() => {
        let v = Number(txt);
        if (!Number.isFinite(v) || txt === "") v = value;
        if (min !== undefined) v = Math.max(min, v);
        if (max !== undefined) v = Math.min(max, v);
        setTxt(String(v));
        onChange(v);
      }}
    />
  );
}

export function Callout({ kind = "info", title, children }: { kind?: "info" | "warn" | "bad" | "ok"; title?: string; children: ReactNode }) {
  return (
    <div className={`callout ${kind === "info" ? "" : kind}`}>
      {title && <strong>{title} </strong>}
      {children}
    </div>
  );
}

export function Progress({ value, tone }: { value: number; tone?: "pos" }) {
  return (
    <div className={`progress ${tone ?? ""}`} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

export function ProvenanceBadge({ ds }: { ds: Dataset }) {
  const k = ds.provenance.kind;
  return <span className={`badge ${k === "synthetic" ? "syn" : k === "historical" ? "hist" : "up"}`} title={ds.provenance.notes}>{k === "synthetic" ? "SYNTHETIC" : k === "historical" ? "REAL · HISTORICAL" : "UPLOADED"}</span>;
}

export function DatasetInfo({ ds }: { ds: Dataset }) {
  const b = ds.bars;
  return (
    <div className="callout" style={{ fontSize: 12 }}>
      <div className="row" style={{ gap: 6 }}><ProvenanceBadge ds={ds} /><b>{ds.symbol}</b><span className="muted">{ds.timeframe} · {b.length} bars</span></div>
      <div className="mt-s muted">
        {b.length ? `${date(b[0].t)} → ${date(b[b.length - 1].t)}` : "empty"} · Source: {ds.provenance.source} · Data status: {ds.provenance.latency}
      </div>
      {ds.provenance.kind === "synthetic" && <div className="mt-s warn-t">Generated data — not real market prices. Use it to learn mechanics, not to draw conclusions about real markets.</div>}
    </div>
  );
}

export function DatasetSelect({ value, onChange, filter }: { value: string; onChange: (id: string) => void; filter?: (d: Dataset) => boolean }) {
  const all = useDatasets().filter(filter ?? (() => true));
  const groups: [string, Dataset[]][] = [
    ["Synthetic (offline, not real)", all.filter((d) => d.provenance.kind === "synthetic")],
    ["Real historical (fetched)", all.filter((d) => d.provenance.kind === "historical")],
    ["Uploaded CSV", all.filter((d) => d.provenance.kind === "uploaded")],
  ];
  return (
    <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
      {groups.filter(([, l]) => l.length).map(([g, l]) => (
        <optgroup key={g} label={g}>
          {l.map((d) => <option key={d.id} value={d.id}>{d.symbol} — {d.name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

export function ParamControls({ specs, values, onChange }: { specs: ParamSpec[]; values: Params; onChange: (p: Params) => void }) {
  if (!specs.length) return <div className="muted small">No parameters.</div>;
  return (
    <div className="form-grid">
      {specs.map((s) => (
        <Field key={s.key} label={s.label}>
          {s.type === "select" ? (
            <select className="select" value={String(values[s.key])} onChange={(e) => onChange({ ...values, [s.key]: e.target.value })}>
              {s.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          ) : s.type === "bool" ? (
            <label className="check"><input type="checkbox" checked={values[s.key] === true} onChange={(e) => onChange({ ...values, [s.key]: e.target.checked })} /> {values[s.key] ? "On" : "Off"}</label>
          ) : (
            <NumberInput value={Number(values[s.key])} min={s.min} max={s.max} step={s.step} onChange={(v) => onChange({ ...values, [s.key]: s.type === "int" ? Math.round(v) : v })} />
          )}
        </Field>
      ))}
    </div>
  );
}

// Minimal Python syntax highlighter for read-only code blocks.
const PY_KW = /\b(def|return|import|from|as|for|in|if|elif|else|while|class|try|except|finally|with|lambda|None|True|False|and|or|not|is|pass|break|continue|raise|yield|print)\b/g;
export function highlightPython(src: string): string {
  const esc = src.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc
    .split("\n")
    .map((line) => {
      const ci = line.indexOf("#");
      const [code, comment] = ci >= 0 && !/["'][^"']*#/.test(line.slice(0, ci + 1)) ? [line.slice(0, ci), line.slice(ci)] : [line, ""];
      const parts = code.split(/("[^"]*"|'[^']*')/g).map((p, i) =>
        i % 2 ? `<span class="tok-s">${p}</span>` : p.replace(PY_KW, '<span class="tok-k">$1</span>').replace(/\b(\d+\.?\d*)\b/g, '<span class="tok-n">$1</span>').replace(/\b([a-zA-Z_]\w*)(?=\()/g, '<span class="tok-f">$1</span>'),
      );
      return parts.join("") + (comment ? `<span class="tok-c">${comment}</span>` : "");
    })
    .join("\n");
}
export function CodeBlock({ code }: { code: string }) {
  return <pre className="code" dangerouslySetInnerHTML={{ __html: highlightPython(code) }} />;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function download(filename: string, content: string, type = "text/plain") {
  const blob = new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
