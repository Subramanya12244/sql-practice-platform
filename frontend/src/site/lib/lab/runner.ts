/**
 * The one Phase 6 stage runner (contract: lib/lab/contract.ts).
 * Stages run in order. A stage is "passed" only when run() resolved within its timeout AND its validator returned ok.
 * The first failure stops the run: every later stage stays "idle" with blockedBy set and its run() is never called.
 */
import type { StageContext, StageDef, StageResult } from "./contract";
import { DEFAULT_STAGE_TIMEOUT_MS, RuntimeUnavailableError } from "./contract";

export interface RunOptions {
  runId?: string;
  signal?: AbortSignal;
  /** Called after each stage settles (and once with "running" before it starts). The UI renders these values. */
  onStage?: (r: StageResult) => void;
  now?: () => number;
}

class StageTimeout extends Error {}

export const idleResult = (stage: StageResult["stage"], blockedBy?: StageResult["stage"]): StageResult => ({
  stage,
  status: "idle",
  output: null,
  error: null,
  durationMs: 0,
  rows: null,
  report: null,
  ...(blockedBy ? { blockedBy } : {}),
});

const schemaOf = (runId: string) => `run_${runId.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 24) || "x"}`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function runPipeline(stages: StageDef<any, any>[], input: unknown, opts: RunOptions = {}): Promise<StageResult[]> {
  const now = opts.now ?? (() => performance.now());
  const runId = opts.runId ?? Math.random().toString(36).slice(2, 10);
  const ctrl = new AbortController();
  opts.signal?.addEventListener("abort", () => ctrl.abort(), { once: true });
  const ctx: StageContext = { runId, schema: schemaOf(runId), signal: ctrl.signal };

  const results: StageResult[] = stages.map((s) => idleResult(s.id));
  let value: unknown = input;
  for (let i = 0; i < stages.length; i++) {
    const s = stages[i];
    if (ctrl.signal.aborted) {
      for (let j = i; j < stages.length; j++) results[j] = idleResult(stages[j].id, i > 0 ? stages[i - 1].id : undefined);
      break;
    }
    opts.onStage?.({ ...idleResult(s.id), status: "running" });
    const t0 = now();
    let res: StageResult;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const out = await Promise.race([
        s.run(value, ctx),
        new Promise<never>((_, rej) => {
          timer = setTimeout(() => rej(new StageTimeout(`Stage "${s.id}" took longer than ${(s.timeoutMs ?? DEFAULT_STAGE_TIMEOUT_MS) / 1000}s and was stopped.`)), s.timeoutMs ?? DEFAULT_STAGE_TIMEOUT_MS);
        }),
      ]);
      const report = s.validator.check(out);
      const rows = s.rowsOf ? s.rowsOf(out) : null;
      res = {
        stage: s.id,
        status: report.ok ? "passed" : "failed",
        output: out,
        error: report.ok ? null : { phase: "check", message: report.checks.filter((c) => !c.ok).map((c) => `${c.label}: expected ${c.expected}, got ${c.actual}`).join("; ") },
        durationMs: now() - t0,
        rows,
        report,
      };
      value = out;
    } catch (err) {
      if (err instanceof StageTimeout) ctrl.abort();
      const runtime = err instanceof RuntimeUnavailableError;
      res = {
        stage: s.id,
        status: "failed",
        output: null,
        error: { phase: runtime ? "runtime" : "code", message: err instanceof Error ? err.message : String(err), ...(err instanceof StageTimeout ? { kind: "timeout" } : typeof (err as { kind?: unknown } | null)?.kind === "string" ? { kind: (err as { kind: string }).kind } : {}) },
        durationMs: now() - t0,
        rows: null,
        report: null,
      };
    } finally {
      clearTimeout(timer);
    }
    results[i] = res;
    opts.onStage?.(res);
    if (res.status !== "passed") {
      for (let j = i + 1; j < stages.length; j++) results[j] = idleResult(stages[j].id, s.id);
      break;
    }
  }
  return results;
}
