// Dual-format library inventory (Agent A). One record per in-scope printed source (src/test/dualSources.ts), with its
// subject, course/module, printed route, size, source hash, batch (docs/dual-format/batches.json) and conversion status
// derived from content/handwritten/<type>/<ref>.ts. Also lists what is out of scope and which topics several formats teach.
//
// Library module: `buildInventory()` returns the JSON object, the markdown text and the summary lines.
// Run through scripts/dual-status.ts (`npm run dual:status`), which writes
//   docs/dual-format/inventory.json
//   docs/DATAFORGE_DUAL_FORMAT_CONTENT_INVENTORY.md
// Output is deterministic: no timestamps, stable ordering, so a diff shows only real changes.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { listPrintedSources, type PrintedSource } from "../src/test/dualSources";
import { FRONTEND, loadSources } from "./klibIndexBuild";
import { subjectMeta, subjectOfDay, subjectOfMap, subjectOfNote } from "../src/site/lib/klib/subjects";
import { REVISION_GUIDES } from "../src/site/lib/klib/adapters/guides";
import { dayHref } from "../src/site/lib/daily";
import type { KlibSubject } from "../src/site/lib/klib/types";
import { releaseStatus } from "../src/site/lib/dual/status";

export const ROOT = path.resolve(FRONTEND, "..");
export const INVENTORY_JSON = path.join(ROOT, "docs/dual-format/inventory.json");
export const INVENTORY_MD = path.join(ROOT, "docs/DATAFORGE_DUAL_FORMAT_CONTENT_INVENTORY.md");
const BATCHES_JSON = path.join(ROOT, "docs/dual-format/batches.json");
const HW_DIR = path.join(FRONTEND, "src/site/content/handwritten");
const GENERATED = path.join(FRONTEND, "src/site/content/klib/generated");

/** Counts the brief reported (owner brief + contract §1). The script compares the files against these. */
export const EXPECTED: Readonly<Record<string, number>> = {
  note: 167, guide: 33, lesson: 18, pattern: 22, day: 232, map: 17, "shortcut-category": 13, "shortcut-page": 2, cheatsheet: 1, total: 505,
};
const TYPE_ORDER = ["note", "guide", "lesson", "pattern", "day", "map", "shortcut", "cheatsheet"] as const;
const TYPE_LABEL: Record<string, string> = {
  note: "Theory notes", guide: "SQL concept guides", lesson: "SQL course lessons", pattern: "SQL patterns",
  day: "Daily Learning lessons", map: "Mind maps", shortcut: "Shortcuts", cheatsheet: "Cheat sheet",
};
export const STATUSES = ["pending", "draft", "review", "published", "stale"] as const;
export type DualStatus = (typeof STATUSES)[number];
type ReviewState = "pending" | "passed" | "changes-requested";

export interface InventoryRecord {
  sourceId: string;
  type: string;
  ref: string;
  subject: KlibSubject | null;
  subjectLabel: string;
  course: string;
  module: string;
  moduleId: string;
  title: string;
  difficulty: string | null;
  route: string;
  file: string; // repo-relative
  format: PrintedSource["format"];
  words: number;
  headings: number;
  codeBlocks: number;
  sourceHash: string;
  batch: string | null;
  batchGroup: string | null;
  assigned: string | null;
  status: DualStatus;
  handwritten: null | {
    file: string;
    status: string; // as declared in the file
    sourceHash: string;
    author: string | null;
    review: { content: ReviewState | null; visual: ReviewState | null; reviewer: string | null; notes: number };
    changesRequested: boolean;
    loadedBy: "import" | "regex";
  };
  checks: { prerendered: boolean | null; klibIndexed: boolean; klibHref: string | null };
  issues: string[];
}

const rel = (p: string) => path.relative(ROOT, p).split(path.sep).join("/");
const SUBJECT_NONE = "none (analytics: no library subject)";
const subjLabel = (s: KlibSubject | null) => (s ? subjectMeta(s).label : SUBJECT_NONE);

// ── handwritten notes ────────────────────────────────────────────────────
const hwModules = import.meta.glob("../src/site/content/handwritten/*/*.ts") as Record<string, () => Promise<{ default?: Record<string, unknown> }>>;

interface HwRead { sourceId: string | null; status: string; sourceHash: string; author: string | null; review: Record<string, unknown>; loadedBy: "import" | "regex"; error?: string }

