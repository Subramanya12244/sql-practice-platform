/**
 * Types of the deterministic explanation engine (agent E). Pure TypeScript. The renderer (agent D) reads `ExplainDoc` only.
 *
 * Sections follow the stage-2 brief:
 *   A goal        what the question and the query ask (authored quotes, parsed facts)
 *   B structure   blocks and their dependency order (parsed)
 *   C logical     logical step by step, with real counts from the stages (label = the stage's label)
 *   D specifics   joins, groups, windows, subqueries (correlated ones with per-outer-row samples when a stage has them)
 *   E result      the final result: what each column means and why rows appear
 *   F pitfalls    detected risks in this query, then the author's pitfalls (labelled authored)
 *   G plan        PostgreSQL plan notes, only when a plan is supplied (labelled plan)
 * Plus `lines`: a line index (written order vs logical step) for line-by-line display.
 */
import type { BlockId, BlockModel, ClauseKind, ExecutionStage, ExplanationInput, SourceLabel, SourceRange, StageId, StageResult } from "../../../sqlviz/types";

export type { SourceLabel };

export type SectionId = "A" | "B" | "C" | "D" | "E" | "F" | "G";
export type SectionKey = "goal" | "structure" | "logical" | "specifics" | "result" | "pitfalls" | "plan";

export interface ItemRef {
  blockId?: BlockId;
  stageId?: StageId;
  clause?: ClauseKind;
  range?: SourceRange;
}

export interface ExplainItem {
  /** Stable id: section, rule and the thing it is about (e.g. "C:join:main:0"). Unique within the document. */
  id: string;
  /** The rule that produced it; every rule is covered by a test. */
  rule: string;
  /**
   * Plain text. SQL taken from the learner's query (or a name from it) is wrapped in backticks, so a renderer can show it as code.
   * Every number outside backticks comes from `nums` (the guard checks this).
   */
  text: string;
  label: SourceLabel;
  refs: ItemRef[];
  nums?: Record<string, number>;
  /** Authored text shown verbatim (label "authored"). */
  quote?: string;
  tone?: "info" | "warning" | "positive";
  /** Nesting under the previous item of lower depth (0 = top level). */
  depth?: 0 | 1 | 2;
}

export interface ExplainSection {
  id: SectionId;
  key: SectionKey;
  title: string;
  items: ExplainItem[];
  /** complete: every item it could have has data; partial: some numbers were unavailable; unavailable: nothing to show (see reason). */
  status: "complete" | "partial" | "unavailable";
  reason?: string;
}

export interface LineEntry {
  /** 1-based first and last line of the clause. */
  line: number;
  endLine: number;
  range: SourceRange;
  blockId: BlockId;
  blockLabel: string;
  clause: ClauseKind;
  /** Position of this clause in the block's logical order, and in the order it is written (1-based). */
  logicalStep: number;
  writtenStep: number;
  steps: number;
}

export interface ExplainDoc {
  schemaVersion: 1;
  sql: string;
  sections: ExplainSection[];
  lines: LineEntry[];
}

/**
 * Optional exact numbers per stage that C may attach (join match counts, filter verdict counts, NULL counts …). Each one carries
 * the label of how it was obtained; when absent the engine simply says less. Keys are stage ids.
 */
export interface StageMetrics {
  label: Extract<SourceLabel, "executed" | "derived">;
  join?: { leftRows?: number; rightRows?: number; matchedPairs?: number; unmatchedLeft?: number; unmatchedRight?: number; maxMatches?: number };
  filter?: { true: number; false: number; null: number };
  groups?: { count: number; minSize?: number; maxSize?: number; nullKeyRows?: number };
  partitions?: { count: number; minSize?: number; maxSize?: number; ties?: number };
  /** NULL values per named column (e.g. an IN-subquery list, a CASE input, a correlation key of the outer rows). */
  nulls?: Record<string, number>;
  /** Tie rows on ORDER BY keys in this stage's output. */
  orderTies?: number;
}

export type StageResults = NonNullable<ExplanationInput["results"]>;
/** B's plan node, plus optional fields E reads when C supplies them (join type, CTE name of a CTE Scan). */
export type PlanNodeInput = NonNullable<ExplanationInput["plan"]>["nodes"][number] & { joinType?: string; cteName?: string; alias?: string };
export interface PlanInput {
  analyze: boolean;
  nodes: PlanNodeInput[];
}

export interface ExecInput {
  stages: ExecutionStage[];
  results?: Record<StageId, Omit<StageResult, "rows"> & { sample?: unknown[][] }>;
  metrics?: Record<StageId, StageMetrics>;
}

export interface ExplainOptions {
  /** Include the author's explanation of the reference solution (`why`) in F. Off by default: it explains the solution. */
  includeSolutionNotes?: boolean;
}

export type { BlockModel, ExecutionStage };
