/**
 * Visual Notes viewer preferences (local only, VN_KEYS.prefs) and a tiny localStorage-backed store used by prefs, recent and
 * downloads. Server render and blocked storage see the default value; the stores never throw.
 */
import { useSyncExternalStore } from "react";
import { DEFAULT_VN_PREFS, VN_KEYS, type PaperStyle, type VnPrefs } from "./types";

const CHANGE = "vnotes-store";

export interface LocalStore<T> {
  get(): T;
  set(next: T): void;
  subscribe(cb: () => void): () => void;
}

/** One JSON value under `key`. `parse` validates (returns null for anything unusable, which falls back to `empty`). */
export function createLocalStore<T>(key: string, parse: (raw: unknown) => T | null, empty: T): LocalStore<T> {
  let cacheRaw: string | null | undefined;
  let cacheVal: T = empty;
  let memory: string | null = null; // used when storage is blocked
  const readRaw = (): string | null => {
    try { return window.localStorage.getItem(key); } catch { return memory; }
  };
  const get = (): T => {
    if (typeof window === "undefined") return empty;
    const raw = readRaw();
    if (raw === cacheRaw) return cacheVal;
    cacheRaw = raw;
    let val: T | null = null;
    if (raw) { try { val = parse(JSON.parse(raw)); } catch { val = null; } }
    cacheVal = val ?? empty;
    return cacheVal;
  };
  const set = (next: T) => {
    if (typeof window === "undefined") return;
    const raw = JSON.stringify(next);
    try { window.localStorage.setItem(key, raw); } catch { memory = raw; }
    window.dispatchEvent(new CustomEvent(CHANGE, { detail: key }));
  };
  const subscribe = (cb: () => void) => {
    if (typeof window === "undefined") return () => {};
    const onChange = (e: Event) => { if ((e as CustomEvent).detail === key) cb(); };
    const onStorage = (e: StorageEvent) => { if (e.key === key || e.key === null) cb(); };
    window.addEventListener(CHANGE, onChange);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(CHANGE, onChange); window.removeEventListener("storage", onStorage); };
  };
  return { get, set, subscribe };
}

export function useLocalStore<T>(store: LocalStore<T>, empty: T): T {
  return useSyncExternalStore(store.subscribe, store.get, () => empty);
}

export const PAPER_STYLES: readonly PaperStyle[] = ["plain", "ruled", "dotted", "grid"];
export const VN_SPEEDS: readonly VnPrefs["speed"][] = [0.5, 1, 1.5, 2];

/** Validate stored prefs field by field: a damaged field falls back to its default, the rest is kept. */
export function parsePrefs(raw: unknown): VnPrefs | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<VnPrefs>;
  if (r.version !== 1) return null;
  return {
    version: 1,
    paper: PAPER_STYLES.includes(r.paper as PaperStyle) ? (r.paper as PaperStyle) : DEFAULT_VN_PREFS.paper,
    autoplay: typeof r.autoplay === "boolean" ? r.autoplay : DEFAULT_VN_PREFS.autoplay,
    speed: VN_SPEEDS.includes(r.speed as VnPrefs["speed"]) ? (r.speed as VnPrefs["speed"]) : DEFAULT_VN_PREFS.speed,
  };
}

export const prefsStore = createLocalStore<VnPrefs>(VN_KEYS.prefs, parsePrefs, DEFAULT_VN_PREFS);
export const readPrefs = (): VnPrefs => prefsStore.get();
export const writePrefs = (patch: Partial<Omit<VnPrefs, "version">>): void => prefsStore.set({ ...prefsStore.get(), ...patch, version: 1 });
export const useVnPrefs = (): VnPrefs => useLocalStore(prefsStore, DEFAULT_VN_PREFS);
