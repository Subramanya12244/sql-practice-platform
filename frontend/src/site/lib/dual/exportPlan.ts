/**
 * Dual-format library (Agent G): the export plan. PURE (tested in src/test/dualExportPlan.test.ts): selection + options in,
 * the exact list of PDFs, ZIP paths, counts and unavailable items out. The dialog previews this plan before anything is
 * built, and the builder (components/dual/export/runDual.ts) follows it item by item.
 *
 * - Format: printed only, handwritten only, or both. Both: per topic printed then handwritten (`order: "topic"`), or all
 *   printed parts first and then all handwritten parts (`order: "format"`).
 * - A topic without a published handwritten note is listed in `unavailable` for that format with the reason. It is never
 *   replaced by a blank page and never skipped silently (the cover, the dialog and INDEX.md name it).
 * - Mode: one merged PDF (in parts of at most MERGED_PART_SIZE topic-format sections), a ZIP of separate PDFs
 *   (`Course/Module/Topic_Printed.pdf`, `Topic_Handwritten.pdf`, plus INDEX.md), or both outputs from the same plan.
 * - ZIP names: ASCII, no path separators or reserved characters, at most 60 characters a segment, unique case-insensitively
 *   within a folder (a second "Joins" in the same module becomes "Joins-2"); both formats of one topic share the base name.
 * - Order: topics grouped by course, then module (first-seen order of the selection), selection order inside a module.
 */
import type { SelItem } from "./selection";
import type { KlibSubject } from "../klib/types";

export type FormatChoice = "printed" | "handwritten" | "both";
export type DualOrder = "topic" | "format";
export type DualMode = "merged" | "zip" | "both";
export type DualFormat = "printed" | "handwritten";

/** Topic-format sections per merged PDF part (same bound as Visual Notes study books: keeps memory and time reasonable). */
export const MERGED_PART_SIZE = 40;
export const FORMAT_FILE: Record<DualFormat, string> = { printed: "Printed", handwritten: "Handwritten" };
export const FORMAT_NAME: Record<DualFormat, string> = { printed: "Printed theory", handwritten: "Handwritten notes" };

export interface Availability { printed: boolean; handwritten: boolean; reason?: Partial<Record<DualFormat, string>> }

export interface PlanOptions {
  format: FormatChoice;
  order: DualOrder;
  mode: DualMode;
  /** Title of the export (cover, merged file name). */
  title: string;
  availability: (id: string) => Availability;
  courseLabel: (c: KlibSubject) => string;
  partSize?: number;
}

export interface PlanEntry {
  /** `${topicId}|${format}`: unique per PDF section. */
  key: string;
  topicId: string;
  format: DualFormat;
  title: string;
  course: KlibSubject;
  courseLabel: string;
  module: string;
  href: string;
  /** Path inside the ZIP. */
  zipPath: string;
}
export interface Unavailable { topicId: string; title: string; format: DualFormat; reason: string }

export interface DualPlan {
  title: string;
  format: FormatChoice;
  order: DualOrder;
  mode: DualMode;
  /** Every PDF section in output order. */
  entries: PlanEntry[];
  unavailable: Unavailable[];
  courses: string[];
  modules: string[];
  topics: number;
  printedCount: number;
  handwrittenCount: number;
  /** Merged PDF parts (empty unless mode is merged or both). */
  mergedParts: PlanEntry[][];
  mergedFiles: string[];
  /** ZIP entries in order, INDEX.md last (empty unless mode is zip or both). */
  zipEntries: string[];
  zipFile: string;
  totalPdfs: number;
}

// ── Names ────────────────────────────────────────────────────────────────
/** One safe path segment: ASCII letters, digits, "-", "_", "(", ")" and "."; spaces become "-"; at most `max` chars. */
export function safeSegment(s: string, max = 60): string {
  const t = s.normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ").replace(/[+]/g, " plus ")
    .replace(/[^A-Za-z0-9 ._()-]+/g, " ")
    .replace(/[\s_]+/g, "-").replace(/-+/g, "-").replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, max).replace(/[-.]+$/, "");
  // Windows reserves these names whatever the extension.
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(t) ? `${t}-file` : t || "untitled";
}
export const fileSlug = (s: string) => safeSegment(s, 60).toLowerCase();

// ── Plan ─────────────────────────────────────────────────────────────────
function ordered(items: readonly SelItem[]): SelItem[] {
  const courses: KlibSubject[] = [];
  const modules = new Map<KlibSubject, string[]>();
  for (const i of items) {
    if (!modules.has(i.course)) { courses.push(i.course); modules.set(i.course, []); }
    const ms = modules.get(i.course)!;
    if (!ms.includes(i.module)) ms.push(i.module);
  }
  return courses.flatMap((c) => modules.get(c)!.flatMap((m) => items.filter((i) => i.course === c && i.module === m)));
}

