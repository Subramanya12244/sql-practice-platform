/**
 * Breakpoints (Python) / inspection checkpoints (SQL) for one document, kept in memory only: no storage key is added, and the
 * list survives closing and reopening the Debug Studio until the page is left. The editor draws them through the optional
 * `setGutterMarks` and reports gutter clicks through `onGutterToggle`; F9 toggling is wired by the shell (it owns the keys).
 * Every change is sent to the session so the adapter navigates with the current list.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { DebugBreakpoint } from "../../lib/debug/types";
import type { EditorApi, GutterMarkKind } from "../../lib/editor/api";

/** docKey → breakpoints. Module memory: shared by every studio instance on the page, gone on reload. */
const store = new Map<string, DebugBreakpoint[]>();

/** Tests: forget every document's breakpoints. */
export function clearBreakpointMemory() { store.clear(); }

/** The glyph a breakpoint draws as. A disabled one stays visible so the learner can see and re-enable it. */
export function markKind(bp: DebugBreakpoint): GutterMarkKind {
  if (!bp.enabled) return "disabled";
  if (bp.logMessage) return "logpoint";
  if (bp.condition || (bp.hitCount ?? 1) > 1) return "conditional";
  return "breakpoint";
}

export interface UseBreakpointsOptions {
  /** Identifies the document (or the workspace, for multi-file Python). */
  docKey: string;
  editorApi: EditorApi | null;
  /** Python multi-file: the file shown in the editor. Breakpoints are tagged with it and only its own are drawn. */
  activeFile?: string;
  /** `capabilities.breakpoints`: when false the gutter is not listened to and nothing is drawn. */
  enabled: boolean;
  /** Called with the full list after every change (the shell forwards it to `session.setBreakpoints`). */
  onChange?: (list: DebugBreakpoint[]) => void;
}

export interface BreakpointsHandle {
  list: DebugBreakpoint[];
  /** Breakpoints of the shown file (what the gutter draws). */
  shown: DebugBreakpoint[];
  toggle(line: number): void;
  update(id: string, patch: Partial<Omit<DebugBreakpoint, "id">>): void;
  remove(id: string): void;
  clear(): void;
}

let seq = 0;

export function useBreakpoints({ docKey, editorApi, activeFile, enabled, onChange }: UseBreakpointsOptions): BreakpointsHandle {
  const [list, setList] = useState<DebugBreakpoint[]>(() => store.get(docKey) ?? []);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const listRef = useRef(list);
  listRef.current = list;

  // Another document: load its list from memory.
  useEffect(() => { setList(store.get(docKey) ?? []); }, [docKey]);

  const commit = useCallback((next: DebugBreakpoint[]) => {
    store.set(docKey, next);
    listRef.current = next;
    setList(next);
    onChangeRef.current?.(next);
  }, [docKey]);

  const inShownFile = useCallback((bp: DebugBreakpoint) => !activeFile || !bp.file || bp.file === activeFile, [activeFile]);

  const toggle = useCallback((line: number) => {
    if (!Number.isFinite(line) || line < 1) return;
    const cur = listRef.current;
    const hit = cur.find((b) => b.line === line && inShownFile(b));
    if (hit) commit(cur.filter((b) => b !== hit));
    else commit([...cur, { id: `bp${++seq}`, line, enabled: true, ...(activeFile ? { file: activeFile } : {}) }].sort((a, b) => (a.file ?? "").localeCompare(b.file ?? "") || a.line - b.line));
  }, [activeFile, commit, inShownFile]);

  const update = useCallback((id: string, patch: Partial<Omit<DebugBreakpoint, "id">>) => {
    commit(listRef.current.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  }, [commit]);
  const remove = useCallback((id: string) => commit(listRef.current.filter((b) => b.id !== id)), [commit]);
  const clear = useCallback(() => commit([]), [commit]);

  const shown = list.filter(inShownFile);

  // Draw the shown file's breakpoints. Called even with an empty list once the adapter supports breakpoints: that turns the
  // breakpoint gutter on, so the learner has something to click. The shell clears the marks when it closes.
  const marksKey = shown.map((b) => `${b.line}:${markKind(b)}`).join(",");
  useEffect(() => {
    if (!enabled || !editorApi?.setGutterMarks) return;
    editorApi.setGutterMarks(marksKey ? marksKey.split(",").map((s) => { const [line, kind] = s.split(":"); return { line: Number(line), kind: kind as GutterMarkKind }; }) : []);
  }, [editorApi, enabled, marksKey]);

  // Gutter clicks / taps toggle a breakpoint on that line.
  useEffect(() => {
    if (!enabled || !editorApi?.onGutterToggle) return;
    return editorApi.onGutterToggle((line) => toggle(line));
  }, [editorApi, enabled, toggle]);

  return { list, shown, toggle, update, remove, clear };
}
