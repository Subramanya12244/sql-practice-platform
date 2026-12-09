/**
 * Exactness: lowers stage labels (never raises them) and adds plain caveats, per C_AUDIT §4.1.
 *
 * - Volatile functions (random(), clock_timestamp(), nextval() …, as B's analyzer reports them): every stage but the final result
 *   becomes illustrative and nothing derived runs. Re-running would give other values. Stable functions (now(), current_date) stay
 *   exact because the whole batch is one transaction (batch.ts).
 * - The registry decides the best label a construct can carry: a clause whose support is not "full" is illustrative; a block
 *   (subquery, CTE) whose support is not "full" has illustrative block-level stages.
 * - Caveats that do not change the label but must be said: LIMIT without ORDER BY (which rows survive is arbitrary), DISTINCT ON
 *   without a matching ORDER BY, ordered aggregates without ORDER BY, correlated values shown for the first N outer rows only.
 */
import type { ExecutionStage, LogicalClause, QueryAnalysis, StageLabel } from "../../sqlviz/types";
import { SYNTAX_REGISTRY } from "../../sqlviz/registry";
import { lowerLabel, type DerivedPlan } from "./derive";

const RANK: Record<StageLabel, number> = { illustrative: 0, derived: 1, executed: 2 };

/**
 * Features that change how PostgreSQL plans a block but not its rows. The registry keeps them structure-only. Their steps are
 * capped at "derived": the step is still a separate query, never the learner's statement. Lead decision, stage 2.
 */
const PLAN_HINTS: Partial<Record<string, string>> = {
  "cte-materialized": "MATERIALIZED / NOT MATERIALIZED only changes how PostgreSQL plans this CTE, not its rows. This step runs the CTE body as its own query.",
};
const hintOnly = (r: { reason: { code: string; feature?: string } }) => r.reason.code === "unsupported-feature" && Boolean(r.reason.feature && PLAN_HINTS[r.reason.feature]);

function illustrative(s: ExecutionStage, message: string): ExecutionStage {
  return {
    ...s,
    label: "illustrative",
    exec: { mode: "none", reason: { reason: { code: "unsupported-feature", feature: "select", range: s.range ?? { start: 0, end: 0 } }, scope: s.clause ? "clause" : "block", blockId: s.blockId, clause: s.clause, message } },
  };
}

/** The best label the registry allows for the features a stage covers: same block, and inside the stage's text (clause or block). */
function registryCap(a: QueryAnalysis, s: ExecutionStage): StageLabel {
  let cap: StageLabel = "executed";
  for (const f of a.features) {
    if (f.blockId !== s.blockId) continue;
    if (s.range && (f.range.end <= s.range.start || f.range.start >= s.range.end)) continue;
    const entry = SYNTAX_REGISTRY[f.feature];
    if (!entry) continue;
    const l: StageLabel = PLAN_HINTS[f.feature] ? "derived" : entry.stageLabel === "none" ? "illustrative" : entry.stageLabel;
    if (RANK[l] < RANK[cap]) cap = l;
  }
  return cap;
}

export function applyExactness(a: QueryAnalysis, plan: DerivedPlan): DerivedPlan {
  const notes: Record<string, string[]> = { ...plan.notes };
  const note = (id: string, text: string) => { (notes[id] ??= []).push(text); };

  if (a.volatile.length) {
    const names = [...new Set(a.volatile.map((v) => `${v.name}()`))].join(", ");
    const msg = `Not run: this query calls ${names}, which returns different values on every run, so a re-run step would not show your query's rows. Only the final result (your query, run once) is real.`;
    return {
      stages: plan.stages.map((s) => (s.step === "final" ? s : illustrative(s, msg))),
      probes: [],
      correlated: [],
      notes,
    };
  }

  const stages = plan.stages.map((s) => {
    if (s.step === "final") return s;
    const b = a.blocks[s.blockId];
    if (!b) return illustrative(s, "This step's block is not in the analysis.");
    const clause: LogicalClause | undefined = s.clause ? b.clauses.find((c) => c.kind === s.clause) : undefined;
    const verdict = clause?.support ?? b.support;
    // A verdict lowered only by plan hints does not block the step; registryCap caps it at "derived".
    const support = verdict.level !== "full" && verdict.reasons.length && verdict.reasons.every(hintOnly) ? "full" : verdict.level;
    if (support !== "full" && s.label !== "illustrative") {
      return illustrative(s, (clause?.support.reasons[0] ?? b.support.reasons[0])?.message ?? "This construct is shown, not run, by the visualizer.");
    }
    const cap = registryCap(a, s);
    if (RANK[cap] < RANK[s.label]) {
      const next = lowerLabel(s.label, cap);
      return next === "illustrative" ? illustrative(s, "The visualizer shows this construct but cannot run it as a separate step.") : { ...s, label: next };
    }
    return s;
  });

  for (const s of stages) {
    if (s.label === "illustrative") continue;
    const b = a.blocks[s.blockId];
    if (!b) continue;
    for (const f of a.features) {
      const text = PLAN_HINTS[f.feature];
      if (text && f.blockId === s.blockId && s.step !== "final" && !(notes[s.id] ?? []).includes(text)) note(s.id, text);
    }
    const has = (k: string) => b.clauses.some((c) => c.kind === k);
    if ((s.step === "limit" || s.step === "offset" || s.step === "fetch") && !has("order-by")) {
      note(s.id, "No ORDER BY: which rows LIMIT/OFFSET keep is up to PostgreSQL's plan, so another run may keep other rows. The row count is exact.");
    }
    if (s.step === "distinct-on") {
      const on = b.clauses.find((c) => c.kind === "distinct-on");
      const ob = b.clauses.find((c) => c.kind === "order-by");
      const keys = on?.detail.kind === "distinct-on" ? on.detail.keys.map((k) => k.key) : [];
      const order = ob?.detail.kind === "order-by" ? ob.detail.keys.map((k) => k.expr.key) : [];
      if (order.length <= keys.length) note(s.id, "ORDER BY does not go beyond the DISTINCT ON keys, so which row of each group is kept is up to PostgreSQL's plan.");
    }
    if (s.step === "group-by" || s.step === "select") {
      const g = b.clauses.find((c) => c.kind === "group-by");
      const aggs = g?.detail.kind === "group-by" ? g.detail.aggregates : [];
      if (aggs.some((x) => /^(string_agg|array_agg|json_agg|jsonb_agg|xmlagg)$/.test(x.fn) && !x.orderBy?.length)) {
        note(s.id, "An aggregate that builds a list has no ORDER BY inside it, so the order of the list elements is not defined.");
      }
    }
  }

  // Probes and correlated plans of stages that are now illustrative do not run.
  const live = new Set(stages.filter((s) => s.label !== "illustrative").map((s) => s.id));
  return {
    stages,
    probes: plan.probes.filter((p) => live.has(p.stageId)),
    correlated: plan.correlated.filter((c) => live.has(c.stageId)),
    notes,
  };
}
