import { useEffect, useState } from "react";
import { Callout, download, Field, NumberInput, PageHead, toast } from "../components/ui";
import { getState, importState, resetAll, setState, useApp } from "../store/store";
import { PROVIDER_NOTES } from "../lib/data/providers";
import { useDatasets } from "../lib/data/registry";

export default function Settings() {
  const st = useApp((s) => s.settings);
  const datasets = useDatasets();
  const [theme, setTheme] = useState(() => localStorage.getItem("quantlab.theme") ?? "dark");
  const [mentor, setMentor] = useState<{ configured: boolean; model?: string } | null>(null);
  useEffect(() => { fetch("/api/mentor").then((r) => r.json()).then(setMentor).catch(() => setMentor({ configured: false })); }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
    localStorage.setItem("quantlab.theme", theme);
  }, [theme]);
  useEffect(() => { document.documentElement.classList.toggle("reduce-motion", st.reducedMotion); }, [st.reducedMotion]);
  const set = (p: Partial<typeof st>) => setState((s) => ({ ...s, settings: { ...s.settings, ...p } }));
  const userData = datasets.filter((d) => d.provenance.kind !== "synthetic");
  const usage = (() => { let n = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; n += (localStorage.getItem(k) ?? "").length; } return n; })();
  return (
    <div className="page fade-in">
      <PageHead eyebrow="Reference" title="Settings" desc="Preferences, default assumptions and your data. Everything is stored locally in this browser." />
      <div className="grid g2">
        <div className="card stack">
          <h3 style={{ margin: 0 }}>Profile & appearance</h3>
          <Field label="Display name (optional)"><input className="input" value={st.userName} onChange={(e) => set({ userName: e.target.value.slice(0, 40) })} /></Field>
          <Field label="Theme">
            <div className="btn-group">{["dark", "light"].map((t) => <button key={t} className={theme === t ? "on" : ""} onClick={() => setTheme(t)}>{t}</button>)}</div>
          </Field>
          <label className="check"><input type="checkbox" checked={st.reducedMotion} onChange={(e) => set({ reducedMotion: e.target.checked })} /> Reduce motion (also follows your OS setting)</label>
        </div>
        <div className="card stack">
          <h3 style={{ margin: 0 }}>Default research assumptions</h3>
          <div className="form-grid">
            <Field label="Fee per side (bps)"><NumberInput value={st.defaultFeeBps} onChange={(v) => set({ defaultFeeBps: v })} min={0} /></Field>
            <Field label="Slippage per side (bps)"><NumberInput value={st.defaultSlippageBps} onChange={(v) => set({ defaultSlippageBps: v })} min={0} /></Field>
            <Field label="Risk-free rate (% / yr)"><NumberInput value={st.riskFreePct} onChange={(v) => set({ riskFreePct: v })} min={0} max={20} step={0.25} /></Field>
          </div>
          <div className="small muted">Used as defaults for new backtests. Existing lab setups keep their own values.</div>
        </div>
        <div className="card stack">
          <h3 style={{ margin: 0 }}>AI mentor</h3>
          <div>Status: {mentor === null ? "checking…" : mentor.configured ? <span className="badge pos">AI enabled · {mentor.model}</span> : <span className="badge">Offline tutor (no key configured)</span>}</div>
          <Callout>The API key is read by the server from the <code className="kbd">ANTHROPIC_API_KEY</code> environment variable and is never sent to or stored in the browser. Optionally set <code className="kbd">QUANTLAB_MODEL</code> to choose a different model. Restart <code className="kbd">npm run dev</code> after changing environment variables.</Callout>
        </div>
        <div className="card stack">
          <h3 style={{ margin: 0 }}>Your data</h3>
          <div className="small">Local storage used: ≈{(usage / 1024).toFixed(0)} KB · {getState().backtests.length} saved backtests · {userData.length} fetched/uploaded datasets</div>
          <div className="row">
            <button className="btn" onClick={() => download(`quantlab-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(getState(), null, 2), "application/json")}>Export progress & research (JSON)</button>
            <label className="btn ghost" style={{ cursor: "pointer" }}>
              Import backup
              <input type="file" accept="application/json,.json" hidden onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  if (!confirm("Importing replaces your current progress, notebook and saved backtests. Continue?")) return;
                  importState(await f.text());
                  toast("Backup imported.");
                } catch (err) { toast(`Import failed: ${(err as Error).message}`); }
                e.target.value = "";
              }} />
            </label>
          </div>
          <div className="small muted">The export contains progress, notebook, strategies, presets and backtests. Fetched/uploaded datasets are not included (re-fetch or re-upload them).</div>
          <button className="btn danger" onClick={() => { if (confirm("Reset ALL progress, notebook entries, strategies and saved backtests? This cannot be undone. (Datasets are kept.)")) { resetAll(); toast("Everything reset."); } }}>Reset all progress</button>
        </div>
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <h3 style={{ marginTop: 0 }}>Data sources</h3>
        <table className="tbl static"><thead><tr><th>Source</th><th>Status</th><th>Notes</th></tr></thead>
          <tbody>{PROVIDER_NOTES.map((p) => <tr key={p.name}><td>{p.name}</td><td>{p.status}</td><td className="small" style={{ whiteSpace: "normal" }}>{p.notes}</td></tr>)}</tbody></table>
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <h3 style={{ marginTop: 0 }}>About & disclaimer</h3>
        <p className="small">QuantLab is educational software for learning quantitative trading research. It does not connect to brokers, does not place real trades and does not provide investment advice. Backtests are simulations with simplifying assumptions; past performance — real or simulated — does not predict future results. Synthetic datasets are generated and labelled as such.</p>
      </div>
    </div>
  );
}
