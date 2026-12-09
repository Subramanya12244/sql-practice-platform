/**
 * Section B: the blocks of the statement (CTEs, subqueries, derived tables, set-operation branches) and what each reads,
 * in dependency order. All parsed from the query text; nothing here claims when or how PostgreSQL runs a block.
 */
import type { QueryBlock } from "../../../sqlviz/types";
import { cap, CLAUSE_WORD, code, item, list, plural, type Ctx } from "./context";
import type { ExplainItem, ExplainSection } from "./types";

function reads(b: QueryBlock): string[] {
  const out: string[] = [];
  for (const f of b.fromItems) {
    if (f.source.kind === "table") out.push(f.source.cteId ? `CTE ${code(f.source.name, 40)}` : `table ${code(f.source.name, 40)}`);
    else if (f.source.kind === "derived") out.push(`derived table ${code(f.alias, 40)}`);
    else if (f.source.kind === "function") out.push(`function ${code(f.source.call.text, 40)}`);
    else out.push("a VALUES list");
  }
  return out;
}

function joinCount(b: QueryBlock): number {
  return b.clauses.filter((c) => c.kind === "join").length;
}

function clauseSummary(b: QueryBlock): string {
  const words: string[] = [];
  const joins = b.clauses.filter((c) => c.kind === "join").length;
  for (const c of b.clauses) {
    if (c.kind === "from" || c.kind === "with" || c.kind === "join") continue;
    if (c.kind === "group-by" && c.implicit) { words.push("aggregates without GROUP BY"); continue; }
    if (c.kind === "select") continue;
    words.push(CLAUSE_WORD[c.kind]);
  }
  if (joins) words.unshift(plural(joins, "join"));
  return words.length ? list(words) : "";
}

export function structureSection(x: Ctx): ExplainSection {
  const m = x.m;
  const items: ExplainItem[] = [];
  const ids = x.order;
  const blocks = ids.map((id) => m.blocks[id]).filter(Boolean);
  const ctes = blocks.filter((b) => b.kind === "cte").length;
  const subs = blocks.filter((b) => b.kind.startsWith("subquery") || b.kind === "lateral").length;
  const branches = blocks.filter((b) => b.kind === "setop-branch").length;
  const parts = [ctes ? plural(ctes, "CTE") : "", subs ? plural(subs, "subquery", "subqueries") : "", branches ? plural(branches, "set-operation branch", "set-operation branches") : ""].filter(Boolean);
  items.push(item("B:summary", "B-01", `The statement has ${plural(blocks.length, "block")}${parts.length ? `: ${list(parts)}, and the main query` : " (the main query only)"}.`, "parsed", [], { nums: { blocks: blocks.length, ctes, subs, branches } }));
  if (blocks.length > 1) items.push(item("B:order", "B-02", "They are listed in dependency order: a block comes after the blocks it reads. That says what depends on what, not when PostgreSQL runs each one.", "parsed", []));

  for (const b of blocks) {
    const r = reads(b);
    const sum = clauseSummary(b);
    const bits = [r.length ? `reads ${list(r)}` : "", sum ? `uses ${sum}` : ""].filter(Boolean);
    let text = `${cap(x.label(b.id))}${bits.length ? `: ${bits.join("; ")}` : ""}.`;
    if (b.cte?.recursive) text += " It is recursive: an anchor part gives the first rows, and a step part that reads the CTE itself adds rows until it adds none.";
    items.push(item(`B:block:${b.id}`, "B-03", text, "parsed", [{ blockId: b.id, range: b.outerRange }], { depth: b.kind === "main" || b.kind === "cte" ? 0 : 1, nums: joinCount(b) ? { joins: joinCount(b) } : undefined }));
    if (b.outerRefs.length) {
      const refs = [...new Set(b.outerRefs.map((o) => o.ref.text))];
      const unsure = b.outerRefs.some((o) => o.certainty !== "resolved");
      items.push(item(`B:corr:${b.id}`, "B-04", `It uses ${list(refs.map((t) => code(t, 40)))} from the ${b.outerRefs[0].levelsUp > 1 ? "enclosing" : "outer"} query, so it is a correlated subquery: its result depends on the outer row.${unsure ? " (The parser could not check the columns, so this is read from the qualifier.)" : ""}`, "parsed", b.outerRefs.map((o) => ({ blockId: b.id, range: o.ref.range })), { depth: 1 }));
    } else if (b.kind === "subquery-scalar" || b.kind === "subquery-in" || b.kind === "subquery-exists" || b.kind === "subquery-any") {
      items.push(item(`B:uncorr:${b.id}`, "B-04", "It uses no column of the outer query, so it is not correlated: it has one result, the same for every outer row.", "parsed", [{ blockId: b.id }], { depth: 1 }));
    }
    if (b.kind === "cte" && b.cte) {
      const users = b.cte.usedBy.map((u) => `the ${x.label(u.blockId)}`);
      if (users.length) items.push(item(`B:used:${b.id}`, "B-05", `Read by ${list([...new Set(users)])}.`, "parsed", b.cte.usedBy.map((u) => ({ blockId: u.blockId, range: u.range })), { depth: 1 }));
      else items.push(item(`B:unused:${b.id}`, "B-05", "Nothing reads it, so it does not affect the result (PostgreSQL does not evaluate a CTE that nothing reads, unless it changes data).", "parsed", [{ blockId: b.id }], { depth: 1, tone: "warning" }));
    }
  }
  for (const f of m.fallbacks) items.push(item(`B:fallback:${items.length}`, "B-06", f.message, "parsed", f.blockId ? [{ blockId: f.blockId, clause: f.clause }] : [], { tone: "warning" }));
  const status = m.status === "ok" ? "complete" : "partial";
  return { id: "B", key: "structure", title: "Structure of the query", items, status, reason: status === "partial" ? "Some constructs have a limited analysis; see the notes." : undefined };
}
