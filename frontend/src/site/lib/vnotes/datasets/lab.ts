/**
 * Visual Notes for the Phase 6 lab datasets (master audit D-01, D-02). Pure builder: everything comes from the dataset's own
 * verified file, `src/site/content/datasets/<slug>/dataset.json` (schema with column descriptions, keys, rows, the documented
 * outcomes with their reference SQL and answers), plus generated, test-verified extras in
 * `content/vnotes/datasets/generated/lab.json` (result column names from PGlite, and the case studies and capstones that use the
 * dataset). Nothing is authored here: no narrative, no numbers, no rows.
 *
 * Ids are namespaced: the lab dataset `hr` is the note `dataset:lab-hr` at `/visual-notes/dataset/lab-hr`, so the practice
 * database note `dataset:hr` keeps its meaning. When both families have a dataset with the same id, each note says which one it
 * is and links to the other.
 */
import type { GraphResult } from "../../queryGraph";
import type { DatasetDoc } from "../../lab/contract";
import { SQL_TYPE } from "../../lab/contract";
import type { ErTable, GlossaryBlock, NoteBlock, NoteMeta, NoteSection, RelatedLink, VisualNote } from "../types";
import { noteId } from "../types";
import { erProblems, relationsOf } from "./schema";
import { keysTable, relationBullets } from "./build";
import { flowFromGraph } from "../problems/sqlNote";
import { SYNTAX_BY_KEY, detectSyntax } from "../problems/sqlSyntax";
import { clip } from "../problems/md";

export const LAB_PREFIX = "lab-";
export const labKey = (slug: string) => `${LAB_PREFIX}${slug}`;
export const labSlugOf = (key: string): string | null => (key.startsWith(LAB_PREFIX) ? key.slice(LAB_PREFIX.length) : null);
export const LAB_VERIFIED_BY = "src/test/vnotesLabDatasets.test.ts";
/** Rows shown per table in "Representative records", and per example query result. */
export const LAB_SAMPLE_ROWS = 5;
/** Columns shown per sample table, so the table fits a 360 px phone canvas (vnotesDiagramsRegistry). Every column is in "columns". */
export const LAB_SAMPLE_COLS = 4;
export const LAB_RESULT_ROWS = 8;

/** Written by `VN_UPDATE=1 npx vitest run src/test/vnotesLabDatasets` and compared on every normal run. */
export interface LabGenerated {
  /** Result column names of each outcome query, read from PGlite (outcome id → columns). */
  columns: Record<string, string[]>;
  /** Case studies (`content/cases/*.json`) whose `dataset` is this dataset, with their task titles (never the reference SQL). */
  cases: { id: string; title: string; tasks: string[] }[];
  /** Projects Lab capstones whose front matter says `dataset: ds-<slug>`. */
  capstones: { slug: string; title: string }[];
}
export interface LabStore {
  /** Hub metadata of every lab note, equal to metaOf(build) (test). */
  meta: NoteMeta[];
  datasets: Record<string, LabGenerated>;
}

export interface LabNoteInput {
  doc: DatasetDoc;
  generated: LabGenerated | null;
  /** buildGraphs(parsableSql(outcome.sql)) per outcome id; null where not computed. */
  graphs?: Record<string, GraphResult | null>;
  /** The practice database with the same id, when there is one (for the "which dataset is this" note and the cross-link). */
  practice?: { id: string; title: string } | null;
  /** Question summaries, to turn `sql:<number>` refs into links. */
  questions?: { number: number; slug: string; title: string }[];
}

const code = (s: string) => `\`${s}\``;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** ER tables from the dataset's column list (types shown as their PostgreSQL type, as in the DDL). */
export function labErTables(doc: DatasetDoc): ErTable[] {
  return doc.tables.map((t) => ({
    name: t.name,
    columns: t.columns.map((c) => ({ name: c.name, type: SQL_TYPE[c.type], pk: c.pk || undefined, fk: c.ref ? { table: c.ref.table, column: c.ref.column } : null, notNull: c.pk || !c.nullable || undefined })),
  }));
}

