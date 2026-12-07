/**
 * SQL problem note builder (Agent C). Pure: everything it reads is passed in (question JSON, schema.json, the parsed query
 * graph, the precomputed reference result and an optional authored override). Runs in SSR, the browser and the PDF worker.
 * Content comes only from the question's authored fields, schema.json, the reference query and its real result.
 */
import type { Question, QuestionSummary, SchemaTable } from "../../../types";
import type { FlowGraph, FlowKind, GraphResult } from "../../queryGraph";
import type { CodeAnnotation, ErTable, ErRelation, FlowBlock, FlowNode, NoteBlock, NoteSection, RelatedLink, Tone, VisualNote } from "../types";
import { noteId } from "../types";
import type { SqlOverride } from "../../../content/vnotes/problems/sql-overrides";
import { conceptGlossary } from "./sqlConcepts";
import { SYNTAX_BY_KEY, detectSyntax, stripSql } from "./sqlSyntax";
import { clip, inline, mdBlocks, mdParts, plain, step, stepTitle } from "./md";

/** First rows of the reference query on the practice Northwind (content/vnotes/problems/sql-results.json). */
export interface SqlResult { columns: string[]; rows: (string | null)[][]; total: number }

export interface SqlNoteDeps {
  schema: SchemaTable[];
  /** buildGraphs(parsableSql(referenceQuery)); null when not computed. */
  graph: GraphResult | null;
  result: SqlResult | null;
  override?: SqlOverride | null;
  /** For related-question links. */
  index?: Pick<QuestionSummary, "number" | "slug" | "title">[];
}

/** Sections every complete SQL note has (the alternatives / follow-up sections are optional). */
export const SQL_REQUIRED_SECTIONS = ["problem", "objective", "concepts", "tables", "approach", "steps", "syntax", "solution", "explanation", "execution", "output", "mistakes", "takeaways"] as const;

const MAX_SYNTAX = 6;

/** Tables of the question that exist in schema.json (the `tables` field also carries words like "aliased", "twice"). */
export function realTables(q: Pick<Question, "tables">, schema: SchemaTable[]): SchemaTable[] {
  const want = new Set(q.tables.map((t) => t.toLowerCase().trim()));
  return schema.filter((t) => want.has(t.name.toLowerCase()));
}

/** Columns of `table` that the SQL mentions by name (word match on the comment/string-stripped text). */
export function columnsUsed(sql: string, table: SchemaTable): string[] {
  const s = stripSql(sql).toLowerCase();
  return table.columns.filter((c) => new RegExp(`\\b${c.name.toLowerCase()}\\b`).test(s)).map((c) => c.name);
}

function erFor(tables: SchemaTable[], sql: string): { tables: ErTable[]; relations: ErRelation[] } {
  const names = new Set(tables.map((t) => t.name));
  const relations: ErRelation[] = [];
  const er = tables.map((t): ErTable => {
    const used = new Set(columnsUsed(sql, t));
    const cols = t.columns.filter((c) => c.pk || (c.fk && names.has(c.fk.table)) || used.has(c.name));
    for (const c of t.columns) if (c.fk && names.has(c.fk.table)) relations.push({ from: { table: t.name, column: c.name }, to: { table: c.fk.table, column: c.fk.column } });
    return {
      name: t.name,
      columns: cols.map((c) => ({ name: c.name, type: c.type, pk: c.pk || undefined, fk: c.fk && names.has(c.fk.table) ? c.fk : null, notNull: c.notNull || undefined })),
      note: `${t.columns.length} columns; ${cols.length} shown`,
    };
  });
  return { tables: er, relations };
}

const KIND_TONE: Partial<Record<FlowKind, Tone>> = { cte: "advanced", subquery: "advanced", window: "advanced", setop: "advanced", where: "definition", having: "definition", group: "definition", join: "definition", result: "result" };
const KIND_SHAPE: Partial<Record<FlowKind, FlowNode["shape"]>> = { source: "db", result: "pill", where: "diamond", having: "diamond" };

/** Logical-order flow from buildGraphs → FlowBlock (labels sliced from the query text by the parser). */
export function flowFromGraph(flow: FlowGraph): FlowBlock {
  return {
    type: "flow",
    direction: "down",
    nodes: flow.nodes.map((n) => ({
      id: n.id,
      label: n.title,
      ...(n.detail.filter(Boolean).length ? { sub: clip(n.detail.filter(Boolean).join(" · "), 140) } : {}),
      ...(KIND_TONE[n.kind] ? { tone: KIND_TONE[n.kind] } : {}),
      ...(KIND_SHAPE[n.kind] ? { shape: KIND_SHAPE[n.kind] } : {}),
    })),
    edges: flow.edges.map((e) => ({ from: e.from, to: e.to, ...(e.label ? { label: e.label } : {}) })),
    caption: "Logical order of evaluation (how SQL is defined to run), built from the parsed reference query; PostgreSQL's planner may execute it differently.",
  };
}

