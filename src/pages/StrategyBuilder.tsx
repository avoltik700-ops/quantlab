import { useMemo, useState } from "react";
import { OPERAND_META, cid, strategyText, conditionText, exampleRuleStrategy, type Condition, type Operand, type OperandKind, type Op, type RuleGroup, type RuleStrategy } from "../lib/strategies/rules";
import { getDataset, barsPerYear } from "../lib/data/registry";
import { runFull } from "../lib/validation";
import { DEFAULT_CONFIG } from "../lib/backtest/engine";
import { pct, spct, num, money, tone } from "../lib/format";
import { CandleChart, LineChart, ChartCard, type Marker } from "../components/charts";
import { PageHead, Callout, Metric, DatasetSelect, Field, NumberInput, navigate, toast } from "../components/ui";
import { useApp, setState, uid } from "../store/store";

const OPS: { id: Op; label: string }[] = [
  { id: ">", label: "is above" }, { id: "<", label: "is below" }, { id: ">=", label: "≥" }, { id: "<=", label: "≤" },
  { id: "crosses_above", label: "crosses above" }, { id: "crosses_below", label: "crosses below" },
];

const TEMPLATES: { name: string; make: () => Partial<RuleStrategy> }[] = [
  { name: "EMA trend + RSI + volume", make: () => exampleRuleStrategy() },
  {
    name: "Bollinger mean reversion", make: () => ({
      name: "Bollinger band reversion",
      description: "Buy closes below the lower band while above the 200 SMA; exit at the middle band.",
      longEntry: { logic: "AND", conditions: [{ id: cid(), left: { kind: "close" }, op: "<", right: { kind: "bb_lower", period: 20 } }, { id: cid(), left: { kind: "close" }, op: ">", right: { kind: "sma", period: 200 } }] },
      longExit: { logic: "OR", conditions: [{ id: cid(), left: { kind: "close" }, op: ">", right: { kind: "bb_mid", period: 20 } }] },
    }),
  },
  {
    name: "MACD crossover long/short", make: () => ({
      name: "MACD crossover",
      description: "Long on MACD crossing above its signal, short on crossing below.",
      longEntry: { logic: "AND", conditions: [{ id: cid(), left: { kind: "macd" }, op: "crosses_above", right: { kind: "macd_signal" } }] },
      longExit: { logic: "OR", conditions: [{ id: cid(), left: { kind: "macd" }, op: "crosses_below", right: { kind: "macd_signal" } }] },
      shortEnabled: true,
      shortEntry: { logic: "AND", conditions: [{ id: cid(), left: { kind: "macd" }, op: "crosses_below", right: { kind: "macd_signal" } }] },
      shortExit: { logic: "OR", conditions: [{ id: cid(), left: { kind: "macd" }, op: "crosses_above", right: { kind: "macd_signal" } }] },
    }),
  },
  {
    name: "Breakout with low-vol filter", make: () => ({
      name: "Quiet-range breakout",
      description: "Enter when price breaks the prior 20-bar high while ATR% is low (volatility contraction); exit on a 10-bar low.",
      longEntry: { logic: "AND", conditions: [{ id: cid(), left: { kind: "close" }, op: ">", right: { kind: "highest", period: 20 } }, { id: cid(), left: { kind: "atr_pct", period: 14 }, op: "<", right: { kind: "const", value: 4 } }] },
      longExit: { logic: "OR", conditions: [{ id: cid(), left: { kind: "close" }, op: "<", right: { kind: "lowest", period: 10 } }] },
    }),
  },
];

function blank(): RuleStrategy {
  const now = new Date().toISOString();
  return {
    id: uid("rs"), name: "New strategy", description: "", createdAt: now, updatedAt: now,
    longEntry: { logic: "AND", conditions: [] }, longExit: { logic: "OR", conditions: [] },
    shortEnabled: false, shortEntry: { logic: "AND", conditions: [] }, shortExit: { logic: "OR", conditions: [] },
  };
}