function keyTag(c: DatasetDoc["tables"][number]["columns"][number]): string {
  const parts = [SQL_TYPE[c.type]];
  if (c.pk) parts.unshift("PK");
  if (c.ref) parts.unshift(`FK → ${c.ref.table}`);
  if (c.nullable && !c.pk) parts.push("nullable");
  return parts.join(" · ");
}

/** Section ids for outcomes: `query-<outcome id>`. */
export const LAB_REQUIRED_SECTIONS = ["introduction", "overview", "context", "objectives", "tables", "columns", "keys", "relationships", "samples", "questions", "watch-outs", "source"] as const;

function refLink(ref: string, questions: LabNoteInput["questions"]): RelatedLink | null {
  const [kind, rest] = [ref.slice(0, ref.indexOf(":")), ref.slice(ref.indexOf(":") + 1).split("#")[0]];
  if (kind === "py") return { kind: "problem", id: noteId("python", rest), href: `/practice/python/${rest}`, label: `Python exercise: ${rest}` };
  if (kind === "sql") {
    const q = questions?.find((x) => String(x.number) === rest);
    return q ? { kind: "problem", id: noteId("sql", q.slug), href: `/questions/${q.slug}`, label: `Q${q.number} ${q.title}` } : null;
  }
  return null;
}

