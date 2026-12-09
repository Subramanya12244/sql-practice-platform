/**
 * Section G: notes on PostgreSQL's plan, only when a plan was supplied (Plan Mode runs EXPLAIN on demand). Every item is labelled
 * "plan" and says whether its rows are estimates (EXPLAIN) or measurements (EXPLAIN ANALYZE, per-loop averages). This is the
 * only section allowed to say how PostgreSQL runs a subquery or a CTE, and only when a plan node shows it.
 */
import { planNodeHelp } from "../../planExplain";
import { cap, code, item, list, num, plural, type Ctx } from "./context";
import type { ExplainItem, ExplainSection } from "./types";

const isAnti = (n: { type: string; joinType?: string }) => /anti/i.test(n.joinType ?? "") || /\banti\b/i.test(n.type);
const isSemi = (n: { type: string; joinType?: string }) => /semi/i.test(n.joinType ?? "") || /\bsemi\b/i.test(n.type);

export function planSection(x: Ctx): ExplainSection {
  const p = x.plan;
  if (!p || !p.nodes.length) return { id: "G", key: "plan", title: "Database plan", items: [], status: "unavailable", reason: "No plan was requested. Open the Database plan to see how PostgreSQL runs this query." };
  const items: ExplainItem[] = [];
  items.push(item("G:kind", "G-01", p.analyze
    ? "From EXPLAIN ANALYZE: PostgreSQL ran the query once and measured each step. Actual rows are per loop (an average when a step runs several times)."
    : "From EXPLAIN: PostgreSQL's plan with estimated row counts. Nothing was run, so the numbers are estimates, not the real counts.", "plan", []));
  const blocks = Object.values(x.m.blocks);

  // Subqueries: how this plan runs them.
  const anti = p.nodes.filter(isAnti);
  const semi = p.nodes.filter(isSemi);
  const notExists = blocks.filter((b) => (b.kind === "subquery-exists" || b.kind === "subquery-in") && b.predicate?.negated);
  const exists = blocks.filter((b) => (b.kind === "subquery-exists" || b.kind === "subquery-in") && !b.predicate?.negated);
  if (anti.length && notExists.length) items.push(item("G:anti", "G-02", `This plan uses ${list([...new Set(anti.map((n) => code(`${n.type}${n.joinType && !n.type.includes(n.joinType) ? ` (${n.joinType})` : ""}`, 40)))])}: an anti-join keeps the outer rows that have no match. So in this plan the ${list(notExists.map((b) => x.label(b.id)))} is not run once per outer row; it is done as one join.`, "plan", notExists.map((b) => ({ blockId: b.id }))));
  if (semi.length && exists.length) items.push(item("G:semi", "G-03", `This plan uses ${list([...new Set(semi.map((n) => code(`${n.type}${n.joinType && !n.type.includes(n.joinType) ? ` (${n.joinType})` : ""}`, 40)))])}: a semi-join keeps each outer row that has at least one match, once. So in this plan the ${list(exists.map((b) => x.label(b.id)))} is done as one join, not once per outer row.`, "plan", exists.map((b) => ({ blockId: b.id }))));
  const subplans = [...new Set(p.nodes.map((n) => n.subplanOf).filter((s): s is string => Boolean(s)))].sort();
  for (const s of subplans) {
    const nodes = p.nodes.filter((n) => n.subplanOf === s);
    const loops = nodes.map((n) => n.loops).find((l) => l !== undefined);
    if (/^initplan/i.test(s)) items.push(item(`G:init:${s}`, "G-04", `${code(s, 20)}: PostgreSQL computes this subquery once, before it is needed, and reuses the value.`, "plan", []));
    else if (/^subplan/i.test(s)) items.push(item(`G:sub:${s}`, "G-05", `${code(s, 20)}: PostgreSQL re-evaluates this subquery for the outer rows that need it${p.analyze && loops !== undefined ? ` (it ran ${plural(loops, "time")} in this run)` : ""}.`, "plan", [], p.analyze && loops !== undefined ? { nums: { loops } } : {}));
  }
  // CTEs: scanned (their rows kept) or folded into the main query.
  const ctes = blocks.filter((b) => b.kind === "cte" && !x.m.graph.unusedCtes.includes(b.id));
  const cteScans = p.nodes.filter((n) => n.type === "CTE Scan");
  for (const b of ctes) {
    const key = (b.nameKey ?? b.name ?? "").toLowerCase();
    const scanned = cteScans.some((n) => [n.cteName, n.relation].some((v) => v && v.toLowerCase() === key));
    if (scanned) items.push(item(`G:cte:${b.id}`, "G-06", `${cap(x.label(b.id))}: this plan computes its rows and reads them through a CTE Scan.`, "plan", [{ blockId: b.id }]));
    else if (!cteScans.length) items.push(item(`G:cte:${b.id}`, "G-07", `${cap(x.label(b.id))}: this plan has no CTE Scan, so PostgreSQL folded the CTE into the query that reads it.`, "plan", [{ blockId: b.id }]));
  }
  // Node types present, with their plain meaning.
  const types = [...new Set(p.nodes.map((n) => n.type))].sort();
  for (const t of types) {
    const n = p.nodes.find((z) => z.type === t)!;
    const help = planNodeHelp(t, n.joinType);
    if (!help) continue;
    const ofType = p.nodes.filter((z) => z.type === t);
    const nums: Record<string, number> = { nodes: ofType.length };
    const shown = ofType.slice(0, 4).map((z, i) => {
      nums[`est${i}`] = z.estimatedRows;
      let s = `${z.relation ? `${code(z.relation, 30)}: ` : ""}estimated ${plural(z.estimatedRows, "row")}`;
      if (p.analyze && z.actualRows !== undefined) {
        nums[`act${i}`] = z.actualRows;
        s += `, actually ${plural(z.actualRows, "row")} per loop`;
        if (z.loops !== undefined && z.loops !== 1) { nums[`loops${i}`] = z.loops; s += ` over ${plural(z.loops, "loop")}`; }
      }
      return s;
    });
    items.push(item(`G:node:${t}`, "G-08", `${code(t, 30)}${ofType.length > 1 ? ` (${num(ofType.length)} nodes)` : ""}: ${help} ${cap(shown.join("; "))}${ofType.length > 4 ? "; …" : ""}.`, "plan", [], { nums, depth: 1 }));
  }
  return { id: "G", key: "plan", title: "Database plan", items, status: "complete" };
}
