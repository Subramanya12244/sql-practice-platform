// D (dual-format library): topic status mapping, category progress counts against the real files and inventory, and the
// rule that in-review and draft notes are never exposed as published (a non-preview build: the test build).
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import learnerFile from "../site/content/klib/generated/dual-progress.json";
import internalFile from "../site/content/klib/generated/dual-progress-internal.json";
import dualFile from "../site/content/klib/generated/dual.json";
import {
  DUAL_CATEGORIES, LEARNER_LABEL, buildDualProgress, publicNote, publicNoteFile, completionPct, learnerLabel, releaseStatus, topicStatus, type DualProgressFile, type TopicStatus,
} from "../site/lib/dual/status";
import { DUAL_PREVIEW, buildDualStatus, handwrittenPaths, hasPublished, loadAllHandwritten, loadHandwritten, statusOf } from "../site/lib/dual/registry";
import { formatsOf } from "../site/lib/dual/formats";
import { FormatActions, FormatBadges, matchesFormat } from "../site/components/dual/select/FormatBadges";
import { FormatSwitcher } from "../site/components/dual/switcher/FormatSwitcher";
import { DualProgress } from "../site/components/dual/progress/DualProgress";
import { listPrintedSources } from "./dualSources";

const P = { ...learnerFile, ...internalFile } as DualProgressFile;
const inventory = JSON.parse(readFileSync(resolve(__dirname, "../../../docs/dual-format/inventory.json"), "utf8")) as {
  totals: { sources: number; byType: Record<string, { pending: number; draft: number; review: number; published: number; stale: number; total: number }> };
  records: { sourceId: string; status: string }[];
};
const R = (content: string, visual: string) => ({ content, visual });
const ui = (el: ReturnType<typeof createElement>) => renderToString(createElement(MemoryRouter, null, el));

describe("status mapping", () => {
  it("maps a note file (or none) to one of four statuses", () => {
    const cases: [Parameters<typeof topicStatus>[0], TopicStatus][] = [
      [null, "not-started"],
      [undefined, "not-started"],
      [{ status: "published", review: R("passed", "passed") }, "published"],
      [{ status: "published", review: R("passed", "pending") }, "in-review"],
      [{ status: "published", review: R("changes-requested", "passed") }, "in-review"],
      [{ status: "published" }, "in-review"],
      [{ status: "review", review: R("pending", "pending") }, "in-review"],
      [{ status: "review", review: R("passed", "passed") }, "in-review"],
      [{ status: "review", review: R("changes-requested", "pending") }, "in-review"],
      [{ status: "draft", review: R("passed", "passed") }, "draft"],
      [{ status: "draft" }, "draft"],
      [{ status: "something-else" }, "draft"],
    ];
    for (const [n, want] of cases) expect(topicStatus(n), JSON.stringify(n)).toBe(want);
    expect(releaseStatus({ status: "published", review: R("passed", "pending") })).toBe("review");
  });

  it("learners see only two labels, with no date and no hint that notes are being generated", () => {
    expect(learnerLabel("published")).toBe("Handwritten notes");
    for (const s of ["in-review", "draft", "not-started"] as const) expect(learnerLabel(s)).toBe("Coming soon");
    for (const l of Object.values(LEARNER_LABEL)) expect(l).not.toMatch(/\d|generat|writing|review|draft|progress|soon\s+\w/i);
  });

  it("completion % is published / total, rounded down, never overstated", () => {
    expect(completionPct(16, 232)).toBe(6.8);
    expect(completionPct(0, 22)).toBe(0);
    expect(completionPct(0, 0)).toBe(0);
    expect(completionPct(999, 1000)).toBe(99.9);
    expect(completionPct(33, 33)).toBe(100);
  });

  it("buildDualProgress counts each canonical topic once and never counts drafts as published", () => {
    const p = buildDualProgress(
      [{ sourceId: "guide:a" }, { sourceId: "guide:a" }, { sourceId: "guide:b" }, { sourceId: "guide:c" }, { sourceId: "guide:d" }, { sourceId: "day:d001" }],
      [
        { sourceId: "guide:a", status: "published", review: R("passed", "passed") },
        { sourceId: "guide:b", status: "draft", review: R("passed", "passed") },
        { sourceId: "guide:c", status: "published", review: R("pending", "passed") },
        { sourceId: "pattern:orphan", status: "published", review: R("passed", "passed") },
      ],
    );
    const g = { ...p.learner.find((c) => c.id === "guide")!, ...p.maintainer.find((c) => c.id === "guide")! };
    expect(g).toEqual({ id: "guide", total: 4, published: 1, review: 1, draft: 1, notStarted: 1 });
    expect(p.learner.find((c) => c.id === "day")).toEqual({ id: "day", total: 1, published: 0 });
    expect(p.learner.find((c) => c.id === "pattern")).toEqual({ id: "pattern", total: 0, published: 0 });
    expect(p.learner.map((c) => c.id)).toEqual(DUAL_CATEGORIES.map((c) => c.id));
  });
});

