/**
 * Loads the CodeMirror 6 adapter (lib/editor/cm, its own lazy chunk) on demand: for touch devices, for `?editor=codemirror`, and on
 * desktop when Monaco's CDN fails (better than the plain textarea, which stays the last resort).
 */
import { useCallback, useEffect, useState } from "react";

export type CmModule = typeof import("./cm/CmEditor");
type Loader = () => Promise<CmModule>;

const defaultLoader: Loader = () => import("./cm/CmEditor");
let loader: Loader = defaultLoader;
let loaded: CmModule | null = null;
let inflight: Promise<CmModule> | null = null;

/** Tests only: replace the chunk import (pass null to restore). Forgets the cached module. */
export function setCodeMirrorLoaderForTest(fn: Loader | null) {
  loader = fn ?? defaultLoader;
  loaded = null;
  inflight = null;
}

export function loadCodeMirror(): Promise<CmModule> {
  if (loaded) return Promise.resolve(loaded);
  if (!inflight) {
    const p = loader().then((m) => { loaded = m; return m; });
    inflight = p;
    const forget = () => { if (inflight === p) inflight = null; };
    p.then(forget, forget);
  }
  return inflight;
}

export type CmStatus = "idle" | "loading" | "ready" | "failed";

/** The CodeMirror module for one editor. Does nothing while `enabled` is false (Monaco devices never download it). */
export function useCodeMirrorLoad(enabled: boolean): { status: CmStatus; mod: CmModule | null; retry: () => void } {
  const [state, setState] = useState<{ status: CmStatus; mod: CmModule | null }>(() => (loaded ? { status: "ready", mod: loaded } : { status: "idle", mod: null }));
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    if (loaded) { setState({ status: "ready", mod: loaded }); return; }
    let live = true;
    setState({ status: "loading", mod: null });
    loadCodeMirror().then((m) => { if (live) setState({ status: "ready", mod: m }); }, () => { if (live) setState({ status: "failed", mod: null }); });
    return () => { live = false; };
  }, [enabled, round]);
  const retry = useCallback(() => setRound((n) => n + 1), []);
  return { ...state, status: enabled ? (state.status === "idle" ? "loading" : state.status) : "idle", retry };
}
