/**
 * Content for the Phase 4 home experience: the scroll story, the concept bubbles and the static sticker samples.
 * Plain data, no React, so a unit test can check that every link opens a real route. Every `to` is an existing page.
 */
import type { BubbleKind } from "../anim";

export type StoryKind = "rows" | "query" | "clean" | "model" | "skill";

export const STORY_STEPS: { kind: StoryKind; step: string; title: string; body: string; cta: string; to: string }[] = [
  { kind: "rows", step: "Raw rows", title: "Every skill starts as a table of rows", body: "A CSV export, a database table, an API response. Messy, uneven, and nobody has asked it a question yet. You open the real rows first.", cta: "Watch a query touch real rows", to: "/query-visualizer" },
  { kind: "query", step: "Ask", title: "A query turns rows into an answer", body: "Filter what matters, join what belongs together, group what repeats. Each clause is one small, checkable step on real PostgreSQL in your browser.", cta: "Practise SQL questions", to: "/questions" },
  { kind: "clean", step: "Clean", title: "Python makes the rows trustworthy", body: "Parse, deduplicate, validate and reshape. Your code runs against tests, so a wrong assumption shows up as a failing check, not a guess.", cta: "Open the Python workspace", to: "/practice/python" },
  { kind: "model", step: "Model", title: "Pipelines give the rows a home", body: "Facts, dimensions and pipelines that rerun safely. You build the flow, run it on sample data and read the log it leaves behind.", cta: "Explore data engineering", to: "/data-engineering" },
  { kind: "skill", step: "Skill", title: "Repetition with evidence becomes a skill", body: "Streaks, achievements and timed assessments record what you can actually do. Progress lives in your browser; sign-in is optional.", cta: "See what you have earned", to: "/achievements" },
];

export type ConceptGroup = { kind: BubbleKind; title: string; blurb: string; to: string; concepts: { label: string; detail: string; to: string; action: string }[] };

export const CONCEPT_GROUPS: ConceptGroup[] = [
  {
    kind: "sql", title: "SQL concepts", blurb: "Ask questions of tables.", to: "/questions",
    concepts: [
      { label: "JOIN", detail: "Match rows from two tables on a shared key.", to: "/concepts/inner-join", action: "Read about JOIN" },
      { label: "GROUP BY", detail: "Collapse many rows into one row per group.", to: "/topics/group-by-having", action: "Practise GROUP BY" },
      { label: "Window functions", detail: "Calculate across related rows and keep every row.", to: "/topics/window-functions", action: "Practise window functions" },
      { label: "CTE", detail: "Name a step so a long query reads top to bottom.", to: "/topics/cte", action: "Practise CTEs" },
    ],
  },
  {
    kind: "python", title: "Python concepts", blurb: "Clean and transform.", to: "/practice/python",
    concepts: [
      { label: "pandas", detail: "Tables in memory: filter, merge and reshape them.", to: "/learn/topic/python-pandas", action: "Learn pandas" },
      { label: "Comprehensions", detail: "Build a list or dict from another in one line.", to: "/learn/topic/python-comprehensions", action: "Learn comprehensions" },
      { label: "Generators", detail: "Process a huge file one chunk at a time.", to: "/practice/python/chunk-generator", action: "Try the chunk generator" },
      { label: "Exceptions", detail: "Handle bad input without stopping the whole run.", to: "/learn/topic/python-exceptions", action: "Learn exceptions" },
    ],
  },
  {
    kind: "data-engineering", title: "Pipeline concepts", blurb: "Move data reliably.", to: "/data-engineering",
    concepts: [
      { label: "Idempotency", detail: "Run a load twice and get the same result.", to: "/learn/topic/etl-idempotency", action: "Learn idempotency" },
      { label: "Incremental load", detail: "Move only what changed since the last run.", to: "/learn/topic/etl-incremental-load", action: "Learn incremental loads" },
      { label: "Data validation", detail: "Check types, nulls and ranges before data lands.", to: "/learn/topic/etl-data-validation", action: "Learn validation" },
      { label: "DAGs", detail: "Tasks and dependencies that an orchestrator runs.", to: "/learn/topic/airflow-dags", action: "Learn DAGs" },
    ],
  },
];

/** Shown when nothing has been earned yet or the achievement list is not the point: real pages, written as little concept stickers. */
export const STICKER_SAMPLES: { title: string; note: string; to: string; tone: "sql" | "python" | "data-engineering" | "ember" }[] = [
  { title: "SELECT * is a smell", note: "Name the columns you need.", to: "/questions", tone: "sql" },
  { title: "NULL is not zero", note: "Learn how COALESCE treats it.", to: "/concepts/null-handling-coalesce", tone: "sql" },
  { title: "Dedupe, then trust", note: "Keep the latest record per key.", to: "/practice/python/dedupe-latest-records", tone: "python" },
  { title: "Rerun-safe pipelines", note: "Same input, same output.", to: "/learn/topic/etl-idempotency", tone: "data-engineering" },
  { title: "Ship a project", note: "Build, check, get reviewed.", to: "/projects-lab", tone: "ember" },
];
