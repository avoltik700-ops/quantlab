export const pct = (x: number, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : "—");
export const spct = (x: number, d = 1) => (Number.isFinite(x) ? `${x >= 0 ? "+" : ""}${(x * 100).toFixed(d)}%` : "—");
export const num = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : x === Infinity ? "∞" : "—");
export const money = (x: number, d = 0) =>
  Number.isFinite(x) ? x.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: d, minimumFractionDigits: d }) : "—";
export const price = (x: number) =>
  !Number.isFinite(x) ? "—" : x >= 1000 ? x.toLocaleString(undefined, { maximumFractionDigits: 2 }) : x >= 1 ? x.toFixed(2) : x.toPrecision(4);
export const compact = (x: number) => (Number.isFinite(x) ? Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(x) : "—");
export const date = (t: number) => new Date(t).toISOString().slice(0, 10);
export const datetime = (t: number) => new Date(t).toISOString().slice(0, 16).replace("T", " ");
export const tone = (x: number) => (x > 0 ? "pos" : x < 0 ? "neg" : "");
