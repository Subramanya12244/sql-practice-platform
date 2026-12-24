/**
 * The executor for the editor's pre-run check (lib/sqlEditor/sqlCheck.ts) on the page's own database (lib/browserDb.ts).
 *
 * Safety, in order:
 * - Skips (returns null) when the dataset's database has not finished loading (it never starts one), when a Run, Submit or visualizer
 *   batch is in progress, or when the database lock is held or requested by anyone, in this tab or another (Web Lock `ifAvailable`).
 *   The check therefore never waits for, delays or interleaves with a learner's Run.
 * - Each statement is sent as `PREPARE <unique name> AS <statement>` through the extended protocol (`query`), which refuses more than
 *   one command: even a statement the splitter got wrong cannot smuggle a second statement in. PREPARE parses and analyses; it never
 *   plans or executes, so no data changes. Every prepared statement is DEALLOCATEd at once (prepared statements outlive ROLLBACK).
 */
import { idleDb } from "./browserDb";
import { decodeDbError, tryWithTxLock, uniqueName, type SqlDb } from "./sqlRunner";
import { positionInStatement, prepareText, type PrepareExecutor, type PrepareFailure, type SqlStatement } from "./sqlEditor/sqlCheck";

const CHECK_BUDGET_MS = 3000;

/** Prepare (and deallocate) each statement on `tx`, which the caller holds the lock for. Exported for the PGlite integration test. */
export async function prepareEach(tx: SqlDb, statements: readonly SqlStatement[]): Promise<(PrepareFailure | null)[]> {
  if (!tx.query) return statements.map(() => null);
  const out: (PrepareFailure | null)[] = [];
  for (const s of statements) {
    const name = uniqueName("df_chk");
    const { sql, prefix } = prepareText(name, s);
    try {
      await tx.query(sql);
    } catch (err) {
      const e = decodeDbError(err) as { message?: string; code?: string; position?: number | string };
      out.push({ message: String(e?.message ?? err), code: typeof e?.code === "string" ? e.code : undefined, position: positionInStatement(sql, prefix, Number(e?.position) || undefined) });
      continue;
    }
    try {
      await tx.exec(`DEALLOCATE ${name}`);
    } catch {
      /* already gone (connection restarted): nothing to clean up */
    }
    out.push(null);
  }
  return out;
}

/** An executor bound to one dataset's database, or to a given handle (tests). */
export function prepareExecutor(dataset: string, db: () => SqlDb | null = () => idleDb(dataset)): PrepareExecutor {
  return async (statements) => {
    const handle = db();
    if (!handle) return null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // The lock is never held longer than CHECK_BUDGET_MS, even if the connection stops answering (a Run must not wait on a check).
      const capped = (tx: SqlDb) => Promise.race([
        prepareEach(tx, statements),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("check budget")), CHECK_BUDGET_MS); }),
      ]);
      const r = await tryWithTxLock(handle, capped);
      return r.ran ? r.value : null;
    } catch {
      return null; // the database went away mid-check, or the budget ran out: say nothing
    } finally {
      clearTimeout(timer);
    }
  };
}
