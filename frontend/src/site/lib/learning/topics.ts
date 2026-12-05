/**
 * The cross-domain topic taxonomy (Phase 5, owner: agent A). One list of topics for SQL, Python, Pandas and NumPy, each mapped
 * to the identifiers the content already carries. Nothing here is invented: a topic exists only where the content has items for
 * it (the tests count them), and every item maps to exactly one topic.
 *
 * Granularity, by domain (decision recorded in docs/roadmap/PHASE5_A_NOTES.md):
 *   sql     16 topics, the `topic` value of the 150 SQL questions (index.json). Ids `sql:<slug>`.
 *   python   6 topics, the `category` of the Python exercises (fundamentals, dsa, processing, files, etl, advanced). The sessions,
 *            the Mistake Notebook and the revision stats already file Python work by category, so the same grain keeps one
 *            vocabulary. The 16 exercises whose note topic is `python-pandas` or `python-numpy` belong to Pandas / NumPy, not here.
 *   pandas   4 topics from the 12 Pandas exercises (their `concepts` front matter): cleaning, grouping and reshaping, merging,
 *            time series. The Daily `pandas` phase is classified onto the same four by lesson title.
 *   numpy    1 topic: the 4 NumPy exercises and the 5-day Daily `numpy` phase teach one connected skill (arrays and vectorisation);
 *            splitting 4 exercises into topics would leave 2 items each, too few to score.
 *
 * Prerequisites: the SQL map is the one `learningInsights` always had (moved here so there is one source; `learningInsights`
 * re-exports it). It is extended only where the curriculum order supports it (Python categories follow the 14 pedagogical
 * stages in `PY_STAGES`; NumPy and the first Pandas topic follow the Daily order: `d063` lists `d018` (comprehensions, Python)
 * as prerequisite, `pandas` is "Compute on arrays ... the foundation for pandas").
 *
 * Pure data and pure functions. No storage, no clock, no rendering.
 */
import type { Difficulty, Domain, ItemRef, Topic, TopicId } from "./contract";

export const DOMAIN_NAME: Record<Domain, string> = { sql: "SQL", python: "Python", pandas: "Pandas", numpy: "NumPy" };
export const DOMAIN_ORDER: readonly Domain[] = ["sql", "python", "pandas", "numpy"];

// ── SQL ──────────────────────────────────────────────────────────────────
/** Topic you should be comfortable with before the topic on the left (SQL topic slugs). The one prerequisite map for SQL. */
export const SQL_PREREQUISITES: Record<string, string[]> = {
  "window-functions": ["group-by-having", "aggregations"],
  cte: ["aggregations"],
  "correlated-subqueries": ["aggregations", "group-by-having"],
  "full-outer-join": ["left-join"],
  "self-join": ["left-join"],
  "right-join": ["left-join"],
};

/** [slug, label] for the 16 `topic` / `topicLabel` values of index.json, in the order the learner meets them (basics first). */
const SQL_TOPICS: [string, string][] = [
  ["aggregations", "Aggregations"],
  ["group-by-having", "GROUP BY & HAVING"],
  ["case-conditional", "CASE & Conditional Logic"],
  ["string-functions", "String Functions"],
  ["date-time", "Date & Time"],
  ["left-join", "LEFT JOIN"],
  ["right-join", "RIGHT JOIN"],
  ["full-outer-join", "FULL OUTER JOIN"],
  ["self-join", "SELF JOIN"],
  ["cross-join", "CROSS JOIN"],
  ["set-operators", "Set Operators"],
  ["correlated-subqueries", "Correlated Subqueries"],
  ["cte", "Common Table Expressions"],
  ["window-functions", "Window Functions"],
  ["category-product-analytics", "Category & Product Analytics"],
  ["dml-ddl", "DML & DDL"],
];

const sqlId = (slug: string): TopicId => `sql:${slug}`;
const SQL_DAILY = ["sql-fundamentals", "sql-advanced"];

// ── Python (6 categories) ────────────────────────────────────────────────
/** [category slug, label (the short names `PY_CATEGORIES` shows), prerequisite categories]. Follows the stage order of PY_STAGES. */
const PY_TOPICS: [string, string, string[], string[]][] = [
  ["fundamentals", "Fundamentals", [], ["python-fundamentals", "python-intermediate"]],
  ["dsa", "Data structures", ["fundamentals"], []],
  ["processing", "Processing", ["fundamentals"], []],
  ["files", "Files & formats", ["fundamentals"], ["python-intermediate"]],
  ["etl", "ETL pipelines", ["processing", "files"], []],
  ["advanced", "Advanced", ["fundamentals"], ["python-intermediate"]],
];
const pyId = (category: string): TopicId => `python:${category}`;

