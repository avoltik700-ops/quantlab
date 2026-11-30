import { useMemo } from "react";
import { STRATEGIES, defaultParams, getStrategy } from "../lib/strategies/library";
import type { StrategyRef } from "../lib/validation";
import type { BacktestConfig } from "../lib/backtest/engine";
import { DEFAULT_CONFIG } from "../lib/backtest/engine";
import { getDataset } from "../lib/data/registry";
import { date } from "../lib/format";
import { useApp, setState, getState } from "../store/store";
import { DatasetInfo, DatasetSelect, Field, NumberInput, ParamControls } from "./ui";

/** Shared lab setup used by the Backtesting Lab and Validation Lab. */
export interface LabSetup {
  datasetId: string;
  ref: StrategyRef;
  config: BacktestConfig;
  range: { startPct: number; endPct: number };
}

export function defaultSetup(): LabSetup {
  const s = getState().settings;
  return {
    datasetId: "syn-coin",
    ref: { kind: "library", id: "trend_ma", params: defaultParams(STRATEGIES[0]) },
    config: { ...DEFAULT_CONFIG, feeBps: s.defaultFeeBps, slippageBps: s.defaultSlippageBps, riskFreePct: s.riskFreePct },
    range: { startPct: 0, endPct: 100 },
  };
}

export function useLabSetup(): [LabSetup, (s: LabSetup) => void] {
  const stored = useApp((s) => (s.context as any).labSetup as LabSetup | undefined);
  const setup = stored && getDataset(stored.datasetId) ? stored : defaultSetup();
  const set = (n: LabSetup) => setState((s) => ({ ...s, context: { ...s.context, labSetup: n } as any }));
  return [setup, set];
}

export function rangeIdx(n: number, r: LabSetup["range"]) {
  const start = Math.max(1, Math.floor((r.startPct / 100) * (n - 1)));
  const end = Math.max(start + 2, Math.min(n - 1, Math.round((r.endPct / 100) * (n - 1))));
  return { start, end };
}

export function strategyLabel(ref: StrategyRef) {
  if (ref.kind === "rules") return `Custom: ${ref.rules.name}`;
  const d = getStrategy(ref.id);
  const p = Object.entries(ref.params).map(([k, v]) => `${k}=${v}`).join(", ");
  return `${d?.name ?? ref.id}${p ? ` (${p})` : ""}`;
}

export function StrategyPicker({ setup, onChange, libraryOnly }: { setup: LabSetup; onChange: (s: LabSetup) => void; libraryOnly?: boolean }) {
  const rules = useApp((s) => s.ruleStrategies);
  const value = setup.ref.kind === "library" ? `lib:${setup.ref.id}` : `rs:${setup.ref.rules.id}`;
  const def = setup.ref.kind === "library" ? getStrategy(setup.ref.id) : undefined;
  return (
    <>
      <Field label="Strategy">
        <select
          className="select"
          value={value}
          onChange={(e) => {
            const v = e.target.value;
            if (v.startsWith("lib:")) {
              const d = getStrategy(v.slice(4))!;
              onChange({ ...setup, ref: { kind: "library", id: d.id, params: defaultParams(d) }, config: { ...setup.config, ...(d.suggestedConfig ?? {}) } });
            } else {
              const r = rules.find((x) => x.id === v.slice(3));
              if (r) onChange({ ...setup, ref: { kind: "rules", rules: r } });
            }
          }}
        >
          <optgroup label="Strategy library">
            {STRATEGIES.map((s) => <option key={s.id} value={`lib:${s.id}`}>{s.name}</option>)}
          </optgroup>
          {!libraryOnly && rules.length > 0 && (
            <optgroup label="My rule strategies (Strategy Builder)">
              {rules.map((r) => <option key={r.id} value={`rs:${r.id}`}>{r.name}</option>)}
            </optgroup>
          )}
        </select>
      </Field>
      {def && (
        <div className="mt-s">
          <ParamControls specs={def.params} values={setup.ref.kind === "library" ? setup.ref.params : {}} onChange={(p) => onChange({ ...setup, ref: { kind: "library", id: def.id, params: p } })} />
        </div>
      )}
      {setup.ref.kind === "rules" && <div className="muted small mt-s">Rules are edited in the Strategy Builder.</div>}
    </>
  );
}

export function DataPicker({ setup, onChange }: { setup: LabSetup; onChange: (s: LabSetup) => void }) {
  const ds = getDataset(setup.datasetId)!;
  const { start, end } = rangeIdx(ds.bars.length, setup.range);
  return (
    <>
      <Field label="Dataset (asset · market · source)">
        <DatasetSelect value={setup.datasetId} onChange={(id) => onChange({ ...setup, datasetId: id, range: { startPct: 0, endPct: 100 } })} />
      </Field>
      <div className="mt-s"><DatasetInfo ds={ds} /></div>
      <div className="form-grid mt-s">
        <Field label="Start" hint={date(ds.bars[start].t)}>
          <input type="range" min={0} max={95} value={setup.range.startPct} onChange={(e) => onChange({ ...setup, range: { ...setup.range, startPct: Math.min(Number(e.target.value), setup.range.endPct - 5) } })} />
        </Field>
        <Field label="End" hint={date(ds.bars[end].t)}>
          <input type="range" min={5} max={100} value={setup.range.endPct} onChange={(e) => onChange({ ...setup, range: { ...setup.range, endPct: Math.max(Number(e.target.value), setup.range.startPct + 5) } })} />
        </Field>
      </div>
    </>
  );
}

