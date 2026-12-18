/**
 * Dual-format export builder (Agent G). Follows a DualPlan (lib/dual/exportPlan.ts) item by item. Loaded on demand by the
 * export dialog only.
 *
 * - Rendering happens in the EXISTING Visual Notes PDF worker: handwritten-only PDFs through `renderNotePdf` (unchanged
 *   notebook layout), printed and merged PDFs through the worker's `dual` request (lib/dual/printedPdf.ts buildDualDoc).
 * - Bounded memory: sources are loaded per merged part (at most MERGED_PART_SIZE sections) or per file (ZIP), and released
 *   after the render. Finished PDFs are kept as Blobs (the browser may page them out), never as one big buffer; the ZIP is
 *   streamed from those Blobs only when the learner saves it.
 * - The UI never freezes: the heavy work is in the worker and the loop yields between items.
 * - Every failure is recorded with its reason (shown, written on the cover / in INDEX.md) and can be retried; Cancel aborts
 *   at once (the worker is terminated).
 */
import type { VisualNote } from "../../../lib/vnotes/types";
import type { KlibSubject } from "../../../lib/klib/types";
import type { DualDocOptions, DualDocPart, DualPdfRequest, PrintedPdfInput } from "../../../lib/dual/printedPdf";
import { buildIndexMd, unavailableNotice, type DualPlan, type PlanEntry } from "../../../lib/dual/exportPlan";

export interface RunProgress {
  done: number;
  total: number;
  /** What is being built right now. */
  current: { title: string; format: PlanEntry["format"] | "merged"; label: string } | null;
  ok: number;
  failed: number;
}
export interface BuiltZipFile { key: string; zipPath: string; pages: number; blob: Blob }
export interface BuiltPart { index: number; count: number; filename: string; keys: string[]; blob: Blob; pages: number }
export interface Failure { entry: PlanEntry; reason: string; in: "file" | "merged" }

export interface DualRunState {
  files: Map<string, BuiltZipFile>;
  parts: Map<number, BuiltPart>;
  /** key → reason, for each output it failed in. */
  failures: Failure[];
  ms: number;
}

export interface RunDeps {
  loadPrinted: (sourceId: string) => Promise<PrintedPdfInput | null>;
  /** `subject`: the entry's library subject (course), passed to hwToVisualNote so theory notes keep their subject. */
  /** `printedTitle`: the library entry's (printed) title, for the "Printed version" link (it showed the handwritten title: QA H3). */
  loadHandwritten: (sourceId: string, subject?: KlibSubject, printedTitle?: string) => Promise<VisualNote | null>;
  renderDual: (parts: DualDocPart[], o: DualDocOptions, signal?: AbortSignal) => Promise<{ blob: Blob; pages: number }>;
  renderNote: (note: VisualNote, signal?: AbortSignal) => Promise<{ blob: Blob; pages: number }>;
  siteUrl?: string;
  generatedAt?: string;
}

export const emptyRunState = (): DualRunState => ({ files: new Map(), parts: new Map(), failures: [], ms: 0 });
const abortError = () => new DOMException("The export was cancelled.", "AbortError");
const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));
const msg = (e: unknown) => (e as Error)?.message || String(e);

// ── Default deps (browser) ───────────────────────────────────────────────
let worker: Worker | null = null;
let seq = 0;
/** The worker's `dual` request (same worker module as the Visual Notes PDFs). */
export function renderDualPdf(parts: DualDocPart[], options: DualDocOptions, signal?: AbortSignal): Promise<{ blob: Blob; pages: number }> {
  if (signal?.aborted) return Promise.reject(abortError());
  worker ??= new Worker(new URL("../../../lib/vnotes/pdf/pdf.worker.ts", import.meta.url), { type: "module" });
  const w = worker;
  const id = ++seq;
  const req: DualPdfRequest = { id, dual: parts, options };
  return new Promise((resolve, reject) => {
    const cleanup = () => { w.removeEventListener("message", onMsg); w.removeEventListener("error", onErr); signal?.removeEventListener("abort", onAbort); };
    const onMsg = (e: MessageEvent<{ id: number; ok: boolean; pdf?: ArrayBuffer; pages?: number; error?: string }>) => {
      if (e.data.id !== id) return;
      cleanup();
      if (e.data.ok && e.data.pdf) resolve({ blob: new Blob([e.data.pdf], { type: "application/pdf" }), pages: e.data.pages ?? 0 });
      else reject(new Error(`The PDF could not be built: ${e.data.error}`));
    };
    const onErr = (e: ErrorEvent) => { cleanup(); worker = null; reject(new Error(e.message || "The PDF worker failed to start.")); };
    const onAbort = () => { cleanup(); w.terminate(); if (worker === w) worker = null; reject(abortError()); };
    w.addEventListener("message", onMsg);
    w.addEventListener("error", onErr, { once: true });
    signal?.addEventListener("abort", onAbort, { once: true });
    w.postMessage(req);
  });
}