describe("category counts against the real files and inventory", () => {
  it("dual-progress.json matches the note files and the printed sources (run npm run klib:index when this fails)", async () => {
    const notes = (await loadAllHandwritten()).map((a) => a.note);
    expect(P).toEqual(buildDualProgress(listPrintedSources(), notes));
    expect(dualFile).toEqual(buildDualStatus(notes));
  }, 60_000);

  it("matches docs/dual-format/inventory.json per category (run npm run dual:status when this fails)", () => {
    expect(P.learner.reduce((n, c) => n + c.total, 0)).toBe(inventory.totals.sources);
    expect(inventory.totals.sources).toBe(505);
    for (const { id } of DUAL_CATEGORIES) {
      const l = P.learner.find((c) => c.id === id)!;
      const m = P.maintainer.find((c) => c.id === id)!;
      const inv = inventory.totals.byType[id];
      expect(inv.stale, `${id}: stale notes need a re-review before counts can match`).toBe(0);
      expect({ total: l.total, published: l.published, review: m.review, draft: m.draft, notStarted: m.notStarted }, id)
        .toEqual({ total: inv.total, published: inv.published, review: inv.review, draft: inv.draft, notStarted: inv.pending });
      expect(l.published + m.review + m.draft + m.notStarted, id).toBe(l.total);
    }
  });

  it("published topics equal the inventory's published records and dual.json's published list", () => {
    const invPublished = inventory.records.filter((r) => r.status === "published").map((r) => r.sourceId).sort();
    expect([...dualFile.published].sort()).toEqual(invPublished);
    expect(P.learner.reduce((n, c) => n + c.published, 0)).toBe(invPublished.length);
  });
});

describe("in-review and draft are never exposed as published (non-preview build)", () => {
  it("the test build is not a preview build", () => expect(DUAL_PREVIEW).toBe(false));

  it("every unpublished note file: no route, no load, no badge, no actions, no switcher; 'Coming soon' instead", async () => {
    const all = (await loadAllHandwritten()).map((a) => a.note);
    // Note files that are draft or review, plus sources with no note file yet (pending): a learner sees neither.
    // Since round R (2026-12-18) every note file is published, so the pending sources keep this check non-empty.
    const pending = inventory.records.filter((r) => r.status === "pending").map((r) => ({ sourceId: r.sourceId, title: r.sourceId }));
    const unpublished = [...all.filter((n) => topicStatus(n) !== "published"), ...pending];
    // Since round DL (2026-12-24) every printed source has a published note, so there may be nothing left to hide: then
    // confirm that really is the state (no pending record, no preview-only note) instead of failing on an empty list.
    if (unpublished.length === 0) {
      expect(inventory.records.every((r) => r.status === "published")).toBe(true);
      expect(dualFile.preview).toEqual({});
      return;
    }
    const paths = new Set(handwrittenPaths());
    for (const n of unpublished) {
      const id = n.sourceId;
      expect(dualFile.published, id).not.toContain(id);
      expect(statusOf(id), id).not.toBe("published");
      expect(hasPublished(id), id).toBe(false);
      expect(formatsOf(id)?.handwritten, id).toBeUndefined();
      expect(matchesFormat(id, "handwritten"), id).toBe(false);
      expect(paths.has(`/handwritten/${id.replace(":", "/")}`), id).toBe(false);
      expect(await loadHandwritten(id), id).toBeNull();
      const badge = renderToString(createElement(FormatBadges, { id }));
      expect(badge, id).toContain("Coming soon");
      expect(badge, id).not.toContain("data-hw");
      expect(ui(createElement(FormatActions, { id, title: n.title })), id).toBe("");
      const sw = ui(createElement(FormatSwitcher, { sourceId: id, current: "printed" }));
      expect(sw, id).toContain('data-testid="dual-coming-soon"');
      expect(sw, id).not.toMatch(/href="\/handwritten\//);
      expect(ui(createElement(FormatSwitcher, { sourceId: id, current: "handwritten" })), id).toBe("");
    }
  }, 60_000);

  it("every published note: badge, both actions and the switcher link the handwritten page", async () => {
    const published = (await loadAllHandwritten()).map((a) => a.note).filter((n) => topicStatus(n) === "published");
    expect(published.map((n) => n.sourceId).sort()).toEqual([...dualFile.published].sort());
    for (const n of published) {
      const id = n.sourceId;
      expect(renderToString(createElement(FormatBadges, { id })), id).toContain("Handwritten notes");
      const acts = ui(createElement(FormatActions, { id, title: n.title }));
      expect(acts, id).toContain("Open handwritten notes");
      expect(acts, id).toContain("Read original theory");
      expect(acts, id).toContain(`href="/handwritten/${id.replace(":", "/")}"`);
      expect(ui(createElement(FormatSwitcher, { sourceId: id, current: "printed" })), id).toContain('data-testid="dual-switcher"');
    }
  }, 60_000);

  it("production note data: one public copy per published note, without author, reviewer or review notes", async () => {
    const dir = resolve(__dirname, "../site/content/klib/generated");
    const files = readdirSync(dir).filter((f) => f.startsWith("hw-")).sort();
    expect(files).toEqual(dualFile.published.map(publicNoteFile).sort());
    const notes = new Map((await loadAllHandwritten()).map((a) => [a.note.sourceId, a.note]));
    for (const f of files) {
      const text = readFileSync(resolve(dir, f), "utf8");
      const copy = JSON.parse(text);
      expect(copy, f).toEqual(JSON.parse(JSON.stringify(publicNote(notes.get(copy.sourceId)!))));
      expect(copy.author, f).toBe("");
      expect(Object.keys(copy.review).sort(), f).toEqual(["content", "visual"]);
      expect(topicStatus(copy), f).toBe("published");
    }
  }, 60_000);

  it("the learner progress view shows published of total and coming soon, never the word review", () => {
    const html = ui(createElement(DualProgress));
    const learner = html.replace(/<div class="dpg__mt"[\s\S]*$/, "");
    expect(learner).not.toMatch(/review|draft|not started/i);
    for (const c of P.learner) {
      expect(learner).toContain(`data-cat="${c.id}" data-total="${c.total}" data-published="${c.published}" data-soon="${c.total - c.published}"`);
    }
  });
});
