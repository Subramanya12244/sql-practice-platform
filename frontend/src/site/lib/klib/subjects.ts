/**
 * Knowledge Library subjects (Agent B, library core): labels, blurbs and the mapping tables that put every existing
 * vocabulary onto one `KlibSubject`. Three vocabularies exist today (audit B R9): theory-note categories, the Learn hub
 * `Subject` (learnTopics.ts), Visual Notes `NoteSubject`, plus Daily Learning phases. A wrong row here mis-files content,
 * so `src/test/klibRegistry.test.ts` pins every table.
 *
 * `null` means "not a library subject": the item is left out of the library on purpose. Analyst material (statistics,
 * Excel, EDA, visualisation, Power BI, storytelling, business analytics, analyst interview) files under `analytics`
 * (dual-format lead decision 2026-12-11); capstones and the engineer interview phase stay out (exercises, not theory).
 * Pure data, no imports beyond types: safe for SSR, the browser and the index script.
 */
import type { Difficulty, KlibSubject } from "./types";

export interface SubjectMeta { id: KlibSubject; label: string; short: string; blurb: string }

/** Display order = URL segment order on the hub. Labels match KLIB_SUBJECTS in types.ts. */
export const SUBJECT_META: readonly SubjectMeta[] = [
  { id: "sql", label: "SQL", short: "SQL", blurb: "Querying, joins, aggregation, window functions, schema design, transactions and performance in PostgreSQL." },
  { id: "python", label: "Python", short: "Python", blurb: "The language itself: data types, control flow, functions, OOP, iterators, decorators, testing and tooling." },
  { id: "apis", label: "APIs and HTTP", short: "APIs", blurb: "How clients talk to servers: HTTP, REST, status codes, authentication, pagination, retries and webhooks." },
  { id: "data-engineering", label: "Data Engineering", short: "Data Eng.", blurb: "Pipelines end to end: ingestion, ETL and ELT, warehousing and modelling, Spark, Airflow, quality and CDC." },
  { id: "pandas-numpy", label: "Pandas and NumPy", short: "Pandas/NumPy", blurb: "Arrays, broadcasting and vectorised maths; DataFrames, selection, GroupBy, merges, reshaping and performance." },
  { id: "devtools", label: "Developer Tools and Backend", short: "Dev tools", blurb: "The tools around the code: Git, the shell, Docker, PostgreSQL as a server, configuration, testing and deployment." },
  // Dual-format library (lead decision 2026-12-11): the analyst material (statistics, Excel, EDA, visualisation, BI, storytelling).
  { id: "analytics", label: "Data Analytics", short: "Analytics", blurb: "Statistics, Excel, exploratory analysis, visualisation, Power BI, dashboards, storytelling and business metrics." },
];

export const SUBJECT_IDS: readonly KlibSubject[] = SUBJECT_META.map((s) => s.id);
export const isKlibSubject = (s: string | undefined): s is KlibSubject => !!s && (SUBJECT_IDS as readonly string[]).includes(s);
export const subjectMeta = (s: KlibSubject): SubjectMeta => SUBJECT_META.find((m) => m.id === s)!;

// ── Theory notes (content/notes/<category>/<slug>.md) ────────────────────
/** Note folder → subject. Every folder in content/notes must appear here (tested). */
export const NOTE_CATEGORY_SUBJECT: Readonly<Record<string, KlibSubject>> = {
  fundamentals: "sql", joins: "sql", aggregations: "sql", subqueries: "sql", ctes: "sql", "window-functions": "sql",
  "set-operators": "sql", "advanced-sql": "sql",
  python: "python",
  etl: "data-engineering", warehousing: "data-engineering", spark: "data-engineering", airflow: "data-engineering",
  dbt: "data-engineering", cloud: "data-engineering",
};
/** Single notes whose subject is not their folder's (a pandas overview filed under python, and so on). */
export const NOTE_SLUG_SUBJECT: Readonly<Record<string, KlibSubject>> = {
  "python-pandas": "pandas-numpy",
  "python-numpy": "pandas-numpy",
  "python-api-integration": "apis",
  "python-database-connectivity": "devtools",
};
export const subjectOfNote = (slug: string, category: string): KlibSubject | null =>
  NOTE_SLUG_SUBJECT[slug] ?? NOTE_CATEGORY_SUBJECT[category] ?? null;

