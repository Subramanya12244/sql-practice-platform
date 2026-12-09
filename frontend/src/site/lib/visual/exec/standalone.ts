/**
 * Which subqueries can run on their own, decided from the structure analyzer before anything is sent.
 *
 * Legacy callers (classic rowTrace, the workspace extras) used to run every subquery alone and read "missing FROM-clause entry"
 * as "correlated": that sends a failing query per correlated subquery and logs a database error. This answers the same question
 * without a query: a subquery is outer-dependent when it, or any block inside it, reads a column of a block outside it.
 */
import type { QueryAnalysis } from "../../sqlviz/types";
import { isClosed } from "./derive";

/** Whitespace-insensitive form of a subquery text, without wrapping parentheses. */
export function subqueryKey(text: string): string {
  let t = text.replace(/\s+/g, " ").trim();
  while (t.startsWith("(") && t.endsWith(")")) t = t.slice(1, -1).trim();
  return t;
}

/** Keys (subqueryKey) of every block that cannot run on its own. Empty when the analysis has no usable tree. */
export function outerDependentKeys(a: QueryAnalysis): Set<string> {
  const out = new Set<string>();
  if (a.status === "error" || a.status === "unsupported" || !a.rootId) return out;
  for (const b of Object.values(a.blocks)) {
    if (b.id === a.rootId || isClosed(a, b.id)) continue;
    out.add(subqueryKey(a.sql.slice(b.range.start, b.range.end)));
  }
  return out;
}

/**
 * A test for subquery texts of `sql`: true when the subquery reads the outer row (do not run it alone).
 * null when the analyzer cannot tell; callers then keep their old behaviour.
 */
export async function outerDependence(sql: string): Promise<((subquery: string) => boolean) | null> {
  try {
    const { analyzeSql } = await import("../../sqlviz/analyze");
    const a = await analyzeSql(sql);
    if (a.status === "error" || a.status === "unsupported" || a.status === "limited" || !a.rootId) return null;
    const keys = outerDependentKeys(a);
    return (subquery) => keys.has(subqueryKey(subquery));
  } catch {
    return null;
  }
}