export function planDualExport(selection: readonly SelItem[], o: PlanOptions): DualPlan {
  const seen = new Set<string>();
  const items = ordered(selection.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true))));
  const want: DualFormat[] = o.format === "both" ? ["printed", "handwritten"] : [o.format];
  // Unique base names per folder (case-insensitive), shared by both formats of a topic.
  const used = new Map<string, Set<string>>();
  const baseOf = new Map<string, { folder: string; base: string }>();
  for (const i of items) {
    const folder = `${safeSegment(o.courseLabel(i.course))}/${safeSegment(i.module)}`;
    const taken = used.get(folder.toLowerCase()) ?? new Set<string>();
    used.set(folder.toLowerCase(), taken);
    const root = safeSegment(i.title, 60);
    let base = root, n = 2;
    while (taken.has(base.toLowerCase())) base = `${root}-${n++}`;
    taken.add(base.toLowerCase());
    baseOf.set(i.id, { folder, base });
  }
  const unavailable: Unavailable[] = [];
  const perTopic = items.map((i) => {
    const a = o.availability(i.id);
    const ok = want.filter((f) => a[f]);
    for (const f of want) {
      if (!a[f]) unavailable.push({ topicId: i.id, title: i.title, format: f, reason: a.reason?.[f] ?? (f === "handwritten" ? "No published handwritten note for this topic yet." : "The printed page could not be found.") });
    }
    return ok.map((f): PlanEntry => {
      const b = baseOf.get(i.id)!;
      return { key: `${i.id}|${f}`, topicId: i.id, format: f, title: i.title, course: i.course, courseLabel: o.courseLabel(i.course), module: i.module, href: i.href, zipPath: `${b.folder}/${b.base}_${FORMAT_FILE[f]}.pdf` };
    });
  });
  const entries = o.order === "format" && want.length > 1
    ? want.flatMap((f) => perTopic.flat().filter((e) => e.format === f))
    : perTopic.flat();
  const size = Math.max(1, o.partSize ?? MERGED_PART_SIZE);
  const merged = o.mode !== "zip";
  const zip = o.mode !== "merged";
  const mergedParts: PlanEntry[][] = [];
  if (merged) for (let k = 0; k < entries.length; k += size) mergedParts.push(entries.slice(k, k + size));
  const base = `dataforge-${fileSlug(o.title)}`;
  const mergedFiles = mergedParts.map((_, k) => (mergedParts.length > 1 ? `${base}-part-${k + 1}-of-${mergedParts.length}.pdf` : `${base}.pdf`));
  const zipEntries = zip && entries.length ? [...entries.map((e) => e.zipPath), "INDEX.md"] : [];
  return {
    title: o.title, format: o.format, order: o.order, mode: o.mode, entries, unavailable,
    courses: [...new Set(items.map((i) => o.courseLabel(i.course)))],
    modules: [...new Set(items.map((i) => `${o.courseLabel(i.course)} / ${i.module}`))],
    topics: items.length,
    printedCount: entries.filter((e) => e.format === "printed").length,
    handwrittenCount: entries.filter((e) => e.format === "handwritten").length,
    mergedParts, mergedFiles, zipEntries, zipFile: `${base}-pdfs.zip`,
    totalPdfs: mergedParts.length + (zip ? entries.length : 0),
  };
}

/** Cover line for a merged PDF: what was asked for but is not in it, by name. Empty string when nothing is missing. */
export function unavailableNotice(u: readonly Unavailable[], failed: readonly { title: string; format: DualFormat; reason: string }[] = []): string {
  const lines: string[] = [];
  if (u.length) lines.push(`Not in this PDF (${u.length} unavailable): ${u.map((x) => `${x.title} — ${FORMAT_NAME[x.format].toLowerCase()} (${x.reason.replace(/\.$/, "")})`).join("; ")}.`);
  if (failed.length) lines.push(`Could not be built (${failed.length}): ${failed.map((x) => `${x.title} — ${FORMAT_NAME[x.format].toLowerCase()} (${x.reason.replace(/\.$/, "")})`).join("; ")}.`);
  return lines.join(" ");
}

export interface BuiltFile { key: string; zipPath: string; pages: number }
/** INDEX.md of the ZIP: every file with course, module, topic and format; then unavailable items and build failures. */
export function buildIndexMd(plan: DualPlan, built: readonly BuiltFile[], failed: readonly { entry: PlanEntry; reason: string }[], generatedAt = new Date().toISOString().slice(0, 10)): string {
  const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
  const byKey = new Map(plan.entries.map((e) => [e.key, e]));
  const rows = built.map((b) => {
    const e = byKey.get(b.key)!;
    return `| ${cell(e.courseLabel)} | ${cell(e.module)} | ${cell(e.title)} | ${FORMAT_NAME[e.format]} | ${cell(b.zipPath)} | ${b.pages} |`;
  });
  return [
    `# ${plan.title}`,
    "",
    `${built.length} PDF${built.length === 1 ? "" : "s"} from the DataForge Knowledge Library, generated ${generatedAt}. Courses: ${plan.courses.join(", ") || "none"}.`,
    "",
    "| Course | Module | Topic | Format | File | Pages |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows,
    ...(plan.unavailable.length ? ["", "## Not available in a chosen format", "", ...plan.unavailable.map((u) => `- ${u.title} (\`${u.topicId}\`): ${FORMAT_NAME[u.format]}: ${u.reason}`)] : []),
    ...(failed.length ? ["", "## Could not be built", "", ...failed.map((f) => `- ${f.entry.title} (\`${f.entry.topicId}\`): ${FORMAT_NAME[f.entry.format]}: ${f.reason}`)] : []),
    "",
  ].join("\n");
}
