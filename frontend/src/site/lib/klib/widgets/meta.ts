/**
 * Static facts about every Knowledge Library widget: the title and a short text summary that the server-rendered fallback shows
 * before the interactive module loads (and that stays meaningful if it never loads). Tiny on purpose: WidgetMount imports it.
 * `verified` says how the simulator's computed results are checked in the test suite (never shown as "executed").
 */
import type { WidgetId } from "../types";

export interface WidgetMeta {
  title: string;
  summary: string;
  verified?: "pglite" | "cpython";
}

export const WIDGET_META: Record<WidgetId, WidgetMeta> = {
  "sql-logical-order": {
    title: "Logical processing order",
    summary: "Steps through a real query clause by clause in the order PostgreSQL logically evaluates it (WITH, FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT), showing the rows that survive each clause.",
    verified: "pglite",
  },
  "sql-join": {
    title: "How joins match rows",
    summary: "Two small tables (customers and orders) joined row by row. Pick INNER, LEFT, RIGHT or FULL JOIN to see which rows match, which stay unmatched and where NULLs appear.",
    verified: "pglite",
  },
  "sql-group-by": {
    title: "GROUP BY collapses rows",
    summary: "Each order row drops into its group while COUNT, SUM and MAX update; then every group collapses to one output row, optionally filtered by HAVING.",
    verified: "pglite",
  },
  "sql-window-frame": {
    title: "Window frames: ROWS vs RANGE",
    summary: "A frame slides over ordered rows and SUM is computed per row. Compare a ROWS frame (counts physical rows) with a RANGE frame (includes peer rows with the same ORDER BY value).",
    verified: "pglite",
  },
  "api-request-lifecycle": {
    title: "Life of an HTTP request",
    summary: "One GET request travels client, DNS, TCP and TLS, server, database and back, with the real request line, headers and status code at each hop; compare a cold start, a reused connection and a 304 revalidation.",
  },
  "api-auth-flow": {
    title: "OAuth 2.0 authorization code flow",
    summary: "The browser, client app, authorization server and API exchange redirects, the code, PKCE verifier and tokens step by step, including what happens on a state mismatch, an expired token and a missing scope.",
  },
  "api-retry-backoff": {
    title: "Retries with exponential backoff",
    summary: "A client calls a flaky simulated server with a per-attempt timeout. Compare no retry, fixed delay, exponential backoff and backoff with full jitter on a virtual clock, including Retry-After and non-retryable errors.",
  },
  "api-pagination": {
    title: "Offset vs cursor pagination",
    summary: "Pages of a newest-first feed fetched with LIMIT/OFFSET and with a keyset cursor side by side, while a row is inserted or deleted between pages: offset repeats or skips a row, the cursor does not.",
    verified: "pglite",
  },
  "de-etl-stages": {
    title: "ETL: extract, validate, transform, load",
    summary: "Raw source rows move through extract, validation rules, type-casting transforms and an upsert load; rows that break a rule are quarantined with the reason.",
  },
  "de-batch-vs-stream": {
    title: "Batch vs stream processing",
    summary: "The same click events processed by an hourly batch job and by a per-event stream: when each result becomes visible, and how a late event is handled by each.",
  },
  "de-kafka-flow": {
    title: "Kafka: partitions, offsets, consumer groups",
    summary: "A producer writes keyed messages to three partitions; a consumer group reads them, commits offsets and rebalances when a consumer joins or crashes before committing.",
  },
  "de-airflow-dag": {
    title: "Airflow DAG run with retries",
    summary: "A six-task DAG runs on a virtual clock: tasks wait for upstream success, a flaky task goes up_for_retry and recovers, a broken one fails and marks downstream tasks upstream_failed.",
  },
  "de-data-quality": {
    title: "Data quality checks",
    summary: "Not-null, unique, range and accepted-values checks run over a small customer table, flag the failing rows with the reason, and decide whether the load is blocked or only warned.",
    verified: "pglite",
  },
  "py-references": {
    title: "Names and objects in Python",
    summary: "Python names are labels bound to objects. Step through assignment, aliasing, mutation and rebinding and watch which names share one list.",
    verified: "cpython",
  },
  "py-call-stack": {
    title: "The call stack",
    summary: "Frames are pushed when a function is called and popped when it returns, shown for a recursive factorial, a tree recursion and an exception unwinding the stack.",
    verified: "cpython",
  },
  "py-generator": {
    title: "Generators: suspend and resume",
    summary: "A generator function runs only when next() or send() asks for a value, pauses at each yield with its local variables kept, and ends with StopIteration.",
    verified: "cpython",
  },
  "py-decorator": {
    title: "Decorators: wrapping and call order",
    summary: "A decorator runs once at definition time and rebinds the name to a wrapper; each call then flows through the wrapper into the original function and back, including stacked decorators.",
    verified: "cpython",
  },
};

export const WIDGET_IDS = Object.keys(WIDGET_META) as WidgetId[];

export const VERIFIED_NOTE: Record<NonNullable<WidgetMeta["verified"]>, string> = {
  pglite: "The results shown are computed by this simulation and checked against PostgreSQL 18 (PGlite) in DataForge's test suite.",
  cpython: "Each step is a hand-traced model of CPython behaviour; the printed output and object identities are checked against CPython 3.12+ in DataForge's test suite.",
};
