/**
 * Section C: each block's clauses in SQL's logical processing order, with the row counts of the stages that ran.
 * The label of a counted item is the stage's own label (executed or derived); without a stage the item is "parsed" and has no number.
 * Logical order is pedagogical: it is neither the order the clauses are written in nor PostgreSQL's physical plan.
 */
import type { ClauseDetail, QueryBlock } from "../../../sqlviz/types";
import { cap, CLAUSE_WORD, code, item, list, plural, rowsText, slice, weakest, type Count, type Ctx, keyCode } from "./context";
import type { ExplainItem, ExplainSection } from "./types";

const JOIN_MEANING: Record<string, string> = {
  inner: "keeps only pairs of rows that match",
  left: "keeps every row from the left side; a left row with no match gets NULL in the right side's columns",
  right: "keeps every row from the right side; a right row with no match gets NULL in the left side's columns",
  full: "keeps every row from both sides, with NULLs where a row has no match",
  cross: "pairs every row with every row",
};

function fromWhat(x: Ctx, b: QueryBlock): string {
  const first = b.fromItems.filter((f) => !f.join);
  return list(first.map((f) => (f.source.kind === "table" ? `${f.source.cteId ? "CTE " : ""}${code(f.source.name, 40)}${f.alias !== f.source.name ? ` as ${code(f.alias, 20)}` : ""}` : f.source.kind === "derived" ? `derived table ${code(f.alias, 30)}` : code(slice(x.sql, f.range), 40))));
}

/** "a → b rows" with both counts, or the one count we have. */
function flow(inp: Count | undefined, out: Count | undefined, noun = "row", nounOut = noun): { text: string; nums: Record<string, number> } {
  const nums: Record<string, number> = {};
  if (inp) nums.rowsIn = inp.value;
  if (out) nums.rowsOut = out.value;
  if (inp && out) {
    const diff = inp.value - out.value;
    if (inp.exact && out.exact && diff > 0) nums.removed = diff;
    return { text: `${rowsText(inp, noun)} in, ${rowsText(out, nounOut)} out${inp.exact && out.exact && diff > 0 ? ` (${plural(diff, "removed", "removed")})` : ""}`, nums };
  }
  if (out) return { text: `${rowsText(out, nounOut)} out`, nums };
  return { text: "", nums };
}

function clauseText(x: Ctx, b: QueryBlock, d: ClauseDetail, inp: Count | undefined, out: Count | undefined): { text: string; nums: Record<string, number> } {
  const f = (noun?: string, nounOut?: string) => flow(inp, out, noun, nounOut);
  const tail = (t: string) => (t ? `: ${t}.` : ".");
  switch (d.kind) {
    case "from": {
      const fl = flow(undefined, out);
      return { text: `FROM reads ${fromWhat(x, b)}${tail(fl.text ? rowsText(out!) : "")}`, nums: fl.nums };
    }
    case "join": {
      const j = d.join;
      const kw = j.keyword || `${j.type.toUpperCase()} JOIN`;
      const cond = j.condition.kind === "on" ? ` ON ${code(j.condition.expr.text, 70)}` : j.condition.kind === "using" ? ` USING (${j.condition.columns.join(", ")})` : "";
      const fl = f();
      return { text: `${code(kw, 30)} ${code(j.rightAlias, 30)}${cond} ${JOIN_MEANING[j.type] ?? ""}${tail(fl.text)}`, nums: fl.nums };
    }
    case "where": {
      const fl = f();
      return { text: `WHERE ${code(d.predicate.text, 80)} keeps a row only when the condition is true (false and NULL both remove it)${tail(fl.text)}`, nums: fl.nums };
    }
    case "group-by": {
      if (d.grouping === "implicit") {
        const fl = f("row", "row");
        return { text: `There is no GROUP BY, but the query uses aggregates, so all the rows form one group and give one row${tail(fl.text)}`, nums: fl.nums };
      }
      const fl = f("row", "group");
      const how = d.grouping === "plain" ? "" : ` (${d.grouping.replace("-", " ").toUpperCase()})`;
      return { text: `GROUP BY ${list(d.keys.map((k) => keyCode(b, k, 40)))}${how} puts rows with the same key into one group${tail(fl.text)}`, nums: fl.nums };
    }
    case "having": {
      const fl = f("group");
      return { text: `HAVING ${code(d.predicate.text, 80)} keeps a group only when the condition is true; it runs after grouping, so it can use aggregates${tail(fl.text)}`, nums: fl.nums };
    }
    case "window": {
      const fl: { text: string; nums: Record<string, number> } = out ? { text: `${rowsText(out)} in and out`, nums: { rows: out.value } } : { text: "", nums: {} };
      return { text: `${list(d.calls.map((w) => code(w.call.text, 50)))} ${d.calls.length === 1 ? "computes a value" : "compute values"} for each row over related rows, without merging rows${tail(fl.text)}`, nums: fl.nums };
    }
    case "select": {
      const cols = b.output?.length ?? d.items.length;
      const fl = out ? { text: rowsText(out), nums: { rows: out.value } } : { text: "", nums: {} as Record<string, number> };
      return { text: `SELECT computes the ${plural(cols, "output column")}${b.output ? ` (${list(b.output.slice(0, 6).map((o) => code(o.name, 30)))}${b.output.length > 6 ? ", …" : ""})` : ""}${tail(fl.text)}`, nums: { ...fl.nums, columns: cols } };
    }
    case "distinct": {
      const fl = f();
      return { text: `DISTINCT keeps one copy of each set of identical output rows${tail(fl.text)}`, nums: fl.nums };
    }
    case "distinct-on": {
      const fl = f();
      const ordered = b.clauses.some((c) => c.kind === "order-by");
      return { text: `DISTINCT ON (${list(d.keys.map((k) => code(k.text, 30)))}) keeps one row per distinct ON key: ${ordered ? "the first row of each key in the ORDER BY order" : "with no ORDER BY, which row of each key is kept is not defined"}. The other columns may differ between the rows of a key${tail(fl.text)}`, nums: fl.nums };
    }
    case "order-by": {
      const fl: { text: string; nums: Record<string, number> } = out ? { text: `${rowsText(out)}, none added or removed`, nums: { rows: out.value } } : { text: "", nums: {} };
      return { text: `ORDER BY ${list(d.keys.map((k) => `${keyCode(b, k, 40)} ${k.direction === "desc" ? "descending" : "ascending"}`))} sorts the rows${tail(fl.text)}`, nums: fl.nums };
    }
    case "limit": case "offset": case "fetch": {
      const fl = f();
      const word = d.kind === "offset" ? "skips the first" : "keeps at most";
      const val = d.kind === "fetch" ? d.value : d.value;
      const lit = d.kind !== "fetch" ? d.literal : null;
      const n = lit !== null ? plural(lit, "row") : `${code(val?.text ?? "?", 20)} rows`;
      return { text: `${CLAUSE_WORD[d.kind]} ${word} ${n}${d.kind === "fetch" && d.withTies ? ", plus rows that tie with the last one" : ""}${tail(fl.text)}`, nums: { ...fl.nums, ...(lit !== null ? { limit: lit } : {}) } };
    }
    case "setop": {
      const fl = f();
      const all = d.all ? " ALL" : "";
      const meaning = d.op === "union" ? (d.all ? "keeps every row of both inputs, duplicates included" : "keeps the rows of both inputs and removes duplicates") : d.op === "intersect" ? "keeps rows that appear in both inputs" : "keeps rows of the left input that do not appear in the right one";
      return { text: `${code(d.op.toUpperCase() + all, 20)} ${meaning}${tail(fl.text)}`, nums: fl.nums };
    }
    case "values": return { text: `VALUES lists ${plural(d.rows, "row")} of ${plural(d.columns, "column")} written in the query.`, nums: { rows: d.rows, columns: d.columns } };
    case "with": return { text: `WITH defines ${plural(d.cteIds.length, "CTE")}${d.recursive ? " (recursive)" : ""}: names for queries that later parts read like tables.`, nums: { ctes: d.cteIds.length } };
    case "locking": return { text: `A locking clause (${code(d.mode, 30)}) is present; it does not change which rows are returned.`, nums: {} };
  }
}

