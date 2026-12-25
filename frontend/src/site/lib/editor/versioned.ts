/**
 * Version-checked diagnostics publishing (docs/editor-debug/ARCHITECTURE.md §Diagnostics). A source that computes diagnostics
 * asynchronously (a parser, a PREPARE check, a debug run) records the editor's version when it starts; by the time it answers the
 * learner may have typed, so its offsets would point at the wrong characters. `publishIfCurrent` drops such a stale answer.
 *
 * Pure module (no engine import).
 */
import type { EditorApi, EditorDiagnostic } from "./api";

/**
 * Publish `list` for `owner` only if the editor's text is still at `version`. Each diagnostic is stamped with that version (so a
 * quick fix can be refused later if the text moves on). Returns true when published. An editor without `getVersion` cannot be
 * checked and is always published to (older adapters, test doubles).
 */
export function publishIfCurrent(api: EditorApi, owner: string, list: EditorDiagnostic[], version: number): boolean {
  const now = api.getVersion?.();
  if (now !== undefined && now !== version) return false;
  api.setDiagnostics(owner, list.map((d) => (d.version === version ? d : { ...d, version })));
  return true;
}