/**
 * When an exercise has no (or an unknown) category: the category most exercises of its pedagogical stage carry (counted from the
 * 170 exercises: stages 1 to 6, 8 and 10 are mostly `fundamentals`; 7 `dsa`; 9 `files`; 11 and 13 `advanced`; 12 `processing`; 14 `etl`).
 */
const PY_STAGE_CATEGORY: Record<number, string> = {
  1: "fundamentals", 2: "fundamentals", 3: "fundamentals", 4: "fundamentals", 5: "fundamentals", 6: "fundamentals",
  7: "dsa", 8: "fundamentals", 9: "files", 10: "fundamentals", 11: "advanced", 12: "processing", 13: "advanced", 14: "etl",
};

// ── Pandas (4) and NumPy (1), from the real exercises ────────────────────
/**
 * Pandas topics. `re` is matched against the exercise `concepts` (front matter) and against the Daily lesson title, in this order;
 * the first match wins, `cleaning` is the default for an exercise (an exercise always has a topic). Checked against the 12 exercises:
 *   merging    PY-152 merge/validate, PY-014 merge/anti-join, PY-156 upsert/concat
 *   timeseries PY-155 resample, PY-157 rolling window
 *   grouping   PY-013 groupby/agg, PY-153 groupby transform/rank, PY-159 pivot_table
 *   cleaning   PY-151 dtypes, PY-012 cleaning, PY-158 null report, PY-154 dedupe latest
 */
const PANDAS_TOPICS: { slug: string; label: string; re: RegExp; prerequisites: TopicId[] }[] = [
  { slug: "merging", label: "Merging and combining", re: /\bmerge\b|\bjoin\b|\bconcat\b|upsert|idempoten/i, prerequisites: ["pandas:cleaning"] },
  { slug: "timeseries", label: "Time series and windows", re: /resampl|rolling|expanding|datetime handling|time series|datetimeindex/i, prerequisites: ["pandas:cleaning"] },
  { slug: "grouping", label: "Grouping and reshaping", re: /groupby|pivot|reshap|crosstab|\bmelt\b|transform/i, prerequisites: ["pandas:cleaning"] },
  { slug: "cleaning", label: "Cleaning and types", re: /dtype|clean|missing|duplicat|isna|fillna|null/i, prerequisites: ["python:fundamentals"] },
];
const PANDAS_DEFAULT = "pandas:cleaning";
const NUMPY_ID = "numpy:arrays";

/** Daily lessons that no topic describes (classification returns null for them; the tests count them). */
const DAILY_NONE = /linux command|git and github|modules, packages/i;
const DAILY_PYTHON_RULES: { re: RegExp; topic: TopicId }[] = [
  { re: /file handling|csv and json|pathlib/i, topic: pyId("files") },
  { re: /iterators|generators|decorators|context managers/i, topic: pyId("advanced") },
];
/** SQL lesson title to topic, first match wins. Titles that name no topic (SELECT, WHERE, INNER JOIN, indexes ...) map to null. */
const DAILY_SQL_RULES: { re: RegExp; slug: string }[] = [
  { re: /window|ranking|top n per group|lag and lead|running totals|ntile/i, slug: "window-functions" },
  { re: /\bctes?\b|common table|recursive/i, slug: "cte" },
  { re: /set operators|union/i, slug: "set-operators" },
  { re: /subquer|\bexists\b/i, slug: "correlated-subqueries" },
  { re: /self join/i, slug: "self-join" },
  { re: /cross join/i, slug: "cross-join" },
  { re: /left, right|outer join/i, slug: "left-join" },
  { re: /group by/i, slug: "group-by-having" },
  { re: /\bcase\b/i, slug: "case-conditional" },
  { re: /date and time/i, slug: "date-time" },
  { re: /insert, update|ddl|constraints/i, slug: "dml-ddl" },
  { re: /aggregate functions/i, slug: "aggregations" },
];

// ── Phase 6 lab topics (stage 5) ─────────────────────────────────────────
/**
 * The `LAB_TOPIC_PROPOSALS` (lib/lab/contract.ts) that have items, under existing domains (no new Domain). Their items are the lab
 * items of `content/lab/items.json` (generated from the lab content; counts pinned by siteLabItems.test.ts): sql:etl 36 (6 pipeline
 * stages, 30 capstone SQL tasks), sql:validation 12 (5 case tasks, 1 debugging challenge, 6 capstone Validate tasks),
 * sql:window-business 1 case task, python:pipeline-design 1 debugging challenge. `sql:modelling` has no item and is not added.
 * `sources` is empty: the frozen `Topic.sources` names Phase 5 sources only; the lab index is the source of these items.
 * Lab topics are not in any Phase 5 catalogue (questions, exercises), so they are reached only through `catalogue(..., lab)`.
 */
