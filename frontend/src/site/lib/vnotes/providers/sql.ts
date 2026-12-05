/**
 * SQL problem notes provider (Agent C). One note per question (150, Northwind).
 * list(): precomputed metadata (content/vnotes/problems/sql-meta.json), kept equal to metaOf(build) by
 *   src/test/vnotesProblemsSql.test.ts, so the hub does not fetch 150 question files.
 * load(slug): question JSON + schema.json through lib/data (fetch in the browser, filesystem reader in the prerender),
 *   the parsed query graph, the precomputed real result and the optional authored override → buildSqlNote.
 * The reference SQL is in the note as a spoiler block (same as the question page's "Reveal the solution").
 */
import type { NoteMeta, NoteProvider, VisualNote } from "../types";
import { loadIndex, loadQuestion, loadSchema } from "../../data";
import { buildGraphs } from "../../queryGraph";
import { buildSqlNote, type SqlResult } from "../problems/sqlNote";
import { parsableSql } from "../problems/sqlSyntax";
import results from "../../../content/vnotes/problems/sql-results.json";
import meta from "../../../content/vnotes/problems/sql-meta.json";
import { SQL_OVERRIDES } from "../../../content/vnotes/problems/sql-overrides";

export { buildSqlNote } from "../problems/sqlNote";
export type { SqlNoteDeps, SqlResult } from "../problems/sqlNote";

const RESULTS = (results as unknown as { results: Record<string, SqlResult> }).results;
export const sqlResultOf = (slug: string): SqlResult | null => RESULTS[slug] ?? null;

export async function loadSqlNote(slug: string): Promise<VisualNote | null> {
  if (!/^q\d+-[a-z0-9-]+$/.test(slug)) return null;
  const index = await loadIndex();
  if (!index.some((q) => q.slug === slug)) return null;
  const [q, schema] = await Promise.all([loadQuestion(slug), loadSchema()]);
  const graph = await buildGraphs(parsableSql(q.referenceQuery));
  return buildSqlNote(q, { schema, graph, result: sqlResultOf(slug), override: SQL_OVERRIDES[slug] ?? null, index });
}

export const sqlProvider: NoteProvider = {
  kind: "sql",
  list: async () => meta as NoteMeta[],
  load: loadSqlNote,
};