export function logicalSection(x: Ctx): ExplainSection {
  const items: ExplainItem[] = [];
  let partial = false;
  items.push(item("C:order", "C-01", "Each block below is explained in SQL's logical order: FROM and JOIN, WHERE, GROUP BY, HAVING, window functions, SELECT, DISTINCT, ORDER BY, LIMIT. That is the order the meaning is defined in. It is not the order the clauses are written in, and PostgreSQL's plan may do the work in a different order.", "parsed", []));
  for (const id of x.order) {
    const b = x.m.blocks[id];
    if (!b) continue;
    const clauses = b.clauses.filter((c) => c.kind !== "with");
    if (!clauses.length) continue;
    items.push(item(`C:block:${b.id}`, "C-02", `${cap(x.label(b.id))}:`, "parsed", [{ blockId: b.id, range: b.range }]));
    let prev: Count | undefined;
    const nth = new Map<string, number>();
    clauses.forEach((c, i) => {
      const k = nth.get(c.kind) ?? 0;
      nth.set(c.kind, k + 1);
      const st = x.exec.stageOf(c, k);
      const out = x.exec.count(st);
      if (!out && x.exec.has && c.kind !== "select") partial = true;
      // ORDER BY / SELECT / window keep the row count; LIMIT etc. start from the previous count.
      const t = clauseText(x, b, c.detail, prev, out);
      const label = out ? weakest(out.label, prev?.label) : "parsed";
      const nums = { ...t.nums, step: i + 1, steps: clauses.length };
      items.push(item(`C:${b.id}:${c.kind}:${k}`, `C-${c.kind}`, `Step ${i + 1} of ${clauses.length}. ${t.text}`, label, [{ blockId: b.id, clause: c.kind, range: c.range, stageId: st?.id }], { nums, depth: 1 }));
      if (out) prev = out;
    });
    const res = x.exec.count(x.exec.blockResult(b.id));
    if (res && b.kind !== "main") items.push(item(`C:result:${b.id}`, "C-03", `Result of the ${x.label(b.id)}: ${rowsText(res)}.`, res.label, [{ blockId: b.id, stageId: res.stageId }], { nums: { rows: res.value }, depth: 1 }));
  }
  const fin = x.exec.count(x.exec.finalStage());
  if (fin) items.push(item("C:final", "C-04", `Your query, run as written, returns ${rowsText(fin)}.`, fin.label, [{ stageId: fin.stageId }], { nums: { rows: fin.value } }));
  else if (!x.exec.has) partial = true;
  return {
    id: "C", key: "logical", title: "Step by step (logical order)", items,
    status: partial ? "partial" : "complete",
    reason: !x.exec.has ? "Nothing was run yet, so the steps are described from the query text without row counts." : partial ? "Some steps have no row count: they could not be run on their own." : undefined,
  };
}
