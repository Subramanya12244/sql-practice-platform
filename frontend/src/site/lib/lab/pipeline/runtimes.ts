/**
 * Browser runtimes for the pipeline: thin adapters over the existing engines (no second worker).
 *   SQL ..... lib/browserDb.ts getDb("lab-pipeline"): its own PGlite worker (registered with an empty dataset), so run schemas
 *             never share an instance with Northwind or a lab dataset. reset() = resetDb (kills a runaway query).
 *   Python .. lib/pyRunner.ts runPython / stopPython in the existing Pyodide worker.
 * Imports are dynamic so this module stays cheap to import (node tests inject their own runtimes).
 * Call browserRuntimes() once per run: the Python stage limit depends on whether the interpreter is already warm.
 */
import type { PipelineRuntimes } from "./types";

export const PIPELINE_DB_ID = "lab-pipeline";

export function browserRuntimes(): PipelineRuntimes {
  let warm = false;
  let first = 95_000;
  let warmLimit = 12_000;
  // Resolve the warm state synchronously when pyRunner is already loaded; otherwise assume a cold start (long limit).
  void import("../../pyRunner").then((m) => {
    warm = m.isPythonWarmed();
    first = m.FIRST_RUN_TIMEOUT_MS + 5_000;
    warmLimit = m.PY_TIMEOUT_MS + 2_000;
  });
  return {
    sql: {
      async db() {
        const { getDb, registerDataset } = await import("../../browserDb");
        registerDataset({ id: PIPELINE_DB_ID, sql: "SELECT 1;" });
        return (await getDb(PIPELINE_DB_ID)).db;
      },
      reset() {
        void import("../../browserDb").then((m) => m.resetDb(PIPELINE_DB_ID));
      },
    },
    python: {
      async run(code, files) {
        const { runPython, PY_TIMEOUT_MS } = await import("../../pyRunner");
        // PY_TIMEOUT_MS lets pyRunner pick its own limit: 10 s when warm, 90 s for the first run (downloads Python).
        return runPython(code, undefined, PY_TIMEOUT_MS, "", files);
      },
      stop() {
        void import("../../pyRunner").then((m) => m.stopPython());
      },
      get limitMs() {
        return warm ? warmLimit : first;
      },
    },
  };
}
