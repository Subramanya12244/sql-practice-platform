/**
 * SQL Visualizer: the one SQL visualizer for every page outside the question page (/query-visualizer, business scenarios, the labs and
 * the exercise workspace). It wraps the question engine (VizViewClassic: parse-tree read, one derived query per step, CTE, subquery and
 * set-operation steps, data-changing statements refused before anything runs) so every surface shows the same steps and the same two
 * views: "How SQL defines it" (logical steps) and "How PostgreSQL ran it" (the plan).
 *
 * It works on any dataset the browser database knows: a built-in id (the six playground datasets) is registered here, so a page with no
 * question context (a share link, a preset) needs nothing else; a lab's or a custom dataset is registered by its page, as before.
 * The engine is loaded on first render, so pages that mount this stay light.
 */
import { Suspense, lazy } from "react";
import { Loader2 } from "lucide-react";
import { registerDataset } from "../lib/browserDb";
import { isShareDataset } from "../lib/vizShareLink";
import type { VizSummary } from "./VizViewClassic";

const Engine = lazy(() => import("./VizViewClassic").then((m) => ({ default: m.VizViewClassic })));

export type SqlVisualizerView = "logical" | "plan";
export type { VizSummary };

export interface SqlVisualizerProps {
  sql: string;
  /** Browser-database id: northwind, a built-in (hr, sales, ecommerce, banking, inventory) or one the page registered. */
  dataset?: string;
  /** "logical" opens How SQL defines it; "plan" opens How PostgreSQL ran it. */
  defaultView?: SqlVisualizerView;
  /** 0-based step to open on (a share link). */
  initialStep?: number;
  onStep?: (index: number) => void;
  onDone?: (s: VizSummary) => void;
  onClause?: (range: [number, number] | null) => void;
}

/** Make a built-in dataset queryable by id (idempotent: the same source never resets a loaded database). */
function ensureDataset(id: string) {
  if (id !== "northwind" && isShareDataset(id)) registerDataset({ id, url: `/data/datasets/${id}.sql` });
}

export function SqlVisualizer({ sql, dataset = "northwind", defaultView = "logical", initialStep, onStep, onDone, onClause }: SqlVisualizerProps) {
  ensureDataset(dataset);
  return (
    <div data-testid="sql-visualizer" data-dataset={dataset}>
      <Suspense fallback={<p role="status" className="flex items-center gap-2 text-sm text-ink-muted"><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading the SQL Visualizer…</p>}>
        <Engine sql={sql} dataset={dataset} initialView={defaultView} initialStep={initialStep} onStep={onStep} onDone={onDone} onClause={onClause} />
      </Suspense>
    </div>
  );
}

export default SqlVisualizer;
