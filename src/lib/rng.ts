/** Deterministic PRNG (mulberry32). Same seed => same sequence, so synthetic data is reproducible. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Rng = () => number;

/** Standard normal via Box–Muller. */
export function normal(rng: Rng): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Student-t-ish fat tails: normal scaled by a random chi factor (df ~ 4). */
export function fatTail(rng: Rng, df = 4): number {
  let chi = 0;
  for (let i = 0; i < df; i++) {
    const z = normal(rng);
    chi += z * z;
  }
  return normal(rng) / Math.sqrt(chi / df) / Math.sqrt(df / (df - 2));
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