export function ExecutionConfig({ cfg, onChange }: { cfg: BacktestConfig; onChange: (c: BacktestConfig) => void }) {
  const set = <K extends keyof BacktestConfig>(k: K, v: BacktestConfig[K]) => onChange({ ...cfg, [k]: v });
  const levWarn = useMemo(() => cfg.maxAllocationPct / 100 > cfg.maxLeverage, [cfg]);
  return (
    <>
      <div className="section-label">Capital & sizing</div>
      <div className="form-grid">
        <Field label="Initial capital ($)"><NumberInput value={cfg.initialCapital} min={100} step={1000} onChange={(v) => set("initialCapital", v)} /></Field>
        <Field label="Position sizing">
          <select className="select" value={cfg.sizing} onChange={(e) => set("sizing", e.target.value as any)}>
            <option value="percent_equity">% of equity</option>
            <option value="risk_per_trade">Risk per trade (needs stop)</option>
            <option value="vol_target">Volatility target</option>
          </select>
        </Field>
        {cfg.sizing === "percent_equity" && <Field label="Allocation % of equity"><NumberInput value={cfg.allocationPct} min={1} max={1000} onChange={(v) => set("allocationPct", v)} /></Field>}
        {cfg.sizing === "risk_per_trade" && <Field label="Risk per trade %"><NumberInput value={cfg.riskPct} min={0.05} max={20} step={0.25} onChange={(v) => set("riskPct", v)} /></Field>}
        {cfg.sizing === "vol_target" && (
          <>
            <Field label="Target vol % (ann.)"><NumberInput value={cfg.volTargetPct} min={1} max={100} onChange={(v) => set("volTargetPct", v)} /></Field>
            <Field label="Vol lookback (bars)"><NumberInput value={cfg.volLookback} min={5} max={250} onChange={(v) => set("volLookback", Math.round(v))} /></Field>
          </>
        )}
        <Field label="Max allocation %"><NumberInput value={cfg.maxAllocationPct} min={1} max={1000} onChange={(v) => set("maxAllocationPct", v)} /></Field>
        <Field label="Max leverage ×"><NumberInput value={cfg.maxLeverage} min={0.1} max={10} step={0.5} onChange={(v) => set("maxLeverage", v)} /></Field>
      </div>
      {levWarn && <div className="tiny warn-t mt-s">Max allocation above {cfg.maxLeverage * 100}% is capped by leverage.</div>}
      <div className="row mt-s">
        <label className="check"><input type="checkbox" checked={cfg.allowShort} onChange={(e) => set("allowShort", e.target.checked)} /> Allow shorts</label>
        <label className="check"><input type="checkbox" checked={cfg.reinvest} onChange={(e) => set("reinvest", e.target.checked)} /> Reinvest profits</label>
      </div>

      <div className="section-label">Risk exits</div>
      <div className="form-grid">
        <Field label="Stop-loss">
          <select className="select" value={cfg.stopType} onChange={(e) => set("stopType", e.target.value as any)}>
            <option value="none">None</option>
            <option value="percent">% from entry</option>
            <option value="atr">× ATR</option>
          </select>
        </Field>
        <Field label={cfg.stopType === "atr" ? "Stop (ATR multiple)" : "Stop %"}><NumberInput value={cfg.stopValue} min={0.1} max={50} step={0.5} onChange={(v) => set("stopValue", v)} /></Field>
        <Field label="Take-profit">
          <select className="select" value={cfg.takeProfitType} onChange={(e) => set("takeProfitType", e.target.value as any)}>
            <option value="none">None</option>
            <option value="percent">% from entry</option>
            <option value="atr">× ATR</option>
            <option value="rr">× risk (R multiple)</option>
          </select>
        </Field>
        <Field label="Take-profit value"><NumberInput value={cfg.takeProfitValue} min={0.1} max={100} step={0.5} onChange={(v) => set("takeProfitValue", v)} /></Field>
        {(cfg.stopType === "atr" || cfg.takeProfitType === "atr") && <Field label="ATR period"><NumberInput value={cfg.atrPeriod} min={2} max={100} onChange={(v) => set("atrPeriod", Math.round(v))} /></Field>}
      </div>

      <div className="section-label">Costs & execution</div>
      <div className="form-grid">
        <Field label="Fee (bps per side)" hint={`${(cfg.feeBps / 100).toFixed(2)}%`}><NumberInput value={cfg.feeBps} min={0} max={200} onChange={(v) => set("feeBps", v)} /></Field>
        <Field label="Slippage (bps per side)"><NumberInput value={cfg.slippageBps} min={0} max={200} onChange={(v) => set("slippageBps", v)} /></Field>
        <Field label="Borrow / margin rate % p.a."><NumberInput value={cfg.borrowRateAnnualPct} min={0} max={50} step={0.5} onChange={(v) => set("borrowRateAnnualPct", v)} /></Field>
        <Field label="Risk-free rate % (Sharpe)"><NumberInput value={cfg.riskFreePct} min={0} max={20} step={0.25} onChange={(v) => set("riskFreePct", v)} /></Field>
        <Field label="Order execution">
          <select className="select" value={cfg.exec} onChange={(e) => set("exec", e.target.value as any)}>
            <option value="next_open">Next bar open (default)</option>
            <option value="next_close">Next bar close (extra delay)</option>
          </select>
        </Field>
      </div>
    </>
  );
}
