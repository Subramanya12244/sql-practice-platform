/**
 * Browser-side SQL plumbing for the lab pages. Nothing new is executed here: datasets go to the existing PGlite worker through the
 * one loader (registerWithPglite), display runs use browserDb.runQuery (its own timeout and reset), and graded runs use the
 * validator agent's sqlExecFor (sqlRunner.runRaw: BEGIN .. ROLLBACK). browserDb's timeout wrapper is private, so graded runs get
 * the same limit here: a run past QUERY_TIMEOUT_MS is reported as a timeout and the worker is reset (a query cannot be cancelled
 * inside wasm). Every call on one dataset is queued, because two overlapping BEGIN .. ROLLBACK runs on one connection poison each other.
 */
import type { ExecuteResult } from "../../../../types";
import { QUERY_TIMEOUT_MS, getDb, resetDb, runQuery } from "../../../lib/browserDb";
import { sqlExecFor, type SqlExec } from "../../../lib/lab/checks/sql";
import { loadDataset, registerWithPglite } from "../../../lib/lab/datasets/loader";
import { withTimeout } from "../../../lib/withTimeout";

/** The engine could not start (worker or wasm failed to load): never an attempt (contract rule 4). */
export class EngineUnavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EngineUnavailable";
  }
}

export const TIMEOUT_MESSAGE = `The query took longer than ${QUERY_TIMEOUT_MS / 1000}s and was stopped. The database was reset; run it again after fixing the query.`;

export class QueryTimeout extends Error {
  constructor() {
    super(TIMEOUT_MESSAGE);
    this.name = "QueryTimeout";
  }
}

/** PGlite dataset id for a lab dataset slug ("northwind" is the built-in dataset). */
export async function prepareDataset(slug: string): Promise<string> {
  if (slug === "northwind") return "northwind";
  return registerWithPglite(await loadDataset(slug));
}

const queues = new Map<string, Promise<unknown>>();
function queued<T>(pgId: string, job: () => Promise<T>): Promise<T> {
  const prev = queues.get(pgId) ?? Promise.resolve();
  const next = prev.then(job, job);
  queues.set(pgId, next.catch(() => undefined));
  return next;
}

/** Starts (or reuses) the worker. Throws EngineUnavailable when it cannot start. */
async function engine(pgId: string) {
  try {
    return (await getDb(pgId)).db;
  } catch (e) {
    throw new EngineUnavailable(`The SQL engine could not start: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** A display run: the learner sees rows or the error. Resolves an ExecuteResult; EngineUnavailable when the worker cannot start. */
export function runForDisplay(pgId: string, sql: string): Promise<ExecuteResult> {
  return queued(pgId, async () => {
    await engine(pgId);
    return runQuery(sql, pgId);
  });
}

/** The graded SqlExec with the timeout: rejects QueryTimeout (and resets the worker) past QUERY_TIMEOUT_MS. */
export async function gradedExec(pgId: string): Promise<SqlExec> {
  const db = await engine(pgId);
  const exec = sqlExecFor(db);
  return (sql, setup) =>
    withTimeout(exec(sql, setup), QUERY_TIMEOUT_MS, "timeout").catch((e: unknown) => {
      if (e instanceof Error && e.message === "timeout") {
        resetDb(pgId);
        throw new QueryTimeout();
      }
      throw e;
    });
}

/** Run a graded job alone on its dataset (queued with display runs). */
export const graded = <T,>(pgId: string, job: () => Promise<T>): Promise<T> => queued(pgId, job);
