import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Bar } from "../lib/types";
import { date as fmtDate, price as fmtPrice } from "../lib/format";

export const PALETTE = ["var(--c1)", "var(--c2)", "var(--c3)", "var(--c4)", "var(--c5)", "var(--c6)"];

export function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver((e) => setW(Math.max(200, Math.floor(e[0].contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  if (lo === hi) return [lo];
  const span = hi - lo;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) ?? mag * 10;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

function timeTicks(times: number[], from: number, to: number, n: number) {
  const out: number[] = [];
  const span = to - from;
  if (span <= 0) return out;
  const step = Math.max(1, Math.floor(span / n));
  for (let i = from; i <= to; i += step) out.push(i);
  return out;
}

export interface LineSeries {
  name: string;
  values: number[];
  color?: string;
  dashed?: boolean;
  area?: boolean;
  width?: number;
  hidden?: boolean;
}

export interface Marker {
  idx: number;
  y: number;
  kind: "buy" | "sell" | "exit";
  label?: string;
}

interface LineChartProps {
  series: LineSeries[];
  times?: number[];
  height?: number;
  yFormat?: (v: number) => string;
  xFormat?: (i: number) => string;
  log?: boolean;
  zeroLine?: boolean;
  refLines?: { y: number; label?: string; color?: string }[];
  bands?: { lo: number[]; hi: number[]; color: string; opacity?: number }[];
  markers?: Marker[];
  yDomain?: [number, number];
  legend?: boolean;
  onHoverIndex?: (i: number | null) => void;
  highlightRange?: [number, number];
}

export function LineChart({ series, times, height = 260, yFormat = (v) => v.toFixed(2), xFormat, log, zeroLine, refLines, bands, markers, yDomain, legend = true, highlightRange }: LineChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const visible = series.filter((s) => !s.hidden);
  const n = Math.max(0, ...visible.map((s) => s.values.length), ...(bands ?? []).map((b) => b.lo.length));
  const pad = { l: 8, r: 62, t: 8, b: 22 };
  const W = width;
  const H = height;
  const tf = (v: number) => (log ? Math.log(Math.max(v, 1e-12)) : v);
  const { lo, hi } = useMemo(() => {
    if (yDomain) return { lo: tf(yDomain[0]), hi: tf(yDomain[1]) };
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of visible) for (const v of s.values) if (Number.isFinite(v)) { const t = tf(v); if (t < lo) lo = t; if (t > hi) hi = t; }
    for (const b of bands ?? []) for (let i = 0; i < b.lo.length; i++) { if (Number.isFinite(b.lo[i])) lo = Math.min(lo, tf(b.lo[i])); if (Number.isFinite(b.hi[i])) hi = Math.max(hi, tf(b.hi[i])); }
    for (const r of refLines ?? []) { lo = Math.min(lo, tf(r.y)); hi = Math.max(hi, tf(r.y)); }
    if (zeroLine) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (!Number.isFinite(lo)) return { lo: 0, hi: 1 };
    const padY = (hi - lo) * 0.06 || Math.abs(hi) * 0.05 || 1;
    return { lo: lo - padY, hi: hi + padY };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, bands, yDomain, log, refLines, zeroLine]);
  const x = (i: number) => pad.l + (n <= 1 ? 0 : (i / (n - 1)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - (tf(v) - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const path = (vals: number[]) => {
    let d = "";
    let pen = false;
    const stride = Math.max(1, Math.floor(vals.length / (W * 1.5)));
    for (let i = 0; i < vals.length; i += stride) {
      const v = vals[i];
      if (!Number.isFinite(v)) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    }
    const last = vals.length - 1;
    if (stride > 1 && Number.isFinite(vals[last])) d += `L${x(last).toFixed(1)},${y(vals[last]).toFixed(1)}`;
    return d;
  };
  const yTicks = log
    ? niceTicks(Math.exp(lo), Math.exp(hi), 5).filter((v) => v > 0)
    : niceTicks(lo, hi, 5);
  const xTicks = timeTicks(times ?? [], 0, n - 1, Math.max(2, Math.floor(W / 120)));
  const xLabel = (i: number) => (xFormat ? xFormat(i) : times ? fmtDate(times[i]) : String(i));
  const onMove = (e: React.MouseEvent) => {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = Math.round(((px - pad.l) / (W - pad.l - pad.r)) * (n - 1));
    setHover(i >= 0 && i < n ? i : null);
  };
  return (
    <div className="chart" ref={ref}>
      {legend && visible.length > 1 && (
        <div className="legend">
          {visible.map((s, k) => (
            <span key={s.name}><i style={{ background: s.color ?? PALETTE[k % 6] }} />{s.name}</span>
          ))}
        </div>
      )}
      <svg width={W} height={H} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label={`Chart of ${visible.map((s) => s.name).join(", ")}`}>
        {highlightRange && n > 1 && (
          <rect x={x(highlightRange[0])} y={pad.t} width={Math.max(0, x(highlightRange[1]) - x(highlightRange[0]))} height={H - pad.t - pad.b} fill="var(--accent-soft)" />
        )}
        {yTicks.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
            <text className="axis-text" x={W - pad.r + 6} y={y(t) + 3.5}>{yFormat(t)}</text>
          </g>
        ))}
        {xTicks.map((i) => (
          <text key={i} className="axis-text" x={x(i)} y={H - 6} textAnchor="middle">{xLabel(i)}</text>
        ))}
        {zeroLine && <line x1={pad.l} x2={W - pad.r} y1={y(log ? 1 : 0)} y2={y(log ? 1 : 0)} stroke="var(--border-2)" />}
        {(refLines ?? []).map((r, k) => (
          <g key={k}>
            <line x1={pad.l} x2={W - pad.r} y1={y(r.y)} y2={y(r.y)} stroke={r.color ?? "var(--muted)"} strokeDasharray="4 4" />
            {r.label && <text className="axis-text" x={pad.l + 4} y={y(r.y) - 4}>{r.label}</text>}
          </g>
        ))}
        {(bands ?? []).map((b, k) => {
          const pts: string[] = [];
          const back: string[] = [];
          for (let i = 0; i < b.lo.length; i++) if (Number.isFinite(b.lo[i]) && Number.isFinite(b.hi[i])) { pts.push(`${x(i)},${y(b.hi[i])}`); back.unshift(`${x(i)},${y(b.lo[i])}`); }
          return <polygon key={k} points={[...pts, ...back].join(" ")} fill={b.color} opacity={b.opacity ?? 0.15} />;
        })}
        {visible.map((s, k) => {
          const color = s.color ?? PALETTE[k % 6];
          const d = path(s.values);
          return (
            <g key={s.name}>
              {s.area && d && (
                <path d={`${d}L${x(s.values.length - 1)},${y(log ? 1 : Math.max(lo, 0))}L${x(s.values.findIndex(Number.isFinite))},${y(log ? 1 : Math.max(lo, 0))}Z`} fill={color} opacity={0.14} />
              )}
              <path d={d} fill="none" stroke={color} strokeWidth={s.width ?? 1.5} strokeDasharray={s.dashed ? "4 3" : undefined} strokeLinejoin="round" />
            </g>
          );
        })}
        {(markers ?? []).map((m, k) => (
          <MarkerShape key={k} x={x(m.idx)} y={y(m.y)} kind={m.kind} />
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--border-2)" />}
        {hover !== null && visible.map((s, k) => Number.isFinite(s.values[hover]) && <circle key={k} cx={x(hover)} cy={y(s.values[hover])} r={3} fill={s.color ?? PALETTE[k % 6]} />)}
      </svg>
      {hover !== null && (
        <div className="chart-tip" style={{ left: Math.min(x(hover) + 12, W - 180), top: 24 }}>
          <div className="t">{xLabel(hover)}</div>
          {visible.map((s, k) => (
            <div key={s.name}><span style={{ color: s.color ?? PALETTE[k % 6] }}>●</span> {s.name}: <b>{Number.isFinite(s.values[hover]) ? yFormat(s.values[hover]) : "—"}</b></div>
          ))}
        </div>
      )}
    </div>
  );
}

function MarkerShape({ x, y, kind }: { x: number; y: number; kind: Marker["kind"] }) {
  if (kind === "buy") return <path d={`M${x},${y + 4} l-5,9 h10 z`} fill="var(--pos)" />;
  if (kind === "sell") return <path d={`M${x},${y - 4} l-5,-9 h10 z`} fill="var(--neg)" />;
  return <circle cx={x} cy={y} r={3.5} fill="none" stroke="var(--text)" strokeWidth={1.5} />;
}

export interface CandleProps {
  bars: Bar[];
  overlays?: { name: string; values: number[]; color?: string; dashed?: boolean }[];
  lower?: { name: string; values: number[]; color?: string; refLines?: number[] }[];
  markers?: Marker[];
  height?: number;
  showVolume?: boolean;
  initialWindow?: number;
  /** Indices beyond this are hidden (used by replay). */
  focusIdx?: number;
  levels?: { y: number; label: string; color: string }[];
}

export function CandleChart({ bars, overlays = [], lower = [], markers = [], height = 360, showVolume = true, initialWindow = 250, focusIdx, levels = [] }: CandleProps) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const n = bars.length;
  const [view, setView] = useState<[number, number]>([Math.max(0, n - initialWindow), n - 1]);
  const [hover, setHover] = useState<number | null>(null);
  const drag = useRef<{ x: number; v: [number, number] } | null>(null);
  useEffect(() => {
    setView([Math.max(0, n - initialWindow), Math.max(0, n - 1)]);
  }, [n, initialWindow, bars[0]?.t]);
  const [a, b] = view;
  const pad = { l: 8, r: 66, t: 8, b: 22 };
  const lowerH = lower.length ? 90 : 0;
  const mainH = height - lowerH;
  const cw = (W - pad.l - pad.r) / Math.max(1, b - a + 1);
  const x = (i: number) => pad.l + (i - a + 0.5) * cw;
  let lo = Infinity;
  let hi = -Infinity;
  let vmax = 0;
  for (let i = a; i <= b; i++) {
    const k = bars[i];
    if (!k) continue;
    lo = Math.min(lo, k.l);
    hi = Math.max(hi, k.h);
    vmax = Math.max(vmax, k.v);
    for (const o of overlays) if (Number.isFinite(o.values[i])) { lo = Math.min(lo, o.values[i]); hi = Math.max(hi, o.values[i]); }
  }
  for (const l of levels) { lo = Math.min(lo, l.y); hi = Math.max(hi, l.y); }
  if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
  const py = (hi - lo) * 0.05 || 1;
  lo -= py;
  hi += py;
  const plotBottom = mainH - pad.b;
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (plotBottom - pad.t);
  const volTop = plotBottom - (plotBottom - pad.t) * 0.18;
  const vy = (v: number) => plotBottom - (v / (vmax || 1)) * (plotBottom - volTop);

  const zoom = (factor: number, center: number) => {
    const span = b - a;
    const ns = Math.min(n - 1, Math.max(20, Math.round(span * factor)));
    let na = Math.round(center - (center - a) * (ns / Math.max(1, span)));
    na = Math.max(0, Math.min(n - 1 - ns, na));
    setView([na, na + ns]);
  };
  const idxAt = (clientX: number, el: Element) => {
    const r = el.getBoundingClientRect();
    return Math.floor((clientX - r.left - pad.l) / cw) + a;
  };
  // Native non-passive wheel listener so zooming doesn't scroll the page.
  const svgRef = useRef<SVGSVGElement>(null);
  const wheelRef = useRef<(e: WheelEvent) => void>(() => {});
  wheelRef.current = (e: WheelEvent) => {
    e.preventDefault();
    zoom(e.deltaY > 0 ? 1.15 : 0.87, idxAt(e.clientX, e.currentTarget as Element));
  };
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const h = (e: WheelEvent) => wheelRef.current(e);
    el.addEventListener("wheel", h, { passive: false });
    return () => el.removeEventListener("wheel", h);
  }, []);
  const line = (vals: number[], yf: (v: number) => number) => {
    let d = "";
    let pen = false;
    for (let i = a; i <= b; i++) {
      const v = vals[i];
      if (!Number.isFinite(v)) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${yf(v).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  const yTicks = niceTicks(lo, hi, 6);
  const xt = timeTicks([], a, b, Math.max(2, Math.floor(W / 120)));
  const hb = hover !== null ? bars[hover] : null;

  // lower pane scale
  let llo = Infinity;
  let lhi = -Infinity;
  for (const s of lower) for (let i = a; i <= b; i++) if (Number.isFinite(s.values[i])) { llo = Math.min(llo, s.values[i]); lhi = Math.max(lhi, s.values[i]); }
  for (const s of lower) for (const r of s.refLines ?? []) { llo = Math.min(llo, r); lhi = Math.max(lhi, r); }
  if (!Number.isFinite(llo)) { llo = 0; lhi = 1; }
  if (llo === lhi) { llo -= 1; lhi += 1; }
  const ly = (v: number) => mainH + 6 + (1 - (v - llo) / (lhi - llo)) * (lowerH - 14);

  return (
    <div className="chart" ref={ref}>
      <div className="row between" style={{ marginBottom: 4 }}>
        <div className="legend" style={{ margin: 0 }}>
          {overlays.map((o, k) => <span key={o.name}><i style={{ background: o.color ?? PALETTE[(k + 1) % 6] }} />{o.name}</span>)}
          {lower.map((o, k) => <span key={o.name}><i style={{ background: o.color ?? PALETTE[(k + 2) % 6] }} />{o.name} (lower)</span>)}
        </div>
        <div className="row" style={{ gap: 4 }}>
          <span className="tiny muted">{b - a + 1} bars · scroll to zoom, drag to pan</span>
          <button className="btn sm ghost" onClick={() => zoom(0.6, (a + b) / 2)} aria-label="Zoom in">+</button>
          <button className="btn sm ghost" onClick={() => zoom(1.6, (a + b) / 2)} aria-label="Zoom out">−</button>
          <button className="btn sm ghost" onClick={() => setView([0, n - 1])}>All</button>
        </div>
      </div>
      <svg
        ref={svgRef}
        width={W}
        height={height}
        onMouseDown={(e) => (drag.current = { x: e.clientX, v: view })}
        onMouseUp={() => (drag.current = null)}
        onMouseLeave={() => { drag.current = null; setHover(null); }}
        onMouseMove={(e) => {
          if (drag.current) {
            const d = Math.round((drag.current.x - e.clientX) / cw);
            const span = drag.current.v[1] - drag.current.v[0];
            const na = Math.max(0, Math.min(n - 1 - span, drag.current.v[0] + d));
            setView([na, na + span]);
          }
          const i = idxAt(e.clientX, e.currentTarget);
          setHover(i >= a && i <= b ? i : null);
        }}
        style={{ cursor: drag.current ? "grabbing" : "crosshair" }}
        role="img"
        aria-label="Candlestick chart"
      >
        {yTicks.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
            <text className="axis-text" x={W - pad.r + 6} y={y(t) + 3.5}>{fmtPrice(t)}</text>
          </g>
        ))}
        {xt.map((i) => bars[i] && <text key={i} className="axis-text" x={x(i)} y={mainH - 6} textAnchor="middle">{fmtDate(bars[i].t)}</text>)}
        {showVolume && Array.from({ length: b - a + 1 }, (_, k) => a + k).map((i) => {
          const k = bars[i];
          return k ? <rect key={`v${i}`} x={x(i) - Math.max(0.5, cw * 0.35)} width={Math.max(1, cw * 0.7)} y={vy(k.v)} height={plotBottom - vy(k.v)} fill={k.c >= k.o ? "var(--pos)" : "var(--neg)"} opacity={0.18} /> : null;
        })}
        {Array.from({ length: b - a + 1 }, (_, k) => a + k).map((i) => {
          const k = bars[i];
          if (!k) return null;
          const up = k.c >= k.o;
          const col = up ? "var(--pos)" : "var(--neg)";
          const bw = Math.max(1, cw * 0.7);
          return (
            <g key={i}>
              <line x1={x(i)} x2={x(i)} y1={y(k.h)} y2={y(k.l)} stroke={col} strokeWidth={1} />
              {cw > 2.5 && <rect x={x(i) - bw / 2} y={y(Math.max(k.o, k.c))} width={bw} height={Math.max(1, Math.abs(y(k.o) - y(k.c)))} fill={col} />}
            </g>
          );
        })}
        {overlays.map((o, k) => <path key={o.name} d={line(o.values, y)} fill="none" stroke={o.color ?? PALETTE[(k + 1) % 6]} strokeWidth={1.4} strokeDasharray={o.dashed ? "4 3" : undefined} />)}
        {levels.map((l, k) => (
          <g key={k}>
            <line x1={pad.l} x2={W - pad.r} y1={y(l.y)} y2={y(l.y)} stroke={l.color} strokeDasharray="5 4" />
            <text className="axis-text" x={pad.l + 4} y={y(l.y) - 4} style={{ fill: l.color }}>{l.label}</text>
          </g>
        ))}
        {markers.filter((m) => m.idx >= a && m.idx <= b).map((m, k) => <MarkerShape key={k} x={x(m.idx)} y={y(m.y)} kind={m.kind} />)}
        {focusIdx !== undefined && focusIdx >= a && focusIdx <= b && <line x1={x(focusIdx) + cw / 2} x2={x(focusIdx) + cw / 2} y1={pad.t} y2={plotBottom} stroke="var(--accent)" strokeDasharray="2 3" />}
        {lower.length > 0 && (
          <g>
            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={mainH} y2={mainH} />
            {lower.flatMap((s) => s.refLines ?? []).map((r, k) => (
              <g key={k}>
                <line x1={pad.l} x2={W - pad.r} y1={ly(r)} y2={ly(r)} stroke="var(--border-2)" strokeDasharray="3 3" />
                <text className="axis-text" x={W - pad.r + 6} y={ly(r) + 3.5}>{r}</text>
              </g>
            ))}
            {lower.map((s, k) => <path key={s.name} d={line(s.values, ly)} fill="none" stroke={s.color ?? PALETTE[(k + 2) % 6]} strokeWidth={1.3} />)}
          </g>
        )}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={height - 4} stroke="var(--border-2)" />}
      </svg>
      {hb && hover !== null && (
        <div className="chart-tip" style={{ left: Math.min(x(hover) + 14, W - 200), top: 30 }}>
          <div className="t">{fmtDate(hb.t)}</div>
          <div>O {fmtPrice(hb.o)} · H {fmtPrice(hb.h)}</div>
          <div>L {fmtPrice(hb.l)} · C {fmtPrice(hb.c)}</div>
          <div className="muted">Vol {Intl.NumberFormat(undefined, { notation: "compact" }).format(hb.v)}</div>
          {overlays.map((o) => Number.isFinite(o.values[hover]) && <div key={o.name}>{o.name}: {fmtPrice(o.values[hover])}</div>)}
          {lower.map((o) => Number.isFinite(o.values[hover]) && <div key={o.name}>{o.name}: {o.values[hover].toFixed(2)}</div>)}
        </div>
      )}
    </div>
  );
}

export function BarChart({ labels, values, height = 200, format = (v: number) => v.toFixed(2), color, highlight }: { labels: string[]; values: number[]; height?: number; format?: (v: number) => string; color?: (v: number, i: number) => string; highlight?: number }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 8, r: 56, t: 8, b: 24 };
  const f = values.filter(Number.isFinite);
  const lo = Math.min(0, ...f);
  const hi = Math.max(0, ...f);
  const span = hi - lo || 1;
  const y = (v: number) => pad.t + (1 - (v - lo) / span) * (height - pad.t - pad.b);
  const bw = (W - pad.l - pad.r) / Math.max(1, values.length);
  const every = Math.ceil(values.length / Math.max(1, Math.floor(W / 60)));
  return (
    <div className="chart" ref={ref}>
      <svg width={W} height={height} onMouseLeave={() => setHover(null)} role="img" aria-label="Bar chart">
        {niceTicks(lo, hi, 4).map((t) => (
          <g key={t}>
            <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} />
            <text className="axis-text" x={W - pad.r + 6} y={y(t) + 3.5}>{format(t)}</text>
          </g>
        ))}
        {values.map((v, i) => (
          <rect key={i} x={pad.l + i * bw + bw * 0.12} width={Math.max(1, bw * 0.76)} y={Math.min(y(v), y(0))} height={Math.abs(y(v) - y(0))}
            fill={color ? color(v, i) : v >= 0 ? "var(--pos)" : "var(--neg)"} opacity={highlight === undefined || highlight === i ? 0.85 : 0.35}
            onMouseEnter={() => setHover(i)} />
        ))}
        {labels.map((l, i) => i % every === 0 && <text key={i} className="axis-text" x={pad.l + i * bw + bw / 2} y={height - 7} textAnchor="middle">{l}</text>)}
      </svg>
      {hover !== null && <div className="chart-tip" style={{ left: Math.min(pad.l + hover * bw + 10, W - 140), top: 6 }}><div className="t">{labels[hover]}</div><b>{format(values[hover])}</b></div>}
    </div>
  );
}

