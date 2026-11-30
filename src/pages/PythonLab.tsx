import { useEffect, useRef, useState } from "react";
import { Callout, DatasetSelect, Field, PageHead, toast } from "../components/ui";
import { PY_EXERCISES, type PyExercise } from "../content/pyexercises";
import { DEFAULT_DATASET, getDataset } from "../lib/data/registry";
import { barsToCSV } from "../lib/data/csv";
import { setState, useApp } from "../store/store";
import { PY_HANDOFF_KEY } from "./Academy";

/**
 * In-browser Python via Pyodide (CPython compiled to WebAssembly), loaded from the jsDelivr CDN on demand.
 * Code runs entirely in this browser tab: no server executes it and no data leaves the machine
 * (other than downloading the Pyodide runtime and packages).
 */
const PYODIDE_VERSION = "0.26.4";
const PYODIDE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

type Py = { runPythonAsync: (code: string) => Promise<unknown>; loadPackage: (p: string[]) => Promise<void>; globals: { set: (k: string, v: unknown) => void }; setStdout: (o: { batched: (s: string) => void }) => void; setStderr: (o: { batched: (s: string) => void }) => void };
let pyPromise: Promise<Py> | null = null;

function loadPyodide(onStatus: (s: string) => void): Promise<Py> {
  if (pyPromise) return pyPromise;
  pyPromise = (async () => {
    onStatus("Downloading the Python runtime (≈10 MB, cached after the first time)…");
    await new Promise<void>((res, rej) => {
      if ((window as any).loadPyodide) return res();
      const s = document.createElement("script");
      s.src = PYODIDE_URL + "pyodide.js";
      s.crossOrigin = "anonymous";
      s.onload = () => res();
      s.onerror = () => rej(new Error("Could not download Pyodide from the CDN. Check your internet connection or content blockers."));
      document.head.appendChild(s);
    });
    const py: Py = await (window as any).loadPyodide({ indexURL: PYODIDE_URL });
    onStatus("Loading numpy, pandas and matplotlib…");
    await py.loadPackage(["numpy", "pandas", "matplotlib"]);
    await py.runPythonAsync(`
import io, base64, sys
import matplotlib
matplotlib.use("AGG")
import matplotlib.pyplot as plt
_ql_figs = []
def _ql_show(*a, **k):
    for num in plt.get_fignums():
        fig = plt.figure(num)
        buf = io.BytesIO()
        fig.savefig(buf, format="png", dpi=110, bbox_inches="tight", facecolor="#0f141c")
        _ql_figs.append(base64.b64encode(buf.getvalue()).decode())
    plt.close("all")
plt.show = _ql_show
plt.style.use("dark_background")
`);
    return py;
  })();
  pyPromise.catch(() => { pyPromise = null; });
  return pyPromise;
}

type Line = { kind: "out" | "err" | "ok" | "info"; text: string };

