// @vitest-environment node
// Knowledge Library registry (Agent B, docs/roadmap/KNOWLEDGE_LIBRARY_CONTRACT.md §2): the generated index, the id scheme,
// every link a concept note or entry makes, the subject mapping tables and the three library routes.
// Messages name the note and the bad id so content agents can fix their file directly.
// Regenerate the index with `npm run klib:index` (frontend/) when the drift test fails.
import { readFileSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { allPaths, render, setJsonFetcher } from "../site/entry-server";
import { gzipSync } from "node:zlib";
import { matchRoute } from "../site/routes";
import { GENERATED_DIR, buildKlibFiles, loadSources } from "../../scripts/klibIndexBuild";
import { buildEntries, type LibrarySources } from "../site/lib/klib/adapters";
import { EXISTING_TOPIC_SOURCES } from "../site/lib/klib/adapters/topicCoverage";
import { loadAllConceptNotes, loadConceptNote, listSearchEntries, notePageData, subjectPageData } from "../site/lib/klib/registry";
import { KLIB_TOPICS } from "../site/lib/klib/topics";
import { KLIB_SUBJECTS, type ConceptNote, type LibraryEntry } from "../site/lib/klib/types";
import {
  DAILY_DAY_SUBJECT, DAILY_PHASE_SUBJECT, LEARN_SUBJECT_TO_KLIB, MINDMAP_SUBJECT, NOTE_CATEGORY_SUBJECT, NOTE_SLUG_SUBJECT, SUBJECT_IDS,
  VNOTE_SUBJECT_TO_KLIB, normalizeDifficulty,
} from "../site/lib/klib/subjects";
import { CURRICULUM, dayHref } from "../site/lib/daily";
import { DEFAULT_FILTER, applyFilter, filterFromSearch, filterToSearch } from "../site/lib/klib/filters";

const FRONTEND = path.resolve(__dirname, "../..");
let sources: LibrarySources;
let entries: LibraryEntry[];
let byId: Map<string, LibraryEntry>;
let prerendered: Set<string>;
let concepts: { path: string; note: ConceptNote }[];

beforeAll(async () => {
  setJsonFetcher(async (p) => JSON.parse(await readFile(path.join(FRONTEND, "public", p), "utf8")));
  sources = await loadSources();
  entries = buildEntries(sources);
  byId = new Map(entries.map((e) => [e.id, e]));
  prerendered = new Set(await allPaths());
  concepts = await loadAllConceptNotes();
}, 120_000);

const hrefPath = (h: string) => h.split(/[?#]/)[0];

describe("generated index", () => {
  it("is current (when this fails: cd frontend && npm run klib:index, then commit src/site/content/klib/generated/)", async () => {
    const files = await buildKlibFiles(sources);
    const onDisk = readdirSync(GENERATED_DIR).filter((f) => f.endsWith(".json")).sort();
    expect(onDisk, "generated file list is stale: run npm run klib:index").toEqual(Object.keys(files).sort());
    for (const [name, text] of Object.entries(files)) {
      expect(readFileSync(path.join(GENERATED_DIR, name), "utf8") === text, `src/site/content/klib/generated/${name} is stale: run npm run klib:index`).toBe(true);
    }
  }, 60_000);

  // Budget: ~3 kB of counts, coverage and foundations plus ~300 B per published concept note (summary clipped to 120 characters).
  // 24 kB holds the planned ~60 notes; past that, list the concept notes from the subject files instead of the summary.
  // Lazy, loaded after mount on the hub and subject pages. 2026-12-11: 87,948 B unpacked objects → ~70 kB packed (gzip 6).
  it("the packed search file stays under 75 kB gzip", () => {
    expect(gzipSync(readFileSync(path.join(GENERATED_DIR, "search.json"))).length).toBeLessThan(75_000);
  });

  it("the hub summary stays small enough to embed in every hub page", () => {
    // Measured as embedded in __PAGE__ (compact JSON), not the indented file.
    expect(JSON.stringify(JSON.parse(readFileSync(path.join(GENERATED_DIR, "summary.json"), "utf8"))).length).toBeLessThan(24_000);
  });

  it("search entries are every published entry, in the shape E's search reads", async () => {
    const list = await listSearchEntries();
    expect(list.length).toBe(entries.length);
    // The packed file (lib/klib/searchPack.ts) restores every field exactly, except the clipped summary and problem-note tags.
    for (const e of list) {
      const full = byId.get(e.id)!;
      expect([e.kind, e.title, e.subject, e.category, e.difficulty, e.source, e.keywords, e.topics], e.id)
        .toEqual([full.kind, full.title, full.subject, full.category, full.difficulty, full.source, full.keywords, full.topics]);
      if (full.kind !== "problem") expect(e.tags, e.id).toEqual(full.tags);
      expect(full.summary.startsWith(e.summary.replace(/…$/, "")), e.id).toBe(true);
    }
    for (const e of list.slice(0, 50)) {
      expect(e.status).toBe("published");
      expect(typeof e.source.href).toBe("string");
      expect(Array.isArray(e.keywords) && Array.isArray(e.tags) && Array.isArray(e.topics)).toBe(true);
    }
  });
});

describe("entries", () => {
  it("ids are unique and use only the contract prefixes", () => {
    const seen = new Set<string>();
    for (const e of entries) {
      expect(seen.has(e.id), `duplicate entry id ${e.id}`).toBe(false);
      seen.add(e.id);
      expect(e.id, `bad id prefix: ${e.id}`).toMatch(/^(note|guide|lesson|day|pattern|map|vn|shortcut|cheatsheet|dataset|tool|klib):[A-Za-z0-9:_-]+$/);
    }
  });

  it("no two entries list the same source (one entry per page)", () => {
    const seen = new Map<string, string>();
    for (const e of entries) {
      const key = `${e.source.type}:${e.source.ref}`;
      expect(seen.get(key), `${e.id} and ${seen.get(key)} share source ${key}`).toBeUndefined();
      seen.set(key, e.id);
      const other = [...byId.values()].find((x) => x !== e && x.source.href === e.source.href);
      expect(other?.id, `${e.id} and ${other?.id} point at the same page ${e.source.href}`).toBeUndefined();
    }
  });

  it("every source.href is a prerendered page", () => {
    const bad = entries.filter((e) => !prerendered.has(hrefPath(e.source.href))).map((e) => `${e.id} → ${e.source.href}`);
    expect(bad, `entries whose page is not prerendered:\n${bad.join("\n")}`).toEqual([]);
  });

  it("every related / prerequisite id resolves, every topic id exists, every subject is a library subject", () => {
    const topics = new Set(KLIB_TOPICS.map((t) => t.id));
    for (const e of entries) {
      for (const r of [...e.related, ...e.prerequisites]) expect(byId.has(r), `${e.id}: unknown linked id ${r}`).toBe(true);
      for (const t of e.topics) expect(topics.has(t), `${e.id}: unknown topic ${t}`).toBe(true);
      expect(SUBJECT_IDS).toContain(e.subject);
      expect(e.summary.length, `${e.id}: empty summary`).toBeGreaterThan(0);
    }
  });

  it("the existing-theory topic table names only real entries and real topics", () => {
    const topics = new Set(KLIB_TOPICS.map((t) => t.id));
    const bad: string[] = [];
    for (const [topic, ids] of Object.entries(EXISTING_TOPIC_SOURCES)) {
      if (!topics.has(topic)) bad.push(`unknown topic ${topic}`);
      for (const id of ids) {
        if (id.startsWith("notecat:")) {
          if (!sources.notes.some((n) => n.category === id.slice(8))) bad.push(`${topic}: no note folder ${id}`);
        } else if (!byId.has(id)) bad.push(`${topic}: ${id} is not a library entry`);
        else if (byId.get(id)!.kind !== "concept") bad.push(`${topic}: ${id} is not theory`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("theory and exercise material keep separate kinds", () => {
    for (const e of entries) {
      if (e.id.startsWith("vn:sql:") || e.id.startsWith("vn:python:")) expect(e.kind, e.id).toBe("problem");
      if (/^(note|lesson|day|klib):/.test(e.id)) expect(e.kind, e.id).toBe("concept");
    }
  });

  it("Daily entries are written lesson and checkpoint days only, at their real page", () => {
    for (const e of entries.filter((x) => x.id.startsWith("day:"))) {
      const d = CURRICULUM.days.find((x) => x.id === e.source.ref)!;
      expect(d.kind === "lesson" || (d.kind === "checkpoint" && d.path === "common"), `${e.id} is a ${d.kind} day`).toBe(true);
      expect(e.source.href).toBe(dayHref(d));
    }
  });
});

describe("concept notes (content/klib/<subject>/<id>.ts)", () => {
  const PREFIX: Record<string, RegExp> = { sql: /^sql-/, python: /^python-/, apis: /^api-/, "data-engineering": /^de-/, "pandas-numpy": /^(pandas|numpy)-/, devtools: /^dev-/ };
  const questions = () => new Set((JSON.parse(readFileSync(path.join(FRONTEND, "public/data/index.json"), "utf8")) as { slug: string }[]).map((q) => q.slug));

  it("file path, id, subject and prefix agree", () => {
    for (const { path: p, note } of concepts) {
      const [, folder, file] = /content\/klib\/([^/]+)\/([^/]+)\.ts$/.exec(p)!;
      expect(note.id, `${p}: id must equal the file name`).toBe(file);
      expect(note.subject, `${p}: subject must equal the folder`).toBe(folder);
      expect(note.id, `${p}: id must start with the subject prefix`).toMatch(PREFIX[note.subject]);
    }
  });

  it("every prerequisite, related and deeperReading id resolves, and every topic exists", () => {
    const topics = new Set(KLIB_TOPICS.map((t) => t.id));
    const known = new Set([...byId.keys(), ...concepts.map((c) => `klib:${c.note.id}`)]);
    const published = new Set(entries.map((e) => e.id));
    const bad: string[] = [];
    for (const { note } of concepts) {
      const strict = note.status === "published" ? published : known; // a published note may not link a draft
      for (const id of [...note.prerequisites, ...note.related]) if (!strict.has(id)) bad.push(`klib:${note.id}: unknown ${note.status === "published" ? "or unpublished " : ""}entry id "${id}"`);
      for (const d of note.deeperReading) {
        if (!strict.has(d.entryId)) bad.push(`klib:${note.id}: deeperReading entryId "${d.entryId}" is not a library entry`);
        else if (byId.has(d.entryId) && byId.get(d.entryId)!.source.href !== d.href) bad.push(`klib:${note.id}: deeperReading "${d.entryId}" href "${d.href}" should be "${byId.get(d.entryId)!.source.href}"`);
      }
      for (const t of note.topics) if (!topics.has(t)) bad.push(`klib:${note.id}: unknown topic "${t}" (see lib/klib/topics.ts)`);
    }
    expect(bad, bad.join("\n")).toEqual([]);
  });

  it("every practice link is a real exercise at its real page", () => {
    const qs = questions();
    const bad: string[] = [];
    for (const { note } of concepts) {
      for (const p of note.practice) {
        const where = `klib:${note.id}: practice ${p.kind} "${p.ref}"`;
        if (!prerendered.has(hrefPath(p.href))) bad.push(`${where}: ${p.href} is not a prerendered page`);
        if (p.kind === "sql-question" && (!qs.has(p.ref) || p.href !== `/questions/${p.ref}`)) bad.push(`${where}: expected a question slug and href /questions/<slug>`);
        if (p.kind === "python-exercise" && p.href !== `/practice/python/${p.ref}`) bad.push(`${where}: href must be /practice/python/${p.ref}`);
        if (p.kind === "project" && p.href !== `/projects-lab/${p.ref}`) bad.push(`${where}: href must be /projects-lab/${p.ref}`);
        if (p.kind === "visual-tool" && p.href !== `/visual/${p.ref}`) bad.push(`${where}: href must be /visual/${p.ref}`);
        if (p.kind === "daily") {
          const d = CURRICULUM.days.find((x) => x.id === p.ref);
          if (!d || dayHref(d) !== p.href) bad.push(`${where}: expected a day id (d001, e105...) whose page is ${d ? dayHref(d) : "?"}`);
        }
        // lab: any prerendered lab page (/lab/cases/<id>, /lab/debug/<id>, /etl-builder, /data-quality...), checked above.
      }
    }
    expect(bad, bad.join("\n")).toEqual([]);
  });

  it("only published notes are entries, routes and prerendered pages", async () => {
    for (const { note } of concepts) {
      const href = `/knowledge-library/${note.subject}/${note.id}`;
      expect(byId.has(`klib:${note.id}`), note.id).toBe(note.status === "published");
      expect(prerendered.has(href), href).toBe(note.status === "published");
      expect(!!(await loadConceptNote(note.subject, note.id)), href).toBe(note.status === "published");
    }
  });
});

describe("subject mapping tables (pinned)", () => {
  it("every note folder and every Daily phase has a row", () => {
    const folders = readdirSync(path.join(FRONTEND, "src/site/content/notes"));
    expect(Object.keys(NOTE_CATEGORY_SUBJECT).sort()).toEqual([...folders].sort());
    expect(Object.keys(DAILY_PHASE_SUBJECT).sort()).toEqual(CURRICULUM.phases.map((p) => p.id).sort());
    for (const id of Object.keys(DAILY_DAY_SUBJECT)) expect(CURRICULUM.days.some((d) => d.id === id), id).toBe(true);
    for (const slug of Object.keys(NOTE_SLUG_SUBJECT)) expect(sources.notes.some((n) => n.slug === slug), slug).toBe(true);
    for (const slug of Object.keys(MINDMAP_SUBJECT)) expect(sources.maps.some((m) => m.slug === slug), slug).toBe(true);
  });

  it("maps the existing vocabularies as decided", () => {
    expect(SUBJECT_IDS).toEqual(KLIB_SUBJECTS.map((s) => s.id));
    expect(LEARN_SUBJECT_TO_KLIB).toEqual({ sql: "sql", python: "python", analytics: null, engineering: "data-engineering" });
    expect(VNOTE_SUBJECT_TO_KLIB).toEqual({ sql: "sql", python: "python", pandas: "pandas-numpy", numpy: "pandas-numpy", "data-engineering": "data-engineering" });
    expect(NOTE_SLUG_SUBJECT).toEqual({ "python-pandas": "pandas-numpy", "python-numpy": "pandas-numpy", "python-api-integration": "apis", "python-database-connectivity": "devtools" });
    // Dual-format lead decision (2026-12-11): the analyst theory phases file under "analytics"; capstone and engineer interview stay out.
    expect(Object.entries(DAILY_PHASE_SUBJECT).filter(([, s]) => s === null).map(([p]) => p).sort()).toEqual(["analyst-capstone", "engineer-interview"]);
    expect(Object.entries(DAILY_PHASE_SUBJECT).filter(([, s]) => s === "analytics").map(([p]) => p).sort()).toEqual([
      "analyst-interview", "analyst-statistics", "business-analytics", "eda", "excel", "power-bi", "statistics-foundations", "storytelling", "visualisation",
    ]);
    expect(DAILY_PHASE_SUBJECT["rest-api"]).toBe("apis");
    expect(DAILY_PHASE_SUBJECT["linux-tools"]).toBe("devtools");
    expect(DAILY_DAY_SUBJECT).toEqual({ d029: "devtools", d030: "devtools", a163: "apis", a164: "apis", a167: "sql", a170: "python", e169: "sql", e170: "python", e171: "data-engineering" });
    expect(["Beginner", "Easy", "Intermediate", "Medium", "Advanced", "Expert", "Hard", "Unknown"].map(normalizeDifficulty))
      .toEqual(["Beginner", "Beginner", "Intermediate", "Intermediate", "Advanced", "Advanced", "Advanced", undefined]);
  });
});

describe("routes", () => {
  const hrefs = (html: string) => [...new Set([...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")))].filter((h) => h.startsWith("/") && !h.startsWith("//"));

  it("prerenders the hub, every subject and every published concept note", () => {
    expect(prerendered.has("/knowledge-library")).toBe(true);
    for (const s of SUBJECT_IDS) expect(prerendered.has(`/knowledge-library/${s}`), s).toBe(true);
  });

  it.each(["/knowledge-library", "/knowledge-library/sql", "/knowledge-library/apis", "/knowledge-library/sql/sql-cte"])("%s renders, links only to real routes and keeps its page data small", async (p) => {
    const { html, head, page, noindex } = await render(p);
    expect(page.notFound).toBe(false);
    expect(noindex).toBe(false);
    expect(html).toContain("<h1");
    expect(head).toContain(`<link rel="canonical"`);
    expect(html).not.toMatch(/undefined|NaN|\[object/);
    expect(html).not.toContain("<!--$!-->");
    for (const h of hrefs(html)) expect(matchRoute(hrefPath(h) || "/").route.path, `${p}: ${h}`).not.toBe("*");
    const { index: _i, topics: _t, ...rest } = page.data;
    expect(JSON.stringify(rest).length, `${p}: page data`).toBeLessThan(p === "/knowledge-library/sql" ? 220_000 : 120_000);
  }, 60_000);

  it("unknown subjects, unknown ids and ids under the wrong subject are 404", async () => {
    for (const p of ["/knowledge-library/cobol", "/knowledge-library/sql/no-such-note", "/knowledge-library/python/sql-cte", "/knowledge-library/sql/../apis"]) {
      expect((await render(p)).page.notFound, p).toBe(true);
    }
    expect(await subjectPageData("nope")).toBeNull();
    expect(await notePageData("sql", "SQL-CTE")).toBeNull();
  });

  it("the subject topic map shows honest coverage", async () => {
    const sql = (await subjectPageData("sql"))!;
    const cte = sql.topics.find((t) => t.id === "sql-ctes")!;
    expect(cte.klib).toContain("klib:sql-cte");
    expect(cte.existing).toContain("note:cte");
    const locks = sql.topics.find((t) => t.id === "sql-locks-and-concurrency")!;
    expect(locks.existing).toEqual([]); // A §2: partial only, so not claimed
  });
});

describe("browse filters", () => {
  it("round-trip through the address and combine", () => {
    const f = { q: "join", kind: "problem" as const, subject: "sql" as const, difficulty: "Advanced" as const };
    expect(filterFromSearch(filterToSearch(f))).toEqual(f);
    expect(filterToSearch(DEFAULT_FILTER)).toBe("");
    expect(filterToSearch(f, DEFAULT_FILTER, "?q=window&kind=concept", false)).toBe("?q=window&kind=concept&browse=problem&in=sql&level=Advanced");
    expect(filterFromSearch("?browse=bogus&in=cobol&level=Hard")).toEqual(DEFAULT_FILTER);
    const out = applyFilter(entries, f);
    expect(out.length).toBeGreaterThan(0);
    for (const e of out) expect([e.kind, e.subject, e.difficulty]).toEqual(["problem", "sql", "Advanced"]);
  });
});