export default function StrategyBuilder() {
  const list = useApp((s) => s.ruleStrategies);
  const [selId, setSel] = useState(list[0]?.id ?? "");
  const s = list.find((x) => x.id === selId);
  const [dsId, setDs] = useState("syn-coin");

  const save = (n: RuleStrategy) => setState((st) => ({ ...st, ruleStrategies: st.ruleStrategies.map((x) => (x.id === n.id ? { ...n, updatedAt: new Date().toISOString() } : x)) }));
  const add = (n: RuleStrategy) => {
    setState((st) => ({ ...st, ruleStrategies: [...st.ruleStrategies, n] }));
    setSel(n.id);
  };
  const remove = (id: string) => {
    if (!confirm("Delete this strategy? This cannot be undone.")) return;
    setState((st) => ({ ...st, ruleStrategies: st.ruleStrategies.filter((x) => x.id !== id) }));
    setSel(list.find((x) => x.id !== id)?.id ?? "");
  };

  return (
    <div className="page">
      <PageHead eyebrow="Research" title="Strategy Builder" desc="Compose strategies from transparent rules: indicators, comparisons and crossovers combined with AND / OR. Every strategy compiles to plain-English logic you can read and test." />
      <div className="side-layout">
        <div className="card">
          <div className="card-head"><h3>My strategies</h3><button className="btn sm primary" onClick={() => add(blank())}>+ New</button></div>
          {list.map((x) => (
            <div key={x.id} className={`level-row ${x.id === selId ? "on" : ""}`} onClick={() => setSel(x.id)}>
              <div style={{ minWidth: 0 }}>
                <div className="small" style={{ fontWeight: 500 }}>{x.name}</div>
                <div className="tiny muted">{x.longEntry.conditions.length + x.longExit.conditions.length + (x.shortEnabled ? x.shortEntry.conditions.length + x.shortExit.conditions.length : 0)} conditions · edited {x.updatedAt.slice(0, 10)}</div>
              </div>
            </div>
          ))}
          {!list.length && <div className="muted small">No strategies yet.</div>}
          <div className="section-label">Start from a template</div>
          {TEMPLATES.map((t) => (
            <button key={t.name} className="btn sm ghost" style={{ width: "100%", justifyContent: "flex-start" }} onClick={() => add({ ...blank(), ...t.make(), id: uid("rs") })}>+ {t.name}</button>
          ))}
        </div>
        {s ? (
          <div className="stack">
            <div className="card">
              <div className="form-grid">
                <Field label="Name"><input className="input" value={s.name} onChange={(e) => save({ ...s, name: e.target.value })} /></Field>
                <Field label="Description / hypothesis"><input className="input" value={s.description} onChange={(e) => save({ ...s, description: e.target.value })} /></Field>
              </div>
              <div className="row mt">
                <button className="btn primary" onClick={() => navigate("backtest", { rules: s.id, dataset: dsId })}>Backtest in lab →</button>
                <button className="btn" onClick={() => { add({ ...s, id: uid("rs"), name: `${s.name} (copy)` }); toast("Duplicated."); }}>Duplicate</button>
                <button className="btn danger" onClick={() => remove(s.id)}>Delete</button>
                <span className="tiny muted">Changes save automatically.</span>
              </div>
            </div>
            <GroupEditor title="Enter LONG when" group={s.longEntry} onChange={(g) => save({ ...s, longEntry: g })} />
            <GroupEditor title="Exit LONG when" group={s.longExit} onChange={(g) => save({ ...s, longExit: g })} />
            <div className="card">
              <label className="check"><input type="checkbox" checked={s.shortEnabled} onChange={(e) => save({ ...s, shortEnabled: e.target.checked })} /> Enable short rules (also enable "Allow shorts" in the lab)</label>
            </div>
            {s.shortEnabled && (
              <>
                <GroupEditor title="Enter SHORT when" group={s.shortEntry} onChange={(g) => save({ ...s, shortEntry: g })} />
                <GroupEditor title="Exit SHORT when" group={s.shortExit} onChange={(g) => save({ ...s, shortExit: g })} />
              </>
            )}
            <div className="card">
              <h3>Readable logic</h3>
              <pre className="code" style={{ whiteSpace: "pre-wrap" }}>{strategyText(s)}</pre>
              {!s.longExit.conditions.length && s.longEntry.conditions.length > 0 && <Callout kind="warn">No exit conditions: once entered, the position is held until the end (unless a stop/take-profit is set in the lab).</Callout>}
            </div>
            <Preview s={s} dsId={dsId} setDs={setDs} />
          </div>
        ) : <div className="empty">Create a strategy to begin.</div>}
      </div>
    </div>
  );
}

