import { useEffect, useMemo, useState } from "react";
import { Callout, DatasetInfo, DatasetSelect, Empty, Field, Metric, NumberInput, PageHead, ProvenanceBadge, Seg, toast } from "../components/ui";
import { CandleChart, LineChart, type Marker } from "../components/charts";
import { DEFAULT_DATASET, getDataset, useDatasets } from "../lib/data/registry";
import { sma } from "../lib/indicators";
import { setState, uid, useApp, type PaperOrder, type PaperSession } from "../store/store";
import { date, datetime, money, num, pct, price, spct, tone } from "../lib/format";
import type { Bar } from "../lib/types";

/**
 * Historical replay paper trading. The chart only ever receives bars[0..cursor]; future bars are never rendered.
 * Orders placed at bar `cursor` are processed against bar cursor+1 when you advance:
 *  market → next open ± slippage; limit → if the bar trades through the limit (fill at limit, or the open if it gaps better);
 *  stop → if the bar touches the stop (fill at stop, or the open if it gaps beyond it) ± slippage.
 */

function applyFill(s: PaperSession, o: PaperOrder, px: number, idx: number): PaperSession {
  const q = o.side === "buy" ? o.qty : -o.qty;
  const fee = Math.abs(q) * px * (s.feeBps / 1e4);
  let { qty, avgPrice, realized } = s;
  let thisRealized: number | undefined;
  if (qty === 0 || Math.sign(qty) === Math.sign(q)) {
    avgPrice = (Math.abs(qty) * avgPrice + Math.abs(q) * px) / (Math.abs(qty) + Math.abs(q));
    qty += q;
  } else {
    const closing = Math.min(Math.abs(q), Math.abs(qty));
    thisRealized = closing * (px - avgPrice) * Math.sign(qty);
    realized += thisRealized;
    const newQty = qty + q;
    if (Math.sign(newQty) !== Math.sign(qty) && newQty !== 0) avgPrice = px; // flipped
    if (newQty === 0) avgPrice = 0;
    qty = newQty;
  }
  return {
    ...s, qty, avgPrice, realized, cash: s.cash - q * px - fee, fees: s.fees + fee,
    orders: s.orders.map((x) => (x.id === o.id ? { ...x, status: "filled", fillPrice: px, fillIdx: idx, fee, realized: thisRealized === undefined ? undefined : thisRealized - fee } : x)),
  };
}

function step(s: PaperSession, bars: Bar[]): PaperSession {
  const i = s.cursor + 1;
  if (i >= bars.length) return { ...s, closed: true };
  const b = bars[i];
  let cur = { ...s, cursor: i };
  const slip = s.slippageBps / 1e4;
  for (const o of s.orders.filter((x) => x.status === "open")) {
    let px: number | null = null;
    if (o.type === "market") px = b.o * (o.side === "buy" ? 1 + slip : 1 - slip);
    else if (o.type === "limit" && o.price !== undefined) {
      if (o.side === "buy" && b.l <= o.price) px = Math.min(b.o, o.price);
      if (o.side === "sell" && b.h >= o.price) px = Math.max(b.o, o.price);
    } else if (o.type === "stop" && o.price !== undefined) {
      if (o.side === "buy" && b.h >= o.price) px = Math.max(b.o, o.price) * (1 + slip);
      if (o.side === "sell" && b.l <= o.price) px = Math.min(b.o, o.price) * (1 - slip);
    }
    if (px === null) continue;
    // buying-power check: no leverage beyond 1× equity
    const eq = cur.cash + cur.qty * px;
    const newQty = cur.qty + (o.side === "buy" ? o.qty : -o.qty);
    if (Math.abs(newQty * px) > eq * 1.0001 && Math.abs(newQty) > Math.abs(cur.qty)) {
      cur = { ...cur, orders: cur.orders.map((x) => (x.id === o.id ? { ...x, status: "cancelled", note: "Rejected: exceeds 1× buying power" } : x)) };
      continue;
    }
    cur = applyFill(cur, o, px, i);
  }
  const eq = cur.cash + cur.qty * b.c;
  return { ...cur, equity: [...cur.equity, { idx: i, eq }] };
}