// ── Learn hub Subject (learnTopics.ts) ───────────────────────────────────
/** The Learn hub's four subjects. `analytics` (Excel, statistics, BI) has no library subject yet. */
export const LEARN_SUBJECT_TO_KLIB: Readonly<Record<"sql" | "python" | "analytics" | "engineering", KlibSubject | null>> = {
  sql: "sql", python: "python", analytics: null, engineering: "data-engineering",
};

// ── Visual Notes NoteSubject (lib/vnotes/types.ts) ───────────────────────
export const VNOTE_SUBJECT_TO_KLIB: Readonly<Record<"sql" | "python" | "pandas" | "numpy" | "data-engineering", KlibSubject>> = {
  sql: "sql", python: "python", pandas: "pandas-numpy", numpy: "pandas-numpy", "data-engineering": "data-engineering",
};

// ── Daily Learning phases (content/daily/curriculum.json) ────────────────
/** Phase id → subject. Every phase must appear (tested). */
export const DAILY_PHASE_SUBJECT: Readonly<Record<string, KlibSubject | null>> = {
  "python-fundamentals": "python", "python-intermediate": "python", "python-testing": "python",
  "sql-fundamentals": "sql", "sql-advanced": "sql",
  numpy: "pandas-numpy", pandas: "pandas-numpy",
  "statistics-foundations": "analytics",
  excel: "analytics", "analyst-statistics": "analytics", eda: "analytics", visualisation: "analytics", "power-bi": "analytics", storytelling: "analytics",
  "business-analytics": "analytics", "analyst-interview": "analytics", "analyst-capstone": null,
  "analyst-data-prep": "data-engineering",
  "ingestion-csv-excel": "data-engineering", "sql-python-eng": "data-engineering", etl: "data-engineering",
  "data-quality": "data-engineering", warehousing: "data-engineering", airflow: "data-engineering", spark: "data-engineering",
  "engineer-capstone": "data-engineering", "engineer-interview": null,
  "rest-api": "apis",
  "linux-tools": "devtools",
};
/** Single days whose subject differs from their phase (Linux and Git inside "Intermediate Python", the API days of the analyst path...). */
export const DAILY_DAY_SUBJECT: Readonly<Record<string, KlibSubject | null>> = {
  d029: "devtools", d030: "devtools",
  a163: "apis", a164: "apis",
  a167: "sql", a170: "python",
  e169: "sql", e170: "python", e171: "data-engineering",
};
export const subjectOfDay = (id: string, phase: string): KlibSubject | null =>
  id in DAILY_DAY_SUBJECT ? DAILY_DAY_SUBJECT[id] : DAILY_PHASE_SUBJECT[phase] ?? null;

// ── Mind maps (content/mindmaps/<slug>.json) ─────────────────────────────
/** Track maps; every other map is a SQL map (as MindMapPages.tsx files them). */
export const MINDMAP_SUBJECT: Readonly<Record<string, KlibSubject>> = {
  "python-track": "python",
  "etl-track": "data-engineering", "warehousing-track": "data-engineering", "spark-track": "data-engineering",
  "airflow-track": "data-engineering", "dbt-track": "data-engineering", "cloud-track": "data-engineering",
};
export const subjectOfMap = (slug: string): KlibSubject => MINDMAP_SUBJECT[slug] ?? "sql";

// ── Difficulty ───────────────────────────────────────────────────────────
/**
 * Two scales exist (audit A §4): Beginner–Expert (notes, lessons, patterns) and Easy/Medium/Hard (questions, Python,
 * Visual Notes). Both map onto the library's three levels. Unknown or missing → undefined (never guessed).
 */
export const DIFFICULTY_MAP: Readonly<Record<string, Difficulty>> = {
  Beginner: "Beginner", Easy: "Beginner",
  Intermediate: "Intermediate", Medium: "Intermediate",
  Advanced: "Advanced", Expert: "Advanced", Hard: "Advanced",
};
export const normalizeDifficulty = (raw: string | undefined): Difficulty | undefined => (raw ? DIFFICULTY_MAP[raw.trim()] : undefined);
export const DIFFICULTIES: readonly Difficulty[] = ["Beginner", "Intermediate", "Advanced"];
