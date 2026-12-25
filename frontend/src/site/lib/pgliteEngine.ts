/**
 * Downloads for the PGlite worker (pglite.worker.ts): the engine's own files and the dataset, counted together so the page can show
 * how far a slow connection got, and can tell a slow download from a stalled one (browserDb.startDb).
 */

export interface EngineFile { url: string; /** Bytes the browser reads for this file (after HTTP decompression). */ size: number }
/** `data` is PGlite's file system image: gzipped by the site build (vite.site.config.ts), as shipped by PGlite on the dev server. */
export interface EngineFiles { wasm: EngineFile; initdb: EngineFile; data: EngineFile }

const REPORT_EVERY_MS = 150;

/** Fetches files and reports the bytes of all of them together. `total` is 0 while the size of any file is unknown. */
export function createDownloads(report: (loaded: number, total: number) => void) {
  const files: { loaded: number; total: number }[] = [];
  let last = 0;
  const send = () => {
    last = Date.now();
    report(files.reduce((n, f) => n + f.loaded, 0), files.every((f) => f.total > 0) ? files.reduce((n, f) => n + f.total, 0) : 0);
  };
  return {
    async get(url: string, what: string, size = 0, type = "application/octet-stream"): Promise<Response> {
      const file = { loaded: 0, total: size };
      files.push(file);
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Could not load ${what} (${res.status})`);
      // Content-Length counts compressed bytes when the response is compressed; the stream below yields decompressed ones.
      if (!size && !res.headers.get("content-encoding")) file.total = Number(res.headers.get("content-length")) || 0;
      if (!res.body) return res;
      const counted = res.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, out) {
          file.loaded += chunk.byteLength;
          if (Date.now() - last > REPORT_EVERY_MS) send();
          out.enqueue(chunk);
        },
        flush: send,
      }));
      return new Response(counted, { headers: { "content-type": type } });
    },
  };
}

/** Gunzip if the bytes are gzip; a server that already did it (Content-Encoding) or the dev server's plain file passes through. */
export async function gunzipIfNeeded(blob: Blob): Promise<Blob> {
  const [a, b] = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (a !== 0x1f || b !== 0x8b) return blob;
  return new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).blob();
}

/** PGlite's options for files already downloaded. Without DecompressionStream (old browsers) PGlite fetches its own plain image. */
export async function loadEngine(files: EngineFiles, get: ReturnType<typeof createDownloads>["get"]) {
  const wasm = (f: EngineFile) => WebAssembly.compileStreaming(get(f.url, "the database engine", f.size, "application/wasm"));
  const [pgliteWasmModule, initdbWasmModule, fsBundle] = await Promise.all([
    wasm(files.wasm),
    wasm(files.initdb),
    typeof DecompressionStream === "undefined"
      ? undefined
      : get(files.data.url, "the database engine", files.data.size).then((r) => r.blob()).then(gunzipIfNeeded),
  ]);
  return { pgliteWasmModule, initdbWasmModule, ...(fsBundle ? { fsBundle } : {}) };
}