export default function PaperTrading() {
  const sessions = useApp((s) => s.paper);
  const [active, setActive] = useState<string | null>(sessions.find((s) => !s.closed)?.id ?? null);
  const sess = sessions.find((s) => s.id === active);
  return (
    <div className="page fade-in">
      <PageHead eyebrow="Practice" title="Paper trading — historical replay" desc="Trade a historical or synthetic series one bar at a time. Future candles are never shown. No real money and no real orders — this trains decision-making and discipline, not execution." />
      {sess ? <Replay key={sess.id} s={sess} onExit={() => setActive(null)} /> : <Setup onStart={setActive} sessions={sessions} />}
    </div>
  );
}

function Setup({ onStart, sessions }: { onStart: (id: string) => void; sessions: PaperSession[] }) {
  const all = useDatasets();
  const [dsId, setDsId] = useState(DEFAULT_DATASET);
  const ds = getDataset(dsId) ?? all[0];
  const [startPct, setStartPct] = useState(40);
  const [cash, setCash] = useState(10000);
  const [fee, setFee] = useState(10);
  const [slip, setSlip] = useState(5);
  const [rand, setRand] = useState(true);
  const n = ds.bars.length;
  const start = () => {
    const minStart = Math.min(100, Math.floor(n * 0.2));
    const maxStart = Math.max(minStart, n - 60);
    const idx = rand ? Math.floor(minStart + Math.random() * (maxStart - minStart)) : Math.max(minStart, Math.min(maxStart, Math.floor((startPct / 100) * n)));
    const s: PaperSession = { id: uid("ps"), name: `${ds.symbol} replay`, datasetId: ds.id, startIdx: idx, cursor: idx, cash, qty: 0, avgPrice: 0, realized: 0, fees: 0, feeBps: fee, slippageBps: slip, initialCash: cash, orders: [], equity: [{ idx, eq: cash }], journal: [], closed: false, createdAt: new Date().toISOString() };
    setState((st) => ({ ...st, paper: [s, ...st.paper].slice(0, 30) }));
    onStart(s.id);
  };
  return (
    <div className="grid g2">
      <div className="card stack">
        <h3 style={{ margin: 0 }}>New replay session</h3>
        <Field label="Dataset"><DatasetSelect value={ds.id} onChange={setDsId} /></Field>
        <DatasetInfo ds={ds} />
        <label className="check"><input type="checkbox" checked={rand} onChange={(e) => setRand(e.target.checked)} /> Random start point (recommended — avoids trading a period you remember)</label>
        {!rand && <Field label={`Start at ${startPct}% of the history`}><input type="range" min={10} max={90} value={startPct} onChange={(e) => setStartPct(Number(e.target.value))} /></Field>}
        <div className="form-grid">
          <Field label="Starting cash ($)"><NumberInput value={cash} onChange={setCash} min={100} /></Field>
          <Field label="Fee (bps)"><NumberInput value={fee} onChange={setFee} min={0} /></Field>
          <Field label="Slippage (bps)"><NumberInput value={slip} onChange={setSlip} min={0} /></Field>
        </div>
        <button className="btn primary" onClick={start}>Start session</button>
        <Callout>Write your trading rules in the journal <i>before</i> the first trade, then judge yourself against them.</Callout>
      </div>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>Previous sessions</h3>
        {!sessions.length ? <div className="muted small">None yet.</div> : sessions.map((s) => {
          const last = s.equity[s.equity.length - 1]?.eq ?? s.initialCash;
          return (
            <div key={s.id} className="list-item">
              <div style={{ flex: 1 }}><b>{s.name}</b><div className="small muted">{s.createdAt.slice(0, 10)} · {s.cursor - s.startIdx} bars · {s.orders.filter((o) => o.status === "filled").length} fills {s.closed && "· ended"}</div></div>
              <span className={`mono ${tone(last - s.initialCash)}`}>{spct(last / s.initialCash - 1)}</span>
              <button className="btn sm" onClick={() => onStart(s.id)}>{s.closed ? "Review" : "Resume"}</button>
              <button className="btn sm ghost" aria-label="Delete session" onClick={() => confirm("Delete this session?") && setState((st) => ({ ...st, paper: st.paper.filter((x) => x.id !== s.id) }))}>×</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Replay({ s, onExit }: { s: PaperSession; onExit: () => void }) {
  const ds = getDataset(s.datasetId);
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [type, setType] = useState<"market" | "limit" | "stop">("market");
  const [qty, setQty] = useState(10);
  const [px, setPx] = useState(0);
  const [note, setNote] = useState("");
  const [play, setPlay] = useState(false);
  const [showMA, setShowMA] = useState(true);
  const bars = ds?.bars ?? [];
  const visible = useMemo(() => bars.slice(0, s.cursor + 1), [bars, s.cursor]);
  const last = visible[visible.length - 1];
  useEffect(() => {
    if (!last) return;
    setPx(+last.c.toPrecision(6));
    // default ticket ≈ 10% of equity, rounded to a sensible lot
    const raw = (0.1 * (s.cash + s.qty * last.c)) / last.c;
    setQty(raw >= 10 ? Math.floor(raw) : raw >= 1 ? Math.floor(raw * 10) / 10 : +raw.toPrecision(2));
  }, [s.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const update = (fn: (x: PaperSession) => PaperSession) => setState((st) => ({ ...st, paper: st.paper.map((x) => (x.id === s.id ? fn(x) : x)) }));
  const advance = (n: number) => update((x) => { let c = x; for (let k = 0; k < n && !c.closed; k++) c = step(c, bars); return c; });
  useEffect(() => {
    if (!play || s.closed) return;
    const t = setInterval(() => advance(1), 450);
    return () => clearInterval(t);
  }, [play, s.closed]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s.closed) setPlay(false); }, [s.closed]);
  if (!ds || !last) return <Empty>Dataset for this session is no longer available. <button className="btn sm" onClick={onExit}>Back</button></Empty>;

  const eq = s.cash + s.qty * last.c;
  const unreal = s.qty ? (last.c - s.avgPrice) * s.qty : 0;
  const place = () => {
    if (!(qty > 0)) return toast("Quantity must be positive");
    if (type !== "market" && !(px > 0)) return toast("Enter a valid price");
    if (type === "limit" && ((side === "buy" && px >= last.c) || (side === "sell" && px <= last.c))) toast("Note: this limit is marketable — it will fill at the next open if the bar trades through it.");
    const o: PaperOrder = { id: uid("o"), side, type, qty, price: type === "market" ? undefined : px, placedIdx: s.cursor, status: "open" };
    update((x) => ({ ...x, orders: [...x.orders, o] }));
  };
  const flatten = () => { if (s.qty) update((x) => ({ ...x, orders: [...x.orders, { id: uid("o"), side: x.qty > 0 ? "sell" : "buy", type: "market", qty: Math.abs(x.qty), placedIdx: x.cursor, status: "open", note: "flatten" }] })); };
  const markers: Marker[] = s.orders.filter((o) => o.status === "filled" && o.fillIdx !== undefined && o.fillIdx <= s.cursor).map((o) => ({ idx: o.fillIdx!, y: o.fillPrice!, kind: o.side === "buy" ? "buy" : "sell", label: `${o.side} ${o.qty} @ ${price(o.fillPrice!)}` }));
  const open = s.orders.filter((o) => o.status === "open");
  const closes = visible.map((b) => b.c);
  return (
    <div className="stack">
      <div className="row">
        <button className="btn sm ghost" onClick={onExit}>← Sessions</button>
        <ProvenanceBadge ds={ds} /><b>{ds.symbol}</b>
        <span className="muted small">Bar {s.cursor - s.startIdx} of replay · {ds.timeframe.includes("d") || ds.timeframe === "1D" ? date(last.t) : datetime(last.t)}</span>
        <span className="spacer" />
        {!s.closed ? (
          <>
            <button className="btn sm" onClick={() => advance(1)}>Next bar ▸</button>
            <button className="btn sm" onClick={() => advance(5)}>+5</button>
            <button className="btn sm" onClick={() => advance(20)}>+20</button>
            <button className={`btn sm ${play ? "primary" : ""}`} onClick={() => setPlay(!play)}>{play ? "Pause" : "Auto-play"}</button>
            <button className="btn sm danger" onClick={() => { if (confirm("End this session and see the analysis?")) update((x) => ({ ...x, closed: true })); }}>End session</button>
          </>
        ) : <span className="badge">Session ended</span>}
      </div>
      {s.cursor >= bars.length - 1 && !s.closed && <Callout kind="warn">End of data reached.</Callout>}
      <div className="grid g4">
        <Metric label="Equity" value={money(eq, 2)} sub={<span className={tone(eq - s.initialCash)}>{spct(eq / s.initialCash - 1, 2)}</span>} />
        <Metric label="Position" value={`${num(s.qty, 4).replace(/\.?0+$/, "")} @ ${s.qty ? price(s.avgPrice) : "—"}`} sub={`Unrealized ${money(unreal, 2)}`} />
        <Metric label="Realized P&L" value={money(s.realized, 2)} tone={tone(s.realized)} sub={`Fees paid ${money(s.fees, 2)}`} />
        <Metric label="Last price" value={price(last.c)} sub={`O ${price(last.o)} H ${price(last.h)} L ${price(last.l)}`} />
      </div>
      <div className="side-layout" style={{ gridTemplateColumns: "minmax(0,1fr) 300px" }}>
        <div className="stack">
          <div className="card">
            <div className="row" style={{ marginBottom: 6 }}><label className="check"><input type="checkbox" checked={showMA} onChange={(e) => setShowMA(e.target.checked)} /> SMA 20 / 50</label><span className="muted small">Future bars hidden. Scroll to zoom, drag to pan.</span></div>
            <CandleChart bars={visible} height={380} initialWindow={120} focusIdx={visible.length - 1} markers={markers}
              overlays={showMA ? [{ name: "SMA 20", values: sma(closes, 20) }, { name: "SMA 50", values: sma(closes, 50), dashed: true }] : []}
              levels={[...open.filter((o) => o.price).map((o) => ({ y: o.price!, label: `${o.side} ${o.type} ${price(o.price!)}`, color: o.side === "buy" ? "var(--pos)" : "var(--neg)" })), ...(s.qty ? [{ y: s.avgPrice, label: `avg ${price(s.avgPrice)}`, color: "var(--accent)" }] : [])]} />
          </div>
          {s.closed && <Analysis s={s} bars={bars} />}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Order history</h3>
            {!s.orders.length ? <div className="muted small">No orders yet.</div> : (
              <div className="table-wrap"><table className="tbl static">
                <thead><tr><th>Placed</th><th>Side</th><th>Type</th><th>Qty</th><th>Price</th><th>Status</th><th>Fill</th><th>Fee</th><th>Realized</th></tr></thead>
                <tbody>{s.orders.slice().reverse().map((o) => (
                  <tr key={o.id}>
                    <td className="mono">{date(bars[o.placedIdx].t)}</td>
                    <td className={o.side === "buy" ? "pos" : "neg"}>{o.side}</td><td>{o.type}</td><td>{o.qty}</td><td>{o.price ? price(o.price) : "mkt"}</td>
                    <td>{o.status}{o.note ? <span className="muted small"> · {o.note}</span> : ""}</td>
                    <td>{o.fillPrice ? `${price(o.fillPrice)} (${date(bars[o.fillIdx!].t)})` : "—"}</td>
                    <td>{o.fee ? money(o.fee, 2) : "—"}</td>
                    <td className={tone(o.realized ?? 0)}>{o.realized ? money(o.realized, 2) : "—"}</td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
        </div>
        <div className="stack sticky">
          {!s.closed && (
            <div className="card stack">
              <h3 style={{ margin: 0 }}>Order ticket</h3>
              <Seg options={[{ id: "buy", label: "Buy" }, { id: "sell", label: "Sell" }]} value={side} onChange={setSide} />
              <Seg options={[{ id: "market", label: "Market" }, { id: "limit", label: "Limit" }, { id: "stop", label: "Stop" }]} value={type} onChange={setType} />
              <Field label="Quantity"><NumberInput value={qty} onChange={setQty} min={0} step={ds.symbol.includes("BTC") ? 0.001 : 1} /></Field>
              {type !== "market" && <Field label={`${type === "limit" ? "Limit" : "Stop"} price`}><NumberInput value={px} onChange={setPx} min={0} step={0.01} /></Field>}
              <div className="small muted">≈ {money(qty * (type === "market" ? last.c : px || last.c))} notional · {pct((qty * last.c) / Math.max(eq, 1), 1)} of equity</div>
              <button className={`btn ${side === "buy" ? "pos-b" : "neg-b"}`} onClick={place}>Place {side} {type}</button>
              {s.qty !== 0 && <button className="btn ghost" onClick={flatten}>Close position at next open</button>}
              <div className="small muted">Market orders fill at the <b>next</b> bar’s open (you cannot trade a close you have already seen). Fee {s.feeBps} bps, slippage {s.slippageBps} bps.</div>
            </div>
          )}
          {open.length > 0 && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Working orders</h3>
              {open.map((o) => (
                <div key={o.id} className="row small" style={{ padding: "3px 0" }}>
                  <span className={o.side === "buy" ? "pos" : "neg"}>{o.side}</span> {o.qty} {o.type} {o.price ? `@ ${price(o.price)}` : ""}
                  <span className="spacer" />
                  <button className="btn sm ghost" onClick={() => update((x) => ({ ...x, orders: x.orders.map((y) => (y.id === o.id ? { ...y, status: "cancelled" } : y)) }))}>Cancel</button>
                </div>
              ))}
            </div>
          )}
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Trade journal</h3>
            <form onSubmit={(e) => { e.preventDefault(); if (note.trim()) { update((x) => ({ ...x, journal: [...x.journal, { at: x.cursor, text: note.trim() }] })); setNote(""); } }}>
              <textarea className="input textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why this trade? What would prove you wrong? How do you feel?" aria-label="Journal entry" />
              <button className="btn sm mt-s" type="submit">Add entry</button>
            </form>
            {s.journal.slice().reverse().map((j, i) => <div key={i} className="small" style={{ padding: "5px 0", borderBottom: "1px solid var(--border)" }}><span className="muted mono">{date(bars[j.at].t)}</span> {j.text}</div>)}
          </div>
        </div>
      </div>
    </div>
  );
}

function Analysis({ s, bars }: { s: PaperSession; bars: Bar[] }) {
  const eqs = s.equity.map((e) => e.eq);
  const startPx = bars[s.startIdx].c, endPx = bars[s.cursor].c;
  const bh = s.equity.map((e) => s.initialCash * (bars[e.idx].c / startPx));
  let peak = -Infinity, mdd = 0;
  for (const v of eqs) { peak = Math.max(peak, v); mdd = Math.max(mdd, 1 - v / peak); }
  const closed = s.orders.filter((o) => o.status === "filled" && o.realized !== undefined);
  const wins = closed.filter((o) => (o.realized ?? 0) > 0).length;
  const fills = s.orders.filter((o) => o.status === "filled").length;
  const ret = eqs[eqs.length - 1] / s.initialCash - 1;
  const bhRet = endPx / startPx - 1;
  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>Session analysis</h3>
      <div className="grid g4">
        <Metric sm label="Your return" value={spct(ret, 2)} tone={tone(ret)} />
        <Metric sm label="Buy & hold same bars" value={spct(bhRet, 2)} tone={tone(bhRet)} />
        <Metric sm label="Max drawdown" value={pct(mdd, 1)} tone="neg" />
        <Metric sm label="Fills / closing fills won" value={`${fills} / ${closed.length ? pct(wins / closed.length, 0) : "—"}`} />
      </div>
      <LineChart height={200} series={[{ name: "Your equity", values: eqs }, { name: "Buy & hold", values: bh, dashed: true }]} yFormat={(v) => money(v)} xFormat={(i) => date(bars[s.equity[i].idx].t)} />
      <Callout kind={ret > bhRet ? "ok" : "warn"}>
        {ret > bhRet ? "You beat buy-and-hold over this replay. " : "Buy-and-hold beat your trading over this replay. "}
        Fees and slippage cost {money(s.fees, 2)} ({pct(s.fees / s.initialCash, 2)} of starting cash). One replay is a tiny sample — skill shows up only across many sessions, and replay can’t model the emotions of real money.
      </Callout>
    </div>
  );
}
