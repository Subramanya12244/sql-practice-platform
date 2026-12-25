/**
 * Lazy loader for the Debug Studio adapters (docs/editor-debug/ARCHITECTURE.md §Layers). Each adapter, and the engine it drives
 * (the SQL stage runner, the Python recorder), is reached only through a dynamic `import()` here, and this module is itself
 * imported only by the lazy Debug Studio chunk, so nothing lands in the entry bundle until the learner presses Debug.
 */
import type { SchemaCatalog } from "../sqlviz/types";
import type { DebugAdapter, DebugLanguage } from "./types";

export interface LoadDebugAdapterOptions {
  /** SQL: the dataset of the page database (the adapter runs its stage queries there). */
  dataset?: string;
  /** SQL: the schema known to the editor, so stage analysis can name columns before PostgreSQL answers. */
  schema?: SchemaCatalog;
}

/** Load and construct the adapter for one language. Rejects when the chunk fails to download (offline, deploy in progress). */
export async function loadDebugAdapter(lang: DebugLanguage, opts: LoadDebugAdapterOptions = {}): Promise<DebugAdapter> {
  if (lang === "sql") {
    const m = await import("./sqlAdapter");
    return new m.SqlDebugAdapter({ dataset: opts.dataset, schema: opts.schema });
  }
  const m = await import("./pyAdapter");
  return new m.PyDebugAdapter({});
}
