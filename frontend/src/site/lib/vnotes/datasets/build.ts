/**
 * Dataset note builder (Agent B). Pure: schema, authored content and generated (test-verified) data are injected.
 *
 * With authored content and generated data → full note (status "complete" when every required section exists).
 * Without authored content (a new `<id>.sql` + index.json entry) → schema-only note, status "partial", `missing` says what.
 */
import type { ErTable, GlossaryBlock, NoteBlock, NoteSection, RelatedLink, TableBlock, VisualNote } from "../types";
import { noteId } from "../types";
import { erProblems, pkColumns, relationsOf, subsetEr } from "./schema";
import type { DatasetContent, DatasetGenerated, DatasetIndexEntry, QueryKind } from "./types";

export interface DatasetNoteInput {
  entry: DatasetIndexEntry;
  tables: ErTable[];
  /** Where the schema came from, for the validation checks (e.g. "public/data/schema.json"). */
  schemaSource: string;
  content?: DatasetContent | null;
  generated?: DatasetGenerated | null;
  /** The lab dataset with the same id, when there is one (D-02): the note says which is which and links to it. */
  labNamesake?: { key: string; title: string } | null;
}

/** Kinds every authored dataset note must show (the data of all six built-in datasets supports them). */
export const REQUIRED_QUERY_KINDS: QueryKind[] = ["join", "aggregation", "subquery", "window"];
export const VERIFIED_BY = "src/test/vnotesDatasets.test.ts";

const code = (s: string) => `\`${s}\``;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function keyTag(t: ErTable, column: string): string {
  const c = t.columns.find((x) => x.name === column);
  if (!c) return "";
  const parts = [c.type];
  if (c.pk) parts.unshift("PK");
  if (c.fk) parts.unshift(`FK → ${c.fk.table}`);
  return parts.join(" · ");
}

function columnFacts(c: ErTable["columns"][number]): string {
  const bits = [code(c.type)];
  if (c.pk) bits.push("part of the primary key");
  if (c.fk) bits.push(`references ${code(`${c.fk.table}.${c.fk.column}`)}`);
  bits.push(c.notNull ? "not null" : "nullable");
  return bits.join(", ");
}

export function keysTable(tables: ErTable[]): TableBlock {
  return {
    type: "table",
    columns: ["table", "primary key", "foreign keys"],
    rows: tables.map((t) => [
      t.name,
      pkColumns(t).join(", ") || "(none)",
      t.columns.filter((c) => c.fk).map((c) => `${c.name} → ${c.fk!.table}.${c.fk!.column}`).join("; ") || "—",
    ]),
    caption: "Read from the schema: every primary key and every foreign key column.",
  };
}

export function relationBullets(tables: ErTable[]): NoteBlock[] {
  const rels = relationsOf(tables);
  const self = rels.filter((r) => r.from.table === r.to.table);
  const out: NoteBlock[] = [
    {
      type: "bullets", style: "arrow",
      items: rels.map((r) => `${code(`${r.from.table}.${r.from.column}`)} → ${code(`${r.to.table}.${r.to.column}`)}: many **${r.from.table}** rows per **${r.to.table}** row${r.from.table === r.to.table ? " (self-reference)" : ""}`),
    },
  ];
  if (self.length) {
    out.push({
      type: "callout", tone: "advanced", title: "Self-reference",
      md: `${self.map((r) => code(`${r.from.table}.${r.from.column}`)).join(" and ")} point${self.length === 1 ? "s" : ""} back to the same table: join the table to itself with two aliases, or walk the levels with a recursive CTE.`,
    });
  }
  return out;
}

function tableOfCounts(tables: ErTable[], counts: Record<string, number> | undefined, content?: DatasetContent | null): TableBlock {
  return {
    type: "table",
    columns: counts ? ["table", "rows", "columns", "one row is"] : ["table", "columns", "primary key"],
    rows: tables.map((t) =>
      counts
        ? [t.name, counts[t.name] ?? null, t.columns.length, content?.tables[t.name]?.grain ?? ""]
        : [t.name, t.columns.length, pkColumns(t).join(", ")],
    ),
    caption: counts ? "Row counts measured on the practice database." : "Read from the dataset DDL.",
  };
}

const sec = (s: NoteSection): NoteSection => s;

