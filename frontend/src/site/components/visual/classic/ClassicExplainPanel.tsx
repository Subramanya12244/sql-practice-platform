/**
 * The question page's "Explain visually" panel, fed with the learner's real run. It wraps the shared ExplainPanel and fills `ctx.run`
 * from, in order: the visualizer's own run of this exact SQL (vizResult.ts), then the execution-history record (ok and row count only).
 * Nothing is invented: when neither exists, `run` stays undefined and ExplainPanel says so.
 */
import { useSyncExternalStore } from "react";
import { ExplainPanel } from "../ExplainPanel";
import type { ExplainContext } from "../../../lib/visual/explain";
import { subscribeVizRun, vizRunFor } from "./vizResult";

export function ClassicExplainPanel({ ctx, exec }: { ctx: ExplainContext; exec?: { ok: boolean; rows?: number } }) {
  const run = useSyncExternalStore(subscribeVizRun, () => vizRunFor(ctx.code), () => undefined);
  const fromExec = exec ? { ok: exec.ok, rowCount: exec.rows } : undefined;
  return <ExplainPanel ctx={{ ...ctx, run: run ?? ctx.run ?? fromExec }} />;
}
