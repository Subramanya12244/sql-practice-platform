/**
 * DataFrame column names the learner's code really produced, recorded from the last run the page already has (the Python debug
 * adapter's variables, or the data probe's final snapshots). Completion offers `df["col"]` / `df.col` from here, labelled
 * "from your last run". Nothing here guesses: when no run was recorded, there are no runtime columns.
 * Module memory only (shared by every editor on the page, gone on reload); no localStorage.
 */
import type { DebugVariable } from "../debug/types";
import type { DataProbeResult } from "../visual/dataframe";

/** Variable name to its column names. */
export type RuntimeColumnMap = Record<string, string[]>;

const MAX_VARS = 60;
const MAX_COLS = 200;
const store = new Map<string, { cols: RuntimeColumnMap; seq: number }>();
let seq = 0;

const IDENT = /^[A-Za-z_]\w*$/;

/** Replaces the recorded columns of one document (an empty map forgets it). */
export function setRuntimeColumns(docKey: string, cols: RuntimeColumnMap): void {
  const clean: RuntimeColumnMap = {};
  let n = 0;
  for (const [name, list] of Object.entries(cols ?? {})) {
    if (!IDENT.test(name) || !Array.isArray(list) || n >= MAX_VARS) continue;
    const uniq = [...new Set(list.filter((c): c is string => typeof c === "string" && c.length > 0))].slice(0, MAX_COLS);
    if (!uniq.length) continue;
    clean[name] = uniq;
    n++;
  }
  if (!n) { store.delete(docKey); return; }
  store.set(docKey, { cols: clean, seq: ++seq });
}

/** Forgets one document's columns, or all of them. */
export function clearRuntimeColumns(docKey?: string): void {
  if (docKey === undefined) store.clear();
  else store.delete(docKey);
}

/**
 * The recorded columns for `docKey`. Without a match (or without a key, as in CodeMirror, which does not know the page's
 * document key) the most recently recorded run is used; completion then only offers columns for variables the current code
 * assigns, so another document's names do not leak in by accident.
 */
export function getRuntimeColumns(docKey?: string): RuntimeColumnMap | null {
  if (docKey !== undefined) {
    const hit = store.get(docKey);
    if (hit) return hit.cols;
  }
  let best: { cols: RuntimeColumnMap; seq: number } | null = null;
  for (const v of store.values()) if (!best || v.seq > best.seq) best = v;
  return best?.cols ?? null;
}

/** Columns of every DataFrame among a debug step's variables (top level only). */
export function columnsFromVariables(vars: readonly DebugVariable[]): RuntimeColumnMap {
  const out: RuntimeColumnMap = {};
  for (const v of vars ?? []) {
    if (v?.data?.kind === "dataframe" && v.data.columns?.length) out[v.name] = [...v.data.columns];
  }
  return out;
}

/** Columns of the DataFrames the data probe saw at the end of the run (`finals`) and of named stage results. */
export function columnsFromProbe(probe: DataProbeResult | null | undefined): RuntimeColumnMap {
  const out: RuntimeColumnMap = {};
  if (!probe) return out;
  for (const st of probe.stages ?? []) {
    const o = st.output;
    if (st.assignedTo && o?.k === "df") out[st.assignedTo] = [...(o.colNames ?? o.cols ?? [])];
  }
  for (const [name, snap] of Object.entries(probe.finals ?? {})) {
    if (snap?.k === "df") out[name] = [...(snap.colNames ?? snap.cols ?? [])];
  }
  return out;
}
