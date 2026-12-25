/**
 * What the schema tool reads from the running database beyond the editor catalog: views (the catalog lists base tables only),
 * indexes (`pg_indexes`), and a bounded preview of a table's first rows. The database module is imported on demand, so this file
 * adds nothing to the entry bundle, and nothing here starts a database: callers ask only once the live catalog exists.
 *
 * Views and indexes are fixed catalog queries (no learner text) read with the same handle as `describeDataset`. A preview goes through
 * the learner's normal run path (`runQuery`) under the read-only policy, limited to PREVIEW_LIMIT rows.
 */
import { quoteIdent } from "../../../lib/sqlEditor/lexer";

export const PREVIEW_LIMIT = 10;
const EXTRAS_BUDGET_MS = 5000;

export interface LiveRelation {
  name: string;
  columns: { name: string; type: string | null }[];
}

export interface LiveIndex {
  name: string;
  /** The `CREATE INDEX` statement PostgreSQL reports. */
  def: string;
  unique: boolean;
  /** Column list from the definition, e.g. "order_id, product_id". */
  columns: string;
}

export interface LiveExtras {
  views: LiveRelation[];
  /** Indexes by table, or null when this database cannot list them. */
  indexes: Record<string, LiveIndex[]> | null;
}

export type PreviewResult = { columns: string[]; rows: unknown[][] } | { error: string };

/** Parse one `pg_indexes.indexdef`. */
export function parseIndex(name: string, def: string): LiveIndex {
  const cols = /\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*(?:WHERE .*)?$/i.exec(def)?.[1] ?? "";
  return { name, def, unique: /^CREATE UNIQUE INDEX/i.test(def), columns: cols.trim() };
}

async function withBudget<T>(work: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => { timer = setTimeout(() => resolve(fallback), EXTRAS_BUDGET_MS); });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Views and indexes of `dataset`'s running database. Each part fails on its own: no views, or `indexes: null`. */
export async function loadLiveExtras(dataset: string): Promise<LiveExtras> {
  const { getDb } = await import("../../../lib/browserDb");
  const { db } = await getDb(dataset);
  const views = (async (): Promise<LiveRelation[]> => {
    try {
      const [res] = await db.exec(
        `SELECT c.table_name, c.column_name, c.data_type
           FROM information_schema.columns c
           JOIN information_schema.views v ON v.table_schema = c.table_schema AND v.table_name = c.table_name
          WHERE c.table_schema = 'public'
          ORDER BY c.table_name, c.ordinal_position`,
        { rowMode: "array" },
      );
      const byName = new Map<string, LiveRelation>();
      for (const [t, c, type] of res.rows as (string | null)[][]) {
        if (!byName.has(t!)) byName.set(t!, { name: t!, columns: [] });
        byName.get(t!)!.columns.push({ name: c!, type: type ?? null });
      }
      return [...byName.values()];
    } catch {
      return [];
    }
  })();
  const indexes = (async (): Promise<LiveExtras["indexes"]> => {
    try {
      const [res] = await db.exec(
        `SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexname`,
        { rowMode: "array" },
      );
      const out: Record<string, LiveIndex[]> = {};
      for (const [t, n, d] of res.rows as string[][]) (out[t] ??= []).push(parseIndex(n, d));
      return out;
    } catch {
      return null;
    }
  })();
  return withBudget(Promise.all([views, indexes]).then(([v, i]) => ({ views: v, indexes: i })), { views: [], indexes: null });
}

/** First PREVIEW_LIMIT rows of a table or view, through the read-only run path. */
export async function previewRows(dataset: string, relation: string): Promise<PreviewResult> {
  const { runQuery } = await import("../../../lib/browserDb");
  const r = await runQuery(`SELECT * FROM ${quoteIdent(relation)} LIMIT ${PREVIEW_LIMIT}`, dataset, { policy: "read-only" });
  if (!r.success) return { error: r.message || "The preview could not be read." };
  return { columns: r.columns, rows: r.rows.slice(0, PREVIEW_LIMIT) };
}