export function buildLabDatasetNote(input: LabNoteInput): VisualNote {
  const { doc, generated, graphs = {}, practice, questions } = input;
  const tables = labErTables(doc);
  const rels = relationsOf(tables);
  const problems = erProblems(tables, rels);
  const checks: string[] = [];
  const missing: string[] = [];
  const sections: NoteSection[] = [];
  let n = 0;
  const sec = (s: Omit<NoteSection, "kicker">) => sections.push({ ...s, kicker: String(++n) });
  const total = doc.tables.reduce((a, t) => a + t.rows.length, 0);

  checks.push(`schema: ${plural(tables.length, "table")}, ${plural(rels.length, "foreign key")} read from content/datasets/${doc.id}/dataset.json (its DDL equals the column list: lab dataset test)`);
  checks.push(`row counts counted from the dataset's own rows (${total.toLocaleString("en-US")} in all)`);

  // 1. Introduction, with "which dataset is this"
  const which: NoteBlock = practice
    ? {
        type: "callout", tone: "warning", title: "Which dataset is this?",
        md: `This is the **lab** dataset "${doc.title}", used by the case studies and the capstone in Labs and on [/datasets/${doc.id}](/datasets/${doc.id}). The SQL Playground has a different practice database with the same short name, "${practice.title}": [its notes](/visual-notes/dataset/${practice.id}). The two have different tables and rows.`,
      }
    : { type: "callout", tone: "definition", title: "Which dataset is this?", md: `This is the **lab** dataset "${doc.title}", used in Labs and on [/datasets/${doc.id}](/datasets/${doc.id}).` };
  sec({
    id: "introduction", heading: doc.title,
    blocks: [
      { type: "doodle", name: "database", caption: `${doc.title}: ${plural(tables.length, "table")}, ${plural(total, "row")}` },
      { type: "prose", md: doc.description },
      which,
      {
        type: "table", columns: ["table", "rows", "columns", "primary key"],
        rows: doc.tables.map((t) => [t.name, t.rows.length, t.columns.length, t.columns.filter((c) => c.pk).map((c) => c.name).join(", ")]),
        caption: "Counted from the dataset file.",
      },
    ],
  });

  // 2. Mind map: each table with its key columns
  sec({
    id: "overview", heading: "At a glance", layout: "wide",
    blocks: [{
      type: "mindmap", center: doc.title,
      branches: doc.tables.map((t) => ({
        label: t.name, tone: "definition" as const,
        children: [...t.columns.filter((c) => c.pk), ...t.columns.filter((c) => !c.pk && c.ref), ...t.columns.filter((c) => !c.pk && !c.ref)].slice(0, 4).map((c) => c.name),
      })),
      caption: "Each table with its key columns first (from the schema).",
    }],
  });

  // 3–4. Context and objectives (the dataset's own text)
  sec({ id: "context", heading: "Business context", blocks: [{ type: "prose", md: doc.context }] });
  sec({ id: "objectives", heading: "What it trains", blocks: [{ type: "bullets", style: "check", items: doc.objectives }] });

  // 5. Tables
  sec({
    id: "tables", heading: "Table by table",
    blocks: [{ type: "glossary", items: doc.tables.map((t) => ({ term: t.name, md: t.description, tag: `${t.rows.length.toLocaleString("en-US")} rows`, tone: "definition" as const })) }],
  });

  // 6. Column glossary: every column, from the data dictionary
  const items: GlossaryBlock["items"] = doc.tables.flatMap((t) => t.columns.map((c) => ({ term: `${t.name}.${c.name}`, md: c.description, tag: keyTag(c), tone: c.pk || c.ref ? ("definition" as const) : undefined })));
  sec({ id: "columns", heading: "Column glossary", blocks: [{ type: "glossary", items }, { type: "margin", tone: "definition", md: "Descriptions are the dataset's data dictionary; types and keys come from its schema." }] });
  checks.push(`column glossary: ${items.length} columns, every one with its data-dictionary description`);

  // 7–8. Keys and relationships
  sec({
    id: "keys", heading: "Primary and foreign keys",
    blocks: [
      { type: "callout", tone: "definition", title: "Primary key", md: "The column whose value identifies exactly one row." },
      { type: "callout", tone: "definition", title: "Foreign key", md: "A column whose value must exist as a key in another table: the line you join along." },
      keysTable(tables),
    ],
  });
  sec({
    id: "relationships", heading: "Relationships", layout: "wide",
    blocks: [
      { type: "er", tables, relations: rels, columns: tables.length > 6 ? "keys" : "all", caption: `${plural(tables.length, "table")}, ${plural(rels.length, "relationship")}. Arrows go from the foreign key to the key it references.` },
      ...(rels.length ? relationBullets(tables) : []),
    ],
  });

  // 9. Representative records: the first rows of each table (ordered by primary key in the file)
  sec({
    id: "samples", heading: "Representative records",
    blocks: [
      { type: "margin", md: "Real rows from the dataset file, first rows by primary key.", tone: "result" },
      ...doc.tables.map((t): NoteBlock => {
        const cut = t.columns.length > LAB_SAMPLE_COLS;
        return { type: "table", columns: t.columns.slice(0, LAB_SAMPLE_COLS).map((c) => c.name), rows: t.rows.slice(0, LAB_SAMPLE_ROWS).map((r) => r.slice(0, LAB_SAMPLE_COLS)), totalRows: t.rows.length, caption: `**${t.name}**${cut ? `: first ${LAB_SAMPLE_COLS} of ${t.columns.length} columns (all are listed under Columns)` : ""}` };
      }),
    ],
  });
  checks.push(`sample rows: the first ${LAB_SAMPLE_ROWS} rows of each table, copied from the file`);

  // 10. Analytical questions (the documented outcomes)
  sec({ id: "questions", heading: "Analytical questions it answers", blocks: [{ type: "bullets", style: "number", items: doc.outcomes.map((o) => o.question) }] });

  // 11. Example queries with their verified answers
  const used = new Map<string, string[]>();
  let verified = 0;
  for (const o of doc.outcomes) {
    const graph = graphs[o.id] ?? null;
    const cols = generated?.columns[o.id];
    const blocks: NoteBlock[] = [{ type: "prose", md: o.question }, { type: "code", lang: "sql", code: o.sql }];
    if (graph?.ok) blocks.push({ ...flowFromGraph(graph.flow), direction: "right" });
    for (const k of detectSyntax(o.sql, graph)) used.set(k, [...(used.get(k) ?? []), o.id]);
    if (cols && cols.length === (o.answer[0]?.length ?? cols.length)) {
      verified++;
      blocks.push({ type: "table", columns: cols, rows: o.answer.slice(0, LAB_RESULT_ROWS), totalRows: o.answer.length, tone: "result", caption: `${o.answer.length > LAB_RESULT_ROWS ? `First ${LAB_RESULT_ROWS} of ` : ""}${plural(o.answer.length, "row")} returned on the dataset.` });
    } else missing.push(`result columns of example query "${o.id}"`);
    sec({ id: `query-${o.id}`, heading: `Example: ${clip(o.question.replace(/\.$/, ""), 70)}`, blocks });
  }
  if (!doc.outcomes.length) missing.push("example queries");
  if (verified) checks.push(`${plural(verified, "example query", "example queries")}: each re-run in PGlite and equal to the documented answer (${LAB_VERIFIED_BY})`);

  // 12. SQL in these queries (generic definitions from the shared syntax library)
  if (used.size) {
    sec({
      id: "concepts", heading: "SQL these queries use",
      blocks: [{ type: "glossary", items: [...used.entries()].map(([k, ids]) => ({ term: SYNTAX_BY_KEY[k].title, md: `${SYNTAX_BY_KEY[k].note} Used by ${ids.length === doc.outcomes.length ? "every example" : ids.map((id) => code(id)).join(", ")}.`, tone: "definition" as const })) }],
    });
  }

  // 13. Things to watch: nullable columns and self-references, read from the schema
  const nullable = doc.tables.flatMap((t) => t.columns.filter((c) => c.nullable && !c.pk).map((c) => `${code(`${t.name}.${c.name}`)} can be NULL: ${c.description}`));
  const selfRefs = rels.filter((r) => r.from.table === r.to.table).map((r) => `${code(`${r.from.table}.${r.from.column}`)} points back to ${code(r.to.table)}: join the table to itself with two aliases.`);
  sec({
    id: "watch-outs", heading: "Things to watch", tone: "warning",
    blocks: [{ type: "bullets", style: "cross", tone: "warning", items: [...nullable, ...selfRefs].length ? [...nullable, ...selfRefs] : ["No nullable columns and no self-references in this schema."] }],
  });

  // 14. Where it is used
  const related: RelatedLink[] = [{ kind: "dataset", href: `/datasets/${doc.id}`, label: `${doc.title}: dataset page, rows and CSV download` }];
  if (practice) related.push({ kind: "note", id: noteId("dataset", practice.id), href: `/visual-notes/dataset/${practice.id}`, label: `Practice database "${practice.title}" (a different dataset)` });
  const useItems: string[] = [];
  for (const c of generated?.cases ?? []) {
    useItems.push(`Case study: [${c.title}](/lab/cases/${c.id})${c.tasks?.length ? `. Tasks: ${c.tasks.join("; ")}.` : ""}`);
    related.push({ kind: "lesson", href: `/lab/cases/${c.id}`, label: `Case study: ${c.title}` });
  }
  for (const p of generated?.capstones ?? []) {
    useItems.push(`Capstone: [${p.title}](/projects-lab/${p.slug})`);
    related.push({ kind: "lesson", href: `/projects-lab/${p.slug}`, label: p.title });
  }
  const seen = new Set<string>();
  for (const r of doc.related) {
    const l = refLink(r, questions);
    if (!l || seen.has(l.href)) continue;
    seen.add(l.href);
    useItems.push(`[${l.label}](${l.href})`);
    related.push(l);
  }
  if (useItems.length) sec({ id: "used-in", heading: "Where it is used", blocks: [{ type: "bullets", style: "arrow", items: useItems }] });
  else missing.push("case studies or capstones that use the dataset");

  // 15. Source and licence
  sec({
    id: "source", heading: "Where the data comes from",
    blocks: [
      { type: "prose", md: doc.licence.text },
      { type: "margin", tone: "graphite", md: `Generator ${code(doc.provenance.generator)}, seed ${doc.provenance.seed}: the same rows on every build.` },
    ],
  });

  if (!generated) missing.push("generated data (content/vnotes/datasets/generated/lab.json)");
  if (problems.length) missing.push(...problems.map((p) => `ER: ${p}`));
  const status: VisualNote["validation"]["status"] = problems.length ? "needs-review" : missing.length ? "partial" : "complete";

  return {
    version: 1,
    id: noteId("dataset", labKey(doc.id)),
    kind: "dataset",
    subject: "sql",
    title: `${doc.title} (lab dataset)`,
    summary: doc.description,
    topic: "Datasets",
    source: { datasetId: labKey(doc.id) },
    tags: [...new Set(["lab", doc.id, ...tables.map((t) => t.name)])],
    related,
    sections,
    validation: { status, checks, missing },
  };
}

