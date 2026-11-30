import { useSyncExternalStore } from "react";
import type { Dataset } from "../types";
import { SYNTH_SPECS, generateSynthetic, generatePair } from "./synthetic";

/**
 * Central dataset registry. Synthetic datasets are generated deterministically on first use.
 * User datasets (fetched or uploaded) are cached in localStorage so they survive reloads.
 */
const USER_KEY = "quantlab.datasets.v1";
let builtIn: Dataset[] | null = null;
let user: Dataset[] = loadUser();
let version = 0;
const listeners = new Set<() => void>();

function loadUser(): Dataset[] {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as Dataset[]) : [];
  } catch {
    return [];
  }
}

let lastSaveError: string | null = null;
function persist() {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    lastSaveError = null;
  } catch {
    lastSaveError = "Browser storage is full — this dataset is available for this session only.";
  }
}
export const getSaveError = () => lastSaveError;

function emit() {
  version++;
  listeners.forEach((l) => l());
}

export function builtInDatasets(): Dataset[] {
  if (!builtIn) {
    builtIn = [...SYNTH_SPECS.map(generateSynthetic), ...generatePair(2024, true), ...generatePair(99, false)];
  }
  return builtIn;
}

export function allDatasets(): Dataset[] {
  return [...builtInDatasets(), ...user];
}

export function getDataset(id: string): Dataset | undefined {
  return allDatasets().find((d) => d.id === id);
}

export function addDataset(ds: Dataset) {
  user = [...user.filter((d) => d.id !== ds.id), ds];
  persist();
  emit();
}

export function removeDataset(id: string) {
  user = user.filter((d) => d.id !== id);
  persist();
  emit();
}

export function isUserDataset(id: string) {
  return user.some((d) => d.id === id);
}

export function useDatasets(): Dataset[] {
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => version,
  );
  return allDatasets();
}

/** Bars per year estimated from the calendar span of the data (works for 24/7 and weekday data). */
export function barsPerYear(ds: Dataset | { bars: { t: number }[] }): number {
  const b = ds.bars;
  if (b.length < 3) return 252;
  const years = (b[b.length - 1].t - b[0].t) / (365.25 * 86_400_000);
  return years > 0 ? (b.length - 1) / years : 252;
}

export const DEFAULT_DATASET = "syn-coin";