function GroupEditor({ title, group, onChange }: { title: string; group: RuleGroup; onChange: (g: RuleGroup) => void }) {
  const upd = (id: string, c: Condition) => onChange({ ...group, conditions: group.conditions.map((x) => (x.id === id ? c : x)) });
  return (
    <div className="card">
      <div className="card-head">
        <h3>{title}</h3>
        <div className="row">
          <div className="btn-group">
            {(["AND", "OR"] as const).map((l) => <button key={l} className={group.logic === l ? "on" : ""} onClick={() => onChange({ ...group, logic: l })}>{l === "AND" ? "ALL conditions (AND)" : "ANY condition (OR)"}</button>)}
          </div>
          <button className="btn sm" onClick={() => onChange({ ...group, conditions: [...group.conditions, { id: cid(), left: { kind: "close" }, op: ">", right: { kind: "sma", period: 50 } }] })}>+ Condition</button>
        </div>
      </div>
      {!group.conditions.length && <div className="muted small">No conditions — this rule never fires.</div>}
      {group.conditions.map((c, i) => (
        <div key={c.id} className="row" style={{ padding: "6px 0", borderTop: i ? "1px solid var(--border)" : 0 }}>
          {i > 0 && <span className="badge up" style={{ minWidth: 38, justifyContent: "center" }}>{group.logic}</span>}
          <OperandEditor o={c.left} onChange={(o) => upd(c.id, { ...c, left: o })} />
          <select className="select" style={{ width: 140 }} value={c.op} onChange={(e) => upd(c.id, { ...c, op: e.target.value as Op })}>{OPS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
          <OperandEditor o={c.right} onChange={(o) => upd(c.id, { ...c, right: o })} />
          <div className="spacer" />
          <span className="tiny muted" style={{ maxWidth: 220 }}>{conditionText(c)}</span>
          <button className="btn sm ghost danger" onClick={() => onChange({ ...group, conditions: group.conditions.filter((x) => x.id !== c.id) })} aria-label="Remove condition">✕</button>
        </div>
      ))}
    </div>
  );
}

function OperandEditor({ o, onChange }: { o: Operand; onChange: (o: Operand) => void }) {
  const meta = OPERAND_META[o.kind];
  return (
    <div className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
      <select className="select" style={{ width: 170 }} value={o.kind} onChange={(e) => { const k = e.target.value as OperandKind; onChange({ kind: k, period: OPERAND_META[k].defaultPeriod, value: k === "const" ? 50 : undefined }); }}>
        {(Object.keys(OPERAND_META) as OperandKind[]).map((k) => <option key={k} value={k}>{OPERAND_META[k].label}</option>)}
      </select>
      {meta.hasPeriod && <div style={{ width: 70 }} title="Period"><NumberInput value={o.period ?? meta.defaultPeriod ?? 14} min={2} max={500} onChange={(v) => onChange({ ...o, period: Math.round(v) })} /></div>}
      {o.kind === "const" && <div style={{ width: 80 }}><NumberInput value={o.value ?? 0} step={0.5} onChange={(v) => onChange({ ...o, value: v })} /></div>}
      {o.kind !== "const" && <div style={{ width: 62 }} title="Multiplier"><NumberInput value={o.mult ?? 1} step={0.1} min={0.01} onChange={(v) => onChange({ ...o, mult: v })} /></div>}
    </div>
  );
}

function Preview({ s, dsId, setDs }: { s: RuleStrategy; dsId: string; setDs: (id: string) => void }) {
  const ds = getDataset(dsId)!;
  const bpy = barsPerYear(ds);
  const r = useMemo(() => runFull({ kind: "rules", rules: s }, ds.bars, { ...DEFAULT_CONFIG, allowShort: s.shortEnabled }, bpy), [JSON.stringify(s), dsId]);
  const markers: Marker[] = r.res.trades.flatMap((t) => [
    { idx: t.entryIdx, y: t.dir === 1 ? ds.bars[t.entryIdx].l : ds.bars[t.entryIdx].h, kind: t.dir === 1 ? "buy" : "sell" },
    { idx: t.exitIdx, y: ds.bars[t.exitIdx].c, kind: "exit" },
  ] as Marker[]);
  return (
    <div className="card">
      <div className="card-head"><h3>Quick preview</h3><div style={{ width: 300 }}><DatasetSelect value={dsId} onChange={setDs} /></div></div>
      <div className="grid g4">
        <Metric sm label="Total return" value={spct(r.metrics.totalReturn)} tone={tone(r.metrics.totalReturn)} sub={`B&H ${spct(r.metrics.bench.totalReturn)}`} />
        <Metric sm label="Sharpe" value={num(r.metrics.sharpe)} />
        <Metric sm label="Max DD" value={pct(r.metrics.maxDrawdown)} />
        <Metric sm label="Trades" value={r.metrics.trades} sub={`win ${pct(r.metrics.winRate, 0)}`} />
      </div>
      <div className="mt"><CandleChart bars={ds.bars} overlays={r.sig.overlays} markers={markers} height={320} /></div>
      <div className="mt"><LineChart times={r.res.times} height={160} series={[{ name: "Strategy", values: r.res.equity }, { name: "Buy & hold", values: r.res.benchmark, color: "var(--muted)" }]} yFormat={(v) => money(v)} /></div>
      <div className="tiny muted mt-s">Preview uses 100% allocation, 10 bps fee, 5 bps slippage, next-open fills. Configure everything else in the Backtesting Lab.</div>
    </div>
  );
}