const LAB_TOPICS: Topic[] = [
  { id: "sql:etl", domain: "sql", label: "ETL with SQL", prerequisites: [], sources: {} },
  { id: "sql:validation", domain: "sql", label: "Data validation", prerequisites: [], sources: {} },
  { id: "sql:window-business", domain: "sql", label: "Window functions on business data", prerequisites: [sqlId("window-functions")], sources: {} },
  { id: "python:pipeline-design", domain: "python", label: "Pipeline design", prerequisites: [], sources: {} },
];
/** Ids of the Phase 6 lab topics (their practice pages are the lab, not /topics or /practice/python). */
export const LAB_TOPIC_IDS: readonly TopicId[] = LAB_TOPICS.map((t) => t.id);
/** Where a lab topic is practised (existing routes): the page that holds most of its items. Used wherever a topic links to practice. */
export const LAB_TOPIC_PATH: Readonly<Record<TopicId, string>> = {
  "sql:etl": "/lab/pipeline", "sql:validation": "/lab/cases", "sql:window-business": "/lab/cases", "python:pipeline-design": "/lab/debug",
};

// ── The list ─────────────────────────────────────────────────────────────
export const TOPICS: Topic[] = [
  ...SQL_TOPICS.map(([slug, label]): Topic => ({
    id: sqlId(slug), domain: "sql", label, prerequisites: (SQL_PREREQUISITES[slug] ?? []).map(sqlId),
    sources: { sqlTopic: slug, dailyPhases: SQL_DAILY },
  })),
  ...PY_TOPICS.map(([cat, label, pre, phases]): Topic => ({
    id: pyId(cat), domain: "python", label, prerequisites: pre.map(pyId),
    sources: { pyCategory: cat, ...(phases.length ? { dailyPhases: phases } : {}) },
  })),
  ...PANDAS_TOPICS.map((p): Topic => ({
    id: `pandas:${p.slug}`, domain: "pandas", label: p.label, prerequisites: p.prerequisites,
    sources: { dailyPhases: ["pandas"] },
  })),
  { id: NUMPY_ID, domain: "numpy", label: "Arrays and vectorisation", prerequisites: [pyId("fundamentals")], sources: { dailyPhases: ["numpy"] } },
  // Phase 6 lab topics, appended after the Phase 5 list so its order and ids are unchanged.
  ...LAB_TOPICS,
];

const BY_ID = new Map(TOPICS.map((t) => [t.id, t]));
export const topicById = (id: TopicId): Topic | undefined => BY_ID.get(id);
export const isTopicId = (id: string): boolean => BY_ID.has(id);

/** "SQL LEFT JOIN", "Python Data structures", "Pandas Grouping and reshaping": the name used in titles. */
export const topicTitle = (t: Topic | undefined, fallback = ""): string => (t ? `${DOMAIN_NAME[t.domain]} ${t.label}` : fallback);
export const topicsOfDomain = (d: Domain): Topic[] => TOPICS.filter((t) => t.domain === d);
/** Topics that list `id` as a prerequisite, in taxonomy order. */
export const dependentsOf = (id: TopicId): Topic[] => TOPICS.filter((t) => t.prerequisites.includes(id));

// ── Mapping functions ────────────────────────────────────────────────────
/** The topic of a SQL question: `sql:<index topic>`. An unknown topic yields an id with no `Topic` (the tests make that a failure). */
export function topicOfSql(index: { topic: string; concepts?: string[] }): TopicId {
  return sqlId(index.topic);
}

/**
 * The topic of a Python practice exercise. Pandas and NumPy exercises are recognised by their note topic (`python-pandas`,
 * `python-numpy`) or, without it, by a `pandas` / `numpy` mention in their concepts; the rest by category, then by stage.
 * `tags` is the exercise's `concepts` list (the field name in the contract); `concepts` is accepted as the same thing.
 */
export function topicOfPython(ex: { category?: string; stage?: number | string; tags?: string[]; concepts?: string[]; topic?: string }): TopicId {
  const tags = ex.tags ?? ex.concepts ?? [];
  const text = tags.join(" ");
  const note = (ex.topic ?? "").toLowerCase();
  if (note === "python-numpy" || (!note && /\bnumpy\b|\bnp\./i.test(text))) return NUMPY_ID;
  if (note === "python-pandas" || (!note && /\bpandas\b|dataframe/i.test(text))) {
    const hit = PANDAS_TOPICS.find((p) => p.re.test(text));
    return hit ? `pandas:${hit.slug}` : PANDAS_DEFAULT;
  }
  if (ex.category && BY_ID.has(pyId(ex.category))) return pyId(ex.category);
  const stage = Number(ex.stage);
  return pyId(PY_STAGE_CATEGORY[stage] ?? "fundamentals");
}

