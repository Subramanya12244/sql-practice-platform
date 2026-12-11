/**
 * Interactive /visual/* tools → `tool:<slug>` "visual" entries. The pages carry no content records, so the title and
 * one-line summary are kept here (they restate each page's own SEO description). Tools whose subject the library does not
 * cover (charts, trees, graphs, Excel, statistics, business, interview) are left out.
 */
import type { KlibSubject, LibraryEntry } from "../types";
import { entry, src } from "./common";

/** `topics`: KLIB_TOPICS a tool lets the learner see in action (used for contextual links; tools never count as theory coverage). */
export interface VisualTool { slug: string; title: string; summary: string; subject: KlibSubject; keywords: string[]; topics: string[] }

export const VISUAL_TOOLS: readonly VisualTool[] = [
  { slug: "python", title: "Python Code Time Machine", subject: "python", summary: "Run Python and step through every line: variables, call stack, objects, recursion, generators and exceptions, recorded from a real run.", keywords: ["call stack", "variables", "generators", "recursion", "debugger"], topics: ["python-functions", "python-iterators-and-generators", "python-exception-handling"] },
  { slug: "data", title: "Pandas and NumPy Visual Studio", subject: "pandas-numpy", summary: "Watch DataFrames and arrays change step by step, with before and after tables, changed cells, shapes, dtypes and missing values.", keywords: ["dataframe", "array", "groupby", "merge", "broadcasting"], topics: ["pandas-series-and-dataframes", "pandas-missing-values", "numpy-arrays"] },
  { slug: "api", title: "API Request and Response Studio", subject: "apis", summary: "Follow a request from URL and headers to response, status, JSON parsing, pagination, retries and backoff on a safe mock server.", keywords: ["http", "request", "response", "status code", "pagination", "retry"], topics: ["api-request-and-response-lifecycle", "api-headers", "api-status-codes", "api-json", "api-pagination", "api-retries-and-timeouts"] },
  { slug: "etl", title: "ETL Pipeline Playback", subject: "data-engineering", summary: "Play a pipeline from source to target, then break it on purpose: watermarks, deduplication, quarantine, retries, dead letters, SCD2 and CDC.", keywords: ["etl", "pipeline", "watermark", "cdc", "scd2"], topics: ["de-data-pipelines", "de-incremental-loading", "de-data-validation", "de-slowly-changing-dimensions", "de-cdc"] },
  { slug: "linux", title: "Linux Terminal Lab", subject: "devtools", summary: "A simulated terminal over safe sample files: navigate, move files, use pipes and redirection, change permissions, inspect processes.", keywords: ["shell", "terminal", "pipes", "permissions", "bash"], topics: ["dev-linux-fundamentals", "dev-shell-commands"] },
  { slug: "git", title: "Git Lab", subject: "devtools", summary: "See commits, branches, merges and rebases as a graph, the staging area and working tree, and resolve a conflict.", keywords: ["git", "branch", "merge", "rebase", "commit"], topics: ["dev-git-and-github"] },
];

export function adaptTools(tools: readonly VisualTool[] = VISUAL_TOOLS): LibraryEntry[] {
  return tools.map((t) => entry({
    id: `tool:${t.slug}`,
    kind: "visual",
    title: t.title,
    subject: t.subject,
    category: "Interactive tools",
    summary: t.summary,
    keywords: t.keywords,
    topics: t.topics,
    tags: ["interactive", "simulation"],
    source: src("visual-tool", t.slug, `/visual/${t.slug}`),
  }));
}