export default function PythonLab() {
  const solved = useApp((s) => s.progress.exercises);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "running" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [dsId, setDsId] = useState(DEFAULT_DATASET);
  const [ex, setEx] = useState<PyExercise | null>(null);
  const [code, setCode] = useState(() => {
    const h = sessionStorage.getItem(PY_HANDOFF_KEY);
    if (h) { sessionStorage.removeItem(PY_HANDOFF_KEY); return h; }
    return `import numpy as np\nimport pandas as pd\nimport matplotlib.pyplot as plt\n\n# 'df' holds the selected dataset (open/high/low/close/volume, DatetimeIndex in UTC)\nprint(df.tail())\nret = df["close"].pct_change().dropna()\nprint(f"Annualized volatility: {ret.std() * np.sqrt(252):.1%}  (252 assumes daily weekday data)")\n\ndf["close"].plot(title="Close", figsize=(8, 3))\nplt.show()`;
  });
  const [out, setOut] = useState<Line[]>([]);
  const [imgs, setImgs] = useState<string[]>([]);
  const pyRef = useRef<Py | null>(null);
  const loadedDs = useRef<string>("");

  const ensure = async () => {
    if (pyRef.current) return pyRef.current;
    setStatus("loading");
    try {
      const py = await loadPyodide(setMsg);
      pyRef.current = py;
      setStatus("ready");
      setMsg("");
      return py;
    } catch (e) {
      setStatus("error");
      setMsg((e as Error).message);
      throw e;
    }
  };

  const loadDf = async (py: Py) => {
    if (loadedDs.current === dsId) return;
    const ds = getDataset(dsId);
    if (!ds) return;
    py.globals.set("_ql_csv", barsToCSV(ds.bars));
    await py.runPythonAsync(`
import pandas as pd, io
df = pd.read_csv(io.StringIO(_ql_csv))
df["timestamp"] = pd.to_datetime(df["timestamp"], utc=True)
df = df.set_index("timestamp")
del _ql_csv
`);
    loadedDs.current = dsId;
    setOut((o) => [...o, { kind: "info", text: `Loaded df = ${ds.symbol} (${ds.bars.length} rows, ${ds.provenance.kind}${ds.provenance.kind === "synthetic" ? " — not real market data" : ""}).` }]);
  };

  const run = async (withCheck?: PyExercise) => {
    let py: Py;
    try { py = await ensure(); } catch { return; }
    setStatus("running");
    const lines: Line[] = [];
    py.setStdout({ batched: (s) => lines.push({ kind: "out", text: s }) });
    py.setStderr({ batched: (s) => lines.push({ kind: "err", text: s }) });
    setImgs([]);
    try {
      await loadDf(py);
      await py.runPythonAsync("_ql_figs.clear()");
      await py.runPythonAsync(code);
      await py.runPythonAsync("_ql_show()");
      if (withCheck) {
        await py.runPythonAsync(withCheck.check);
        lines.push({ kind: "ok", text: "✓ All checks passed." });
        if (!solved.includes(withCheck.id)) {
          setState((s) => ({ ...s, progress: { ...s.progress, exercises: [...s.progress.exercises, withCheck.id] } }));
          toast("Exercise solved!");
        }
      }
      const figs = (await py.runPythonAsync("list(_ql_figs)")) as { toJs: () => string[]; destroy?: () => void };
      const arr = figs.toJs();
      figs.destroy?.();
      setImgs(arr);
    } catch (e) {
      const m = String((e as Error).message ?? e);
      const tail = m.split("\n").filter(Boolean);
      const short = tail.slice(Math.max(0, tail.findIndex((l) => l.includes('File "<exec>"')))).join("\n");
      lines.push({ kind: "err", text: withCheck && m.includes("AssertionError") ? `✗ Check failed: ${tail[tail.length - 1].replace("AssertionError: ", "") || "assertion failed"}` : short || m });
    }
    setOut((o) => [...o, ...lines].slice(-300));
    setStatus("ready");
  };

  useEffect(() => { loadedDs.current = ""; }, [dsId]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(ex ?? undefined); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const busy = status === "loading" || status === "running";
  return (
    <div className="page fade-in">
      <PageHead eyebrow="Practice" title="Python lab" desc="Real Python (Pyodide/WebAssembly) running in your browser with numpy, pandas and matplotlib. The selected dataset is preloaded as a pandas DataFrame named df. Nothing is sent to a server."
        right={<span className={`badge ${status === "ready" ? "pos" : status === "error" ? "neg" : ""}`}>{status === "idle" ? "Python not loaded" : status === "loading" ? "Loading…" : status === "running" ? "Running…" : status === "error" ? "Load failed" : "Python ready"}</span>} />
      <div className="side-layout">
        <div className="stack sticky">
          <div className="card stack">
            <Field label="Dataset preloaded as df"><DatasetSelect value={dsId} onChange={setDsId} /></Field>
            {status === "idle" && <button className="btn primary" onClick={() => ensure().catch(() => {})}>Load Python</button>}
            {msg && <div className="small muted">{status === "loading" && <span className="spinner" />} {msg}</div>}
          </div>
          <div className="card">
            <div className="eyebrow">Exercises ({PY_EXERCISES.filter((e) => solved.includes(e.id)).length}/{PY_EXERCISES.length} solved)</div>
            <div className={`list-item ${!ex ? "on" : ""}`} onClick={() => setEx(null)}>✎ Free coding</div>
            {PY_EXERCISES.map((e) => (
              <div key={e.id} className={`list-item ${ex?.id === e.id ? "on" : ""}`} onClick={() => { setEx(e); setCode(e.starter); setOut([]); setImgs([]); }}>
                <span className={`dot ${solved.includes(e.id) ? "done" : ""}`} /><span className="small" style={{ flex: 1 }}>{e.title}</span><span className="muted small">{e.level[0]}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="stack">
          {ex && <Callout title={`${ex.title}:`}>{ex.prompt} <span className="muted">Hidden checks run after your code.</span></Callout>}
          <div className="card">
            <textarea className="code-editor" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} aria-label="Python code"
              onKeyDown={(e) => {
                if (e.key === "Tab") {
                  e.preventDefault();
                  const t = e.currentTarget, s = t.selectionStart, en = t.selectionEnd;
                  const v = code.slice(0, s) + "    " + code.slice(en);
                  setCode(v);
                  requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = s + 4; });
                }
              }} />
            <div className="row mt-s">
              <button className="btn primary" disabled={busy} onClick={() => run()}>{status === "running" ? <><span className="spinner" /> Running</> : "▶ Run"}</button>
              {ex && <button className="btn pos-b" disabled={busy} onClick={() => run(ex)}>Run & check</button>}
              {ex && <button className="btn ghost" onClick={() => { if (confirm("Replace your code with the reference solution?")) setCode(ex.solution); }}>Show solution</button>}
              <button className="btn ghost" onClick={() => { setOut([]); setImgs([]); }}>Clear output</button>
              <span className="spacer" /><span className="muted small"><span className="kbd">Ctrl</span>+<span className="kbd">Enter</span> to run</span>
            </div>
          </div>
          <div className="card">
            <div className="eyebrow">Output</div>
            <div className="console" aria-live="polite">
              {!out.length && <span className="muted">Output appears here.</span>}
              {out.map((l, i) => <div key={i} className={l.kind === "err" ? "err" : l.kind === "ok" ? "pos" : l.kind === "info" ? "muted" : ""}>{l.text}</div>)}
            </div>
            {imgs.map((b, i) => <img key={i} alt={`Figure ${i + 1}`} src={`data:image/png;base64,${b}`} style={{ maxWidth: "100%", marginTop: 10, borderRadius: 8 }} />)}
          </div>
          <div className="small muted">Pyodide v{PYODIDE_VERSION} is downloaded from cdn.jsdelivr.net the first time you load Python. Long-running loops block this tab while they run. Network libraries (requests) are not available in the browser.</div>
        </div>
      </div>
    </div>
  );
}
