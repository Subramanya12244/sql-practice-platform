/**
 * The learner's real run as the visualizer last saw it, keyed by the SQL text. The host (VizViewClassic) publishes it after its one run of
 * the learner's query; the question page's "Explain visually" panel (ClassicExplainPanel) reads it, so "Why did this output happen?"
 * answers from the real result instead of "Run your code first" (audit: QuestionPage.tsx:333 passed no run data).
 * A plain module store: no React, no storage, nothing persisted. Rows are a capped sample (the host already caps them).
 */
export interface VizRun {
  ok: boolean;
  columns?: string[];
  rows?: unknown[][];
  rowCount?: number;
  error?: string;
}

const norm = (sql: string) => sql.trim().replace(/;\s*$/, "").replace(/\s+/g, " ");
let last: { key: string; run: VizRun } | null = null;
const listeners = new Set<() => void>();

export function publishVizRun(sql: string, run: VizRun): void {
  last = { key: norm(sql), run: { ...run, rows: run.rows?.slice(0, 20) } };
  listeners.forEach((l) => l());
}

/** The published run for `sql`, or undefined when the visualizer has not run that exact text. */
export function vizRunFor(sql: string): VizRun | undefined {
  return last && last.key === norm(sql) ? last.run : undefined;
}

export function subscribeVizRun(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** Test helper. */
export function resetVizRun(): void {
  last = null;
  listeners.forEach((l) => l());
}