export function Histogram({ bins, height = 200, format = (v: number) => v.toFixed(2), markers = [] }: { bins: { x0: number; x1: number; count: number }[]; height?: number; format?: (v: number) => string; markers?: { x: number; label: string; color?: string }[] }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  if (!bins.length) return <div className="empty">No data</div>;
  const pad = { l: 8, r: 8, t: 14, b: 24 };
  const lo = bins[0].x0;
  const hi = bins[bins.length - 1].x1;
  const max = Math.max(...bins.map((b) => b.count));
  const x = (v: number) => pad.l + ((v - lo) / (hi - lo || 1)) * (W - pad.l - pad.r);
  const y = (c: number) => pad.t + (1 - c / (max || 1)) * (height - pad.t - pad.b);
  return (
    <div className="chart" ref={ref}>
      <svg width={W} height={height} onMouseLeave={() => setHover(null)} role="img" aria-label="Histogram">
        {bins.map((b, i) => (
          <rect key={i} x={x(b.x0) + 0.5} width={Math.max(1, x(b.x1) - x(b.x0) - 1)} y={y(b.count)} height={y(0) - y(b.count)}
            fill={b.x1 <= 0 ? "var(--neg)" : b.x0 >= 0 ? "var(--pos)" : "var(--accent)"} opacity={0.75} onMouseEnter={() => setHover(i)} />
        ))}
        {niceTicks(lo, hi, 6).map((t) => <text key={t} className="axis-text" x={x(t)} y={height - 7} textAnchor="middle">{format(t)}</text>)}
        {markers.map((m, k) => (
          <g key={k}>
            <line x1={x(m.x)} x2={x(m.x)} y1={pad.t - 6} y2={height - pad.b} stroke={m.color ?? "var(--text)"} strokeDasharray="4 3" />
            <text className="axis-text" x={x(m.x) + 4} y={pad.t} style={{ fill: m.color ?? "var(--text)" }}>{m.label}</text>
          </g>
        ))}
      </svg>
      {hover !== null && <div className="chart-tip" style={{ left: Math.min(x(bins[hover].x0) + 10, W - 160), top: 4 }}>{format(bins[hover].x0)} → {format(bins[hover].x1)}: <b>{bins[hover].count}</b></div>}
    </div>
  );
}