export function buildDatasetNote(input: DatasetNoteInput): VisualNote {
  const { entry, tables, schemaSource, content, generated, labNamesake } = input;
  const rels = relationsOf(tables);
  const problems = erProblems(tables, rels);
  const checks: string[] = [];
  const missing: string[] = [];
  const sections: NoteSection[] = [];
  let n = 0;
  const kick = () => String(++n);

  if (!tables.length) missing.push("schema (DDL not available)");
  else {
    checks.push(`schema: ${plural(tables.length, "table")}, ${plural(rels.length, "foreign key")} read from ${schemaSource}`);
    if (!problems.length) checks.push("every ER relation references an existing table and column");
  }

  // 1. Introduction
  sections.push(sec({
    id: "introduction", heading: entry.title, kicker: kick(),
    blocks: [
      { type: "doodle", name: "database", caption: `${entry.title}: ${plural(tables.length, "table")}${generated ? `, ${Object.values(generated.counts).reduce((a, b) => a + b, 0).toLocaleString("en-US")} rows` : ""}` },
      ...(content ? content.intro.map((md): NoteBlock => ({ type: "prose", md })) : [{ type: "prose", md: entry.description } as NoteBlock]),
      ...(labNamesake ? [{
        type: "callout", tone: "warning", title: "Which dataset is this?",
        md: `This is the **practice database** "${entry.title}" that the SQL Playground loads. Labs use a different dataset with the same short name, "${labNamesake.title}" ([its notes](/visual-notes/dataset/${labNamesake.key})). The two have different tables and rows.`,
      } as NoteBlock] : []),
      ...(tables.length ? [tableOfCounts(tables, generated?.counts, content)] : []),
    ],
  }));
  if (generated) checks.push(`row counts per table measured in PGlite (${VERIFIED_BY})`);

  // 2. Overview mind map
  const groups = content?.groups ?? [{ label: "Tables", tables: tables.map((t) => t.name) }];
  sections.push(sec({
    id: "overview", heading: "At a glance", kicker: kick(), layout: "wide",
    blocks: [{
      type: "mindmap", center: entry.title,
      branches: [
        ...groups.map((g) => ({ label: g.label, tone: g.tone, children: g.tables })),
        ...(content ? [{ label: "Practises", tone: "definition" as const, children: content.concepts.slice(0, 6).map((c) => c.label) }] : []),
      ],
      caption: content ? "Tables grouped by what they record, and the SQL skills the dataset trains." : "Tables of the dataset (no authored grouping yet).",
    }],
  }));

  // 3–4. Context and purpose (authored only)
  if (content) {
    sections.push(sec({
      id: "context", heading: "Business and technical context", kicker: kick(), layout: "two-col",
      blocks: [
        ...content.context.business.map((md): NoteBlock => ({ type: "prose", md })),
        { type: "bullets", style: "dot", tone: "definition", items: content.context.technical },
      ],
    }));
    sections.push(sec({ id: "purpose", heading: "Why practise on it", kicker: kick(), blocks: [{ type: "bullets", style: "check", items: content.purpose }] }));
  } else missing.push("business/technical context", "purpose");

  // 5. Tables
  if (tables.length) {
    const items: GlossaryBlock["items"] = tables.map((t) => {
      const a = content?.tables[t.name];
      const count = generated?.counts[t.name];
      return {
        term: t.name,
        md: a ? `${a.role} **One row:** ${a.grain}` : `${plural(t.columns.length, "column")}; primary key ${pkColumns(t).map(code).join(", ") || "none"}.`,
        tag: count !== undefined ? `${count} rows` : `${t.columns.length} cols`,
        tone: "definition",
      };
    });
    sections.push(sec({ id: "tables", heading: "Table by table", kicker: kick(), blocks: [{ type: "glossary", items }] }));
    if (content && tables.some((t) => !content.tables[t.name])) missing.push("table descriptions for some tables");
    if (!content) missing.push("table descriptions");
  }

  // 6. Column glossary
  if (tables.length) {
    const items: GlossaryBlock["items"] = content
      ? content.glossary.map((g) => {
          const t = tables.find((x) => x.name === g.table)!;
          return { term: `${g.table}.${g.column}`, md: g.md, tag: t ? keyTag(t, g.column) : "", tone: g.tone ?? "definition" };
        })
      : tables.flatMap((t) => t.columns.map((c) => ({ term: `${t.name}.${c.name}`, md: columnFacts(c), tag: c.pk ? "PK" : c.fk ? "FK" : c.type, tone: "definition" as const })));
    sections.push(sec({
      id: "columns", heading: "Column glossary", kicker: kick(),
      blocks: [
        { type: "glossary", items },
        ...(content ? [{ type: "margin", tone: "definition", md: "Types and PK/FK tags come from the schema; the notes say what each value means." } as NoteBlock] : []),
      ],
    }));
  }

  // 7. Keys
  if (tables.length) {
    sections.push(sec({
      id: "keys", heading: "Primary and foreign keys", kicker: kick(),
      blocks: [
        { type: "callout", tone: "definition", title: "Primary key", md: "The column (or columns) whose value identifies exactly one row. Composite keys list every column." },
        { type: "callout", tone: "definition", title: "Foreign key", md: "A column whose value must exist as a key in another table: the line you join along." },
        keysTable(tables),
      ],
    }));
  }

  // 8. Relationships (full ER) and key paths
  if (tables.length) {
    sections.push(sec({
      id: "relationships", heading: "Relationships", kicker: kick(), layout: "wide",
      blocks: [
        { type: "er", tables, relations: rels, columns: tables.length > 6 ? "keys" : "all", caption: `${plural(tables.length, "table")}, ${plural(rels.length, "relationship")}. Arrows go from the foreign key to the key it references.` },
        ...relationBullets(tables),
      ],
    }));
  }
  if (content) {
    const blocks: NoteBlock[] = [];
    for (const p of content.keyPaths) {
      const sub = subsetEr(tables, p.tables);
      blocks.push({ type: "prose", md: `**${p.title}.** ${p.md}` });
      blocks.push({ type: "er", tables: sub.tables, relations: sub.relations, columns: "keys", focus: [p.tables[0]], caption: p.tables.join(" → ") });
    }
    sections.push(sec({ id: "join-paths", heading: "Join paths to know", kicker: kick(), layout: "wide", blocks }));
  } else missing.push("focused join paths");

  // 9. Sample records
  if (content && generated) {
    const blocks: NoteBlock[] = [];
    let ok = 0;
    for (const s of content.samples) {
      const r = generated.samples[s.table];
      if (!r) { missing.push(`sample rows for ${s.table}`); continue; }
      ok++;
      blocks.push({ type: "table", columns: r.columns, rows: r.rows, totalRows: r.total, caption: `**${s.table}**${s.note ? `: ${s.note}` : ""}` });
    }
    if (ok) {
      sections.push(sec({ id: "samples", heading: "Representative records", kicker: kick(), blocks: [{ type: "margin", md: "Real rows from the practice database, a few columns each.", tone: "result" }, ...blocks] }));
      checks.push(`${plural(ok, "sample table")}: rows re-read in PGlite and compared (${VERIFIED_BY})`);
    }
  } else missing.push("sample records");

  // 10–12. Concepts, analytical questions, use cases
  if (content) {
    sections.push(sec({
      id: "concepts", heading: "SQL concepts it practises", kicker: kick(),
      blocks: [{ type: "glossary", items: content.concepts.map((c) => ({ term: c.label, md: c.guide ? `${c.md} [Concept guide](/concepts/${c.guide})` : c.md, tone: "definition" })) }],
    }));
    sections.push(sec({ id: "questions", heading: "Common analytical questions", kicker: kick(), blocks: [{ type: "bullets", style: "number", items: content.questions }] }));
    sections.push(sec({ id: "use-cases", heading: "Business use cases", kicker: kick(), blocks: [{ type: "bullets", style: "arrow", items: content.useCases }] }));
  } else missing.push("SQL concepts", "analytical questions", "business use cases");

  // 13. Example queries
  if (content) {
    let verified = 0;
    for (const q of content.queries) {
      const r = generated?.queries[q.id];
      const blocks: NoteBlock[] = [
        { type: "prose", md: q.question },
        { type: "code", lang: "sql", code: q.sql, annotations: q.annotations },
        { type: "flow", direction: "right", nodes: q.flow.nodes, edges: q.flow.edges, caption: "Logical order of the query." },
        { type: "prose", md: q.explain },
      ];
      if (r) {
        verified++;
        const show = q.show ?? 5;
        blocks.push({ type: "table", columns: r.columns, rows: r.rows.slice(0, show), totalRows: r.total, tone: "result", caption: `First ${Math.min(show, r.total)} of ${plural(r.total, "row")} returned on ${entry.title}.` });
      } else missing.push(`result of example query "${q.id}"`);
      if (q.watch) blocks.push({ type: "callout", tone: q.watch.tone, md: q.watch.md });
      sections.push(sec({ id: `query-${q.id}`, heading: `Example: ${q.title}`, kicker: kick(), tone: q.kind === "window" || q.kind === "cte" ? "advanced" : undefined, blocks }));
    }
    for (const k of REQUIRED_QUERY_KINDS) if (!content.queries.some((q) => q.kind === k)) missing.push(`${k} example query`);
    if (verified) checks.push(`${plural(verified, "example query", "example queries")} re-run in PGlite; first rows and row counts match (${VERIFIED_BY})`);
  } else missing.push("example queries");

  // 14. Watch-outs (authored, else the dataset's own edge-case list)
  const watch = content?.watchOuts ?? entry.edgeCases ?? [];
  if (watch.length) {
    sections.push(sec({ id: "watch-outs", heading: "Traps in the data", kicker: kick(), tone: "warning", blocks: [{ type: "bullets", style: "cross", tone: "warning", items: watch }] }));
  }

  // 15. Observations and takeaways
  if (content) {
    sections.push(sec({
      id: "observations", heading: "Observations and takeaways", kicker: kick(),
      blocks: [
        { type: "bullets", style: "check", tone: "result", items: content.observations.map((o) => o.md) },
        ...content.takeaways.map((md): NoteBlock => ({ type: "callout", tone: "result", md })),
      ],
    }));
    if (content.observations.length) checks.push(`${plural(content.observations.length, "observation")} each re-checked against a query result (${VERIFIED_BY})`);
  } else missing.push("observations and takeaways");

  // 16. Practice questions by table (Northwind)
  const related: RelatedLink[] = [];
  const qbt = generated?.questionsByTable;
  if (qbt) {
    const blocks: NoteBlock[] = [];
    for (const t of tables) {
      const qs = qbt[t.name] ?? [];
      if (!qs.length) continue;
      const shown = qs.slice(0, 8);
      blocks.push({
        type: "bullets", style: "arrow",
        items: [`**${t.name}**: used by ${plural(qs.length, "practice question")}${qs.length > shown.length ? `; the first ${shown.length}:` : ":"}`, ...shown.map((q) => `[Q${String(q.number).padStart(2, "0")} ${q.title}](/questions/${q.slug})`)],
      });
    }
    sections.push(sec({ id: "practice", heading: "Practice questions by table", kicker: kick(), blocks }));
    checks.push("practice-question links derived from public/data/q/*.json `tables` (only real schema tables)");
    const seen = new Set<string>();
    for (const q of Object.values(qbt).flat().sort((a, b) => a.number - b.number)) {
      if (seen.has(q.slug)) continue;
      seen.add(q.slug);
      related.push({ kind: "problem", id: noteId("sql", q.slug), href: `/questions/${q.slug}`, label: `Q${q.number} ${q.title}` });
    }
  }

  related.unshift(
    { kind: "dataset", href: "/playground", label: `Query ${entry.title} in the SQL playground` },
    ...(labNamesake ? [{ kind: "note" as const, id: noteId("dataset", labNamesake.key), href: `/visual-notes/dataset/${labNamesake.key}`, label: `Lab dataset "${labNamesake.title}" (a different dataset)` }] : []),
    { kind: "note", id: noteId("subject", "sql"), href: "/visual-notes/subject/sql", label: "SQL subject map" },
  );
  for (const c of content?.concepts ?? []) if (c.guide) related.push({ kind: "concept", href: `/concepts/${c.guide}`, label: c.label });

  if (problems.length) missing.push(...problems.map((p) => `ER: ${p}`));
  const status: VisualNote["validation"]["status"] = problems.length ? "needs-review" : missing.length ? "partial" : "complete";

  return {
    version: 1,
    id: noteId("dataset", entry.id),
    kind: "dataset",
    subject: "sql",
    title: `${entry.title} dataset`,
    summary: content?.summary ?? entry.description,
    topic: "Datasets",
    source: { datasetId: entry.id },
    tags: [...new Set([...(content?.tags ?? []), ...tables.map((t) => t.name)])],
    related,
    sections,
    validation: { status, checks, missing },
  };
}
