/**
 * Lazy loader for the structure parser (decision S1): libpg-query, PostgreSQL 18's own grammar compiled to WebAssembly.
 * It is only ever loaded through a dynamic import, so it never enters the entry chunk; the wasm is fetched on the first analysis.
 * If it cannot load, callers get null and use the pgsql-ast-parser fallback (analysis status "limited").
 */

export interface PgParseError {
  message: string;
  /** 0-based UTF-8 byte offset reported by PostgreSQL, when there is one. */
  cursorPosition?: number;
}

export interface PgParser {
  /** Raw PostgreSQL parse tree (protobuf JSON), or throws an Error with `sqlDetails`. */
  parse(sql: string): { version: number; stmts: { stmt: Record<string, unknown>; stmt_location?: number; stmt_len?: number }[] };
}

type Loader = () => Promise<PgParser>;

const isNode = typeof process !== "undefined" && Boolean((process as { versions?: { node?: string } }).versions?.node);

const defaultLoader: Loader = async () => {
  const m = await import("libpg-query");
  if (isNode) {
    await m.loadModule();
  } else {
    // Vite emits the wasm as a hashed asset; fetch it and hand the bytes to the module (no reliance on import.meta.url guessing).
    const { default: url } = await import("libpg-query/wasm/libpg-query.wasm?url");
    const bytes = await (await fetch(url)).arrayBuffer();
    await m.loadModule({ wasm: bytes });
  }
  return { parse: (sql: string) => m.parseSync(sql) as never };
};

let loader: Loader = defaultLoader;
let loading: Promise<PgParser | null> | null = null;
let loaded: PgParser | null = null;
let loadError: string | null = null;

/** Load the parser once. Resolves to null (never rejects) when it cannot load; `parserLoadError()` then says why. */
export function loadPgParser(): Promise<PgParser | null> {
  if (loaded) return Promise.resolve(loaded);
  loading ??= loader().then(
    (p) => { loaded = p; loadError = null; return p; },
    (e: unknown) => { loadError = e instanceof Error ? e.message : String(e); loading = null; return null; },
  );
  return loading;
}

/** The parser if it has already loaded (sync callers such as completion). */
export function loadedPgParser(): PgParser | null {
  return loaded;
}

export function parserLoadError(): string | null {
  return loadError;
}

/** Tests only: replace the loader (e.g. to simulate a wasm load failure) and forget any loaded parser. */
export function setPgParserLoaderForTests(next: Loader | null): void {
  loader = next ?? defaultLoader;
  loading = null;
  loaded = null;
  loadError = null;
}

/** Error details of a libpg-query failure. */
export function pgErrorOf(e: unknown): PgParseError {
  const err = e as { message?: string; sqlDetails?: { message?: string; cursorPosition?: number } };
  return { message: err.sqlDetails?.message ?? err.message ?? String(e), cursorPosition: err.sqlDetails?.cursorPosition };
}
