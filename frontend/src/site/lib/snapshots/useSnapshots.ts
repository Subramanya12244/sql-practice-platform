/**
 * `useSnapshots(ctx)`: the editor workbench calls this once per mounted editor so local history records itself
 * (docs/editor-debug/briefs/E7_SCHEMA_HISTORY.md). It observes `ctx.source`: an automatic snapshot after 4 s without typing, a
 * safety snapshot before a change that removes more than half of the text. Switching `docKey` (or language) records the pending
 * text of the previous document first. Small on purpose: it sits in the workbench chunk; the History panel itself is lazy.
 *
 *   const history = useSnapshots({ docKey: ctx.docKey, language: ctx.language, source: ctx.source });
 *   // before a page reset, optional (a reset to short starter code is also caught automatically):
 *   history.protect("Before reset");
 */
import { useCallback, useEffect, useRef } from "react";
import type { ToolContext } from "../editorTools/types";
import { SnapshotRecorder, snapshots, type SnapshotStore } from "./store";

export interface UseSnapshotsOptions {
  /** False pauses recording (e.g. a read-only solution view). Default true. */
  enabled?: boolean;
  /** Tests: another store. */
  store?: SnapshotStore;
}

export function useSnapshots(ctx: Pick<ToolContext, "docKey" | "language" | "source">, opts: UseSnapshotsOptions = {}) {
  const { docKey, language, source } = ctx;
  const enabled = opts.enabled ?? true;
  const store = opts.store ?? snapshots;
  const recorder = useRef<SnapshotRecorder | null>(null);
  const latestSource = useRef(source);
  latestSource.current = source;

  useEffect(() => {
    if (!enabled || !docKey) return;
    const r = new SnapshotRecorder(store, { docKey, language });
    r.observe(latestSource.current); // baseline
    recorder.current = r;
    return () => {
      r.dispose();
      if (recorder.current === r) recorder.current = null;
    };
  }, [docKey, language, enabled, store]);

  useEffect(() => {
    recorder.current?.observe(source);
  }, [source]);

  /** Safety snapshot of the current text now (before a reset or another page action that replaces the text). */
  const protect = useCallback((reason = "Before a page action") => recorder.current?.protect(reason, latestSource.current), []);
  /** Record pending changes now instead of waiting for the 4 s pause. */
  const flush = useCallback(() => recorder.current?.flush(), []);
  return { protect, flush };
}
