/**
 * Content for the home page: the five-step story, the concepts the Lens explains, and where a "next" stamp points.
 * Plain data, no React, so a unit test can check that every link opens a real route. Every `to` is an existing page.
 */
import { COUNTRY_TOTALS, OPEN_TOTAL } from "./northwindHome";
import { money } from "./homeFormat";

export type StoryKind = "rows" | "query" | "clean" | "model" | "insight";

const biggest = COUNTRY_TOTALS[0];

/** The five steps. `part` is the clause or stage the step is named after (it becomes the `-- 02  WHERE` eyebrow). */
export const STORY_STEPS: { kind: StoryKind; part: string; title: string; body: string; cta: string; to: string }[] = [
  { kind: "rows", part: "RAW", title: "Every skill starts as a table of rows", body: "A CSV export, a database table, an API response. Uneven, with gaps, and nobody has asked it a question yet. You open the real rows first and look.", cta: "Watch a query touch real rows", to: "/query-visualizer" },
  { kind: "query", part: "WHERE", title: "A query turns rows into an answer", body: "Filter what matters, join what belongs together, group what repeats. Each clause is one small, checkable step on real PostgreSQL in your browser.", cta: "Practise SQL questions", to: "/questions" },
  { kind: "clean", part: "TRACE", title: "Python makes the rows trustworthy", body: "Parse, deduplicate, validate and reshape. Your code runs against tests, so a wrong assumption shows up as a failing check instead of a guess.", cta: "Open the Python workspace", to: "/practice/python" },
  { kind: "model", part: "JOIN", title: "A warehouse keeps facts and dimensions apart", body: "A fact is something that happened, a dimension describes it. Join them on a key and every order line gains a name and a category. You build the flow, run it on sample data and read the log it leaves behind.", cta: "Explore data engineering", to: "/data-engineering" },
  { kind: "insight", part: "GROUP BY", title: "The answer is a chart you can defend", body: `Group the same rows by country and the ${OPEN_TOTAL.orders} orders still waiting to ship show where the money sits: ${money(OPEN_TOTAL.total)} in all, ${money(biggest.total)} of it in ${biggest.ship_country}. Say what changed and cite the query.`, cta: "Chart your own results", to: "/visual/charts" },
];

/** A tiny row diagram: rows in, the operation, rows out. Drawn by the Lens as three columns of strips. */
export type LensSpec = { in: string[]; op: string; out: string[] };
export type Concept = { label: string; detail: string; to: string; action: string; lens: LensSpec };
export type ConceptGroup = { kind: "sql" | "python" | "data-engineering"; title: string; blurb: string; to: string; concepts: Concept[] };

export const CONCEPT_GROUPS: ConceptGroup[] = [
  {
    kind: "sql", title: "SQL concepts", blurb: "Ask questions of tables.", to: "/questions",
    concepts: [
      { label: "JOIN", detail: "Match rows from two tables on a shared key.", to: "/concepts/inner-join", action: "Read about JOIN", lens: { in: ["AROUT", "BOLID", "ALFKI"], op: "ON key", out: ["AROUT UK", "BOLID ES", "ALFKI DE"] } },
      { label: "GROUP BY", detail: "Collapse many rows into one row per group.", to: "/topics/group-by-having", action: "Practise GROUP BY", lens: { in: ["ES 5048", "DE 4379", "ES 3745", "ES 3046"], op: "SUM by country", out: ["ES 11840", "DE 4379"] } },
      { label: "Window functions", detail: "Calculate across related rows and keep every row.", to: "/topics/window-functions", action: "Practise window functions", lens: { in: ["324", "3047", "3536"], op: "running SUM", out: ["324", "3371", "6907"] } },
      { label: "CTE", detail: "Name a step so a long query reads top to bottom.", to: "/topics/cte", action: "Practise CTEs", lens: { in: ["orders"], op: "WITH open AS", out: ["open", "report"] } },
    ],
  },
  {
    kind: "python", title: "Python concepts", blurb: "Clean and transform.", to: "/practice/python",
    concepts: [
      { label: "pandas", detail: "Tables in memory: filter, merge and reshape them.", to: "/learn/topic/python-pandas", action: "Learn pandas", lens: { in: ["10248 ∅", "10249 02-05", "10255 ∅"], op: "df.dropna()", out: ["10249 02-05"] } },
      { label: "Comprehensions", detail: "Build a list or dict from another in one line.", to: "/learn/topic/python-comprehensions", action: "Learn comprehensions", lens: { in: ["129.69", "9.88", "58.63"], op: "keep if f > 50", out: ["129.69", "58.63"] } },
      { label: "Generators", detail: "Process a huge file one chunk at a time.", to: "/practice/python/chunk-generator", action: "Try the chunk generator", lens: { in: ["rows 1-50", "rows 51-100"], op: "yield chunk", out: ["50", "50"] } },
      { label: "Exceptions", detail: "Handle bad input without stopping the whole run.", to: "/learn/topic/python-exceptions", action: "Learn exceptions", lens: { in: ["1996-01-01", "no date", "1997-02-02"], op: "try / except", out: ["1996-01-01", "skip", "1997-02-02"] } },
    ],
  },
  {
    kind: "data-engineering", title: "Pipeline concepts", blurb: "Move data reliably.", to: "/data-engineering",
    concepts: [
      { label: "Idempotency", detail: "Run a load twice and get the same result.", to: "/learn/topic/etl-idempotency", action: "Learn idempotency", lens: { in: ["load 1", "load 2"], op: "upsert on key", out: ["100 rows", "100 rows"] } },
      { label: "Incremental load", detail: "Move only what changed since the last run.", to: "/learn/topic/etl-incremental-load", action: "Learn incremental loads", lens: { in: ["10248", "10249", "10250"], op: "id > 10249", out: ["10250"] } },
      { label: "Data validation", detail: "Check types, nulls and ranges before data lands.", to: "/learn/topic/etl-data-validation", action: "Learn validation", lens: { in: ["10249 02-05", "10248 ∅", "10255 ∅"], op: "shipped_date set", out: ["pass", "fail", "fail"] } },
      { label: "DAGs", detail: "Tasks and dependencies that an orchestrator runs.", to: "/learn/topic/airflow-dags", action: "Learn DAGs", lens: { in: ["extract"], op: "depends on", out: ["clean", "load"] } },
    ],
  },
];

/** Where a "next" stamp sends you, by the counter the achievement counts. Each is a real page. */
export const STAMP_DESTINATION: Record<string, { to: string; verb: string }> = {
  sql: { to: "/questions", verb: "Solve a SQL question" },
  python: { to: "/practice/python", verb: "Pass a Python exercise" },
  project: { to: "/projects-lab", verb: "Open a guided project" },
  longestStreak: { to: "/daily", verb: "Do today's lesson" },
  deNotes: { to: "/data-engineering", verb: "Read a data engineering topic" },
  mockPassed: { to: "/mock-interview", verb: "Start a mock interview" },
  track: { to: "/data-engineering", verb: "Finish a track" },
};