/** Line annotations from the query structure: what each clause line does. */
export function annotateSql(sql: string): CodeAnnotation[] {
  const out: CodeAnnotation[] = [];
  const lines = sql.split("\n");
  const add = (line: number, note: string, tone?: Tone) => { if (!out.some((a) => a.line === line)) out.push({ line, note, ...(tone ? { tone } : {}) }); };
  let inComment = false;
  lines.forEach((raw, i) => {
    const l = raw.trim();
    if (inComment || l.startsWith("/*")) { inComment = !l.includes("*/") ; return; }
    const ln = i + 1;
    let m: RegExpExecArray | null;
    if ((m = /^with\s+recursive\s+(\w+)/i.exec(l))) add(ln, `recursive CTE \`${m[1]}\`: anchor rows, then repeat`, "advanced");
    else if ((m = /^with\s+(\w+)\s+as\b/i.exec(l)) || (m = /^\)?\s*,\s*(\w+)\s+as\s*\(?\s*$/i.exec(l))) add(ln, `CTE \`${m[1]}\`: a named intermediate result`, "advanced");
    else if (/^(insert\s+into)\b/i.test(l)) add(ln, "adds rows", "advanced");
    else if (/^update\b/i.test(l)) add(ln, "changes existing rows", "advanced");
    else if (/^delete\s+from\b/i.test(l)) add(ln, "removes rows", "warning");
    else if (/^(create|alter)\s+table\b/i.test(l)) add(ln, "changes the table structure", "advanced");
    else if (/^on\s+conflict\b/i.test(l)) add(ln, "what to do when the key already exists", "advanced");
    else if (/^returning\b/i.test(l)) add(ln, "return the affected rows", "result");
    else if ((m = /^((?:inner|left|right|full|cross)(?:\s+outer)?\s+join|join)\s+(?:lateral\s+)?(\w+)/i.exec(l))) add(ln, `${m[1].toUpperCase().replace(/\s+/g, " ")} \`${m[2]}\``, "definition");
    else if (/^from\b/i.test(l)) add(ln, "where the rows come from");
    else if (/^where\b/i.test(l)) add(ln, /\(\s*select\b/i.test(l) ? "row filter using a subquery's value" : "row filter, before grouping", "definition");
    else if (/^group\s+by\b/i.test(l)) add(ln, "one row per group", "definition");
    else if (/^having\b/i.test(l)) add(ln, "group filter, after aggregation", "definition");
    else if (/^window\s+\w+\s+as\b/i.test(l)) add(ln, "named window definition", "advanced");
    else if (/\bover\s*(\(|\w)/i.test(l)) add(ln, "window function: keeps every row", "advanced");
    else if (/^(union(\s+all)?|intersect|except)\b/i.test(l)) add(ln, `set operation: ${l.split(/\s+/).slice(0, 2).join(" ").toUpperCase()}`, "advanced");
    else if (/^order\s+by\b/i.test(l)) add(ln, "final sort");
    else if (/^limit\b/i.test(l)) add(ln, "keep the first rows only");
    else if (/^select\b/i.test(l) && !out.some((a) => /output columns/.test(a.note))) add(ln, "output columns", "result");
  });
  return out.slice(0, 12);
}

/** "Using `X` instead of `Y`" pitfalls give concrete wrong and right code. */
export function pitfallCompare(p: string): { wrong: string; right: string } | null {
  const m = /`([^`]+)`[^`]*?\binstead of\b[^`]*?`([^`]+)`/i.exec(p);
  if (!m) return null;
  if ((p.match(/`/g) ?? []).length !== 4) return null;
  return { wrong: m[1], right: m[2] };
}

const ALT_RE = /\b(how (would|could|do|can) you|alternative|rewrite|without|instead|another way|other way|equivalent|what about|could .* (use|be written))\b/i;
/** A follow-up that describes another way to solve or extend the query (it carries code or names a different construct). */
export const isAlternative = (f: { question: string; answer: string }) => ALT_RE.test(f.question) && (/```|`[^`]+`/.test(f.answer) || f.answer.length > 120);

/**
 * "Reading the result" (master audit D-06): an interpretation built only from verified facts — the real result's row count
 * and columns, the order the checker enforces (sortRequired/orderBy, the same flags the submit check uses) and NULLs seen in
 * the real first rows. Nothing is inferred from the question text.
 */
export function readingTheResult(r: SqlResult, q: Pick<Question, "sortRequired" | "orderBy">): NoteBlock {
  const n = r.total;
  const cols = r.columns.map((c) => `\`${c}\``);
  const lines: string[] = [];
  lines.push(n === 0
    ? `The reference query returns **no rows** on the practice Northwind: an empty result is what matches there.`
    : `**${n} row${n === 1 ? "" : "s"}**, ${r.columns.length === 1 ? `one column (${cols[0]})` : `${r.columns.length} columns (${cols.join(", ")})`}${n === 1 ? ": one summary row, not a list" : ""}.`);
  if (n > r.rows.length && r.rows.length) lines.push(`The table shows the first ${r.rows.length}; on the practice data your query should return all ${n}.`);
  if (q.sortRequired && q.orderBy?.length) {
    lines.push(`Order is checked: sorted by ${q.orderBy.map((o) => `\`${o.column}\` ${o.desc ? "from highest to lowest" : "from lowest to highest"}`).join(", then ")}.`);
  } else if (n > 1) lines.push("Order is not checked: any row order is accepted, as long as the rows match.");
  const nullCols = r.columns.filter((_, i) => r.rows.some((row) => row[i] === null));
  if (nullCols.length) lines.push(`${nullCols.map((c) => `\`${c}\``).join(", ")} ${nullCols.length === 1 ? "is" : "are"} NULL in some of the rows shown: keep those rows, they are part of the answer.`);
  return { type: "callout", tone: "result", title: "Reading the result", md: lines.join(" ") };
}

function expectedColumns(expectedOutput: string): { columns: string[]; rows: string[][] } | null {
  const t = mdParts(expectedOutput).find((p) => p.kind === "table");
  if (!t || t.kind !== "table" || t.rows.length < 2) return null;
  return { columns: t.rows[0], rows: t.rows.slice(1).map((r) => r.map((c) => plain(c))) };
}

export function buildSqlNote(q: Question, deps: SqlNoteDeps): VisualNote {
  const id = noteId("sql", q.slug);
  const checks: string[] = [];
  const missing: string[] = [];
  const explained = new Set<string>();
  const miss = (section: string, text: string) => { explained.add(section); missing.push(text); };
  const sections: NoteSection[] = [];
  const ov = deps.override ?? null;
  let k = 0;
  const sec = (s: Omit<NoteSection, "kicker">) => sections.push({ ...s, kicker: String(++k) });

  // 1 Problem
  sec({ id: "problem", heading: "The problem", blocks: [...mdBlocks(q.problem), { type: "margin", md: `${q.difficulty} · ${q.topicLabel}`, tone: "graphite" }] });
  // 2 Objective
  sec({ id: "objective", heading: "Objective", blocks: [{ type: "callout", tone: "result", title: "Goal", md: inline(q.objective) }] });

  // 3 Concepts
  const gl = conceptGlossary(q.concepts);
  const conceptBlocks: NoteBlock[] = [];
  if (gl.entries.length) conceptBlocks.push({ type: "glossary", items: gl.entries.map((e) => ({ term: e.concept.term, md: e.concept.md, tone: e.concept.tone, tag: e.labels.join(", ") })) });
  if (gl.unmatched.length) conceptBlocks.push({ type: "margin", md: `Also practised: ${gl.unmatched.join(", ")}`, tone: "graphite" });
  if (gl.entries.length) sec({ id: "concepts", heading: "Concepts involved", blocks: conceptBlocks });
  else miss("concepts", "concept definitions (no glossary entry matched)");

  // 4 Tables
  const tables = realTables(q, deps.schema);
  const listed = q.tables.filter((t) => /^[a-z_]+$/.test(t) && !deps.schema.some((s) => s.name === t) && !["aliased", "twice", "three", "times", "being", "managed", "employee", "manager", "new", "e", "m", "e1", "e2", "c1", "c2", "p1", "p2"].includes(t));
  if (tables.length) {
    const er = erFor(tables, q.referenceQuery);
    const blocks: NoteBlock[] = [
      { type: "er", tables: er.tables, relations: er.relations, focus: tables.map((t) => t.name), columns: "all", caption: "Keys plus the columns this query reads, from schema.json. The dataset note has the full tables." },
      { type: "glossary", items: tables.map((t) => ({ term: t.name, md: columnsUsed(q.referenceQuery, t).map((c) => `\`${c}\``).join(", ") || "joined for its keys only", tag: `${t.columns.length} cols`, tone: "definition" as Tone })) },
    ];
    if (listed.length) blocks.push({ type: "margin", md: `Created by the query, not in Northwind: ${listed.map((t) => `\`${t}\``).join(", ")}`, tone: "advanced" });
    sec({ id: "tables", heading: "Relevant tables", layout: "wide", blocks });
    checks.push(`tables exist in schema.json: ${tables.map((t) => t.name).join(", ")}`);
  } else miss("tables", "relevant tables (none of the listed tables is in schema.json)");

  // 5 Approach + 6 Steps
  const parts = mdParts(q.approach);
  const lead = parts.filter((p) => p.kind === "para").map((p) => (p.kind === "para" ? p.text : ""));
  const list = parts.find((p) => p.kind === "ordered" || p.kind === "unordered");
  const items = list && (list.kind === "ordered" || list.kind === "unordered") ? list.items : [];
  const approachBlocks: NoteBlock[] = lead.map((t) => ({ type: "prose", md: inline(t) }));
  if (ov?.story) {
    approachBlocks.push(ov.story.flow);
    for (const n of ov.story.notes) approachBlocks.push({ type: "callout", tone: n.tone === "graphite" || n.tone === "highlight" ? "tip" : n.tone, title: n.title, md: n.md });
    checks.push("story flow authored (sql-overrides.ts), identifiers checked against schema/query");
  } else if (items.length >= 2) {
    approachBlocks.push({
      type: "flow", direction: "right", caption: "The plan at a glance (from the authored approach).",
      nodes: items.map((it, i) => ({ id: `s${i + 1}`, label: stepTitle(it, 48), ...(i === items.length - 1 ? { tone: "result" as Tone, shape: "pill" as const } : {}) })),
      edges: items.slice(1).map((_, i) => ({ from: `s${i + 1}`, to: `s${i + 2}` })),
    });
  }
  if (approachBlocks.length) sec({ id: "approach", heading: "Problem-solving approach", layout: ov?.story ? "wide" : "single", blocks: approachBlocks });
  else miss("approach", "approach");
  if (items.length) sec({ id: "steps", heading: "Step-by-step logic", blocks: [{ type: "steps", items: items.map((it, i) => ({ ...step(it), ...(i === items.length - 1 ? { tone: "result" as Tone } : {}) })) }] });
  else miss("steps", "step-by-step logic (approach has no list)");

  // 7 Syntax
  const syntaxKeys = detectSyntax(q.referenceQuery, deps.graph).slice(0, MAX_SYNTAX);
  if (syntaxKeys.length) {
    sec({ id: "syntax", heading: "Relevant syntax", layout: "two-col", blocks: syntaxKeys.map((key) => SYNTAX_BY_KEY[key]).map((s) => ({ type: "code", lang: "sql", code: s.code, caption: `**${s.title}**: ${s.note}` })) });
  } else miss("syntax", "relevant syntax (no construct detected)");

  // 8 Reference SQL (spoiler) + 9 explanation (spoiler)
  const sql = q.referenceQuery.trim();
  sec({ id: "solution", heading: "Reference SQL", spoiler: true, blocks: [{ type: "code", lang: "sql", code: sql, spoiler: true, annotations: annotateSql(sql), caption: "Reference solution. Notes in the margin follow the query's clauses." }] });
  if (q.why.trim()) sec({ id: "explanation", heading: "Why it works", spoiler: true, blocks: mdBlocks(q.why, { codeLang: "sql" }) });
  else miss("explanation", "explanation (why)");

  // 10 Execution logic
  let exec: FlowBlock | null = null;
  if (deps.graph?.ok) {
    exec = flowFromGraph(deps.graph.flow);
    checks.push(`query flow from the SQL parser: ${deps.graph.flow.nodes.length} steps (logical order)`);
  } else if (ov?.execution) {
    exec = ov.execution;
    checks.push("query flow authored (sql-overrides.ts): the parser cannot read this statement");
  }
  if (exec) sec({ id: "execution", heading: "Query execution logic", layout: "wide", spoiler: true, blocks: [exec, { type: "margin", md: "Logical order, not the planner. Use **Plan** on the question page for PostgreSQL's actual plan.", tone: "advanced" }] });
  else miss("execution", `query execution flow (${deps.graph && !deps.graph.ok ? deps.graph.reason : "not computed"})`);

  // 11 Expected output
  const exp = expectedColumns(q.expectedOutput);
  const outBlocks: NoteBlock[] = [];
  if (exp && exp.columns.length >= 2) outBlocks.push({ type: "table", columns: exp.columns, rows: exp.rows, caption: "Columns the result must have." });
  if (deps.result) {
    outBlocks.push({ type: "table", columns: deps.result.columns, rows: deps.result.rows, totalRows: deps.result.total, tone: "result", caption: `First rows the reference query returns on the practice Northwind (${deps.result.total} row${deps.result.total === 1 ? "" : "s"} in total).` });
    checks.push(`reference SQL ran on northwind: ${deps.result.total} row${deps.result.total === 1 ? "" : "s"}`);
  } else miss("output", "real output rows (reference query result not precomputed)");
  if (q.sortRequired && q.orderBy?.length) outBlocks.push({ type: "margin", md: `Row order matters: ${q.orderBy.map((o) => `\`${o.column}\`${o.desc ? " DESC" : ""}`).join(", ")}`, tone: "warning" });
  if (deps.result) outBlocks.push(readingTheResult(deps.result, q));
  if (outBlocks.length) sec({ id: "output", heading: "Expected output", layout: "wide", blocks: outBlocks });

  // 12 Common mistakes
  const mistakes: NoteBlock[] = [];
  if (q.watchOutFor.trim()) mistakes.push({ type: "callout", tone: "warning", title: "Watch out", md: inline(q.watchOutFor) });
  const plainPitfalls: string[] = [];
  for (const p of q.pitfalls) {
    const c = pitfallCompare(p);
    if (c) mistakes.push({ type: "compare", left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "sql", code: c.wrong }] }, right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "sql", code: c.right }] }, verdict: inline(p) });
    else plainPitfalls.push(inline(p));
  }
  if (plainPitfalls.length) mistakes.push({ type: "bullets", style: "cross", tone: "warning", items: plainPitfalls });
  if (mistakes.length) sec({ id: "mistakes", heading: "Common mistakes", tone: "warning", blocks: mistakes });
  else miss("mistakes", "common mistakes");

  // 13 Alternatives, 14 follow-ups
  const alts = q.followups.filter(isAlternative);
  const others = q.followups.filter((f) => !isAlternative(f));
  const qa = (f: { question: string; answer: string }): NoteBlock[] => [{ type: "prose", md: `**${inline(f.question)}**` }, ...mdBlocks(f.answer, { codeLang: "sql" })];
  if (alts.length) sec({ id: "alternatives", heading: "Alternative approaches", tone: "advanced", blocks: alts.slice(0, 3).flatMap(qa) });
  if (others.length) sec({ id: "follow-ups", heading: "Interview follow-ups", blocks: others.slice(0, 3).flatMap(qa) });

  // 15 Takeaways
  if (q.takeaway.trim()) sec({ id: "takeaways", heading: "Key takeaways", tone: "result", blocks: [{ type: "callout", tone: "result", title: "Remember", md: inline(q.takeaway) }, { type: "doodle", name: "lightbulb", tone: "result" }] });
  else miss("takeaways", "key takeaway");

  const related: RelatedLink[] = [
    { href: `/questions/${q.slug}`, label: `Practise Q${q.number}: ${q.title}`, kind: "problem" },
    { id: noteId("dataset", "northwind"), href: "/visual-notes/dataset/northwind", label: "Northwind dataset note", kind: "dataset" },
    { href: `/topics/${q.topic}`, label: `${q.topicLabel} topic`, kind: "lesson" },
    ...q.related
      .map((n) => deps.index?.find((x) => x.number === n))
      .filter((x): x is NonNullable<typeof x> => !!x)
      .map((x): RelatedLink => ({ id: noteId("sql", x.slug), href: `/visual-notes/sql/${x.slug}`, label: `Q${x.number}: ${x.title}`, kind: "note" })),
  ];

  const present = new Set(sections.map((s) => s.id));
  const absent = SQL_REQUIRED_SECTIONS.filter((s) => !present.has(s));
  const status: VisualNote["validation"]["status"] = !deps.result || !tables.length ? "needs-review" : absent.length ? "partial" : "complete";
  return {
    version: 1, id, kind: "sql", subject: "sql", title: q.title,
    summary: clip(plain(q.objective), 200), difficulty: q.difficulty as VisualNote["difficulty"], topic: q.topicLabel,
    source: { datasetId: "northwind", problemId: `Q${q.number}`, problemSlug: q.slug, topicId: q.topic },
    tags: [...new Set([...q.concepts, q.topicLabel])],
    related, sections,
    validation: { status, checks, missing: [...missing, ...absent.filter((s) => !explained.has(s)).map((s) => `section ${s}`)] },
  };
}