export async function defaultDeps(): Promise<RunDeps> {
  const [{ loadPrinted }, reg, { hwToVisualNote, subjectOfSource }, vpdf, seo] = await Promise.all([
    import("../../../lib/dual/printedSource"), import("../../../lib/dual/registry"), import("../../../lib/dual/toVisualNote"),
    import("../../../lib/vnotes/pdf"), import("../../../lib/seo").catch(() => ({ SITE_URL: undefined })),
  ]);
  const siteUrl = (seo as { SITE_URL?: string }).SITE_URL;
  return {
    loadPrinted,
    loadHandwritten: async (id, subject, printedTitle) => {
      const n = await reg.loadHandwritten(id);
      return n ? hwToVisualNote(n, { subject: subject ?? subjectOfSource(id), printedTitle }) : null;
    },
    renderDual: renderDualPdf,
    renderNote: async (note, signal) => {
      const r = await vpdf.renderNotePdf([note], { title: note.title, includeSpoilers: true, siteUrl }, signal);
      return { blob: r.blob, pages: r.pages };
    },
    siteUrl,
  };
}

// ── Run ──────────────────────────────────────────────────────────────────
type Loaded = { entry: PlanEntry; part: DualDocPart; note?: VisualNote };

async function loadEntry(e: PlanEntry, deps: RunDeps): Promise<Loaded> {
  if (e.format === "printed") {
    const src = await deps.loadPrinted(e.topicId);
    if (!src) throw new Error("The printed page could not be loaded.");
    return { entry: e, part: { kind: "printed", source: { ...src, course: e.courseLabel, module: e.module } } };
  }
  const note = await deps.loadHandwritten(e.topicId, e.course, e.title);
  if (!note) throw new Error("The handwritten note is not published (or no longer exists).");
  return { entry: e, note, part: { kind: "handwritten", note, title: e.title, href: e.href, course: e.courseLabel, module: e.module } };
}

/**
 * Build the plan's outputs into `state`. `only` limits the run to some plan keys (Retry failed): a ZIP file is rebuilt for
 * each of them, and every merged part that contains one is rebuilt whole. Throws AbortError on cancel (state keeps what was
 * finished).
 */