async function readHandwritten(file: string): Promise<HwRead> {
  const key = `../src/site/content/handwritten/${path.basename(path.dirname(file))}/${path.basename(file)}`;
  const loader = hwModules[key];
  let error: string | undefined;
  if (loader) {
    try {
      const n = (await loader()).default;
      if (n && typeof n === "object") {
        return {
          sourceId: typeof n.sourceId === "string" ? n.sourceId : null,
          status: String(n.status ?? "missing"),
          sourceHash: String(n.sourceHash ?? ""),
          author: typeof n.author === "string" ? n.author : null,
          review: (n.review as Record<string, unknown>) ?? {},
          loadedBy: "import",
        };
      }
      error = "no default export";
    } catch (e) {
      error = `import failed: ${String((e as Error).message ?? e).split("\n")[0].slice(0, 160)}`;
    }
  } else error = "not matched by the module glob";
  // Fallback: a light regex read, so one broken file never stops the status tool.
  const t = readFileSync(file, "utf8");
  const last = (re: RegExp) => { let m: RegExpExecArray | null; let v: string | null = null; const g = new RegExp(re.source, "g"); while ((m = g.exec(t))) v = m[1]; return v; };
  return {
    sourceId: last(/\bsourceId:\s*"([^"]+)"/),
    status: last(/\bstatus:\s*"(draft|review|published)"/) ?? "missing",
    sourceHash: last(/\bsourceHash:\s*"([0-9a-f]+)"/) ?? "",
    author: last(/\bauthor:\s*"([^"]+)"/),
    review: { content: last(/\bcontent:\s*"(pending|passed|changes-requested)"/), visual: last(/\bvisual:\s*"(pending|passed|changes-requested)"/) },
    loadedBy: "regex",
    error,
  };
}

// ── overlap helpers ──────────────────────────────────────────────────────
const STEM_PREFIX = /^(sql|python|py|de|api|dev|pandas|numpy)-/;
function slugStem(ref: string): string {
  return ref.toLowerCase().replace(STEM_PREFIX, "").split("-")
    .map((t) => (t.length > 4 && t.endsWith("ies") ? `${t.slice(0, -3)}y` : t.length > 3 && t.endsWith("s") && !t.endsWith("ss") ? t.slice(0, -1) : t)).join("-");
}
const family = (id: string) => id.slice(0, id.indexOf(":"));

const mdCell = (s: string | number | null | undefined) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");

export interface Inventory {
  json: Record<string, unknown>;
  jsonText: string;
  md: string;
  summary: string[];
  problems: string[];
}

