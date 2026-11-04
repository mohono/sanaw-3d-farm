import * as THREE from "three";

// The tour starts only once the farm is wholly there: every file loaded, every part mounted, and
// every material compiled, so the first flight never stutters. This is where the loading stands;
// the gate in the scene (LoadGate) moves it on, the overlay (Loader) shows it.

export type Phase = "loading" | "warming" | "ready";

const listeners = new Set<() => void>();

export const loading = {
  phase: "loading" as Phase,
  /** 0 to 1 over the whole wait */
  progress: 0,
  /** files the loaders have asked for, and finished */
  items: { loaded: 0, total: 0, at: 0 },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  set(phase: Phase, progress: number) {
    this.phase = phase;
    this.progress = Math.max(this.progress, Math.min(progress, 1));
    listeners.forEach((l) => l());
  },
};

// count every file three's loaders fetch, from the first import on
const m = THREE.DefaultLoadingManager;
const prevStart = m.onStart, prevProgress = m.onProgress;
m.onStart = (url, loaded, total) => {
  Object.assign(loading.items, { loaded, total, at: performance.now() });
  prevStart?.(url, loaded, total);
};
m.onProgress = (url, loaded, total) => {
  Object.assign(loading.items, { loaded, total, at: performance.now() });
  if (loading.phase === "loading") loading.set("loading", total ? (loaded / total) * 0.55 : 0);
  prevProgress?.(url, loaded, total);
};

if (import.meta.env.DEV) Object.assign(window, { __loading: loading });