export async function runDualExport(plan: DualPlan, deps: RunDeps, state: DualRunState, onProgress: (p: RunProgress) => void, signal?: AbortSignal, only?: ReadonlySet<string>): Promise<DualRunState> {
  const t0 = Date.now();
  const wantZip = plan.mode !== "merged";
  const wantMerged = plan.mode !== "zip";
  const keep = (e: PlanEntry) => !only || only.has(e.key);
  // Previous failures of the retried keys are cleared; they are recorded again if they fail again.
  if (only) state.failures = state.failures.filter((f) => !only.has(f.entry.key));
  const partIdx = plan.mergedParts.map((p, i) => ({ p, i })).filter(({ p }) => wantMerged && p.some(keep));
  // Groups of entries processed together: each merged part (with ZIP files for its entries), or ZIP-only chunks.
  const groups: { entries: PlanEntry[]; part?: number }[] = wantMerged
    ? partIdx.map(({ p, i }) => ({ entries: p, part: i }))
    : [{ entries: plan.entries.filter(keep) }];
  const zipKeys = new Set(plan.entries.filter((e) => wantZip && keep(e)).map((e) => e.key));
  const total = zipKeys.size + (wantMerged ? groups.reduce((a, g) => a + g.entries.length, 0) + partIdx.length : 0);
  let done = 0;
  const failedKeys = () => new Set(state.failures.map((f) => f.entry.key)).size;
  const ok = () => state.files.size + state.parts.size;
  const report = (current: RunProgress["current"]) => onProgress({ done, total, current, ok: ok(), failed: failedKeys() });

  for (const g of groups) {
    const loaded: Loaded[] = [];
    for (const e of g.entries) {
      if (signal?.aborted) throw abortError();
      const fmt = e.format === "printed" ? "printed theory" : "handwritten notes";
      report({ title: e.title, format: e.format, label: `Loading ${fmt}` });
      let item: Loaded | null = null;
      try {
        item = await loadEntry(e, deps);
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") throw err;
        state.failures.push({ entry: e, reason: msg(err), in: zipKeys.has(e.key) ? "file" : "merged" });
        if (zipKeys.has(e.key)) state.files.delete(e.key);
      }
      if (item && g.part !== undefined) loaded.push(item);
      if (item && zipKeys.has(e.key)) {
        report({ title: e.title, format: e.format, label: `Drawing the ${fmt} PDF` });
        try {
          const r = item.part.kind === "handwritten" && item.note
            ? await deps.renderNote(item.note, signal)
            : await deps.renderDual([item.part], { title: e.title, subtitle: "Printed theory", generatedAt: deps.generatedAt, siteUrl: deps.siteUrl }, signal);
          state.files.set(e.key, { key: e.key, zipPath: e.zipPath, pages: r.pages, blob: r.blob });
        } catch (err) {
          if ((err as { name?: string })?.name === "AbortError") throw err;
          state.files.delete(e.key);
          state.failures.push({ entry: e, reason: msg(err), in: "file" });
        }
      }
      if (zipKeys.has(e.key)) done++;
      if (g.part !== undefined) done++;
      await yieldToUi();
    }
    if (g.part !== undefined) {
      if (signal?.aborted) throw abortError();
      const idx = g.part;
      const count = plan.mergedParts.length;
      report({ title: count > 1 ? `Part ${idx + 1} of ${count}` : plan.title, format: "merged", label: `Drawing the merged PDF (${loaded.length} sections)` });
      const partFailed = state.failures.filter((f) => g.entries.some((e) => e.key === f.entry.key)).map((f) => ({ title: f.entry.title, format: f.entry.format, reason: f.reason }));
      if (loaded.length) {
        try {
          const r = await deps.renderDual(loaded.map((l) => l.part), {
            title: plan.title, cover: true, generatedAt: deps.generatedAt, siteUrl: deps.siteUrl,
            subtitle: `${plan.format === "both" ? "Printed theory and handwritten notes" : plan.format === "printed" ? "Printed theory" : "Handwritten notes"}${count > 1 ? ` · part ${idx + 1} of ${count}` : ""}`,
            notice: unavailableNotice(plan.unavailable, partFailed) || undefined,
          }, signal);
          state.parts.set(idx, { index: idx + 1, count, filename: plan.mergedFiles[idx], keys: loaded.map((l) => l.entry.key), blob: r.blob, pages: r.pages });
        } catch (err) {
          if ((err as { name?: string })?.name === "AbortError") throw err;
          state.parts.delete(idx);
          for (const l of loaded) state.failures.push({ entry: l.entry, reason: `Merged PDF part ${idx + 1}: ${msg(err)}`, in: "merged" });
        }
      } else {
        state.parts.delete(idx);
      }
      done++;
      await yieldToUi();
    }
    loaded.length = 0; // release this part's sources before the next one loads
  }
  state.ms += Date.now() - t0;
  report(null);
  return state;
}

/** The ZIP: every built file in plan order (stored, PDFs are already compressed) plus INDEX.md. Streams from the Blobs. */
export async function buildZipBlob(plan: DualPlan, state: DualRunState, generatedAt?: string): Promise<{ blob: Blob; filename: string; entries: string[] }> {
  const { Zip, ZipPassThrough, strToU8 } = await import("fflate");
  const chunks: Uint8Array[] = [];
  let zipError: Error | null = null;
  const zip = new Zip((err, data) => { if (err) zipError = err; else chunks.push(data); });
  const add = (name: string, data: Uint8Array) => { const f = new ZipPassThrough(name); zip.add(f); f.push(data, true); };
  const files = plan.entries.map((e) => state.files.get(e.key)).filter((f): f is BuiltZipFile => !!f);
  for (const f of files) add(f.zipPath, new Uint8Array(await f.blob.arrayBuffer()));
  const failed = state.failures.filter((f) => f.in === "file" && !state.files.has(f.entry.key));
  const seen = new Set<string>();
  const uniqFailed = failed.filter((f) => (seen.has(f.entry.key) ? false : (seen.add(f.entry.key), true)));
  add("INDEX.md", strToU8(buildIndexMd(plan, files, uniqFailed, generatedAt)));
  zip.end();
  if (zipError) throw zipError;
  return { blob: new Blob(chunks as Uint8Array<ArrayBuffer>[], { type: "application/zip" }), filename: plan.zipFile, entries: [...files.map((f) => f.zipPath), "INDEX.md"] };
}

/** Keys that still have a failure (Retry failed runs these). */
export const failedKeys = (s: DualRunState): Set<string> => new Set(s.failures.map((f) => f.entry.key));
