/**
 * Interpreter memory budget. WebAssembly memory only grows: after one run that allocated a gigabyte the worker stays that big until
 * it is killed. The worker reports its heap size with every result and the runner drops the worker above this budget, so the next
 * run starts a fresh interpreter (a few seconds from the browser cache). Pure and import-free: the worker imports it too.
 */
export const PY_HEAP_RECYCLE_BYTES = 800 * 1024 * 1024;

export const shouldRecycle = (heapBytes: number | undefined): boolean => typeof heapBytes === "number" && Number.isFinite(heapBytes) && heapBytes > PY_HEAP_RECYCLE_BYTES;

/** Size of the WebAssembly heap of a Pyodide instance, or undefined when this Pyodide build does not expose it. */
export function heapBytesOf(p: unknown): number | undefined {
  const n = (p as { _module?: { HEAPU8?: { length?: unknown } } } | null)?._module?.HEAPU8?.length;
  return typeof n === "number" ? n : undefined;
}
