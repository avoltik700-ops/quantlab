import { useEffect, useRef, useState, type ReactNode } from "react";
import { Callout, PageHead, toast, useRoute } from "../components/ui";
import { getState, setState, useApp } from "../store/store";
import { offlineAnswer } from "../lib/offlineMentor";

type Status = { configured: boolean; model?: string } | null;

const SUGGESTIONS = [
  "Review my latest backtest — is it robust?",
  "Explain look-ahead bias with a pandas example",
  "What's the difference between Sharpe and Sortino?",
  "How do I know if a strategy is overfit?",
  "Explain cointegration like I'm a beginner",
  "How should I size positions with a 2 ATR stop?",
];

function buildContext(): string {
  const s = getState();
  const lines: string[] = [];
  if (s.context.lastLessonTitle) lines.push(`Current/last lesson: ${s.context.lastLessonTitle}`);
  if (s.context.lastBacktest) lines.push(s.context.lastBacktest);
  const done = s.progress.completedLessons.length;
  lines.push(`Lessons completed: ${done}`);
  const weak = Object.entries(s.progress.topicStats).filter(([, [c, n]]) => n >= 3 && c / n < 0.7).map(([t]) => t);
  if (weak.length) lines.push(`Weak quiz topics: ${weak.join(", ")}`);
  const nb = s.notebook.entries[0];
  if (nb) lines.push(`Most recent notebook experiment: "${nb.title}" — hypothesis: ${(nb.fields.hypothesis || "").slice(0, 300)}`);
  return lines.join("\n");
}