export function Scatter({ points, height = 240, xLabel, yLabel, fit }: { points: [number, number][]; height?: number; xLabel?: string; yLabel?: string; fit?: { a: number; b: number } }) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const pad = { l: 40, r: 10, t: 10, b: 30 };
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [xl, xh] = [Math.min(...xs), Math.max(...xs)];
  const [yl, yh] = [Math.min(...ys), Math.max(...ys)];
  const x = (v: number) => pad.l + ((v - xl) / (xh - xl || 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - (v - yl) / (yh - yl || 1)) * (height - pad.t - pad.b);
  return (
    <div className="chart" ref={ref}>
      <svg width={W} height={height} role="img" aria-label="Scatter plot">
        <line className="grid-line" x1={pad.l} x2={W - pad.r} y1={height - pad.b} y2={height - pad.b} />
        <line className="grid-line" x1={pad.l} x2={pad.l} y1={pad.t} y2={height - pad.b} />
        {points.map((p, i) => <circle key={i} cx={x(p[0])} cy={y(p[1])} r={2.2} fill="var(--accent)" opacity={0.55} />)}
        {fit && <line x1={x(xl)} x2={x(xh)} y1={y(fit.a + fit.b * xl)} y2={y(fit.a + fit.b * xh)} stroke="var(--warn)" strokeWidth={1.5} />}
        {xLabel && <text className="axis-text" x={(W + pad.l) / 2} y={height - 6} textAnchor="middle">{xLabel}</text>}
        {yLabel && <text className="axis-text" x={12} y={height / 2} transform={`rotate(-90 12 ${height / 2})`} textAnchor="middle">{yLabel}</text>}
      </svg>
    </div>
  );
}

export function ChartCard({ title, sub, children, right }: { title: string; sub?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>{title}</h3>
          {sub && <div className="card-sub">{sub}</div>}
        </div>
        {right}
      </div>
      {children}
    </div>
  );
}