/**
 * The topic of a Daily lesson, or null when no topic describes it. Only the phases below are classifiable; every other phase
 * (Excel, statistics, BI, airflow, ...) has no SQL/Python/Pandas/NumPy topic and returns null. `topicHint` is the lesson TITLE
 * (the titles name the skill; the topic bullets are too broad, "dtype and parse_dates" under a CSV lesson, and are not used).
 */
export function topicOfDaily(ex: { phase?: string; topicHint?: string }): TopicId | null {
  const hint = ex.topicHint ?? "";
  switch (ex.phase) {
    case "python-fundamentals": return pyId("fundamentals");
    case "python-intermediate": {
      if (DAILY_NONE.test(hint)) return null;
      return DAILY_PYTHON_RULES.find((r) => r.re.test(hint))?.topic ?? pyId("fundamentals");
    }
    case "numpy": return NUMPY_ID;
    case "pandas": {
      const hit = PANDAS_TOPICS.find((p) => p.re.test(hint));
      return hit ? `pandas:${hit.slug}` : null;
    }
    case "sql-fundamentals":
    case "sql-advanced": {
      const hit = DAILY_SQL_RULES.find((r) => r.re.test(hint));
      return hit ? sqlId(hit.slug) : null;
    }
    default: return null;
  }
}

/** Daily phases `topicOfDaily` can classify. */
export const CLASSIFIABLE_DAILY_PHASES: readonly string[] = ["python-fundamentals", "python-intermediate", "numpy", "pandas", "sql-fundamentals", "sql-advanced"];

// ── Catalogue ────────────────────────────────────────────────────────────
const DIFFS: readonly Difficulty[] = ["Easy", "Medium", "Hard"];
/** The question bank has three labels; older "Advanced" and "Expert" count as Hard (see data.ts `normalizeDifficulty`). */
export const difficultyOf = (d: string | undefined): Difficulty => {
  if (d === "Advanced" || d === "Expert") return "Hard";
  return (DIFFS as readonly string[]).includes(d ?? "") ? (d as Difficulty) : "Medium";
};

/** Every SQL question and Python exercise as an `ItemRef` (ref, domain, topic, difficulty). Items of an unknown topic are dropped. */
export function catalogue(index: { number: number; topic: string; difficulty: string; concepts?: string[] }[], exercises: { slug: string; difficulty: string; category?: string; topic?: string; concepts?: string[]; code?: string }[], lab?: readonly ItemRef[]): ItemRef[] {
  // One build per set of loader data: signals, the recommender and the dashboard all ask for it in one compute (review M-15).
  if (memo && memo.index === index && memo.exercises === exercises && memo.lab === lab) return memo.out;
  const base = memo && memo.index === index && memo.exercises === exercises ? memo.base : buildCatalogue(index, exercises);
  // Phase 6 (additive): lab items (lib/lab/items.ts) are appended only when the caller passes them; without them the result is the
  // Phase 5 catalogue, so assessments and item picks never see a lab ref. Lab items of an unknown topic are dropped.
  const out = lab?.length ? [...base, ...lab.filter((x) => BY_ID.has(x.topic))] : base;
  memo = { index, exercises, lab, base, out };
  return out;
}

let memo: { index: unknown; exercises: unknown; lab: unknown; base: ItemRef[]; out: ItemRef[] } | null = null;

function buildCatalogue(index: { number: number; topic: string; difficulty: string; concepts?: string[] }[], exercises: { slug: string; difficulty: string; category?: string; topic?: string; concepts?: string[]; code?: string }[]): ItemRef[] {
  const out: ItemRef[] = [];
  for (const q of index) {
    const topic = topicOfSql(q);
    if (BY_ID.has(topic)) out.push({ ref: `sql:${q.number}`, domain: "sql", topic, difficulty: difficultyOf(q.difficulty) });
  }
  for (const e of exercises) {
    const topic = topicOfPython({ category: e.category, concepts: e.concepts, topic: e.topic, stage: undefined });
    const t = BY_ID.get(topic);
    if (t) out.push({ ref: `py:${e.slug}`, domain: t.domain, topic, difficulty: difficultyOf(e.difficulty) });
  }
  return out;
}