export async function buildInventory(): Promise<Inventory> {
  const sources = listPrintedSources();
  const lib = await loadSources();
  const problems: string[] = [];

  // Prerender route list: the same routes.paths() the site build prerenders.
  let prerender: Set<string> | null = null;
  try {
    const es = await import("../src/site/entry-server");
    es.setJsonFetcher(async (p: string) => JSON.parse(await readFile(path.join(FRONTEND, "public", p), "utf8")));
    prerender = new Set(await es.allPaths());
  } catch (e) {
    problems.push(`prerender route list unavailable: ${String((e as Error).message ?? e).split("\n")[0]}`);
  }
  const refs = JSON.parse(readFileSync(path.join(GENERATED, "refs.json"), "utf8")) as Record<string, [string, string, string, string]>;

  // Lookups from the site's own loaders.
  const noteBySlug = new Map(lib.notes.map((n) => [n.slug, n]));
  const lessonBySlug = new Map(lib.lessons.map((l) => [l.slug, l]));
  const patternBySlug = new Map(lib.patterns.map((p) => [p.slug, p]));
  const dayById = new Map(lib.days.map((d) => [d.id, d]));
  const phaseTitle = new Map(lib.phases.map((p) => [p.id, p.title]));
  const PATH_LABEL: Record<string, string> = { common: "Common core", analyst: "Analyst path", engineer: "Engineer path" };

  // Batches.
  const batches = JSON.parse(readFileSync(BATCHES_JSON, "utf8")) as { total: number; batches: { id: string; group: string; sources: string[]; words: number; assigned: string | null }[] };
  const batchOf = new Map<string, { id: string; group: string; assigned: string | null }>();
  for (const b of batches.batches) {
    for (const s of b.sources) {
      if (batchOf.has(s)) problems.push(`batches.json: ${s} is in two batches (${batchOf.get(s)!.id}, ${b.id})`);
      batchOf.set(s, { id: b.id, group: b.group, assigned: b.assigned });
    }
  }
  const sourceIds = new Set(sources.map((s) => s.sourceId));
  for (const s of [...batchOf.keys()].sort()) if (!sourceIds.has(s)) problems.push(`batches.json: ${s} is not an in-scope source`);
  if (batches.total !== sources.length) problems.push(`batches.json total ${batches.total} != ${sources.length} in-scope sources`);
  const unbatched = sources.filter((s) => !batchOf.has(s.sourceId)).map((s) => s.sourceId);
  const declaredUnbatched = ((batches as { unbatched?: string[] }).unbatched ?? []).slice().sort();
  if (batchOf.size !== batches.total || unbatched.join() !== declaredUnbatched.join()) {
    problems.push(`batches.json: ${batches.batches.length} batches hold ${batchOf.size} sources but "total" says ${batches.total}; missing from every batch: ${unbatched.join(", ") || "none"} ("unbatched" lists ${declaredUnbatched.join(", ") || "none"})`);
  }

  // Handwritten files on disk.
  const hwFiles = new Map<string, string>(); // sourceId by path -> file
  if (existsSync(HW_DIR)) {
    for (const t of readdirSync(HW_DIR).sort()) {
      const dir = path.join(HW_DIR, t);
      if (!statSync(dir).isDirectory()) continue;
      for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts")).sort()) hwFiles.set(`${t}:${f.slice(0, -3)}`, path.join(dir, f));
    }
  }
  for (const id of [...hwFiles.keys()]) if (!sourceIds.has(id)) problems.push(`handwritten file ${rel(hwFiles.get(id)!)} has no in-scope printed source (${id})`);

  const records: InventoryRecord[] = [];
  for (const s of sources) {
    const issues: string[] = [];
    let subject: KlibSubject | null = "sql";
    let course = TYPE_LABEL[s.type];
    let module = "";
    let moduleId = "";
    let difficulty: string | null = null;
    let route = "";
    let dayTitle: string | null = null;
    switch (s.type) {
      case "note": {
        const cat = path.basename(path.dirname(s.file));
        const meta = noteBySlug.get(s.ref);
        if (!meta) issues.push("not returned by loadNoteIndex()");
        else if (meta.category !== cat) issues.push(`loader category ${meta.category} != folder ${cat}`);
        subject = subjectOfNote(s.ref, cat);
        moduleId = cat;
        module = (lib.noteCategoryLabel as Record<string, string>)[cat] ?? cat;
        difficulty = meta?.difficulty ?? null;
        route = `/notes/${s.ref}`;
        break;
      }
      case "guide":
        moduleId = REVISION_GUIDES.has(s.ref) ? "revision" : "concept";
        module = REVISION_GUIDES.has(s.ref) ? "Interview revision" : "Concept guides";
        route = `/concepts/${s.ref}`;
        break;
      case "lesson": {
        const l = lessonBySlug.get(s.ref);
        if (!l) issues.push("not returned by loadLessonSummaries()");
        course = "SQL course";
        moduleId = l ? String(l.order).padStart(2, "0") : "";
        module = l ? `Lesson ${moduleId}` : "";
        difficulty = l?.level ?? null;
        route = `/learn/${s.ref}`;
        break;
      }
      case "pattern": {
        const p = patternBySlug.get(s.ref);
        if (!p) issues.push("not returned by loadPatternIndex()");
        moduleId = p?.category ?? "";
        module = p ? ((lib.patternCategoryLabel as Record<string, string>)[p.category] ?? p.category) : "";
        difficulty = p?.difficulty ?? null;
        route = `/patterns/${s.ref}`;
        break;
      }
      case "day": {
        const d = dayById.get(s.ref);
        if (!d) { issues.push("not in curriculum.json"); subject = null; break; }
        subject = subjectOfDay(d.id, d.phase);
        course = `Daily Learning: ${PATH_LABEL[d.path] ?? d.path}`;
        moduleId = d.phase;
        module = phaseTitle.get(d.phase) ?? d.phase;
        route = dayHref(d);
        // Day files carry no title of their own: the curriculum title is the one every page and the library show.
        dayTitle = d.title;
        break;
      }
      case "map":
        subject = subjectOfMap(s.ref);
        moduleId = subject === "sql" ? "sql-maps" : "track-maps";
        module = subject === "sql" ? "SQL maps" : "Track maps";
        route = `/mindmaps/${s.ref}`;
        break;
      case "shortcut":
        course = "Shortcuts";
        moduleId = s.format === "shortcut-json" ? "category" : "page";
        module = s.format === "shortcut-json" ? "Shortcut categories" : "Shortcut pages";
        route = s.format === "shortcut-json" ? `/shortcuts#sc-${s.ref}` : `/shortcuts/${s.ref}`;
        break;
      case "cheatsheet":
        course = "Cheat sheet";
        moduleId = "main";
        module = "SQL cheat sheet";
        route = "/cheatsheet";
        break;
    }

    // Route checks.
    const pagePath = route.split("#")[0];
    const prerendered = prerender ? prerender.has(pagePath) : null;
    if (prerendered === false) issues.push(`route ${pagePath} is not in the prerender route list`);
    const ref = refs[s.sourceId];
    const klibIndexed = !!ref;
    if (!ref) issues.push(subject ? "not in the Knowledge Library index (klib generated refs.json)" : "not in the Knowledge Library index (no library subject; expected)");
    else if (ref[1] !== route) issues.push(`klib index href ${ref[1]} != printed route ${route}`);

    // Batch.
    const b = batchOf.get(s.sourceId) ?? null;
    if (!b) issues.push("not in any batch (batches.json)");

    // Conversion status.
    let status: DualStatus = "pending";
    let handwritten: InventoryRecord["handwritten"] = null;
    const hwFile = hwFiles.get(s.sourceId);
    if (hwFile) {
      const h = await readHandwritten(hwFile);
      if (h.error) issues.push(`handwritten file read by regex (${h.error})`);
      if (h.sourceId !== s.sourceId) issues.push(`handwritten sourceId ${h.sourceId ?? "(missing)"} != ${s.sourceId}`);
      const rc = (h.review.content ?? null) as ReviewState | null;
      const rv = (h.review.visual ?? null) as ReviewState | null;
      const changesRequested = rc === "changes-requested" || rv === "changes-requested";
      const declared = h.status;
      if (!["draft", "review", "published"].includes(declared)) issues.push(`handwritten status "${declared}" is not draft/review/published`);
      if (declared === "published" && !(rc === "passed" && rv === "passed")) issues.push("published without review.content and review.visual both passed");
      if (h.sourceHash !== s.hash) { status = "stale"; issues.push(`stale: note sourceHash ${h.sourceHash || "(none)"} != current ${s.hash}`); }
      // Same rule as the site (lib/dual/status.ts): "published" needs both reviews passed, otherwise it counts as review.
      else status = releaseStatus({ status: declared, review: { content: rc ?? undefined, visual: rv ?? undefined } }) as DualStatus;
      handwritten = {
        file: rel(hwFile), status: declared, sourceHash: h.sourceHash, author: h.author,
        review: { content: rc, visual: rv, reviewer: typeof h.review.reviewer === "string" ? h.review.reviewer : null, notes: Array.isArray(h.review.notes) ? h.review.notes.length : 0 },
        changesRequested, loadedBy: h.loadedBy,
      };
      if (status === "published" && prerender && !prerender.has(`/handwritten/${s.type}/${s.ref}`)) issues.push(`published but /handwritten/${s.type}/${s.ref} is not prerendered`);
    }

    records.push({
      sourceId: s.sourceId, type: s.type, ref: s.ref, subject, subjectLabel: subjLabel(subject), course, module, moduleId,
      title: dayTitle ?? s.title, difficulty, route, file: rel(s.file), format: s.format, words: s.words, headings: s.headings.length, codeBlocks: s.code.length,
      sourceHash: s.hash, batch: b?.id ?? null, batchGroup: b?.group ?? null, assigned: b?.assigned ?? null, status, handwritten,
      checks: { prerendered, klibIndexed, klibHref: ref ? ref[1] : null }, issues,
    });
  }

  // ── counts vs the brief ──
  const countOf = (pred: (r: InventoryRecord) => boolean) => records.filter(pred).length;
  const actual: Record<string, number> = {
    note: countOf((r) => r.type === "note"), guide: countOf((r) => r.type === "guide"), lesson: countOf((r) => r.type === "lesson"),
    pattern: countOf((r) => r.type === "pattern"), day: countOf((r) => r.type === "day"), map: countOf((r) => r.type === "map"),
    "shortcut-category": countOf((r) => r.type === "shortcut" && r.format === "shortcut-json"),
    "shortcut-page": countOf((r) => r.type === "shortcut" && r.format === "md"), cheatsheet: countOf((r) => r.type === "cheatsheet"),
    total: records.length,
  };
  // Independent counts from the site loaders and the content folders (not from listPrintedSources).
  const CONTENT = path.join(FRONTEND, "src/site/content");
  const countFiles = (dir: string, ext: string) => readdirSync(dir).filter((f) => f.endsWith(ext)).length;
  const fromFiles: Record<string, number> = {
    note: readdirSync(path.join(CONTENT, "notes")).reduce((n, c) => n + countFiles(path.join(CONTENT, "notes", c), ".md"), 0),
    guide: countFiles(path.join(CONTENT, "concepts"), ".md"),
    lesson: countFiles(path.join(CONTENT, "lessons"), ".md"),
    pattern: countFiles(path.join(CONTENT, "patterns"), ".md"),
    day: lib.days.filter((d) => (d.kind === "lesson" || (d.kind === "checkpoint" && d.path === "common")) && existsSync(path.join(CONTENT, "daily/days", `${d.id}.md`))).length,
    map: countFiles(path.join(CONTENT, "mindmaps"), ".json"),
    "shortcut-category": countFiles(path.join(CONTENT, "shortcuts"), ".json"),
    "shortcut-page": countFiles(path.join(CONTENT, "shortcuts"), ".md"),
    cheatsheet: existsSync(path.join(CONTENT, "cheatsheet.md")) ? 1 : 0,
  };
  fromFiles.total = Object.values(fromFiles).reduce((a, b) => a + b, 0);
  const fromLoaders: Record<string, number> = {
    note: lib.notes.length, guide: lib.guides.length, lesson: lib.lessons.length, pattern: lib.patterns.length,
    day: lib.days.filter((d) => (d.kind === "lesson" || (d.kind === "checkpoint" && d.path === "common")) && lib.authoredDays.has(d.id)).length,
    map: lib.maps.length, "shortcut-category": lib.shortcuts.length, "shortcut-page": lib.shortcutPages.length, cheatsheet: lib.cheatsheet ? 1 : 0,
  };
  fromLoaders.total = Object.values(fromLoaders).reduce((a, b) => a + b, 0);
  const countRows = Object.keys(EXPECTED).map((k) => ({ key: k, brief: EXPECTED[k], inventory: actual[k], files: fromFiles[k], loaders: fromLoaders[k] }));
  for (const c of countRows) {
    if (c.brief !== c.inventory || c.inventory !== c.files || c.files !== c.loaders) {
      problems.push(`count mismatch ${c.key}: brief ${c.brief}, inventory ${c.inventory}, files ${c.files}, loaders ${c.loaders}`);
    }
  }

  // ── out of scope ──
  const inScopeDays = new Set(records.filter((r) => r.type === "day").map((r) => r.ref));
  const DAY_REASON: Record<string, string> = {
    project: "Project day: a hands-on build that applies earlier lessons; an exercise, not theory to re-teach.",
    capstone: "Capstone step: part of a multi-day portfolio project; an exercise, not theory.",
    checkpoint: `Path checkpoint: mock interview, review or presentation; the library lists only the common-core checkpoints (${lib.days.filter((d) => d.kind === "checkpoint" && d.path === "common").map((d) => d.id).join(", ")}), which teach before the timed check.`,
    lesson: "Lesson without a written day file (content coming): nothing to re-teach yet.",
  };
  const outDays = lib.days.filter((d) => !inScopeDays.has(d.id)).map((d) => ({
    id: `day:${d.id}`, day: d.day, path: d.path, kind: d.kind, phase: d.phase, title: d.title, route: dayHref(d),
    hasDayFile: existsSync(path.join(CONTENT, "daily/days", `${d.id}.md`)), reason: DAY_REASON[d.kind] ?? `kind ${d.kind}`,
  })).sort((a, b) => a.id.localeCompare(b.id));

  const vnByKind: Record<string, Record<string, number>> = {};
  for (const m of lib.visualNotes) {
    vnByKind[m.kind] ??= {};
    vnByKind[m.kind][m.status] = (vnByKind[m.kind][m.status] ?? 0) + 1;
  }
  const vnKinds = Object.keys(vnByKind).sort().map((k) => ({ kind: k, total: Object.values(vnByKind[k]).reduce((a, b) => a + b, 0), byStatus: Object.fromEntries(Object.entries(vnByKind[k]).sort()) }));
  const visualNotes = {
    reason: "Visual Notes (dataset, subject-map and SQL/Python problem notes) are already visual sheets: no handwritten counterpart needed.",
    total: lib.visualNotes.length,
    byKind: vnKinds,
    ids: lib.visualNotes.map((m) => m.id).sort(),
  };
  const conceptNotes = {
    reason: "Knowledge Library concept notes (content/klib) are already visual sheets rendered through the Visual Notes pipeline.",
    total: lib.conceptNotes.length,
    items: lib.conceptNotes.map((n) => ({ id: `klib:${n.id}`, subject: n.subject, title: n.title, status: n.status, route: `/knowledge-library/${n.subject}/${n.id}` }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  };

  // ── related formats (overlaps) ──
  const titleOf = (id: string) => records.find((r) => r.sourceId === id)?.title ?? refs[id]?.[0] ?? id;
  const topicGroups: { topic: string; title: string; subject: string; members: string[]; families: string[] }[] = [];
  for (const subj of ["sql", "python", "apis", "data-engineering", "pandas-numpy", "devtools"]) {
    const f = JSON.parse(readFileSync(path.join(GENERATED, `${subj}.json`), "utf8")) as { topics: { id: string; title: string; klib: string[]; existing: string[] }[] };
    for (const t of f.topics) {
      const members = [...new Set([...t.klib, ...t.existing])].filter((id) => sourceIds.has(id) || id.startsWith("klib:"));
      const fams = [...new Set(members.map(family))].sort();
      if (fams.length >= 2) topicGroups.push({ topic: t.id, title: t.title, subject: subj, members, families: fams });
    }
  }
  const byStem = new Map<string, Set<string>>();
  // Keyed by subject too, so de-fundamentals and python-fundamentals do not pair up.
  const addStem = (id: string, refPart: string, subject: string) => {
    const k = `${subject}/${slugStem(refPart)}`;
    if (!byStem.has(k)) byStem.set(k, new Set());
    byStem.get(k)!.add(id);
  };
  for (const r of records) if (r.type !== "day" && r.type !== "cheatsheet") addStem(r.sourceId, r.ref, r.subject ?? "none");
  for (const c of conceptNotes.items) addStem(c.id, c.id.slice(5), c.subject);
  const stemGroups = [...byStem.entries()]
    .map(([key, ids]) => ({ stem: key.slice(key.indexOf("/") + 1), subject: key.slice(0, key.indexOf("/")), members: [...ids].sort(), families: [...new Set([...ids].map(family))].sort() }))
    .filter((g) => g.families.length >= 2)
    .sort((a, b) => a.subject.localeCompare(b.subject) || a.stem.localeCompare(b.stem));

  // ── totals ──
  const tally = (key: (r: InventoryRecord) => string) => {
    const out: Record<string, Record<string, number>> = {};
    for (const r of records) {
      const k = key(r);
      out[k] ??= Object.fromEntries([...STATUSES.map((s) => [s, 0]), ["total", 0]]);
      out[k][r.status]++;
      out[k].total++;
    }
    return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
  };
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, records.filter((r) => r.status === s).length]));
  const words = (pred: (r: InventoryRecord) => boolean) => records.filter(pred).reduce((n, r) => n + r.words, 0);
  const totals = {
    sources: records.length,
    byStatus,
    byType: tally((r) => r.type),
    bySubject: tally((r) => r.subject ?? "none"),
    byBatchGroup: tally((r) => r.batchGroup ?? "(unbatched)"),
    byBatch: tally((r) => r.batch ?? "(unbatched)"),
    words: { total: words(() => true), ...Object.fromEntries(TYPE_ORDER.map((t) => [t, words((r) => r.type === t)])) },
  };

  const stale = records.filter((r) => r.status === "stale").map((r) => r.sourceId);
  const awaitingQa = records.filter((r) => r.status === "review" && !r.handwritten?.changesRequested).map((r) => r.sourceId);
  const changesRequested = records.filter((r) => r.handwritten?.changesRequested).map((r) => r.sourceId);
  const withIssues = records.filter((r) => r.issues.some((i) => !i.endsWith("(no library subject; expected)")));

  const json = {
    version: 1,
    note: "Generated by frontend/scripts/dual-inventory.ts (npm run dual:status). Do not edit by hand. Status is derived from src/site/content/handwritten/<type>/<ref>.ts; stale = the note's sourceHash differs from the printed source's current hash.",
    counts: countRows,
    totals,
    queues: { stale, awaitingQa, changesRequested },
    problems: [...problems].sort(),
    records,
    outOfScope: { days: outDays, visualNotes, conceptNotes },
    relatedFormats: { byTopic: topicGroups, bySlug: stemGroups },
  };
  const jsonText = `${JSON.stringify(json, null, 1)}\n`;

  // ── markdown ──
  const L: string[] = [];
  const p = (s = "") => L.push(s);
  p("# DataForge dual-format content inventory");
  p();
  p("Generated by `frontend/scripts/dual-inventory.ts`. Do not edit by hand: regenerate with `cd frontend && npm run dual:status`.");
  p("Machine-readable copy: `docs/dual-format/inventory.json`. Plan: `docs/dual-format/batches.json`. Rules: `docs/roadmap/DUAL_FORMAT_CONTRACT.md`.");
  p();
  p("Status is derived from files only: no `src/site/content/handwritten/<type>/<ref>.ts` = `pending`; otherwise the file's `status` (`draft`, `review`, `published`), or `stale` when the note's `sourceHash` differs from the printed source's current hash (`shasum -a 1 <file> | cut -c1-12`).");
  p();
  p("## 1. Counts (verified)");
  p();
  p("Brief = number in the owner brief / contract. Inventory = records from `listPrintedSources()`. Files = counted directly from the content folders. Loaders = the site loaders the library index uses.");
  p();
  p("| Family | Brief | Inventory | Files | Loaders | Match |");
  p("|---|---:|---:|---:|---:|---|");
  for (const c of countRows) p(`| ${c.key} | ${c.brief} | ${c.inventory} | ${c.files} | ${c.loaders} | ${c.brief === c.inventory && c.inventory === c.files && c.files === c.loaders ? "yes" : "**NO**"} |`);
  p();
  p(`Words in scope: ${totals.words.total.toLocaleString("en-US")} (mind maps and shortcut categories count the words of their JSON file).`);
  p();
  p("### Status");
  p();
  p(`| ${["Scope", ...STATUSES, "total"].join(" | ")} |`);
  p(`|---|${[...STATUSES, "total"].map(() => "---:").join("|")}|`);
  p(`| all | ${STATUSES.map((s) => byStatus[s]).join(" | ")} | ${records.length} |`);
  for (const [k, v] of Object.entries(totals.byType)) p(`| type: ${k} | ${STATUSES.map((s) => v[s]).join(" | ")} | ${v.total} |`);
  for (const [k, v] of Object.entries(totals.bySubject)) p(`| subject: ${k} | ${STATUSES.map((s) => v[s]).join(" | ")} | ${v.total} |`);
  for (const [k, v] of Object.entries(totals.byBatchGroup)) p(`| group: ${k} | ${STATUSES.map((s) => v[s]).join(" | ")} | ${v.total} |`);
  p();
  p(`Queues: stale ${stale.length}${stale.length ? ` (${stale.join(", ")})` : ""}; in review awaiting QA ${awaitingQa.length}${awaitingQa.length ? ` (${awaitingQa.join(", ")})` : ""}; changes requested ${changesRequested.length}${changesRequested.length ? ` (${changesRequested.join(", ")})` : ""}.`);
  p();
  p("## 2. Checks and discrepancies");
  p();
  if (!problems.length && !withIssues.length) p("None: every count matches, every source is batched, every route is prerendered and indexed.");
  for (const pr of [...problems].sort()) p(`- ${pr}`);
  for (const r of withIssues) p(`- \`${r.sourceId}\`: ${r.issues.join("; ")}`);
  const noSubject = records.filter((r) => !r.subject);
  if (noSubject.length) {
    p();
    const phases = [...new Set(noSubject.map((r) => r.module))].sort();
    p(`Note: ${noSubject.length} in-scope Daily lessons have no Knowledge Library subject (\`subjectOfDay\` returns null for phases: ${phases.join("; ")}). They are in scope per \`listPrintedSources()\` and have a prerendered Daily route, but the library index does not list them, so library search cannot surface their handwritten format until a subject exists: ${noSubject.map((r) => r.ref).join(", ")}.`);
  }
  p();
  p("## 3. Batches");
  p();
  p("| Batch | Group | Assigned | Sources | Words | pending | draft | review | published | stale |");
  p("|---|---|---|---:|---:|---:|---:|---:|---:|---:|");
  for (const b of batches.batches) {
    const rs = records.filter((r) => r.batch === b.id);
    p(`| ${b.id} | ${b.group} | ${b.assigned ?? ""} | ${rs.length} | ${rs.reduce((n, r) => n + r.words, 0)} | ${STATUSES.map((s) => rs.filter((r) => r.status === s).length).join(" | ")} |`);
  }
  p();
  p("## 4. Every in-scope resource");
  for (const t of TYPE_ORDER) {
    const rs = records.filter((r) => r.type === t);
    p();
    p(`### ${TYPE_LABEL[t]} (${rs.length})`);
    p();
    p("| Id | Title | Route | Subject | Course / module | Difficulty | Words | H | Code | Batch | Status |");
    p("|---|---|---|---|---|---|---:|---:|---:|---|---|");
    for (const r of rs) {
      p(`| \`${r.sourceId}\` | ${mdCell(r.title)} | ${mdCell(r.route)} | ${mdCell(r.subject ?? "none")} | ${mdCell(`${r.course} / ${r.module}`)} | ${mdCell(r.difficulty)} | ${r.words} | ${r.headings} | ${r.codeBlocks} | ${mdCell(r.batch)} | ${r.status}${r.handwritten?.changesRequested ? " (changes requested)" : ""} |`);
    }
  }
  p();
  p("## 5. Out of scope");
  p();
  p(`### Daily days (${outDays.length})`);
  p();
  p("| Id | Day | Path | Kind | Phase | Title | Day file | Reason |");
  p("|---|---:|---|---|---|---|---|---|");
  for (const d of outDays) p(`| \`${d.id}\` | ${d.day} | ${d.path} | ${d.kind} | ${d.phase} | ${mdCell(d.title)} | ${d.hasDayFile ? "yes" : "no"} | ${d.reason} |`);
  p();
  p(`### Visual Notes (${visualNotes.total})`);
  p();
  p(visualNotes.reason + " Ids are listed in `inventory.json` (`outOfScope.visualNotes.ids`).");
  p();
  p("| Kind | Total | By validation status |");
  p("|---|---:|---|");
  for (const k of vnKinds) p(`| ${k.kind} | ${k.total} | ${Object.entries(k.byStatus).map(([s, n]) => `${s} ${n}`).join(", ")} |`);
  p();
  p(`### Knowledge Library concept notes (${conceptNotes.total})`);
  p();
  p(conceptNotes.reason);
  p();
  p("| Id | Subject | Title | Status |");
  p("|---|---|---|---|");
  for (const c of conceptNotes.items) p(`| \`${c.id}\` | ${c.subject} | ${mdCell(c.title)} | ${c.status} |`);
  p();
  p("## 6. Related formats (overlaps, not merges)");
  p();
  p("Each printed resource keeps its own entry and its own handwritten note. These tables show where several formats teach the same topic, so converters can keep terminology and diagrams consistent and the library can cross-link them.");
  p();
  p(`### By library topic (${topicGroups.length})`);
  p();
  p("From the Knowledge Library topic coverage (`src/site/content/klib/generated/<subject>.json`, rows rated full coverage). Only topics taught by two or more families are listed.");
  p();
  p("| Topic | Subject | Formats | Members |");
  p("|---|---|---|---|");
  for (const g of topicGroups) p(`| ${mdCell(g.title)} (\`${g.topic}\`) | ${g.subject} | ${g.families.join(", ")} | ${g.members.map((m) => `\`${m}\``).join(", ")} |`);
  p();
  p(`### By shared slug (${stemGroups.length})`);
  p();
  p("Same slug stem across families (prefixes sql-/python-/py-/de-/api-/dev-/pandas-/numpy- dropped, plural dropped, same subject only). Daily days have ids, not slugs, so they appear only in the topic table.");
  p();
  p("| Stem | Subject | Formats | Members |");
  p("|---|---|---|---|");
  for (const g of stemGroups) p(`| ${g.stem} | ${g.subject} | ${g.families.join(", ")} | ${g.members.map((m) => `\`${m}\` (${mdCell(titleOf(m))})`).join(", ")} |`);
  p();
  p("## 7. How to regenerate");
  p();
  p("```sh");
  p("cd frontend");
  p("npm run dual:status            # print progress, rewrite inventory.json and this file");
  p("npm run dual:status -- --check # change nothing; exit 1 when either file is out of date");
  p("```");
  p();
  p("Inputs: `src/test/dualSources.ts` (`listPrintedSources()`), the site loaders (via `scripts/klibIndexBuild.ts` `loadSources()`), `src/site/lib/klib/subjects.ts`, the prerender route list (`entry-server` `allPaths()`), `src/site/content/klib/generated/*.json`, `docs/dual-format/batches.json` and `src/site/content/handwritten/*/*.ts`.");
  const md = `${L.join("\n")}\n`;

  // ── summary for the terminal ──
  const S: string[] = [];
  const pad = (s: string | number, n: number) => String(s).padStart(n);
  S.push(`Dual-format progress: ${records.length} sources | ${STATUSES.map((s) => `${s} ${byStatus[s]}`).join(" | ")}`);
  S.push(`${"group".padEnd(22)}${STATUSES.map((s) => pad(s, 10)).join("")}${pad("total", 8)}`);
  for (const [k, v] of Object.entries(totals.byBatchGroup)) S.push(`${k.padEnd(22)}${STATUSES.map((s) => pad(v[s], 10)).join("")}${pad(v.total, 8)}`);
  S.push(`stale (${stale.length}): ${stale.join(", ") || "none"}`);
  S.push(`in review, awaiting QA (${awaitingQa.length}): ${awaitingQa.join(", ") || "none"}`);
  S.push(`changes requested (${changesRequested.length}): ${changesRequested.join(", ") || "none"}`);
  const drafts = records.filter((r) => r.status === "draft").map((r) => r.sourceId);
  S.push(`draft (${drafts.length}): ${drafts.slice(0, 12).join(", ") || "none"}${drafts.length > 12 ? ", ..." : ""}`);
  S.push(`problems: ${problems.length + withIssues.length}${problems.length + withIssues.length ? " (see section 2 of docs/DATAFORGE_DUAL_FORMAT_CONTENT_INVENTORY.md)" : ""}`);
  for (const pr of [...problems].sort()) S.push(`  - ${pr}`);
  for (const r of withIssues.slice(0, 10)) S.push(`  - ${r.sourceId}: ${r.issues.join("; ")}`);
  if (withIssues.length > 10) S.push(`  - ... ${withIssues.length - 10} more`);

  return { json, jsonText, md, summary: S, problems };
}
