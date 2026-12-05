/**
 * Authored dataset content (content/vnotes/datasets/<id>.ts) and the generated, test-verified data that goes with it
 * (content/vnotes/datasets/generated/<id>.json). Builders in this folder turn both into a VisualNote.
 */
import type { Cell, ErTable, FlowEdge, FlowNode, Md, Tone } from "../types";

/** One entry of public/data/datasets/index.json (Northwind is described by NORTHWIND_ENTRY). */
export interface DatasetIndexEntry {
  id: string;
  title: string;
  description: string;
  tables: string[];
  rows?: number;
  edgeCases?: string[];
}

export type QueryKind = "join" | "aggregation" | "subquery" | "window" | "cte" | "self-join" | "data-quality";

export interface DatasetQuery {
  /** Stable kebab-case id; also the section id suffix (`query-<id>`). */
  id: string;
  kind: QueryKind;
  title: string;
  /** The business question the query answers. */
  question: Md;
  /** Read-only SQL with a deterministic ORDER BY (the test reruns it and compares the stored first rows). */
  sql: string;
  /** How it works, 2–4 short sentences. */
  explain: Md;
  /** Logical order of the query, as a hand-drawn flow. */
  flow: { nodes: FlowNode[]; edges: FlowEdge[] };
  /** Optional line notes (1-based). */
  annotations?: { line: number; note: Md; tone?: Tone }[];
  /** Optional warning or advanced remark shown under the result. */
  watch?: { tone: "warning" | "advanced" | "tip"; md: Md };
  /** Rows shown from the result (default 5). */
  show?: number;
}

/** A representative sample: `SELECT <columns> FROM <table> ORDER BY <orderBy> LIMIT <limit>` (generated rows). */
export interface DatasetSample {
  table: string;
  columns: string[];
  orderBy: string;
  /** Optional WHERE clause (without the keyword) to pick representative rows. */
  where?: string;
  limit: number;
  note?: Md;
}

/** An observation backed by a query whose full result must equal `expect` (checked by the test). */
export interface DatasetFact {
  md: Md;
  sql: string;
  expect: Cell[][];
  tone?: Tone;
}

export interface DatasetContent {
  id: string;
  /** One plain-text sentence for cards and search. */
  summary: string;
  intro: Md[];
  context: { business: Md[]; technical: Md[] };
  purpose: Md[];
  /** Per-table role and grain (one row of the table = ...). Keys must be real table names. */
  tables: Record<string, { role: Md; grain: Md }>;
  /** Mind-map groups; every table appears in exactly one group. */
  groups: { label: string; tone?: Tone; tables: string[] }[];
  /** Important columns; type and PK/FK tags are added from the schema. */
  glossary: { table: string; column: string; md: Md; tone?: Tone }[];
  /** Small focused ER diagrams for the join paths learners use most. */
  keyPaths: { title: string; tables: string[]; md: Md }[];
  samples: DatasetSample[];
  /** SQL concepts practised; `guide` is a /concepts/<slug> page that must exist. */
  concepts: { label: string; md: Md; guide?: string }[];
  questions: Md[];
  useCases: Md[];
  queries: DatasetQuery[];
  /** Dataset traps (warnings). Defaults to index.json edgeCases when omitted. */
  watchOuts?: Md[];
  observations: DatasetFact[];
  /** Numbers quoted elsewhere in the narrative (glossary, tables, watch-outs, captions): checked by the test, not rendered. */
  verify: DatasetFact[];
  takeaways: Md[];
  tags: string[];
}

export interface GeneratedResult {
  columns: string[];
  rows: Cell[][];
  /** Total rows of the full result (or of the table, for samples). */
  total: number;
}

/** Written by `VN_UPDATE=1 npx vitest run src/test/vnotesDatasets` and compared on every normal run. */
export interface DatasetGenerated {
  id: string;
  /** Row count per table. */
  counts: Record<string, number>;
  /** ER schema parsed from the DDL (absent for Northwind, which loads public/data/schema.json). */
  schema?: ErTable[];
  /** Keyed by DatasetSample.table. */
  samples: Record<string, GeneratedResult>;
  /** Keyed by DatasetQuery.id. */
  queries: Record<string, GeneratedResult>;
  /** Northwind only: practice questions per table, from public/data/q/<slug>.json `tables`. */
  questionsByTable?: Record<string, { slug: string; title: string; number: number }[]>;
}