/** Very small, safe markdown renderer: **bold**, _italic_, `code`, ```blocks```, bullet lines and #/ app links. */
function Md({ text }: { text: string }) {
  const blocks = text.split(/```(?:\w+)?\n?/);
  return (
    <>
      {blocks.map((b, i) => (i % 2 ? <pre key={i} className="code">{b.replace(/\n$/, "")}</pre> : <span key={i}>{inline(b)}</span>))}
    </>
  );
}
function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|_[^_\n]+_|`[^`]+`|#\/[a-z]+(?:\?[\w=&.-]+)?)/g;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<b key={k++}>{t.slice(2, -2)}</b>);
    else if (t.startsWith("_")) out.push(<i key={k++}>{t.slice(1, -1)}</i>);
    else if (t.startsWith("`")) out.push(<code key={k++} className="kbd">{t.slice(1, -1)}</code>);
    else out.push(<a key={k++} href={t}>{t.startsWith("#/academy") ? "open lesson" : t}</a>);
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

export default function Mentor() {
  const route = useRoute();
  const msgs = useApp((s) => s.mentor.messages);
  const lastBt = useApp((s) => s.context.lastBacktest);
  const [status, setStatus] = useState<Status>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"auto" | "offline">("auto");
  const endRef = useRef<HTMLDivElement>(null);
  const asked = useRef(false);

  useEffect(() => {
    fetch("/api/mentor").then((r) => (r.ok ? r.json() : { configured: false })).then(setStatus).catch(() => setStatus({ configured: false }));
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs.length, busy]);

  const push = (m: { role: "user" | "assistant"; content: string; offline?: boolean }) =>
    setState((s) => ({ ...s, mentor: { messages: [...s.mentor.messages, m].slice(-80) } }));

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setInput("");
    push({ role: "user", content: q });
    const useAI = mode === "auto" && status?.configured;
    if (!useAI) {
      push({ role: "assistant", content: offlineAnswer(q, getState().context), offline: true });
      return;
    }
    setBusy(true);
    try {
      // merge consecutive same-role turns so the conversation strictly alternates
      const history: { role: "user" | "assistant"; content: string }[] = [];
      for (const m of getState().mentor.messages) {
        const prev = history[history.length - 1];
        if (prev && prev.role === m.role) prev.content += "\n\n" + m.content;
        else history.push({ role: m.role, content: m.content });
      }
      while (history.length && history[0].role !== "user") history.shift();
      const r = await fetch("/api/mentor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history, context: buildContext() }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error === "not_configured" ? "The server has no AI key configured." : j.error || `HTTP ${r.status}`);
      push({ role: "assistant", content: j.text });
    } catch (e) {
      push({ role: "assistant", content: `⚠ The AI mentor is unavailable (${(e as Error).message}). Offline answer:\n\n${offlineAnswer(q, getState().context)}`, offline: true });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const a = route.params.get("ask");
    if (a && status && !asked.current) {
      asked.current = true;
      send(a === "backtest" ? "Review my latest backtest — is it robust?" : a);
      window.history.replaceState(null, "", "#/mentor");
    }
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const online = mode === "auto" && status?.configured;
  return (
    <div className="page fade-in">
      <PageHead eyebrow="Reference" title="AI mentor"
        desc="Ask about any concept, your lesson, or your latest backtest. The mentor explains and critiques — it never predicts prices or gives personal investment advice."
        right={<>
          <span className={`badge ${online ? "pos" : ""}`}>{status === null ? "Checking…" : online ? `AI · ${status.model}` : "Offline tutor"}</span>
          {status?.configured && <div className="btn-group"><button className={mode === "auto" ? "on" : ""} onClick={() => setMode("auto")}>AI</button><button className={mode === "offline" ? "on" : ""} onClick={() => setMode("offline")}>Offline</button></div>}
          <button className="btn sm ghost" onClick={() => { if (confirm("Clear the conversation?")) setState((s) => ({ ...s, mentor: { messages: [] } })); }}>Clear</button>
        </>} />
      {status && !status.configured && (
        <Callout title="Offline mode.">No AI key is configured on the server, so the mentor answers from QuantLab’s built-in lessons, glossary and pitfalls, and can review your latest backtest with rule-based checks. To enable the full AI mentor, set <code className="kbd">ANTHROPIC_API_KEY</code> in the server environment and restart (see README / Settings). Keys are never sent to the browser.</Callout>
      )}
      <div className="card" style={{ marginTop: 12 }}>
        <div className="chat" aria-live="polite">
          {!msgs.length && (
            <div className="stack">
              <div className="muted">Try one of these:</div>
              <div className="pill-list">{SUGGESTIONS.map((s) => <button key={s} className="btn sm ghost" onClick={() => send(s)}>{s}</button>)}</div>
              {lastBt && <div className="small muted">Your latest backtest is available as context: <i>{lastBt.slice(0, 160)}…</i></div>}
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              {m.role === "assistant" && m.offline && <div className="small muted" style={{ marginBottom: 4 }}>offline tutor</div>}
              {m.role === "assistant" ? <Md text={m.content} /> : m.content}
            </div>
          ))}
          {busy && <div className="msg assistant"><span className="spinner" /> Thinking…</div>}
          <div ref={endRef} />
        </div>
        <form className="row mt-s" onSubmit={(e) => { e.preventDefault(); send(input); }} style={{ flexWrap: "nowrap", marginTop: 14 }}>
          <textarea className="input textarea" style={{ minHeight: 46, flex: 1 }} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a question… (Enter to send, Shift+Enter for a new line)" aria-label="Message"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }} />
          <button className="btn primary" type="submit" disabled={busy || !input.trim()}>Send</button>
        </form>
        <div className="row small muted mt-s">
          <span>Context shared with the mentor: last lesson, last backtest summary, weak topics, latest notebook hypothesis.</span>
          <span className="spacer" />
          <button className="btn sm ghost" onClick={() => { navigator.clipboard?.writeText(msgs.map((m) => `${m.role.toUpperCase()}: ${m.content}`).join("\n\n")).then(() => toast("Conversation copied")); }}>Copy conversation</button>
        </div>
      </div>
    </div>
  );
}
