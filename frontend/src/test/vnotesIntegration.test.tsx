// Visual Notes integration (Agent F): entry-point helpers, the nav entry, and the Learn hub "saved" count ignoring `vn:` favourites.
import fs from "node:fs";
import path from "node:path";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { learnSavedCount, ResourceShelf } from "../site/components/learn/PracticeResources";
import { visualNoteHref } from "../site/lib/mistakes";
import { activeItem, breadcrumbFor, NAV_GROUPS } from "../site/lib/navigation";
import { visualSubjectFor } from "../site/pages/LearnHubPages";
import { matchRoute } from "../site/routes";
import { vnBookmark } from "../site/lib/vnotes/types";
import type { LearnHubData } from "../site/lib/learnLoad";

const SRC = path.resolve(__dirname, "../site");
const read = (f: string) => fs.readFileSync(path.join(SRC, f), "utf8");

describe("Learn hub saved count", () => {
  it("ignores Visual Notes favourites (vn:<note id>)", () => {
    const marks = ["note:left-join", vnBookmark("sql:q06-customers-above-average-revenue"), "pattern:top-n", vnBookmark("dataset:northwind"), "py:fizzbuzz"];
    expect(learnSavedCount(marks)).toBe(3);
    expect(learnSavedCount([vnBookmark("subject:sql")])).toBe(0);
    expect(learnSavedCount(undefined)).toBe(0);
  });

  it("ResourceShelf shows the count without favourites, and nothing when only favourites are saved", () => {
    const hub = { counts: { notes: 1, maps: 1, guides: 1, patterns: 1 } } as unknown as LearnHubData;
    const html = (bookmarks: string[]) =>
      renderToString(<MemoryRouter><ResourceShelf hub={hub} mounted progress={{ read: { "left-join": "2026-12-01" } as never, bookmarks }} /></MemoryRouter>).replace(/<!-- -->/g, "");
    expect(html(["note:left-join", vnBookmark("sql:q01-product-revenue"), vnBookmark("dataset:hr")])).toContain("1 notes read · 1 saved");
    expect(html([vnBookmark("dataset:hr")])).toContain("1 notes read · 0 saved");
  });
});

describe("entry points", () => {
  it("Mistake notebook rows map to their problem note; Daily rows have none", () => {
    expect(visualNoteHref("/questions/q06-customers-above-average-revenue")).toBe("/visual-notes/sql/q06-customers-above-average-revenue");
    expect(visualNoteHref("/practice/python/pandas-clean-dataframe")).toBe("/visual-notes/python/pandas-clean-dataframe");
    expect(visualNoteHref("/daily/day/3")).toBeNull();
    expect(visualNoteHref("/questions")).toBeNull();
  });

  it("Learn topics map to a subject note only where one exists", () => {
    expect(visualSubjectFor("sql", "left-join")?.id).toBe("sql");
    expect(visualSubjectFor("engineering", "spark-basics")?.id).toBe("data-engineering");
    expect(visualSubjectFor("python", "python-pandas")?.id).toBe("pandas");
    expect(visualSubjectFor("python", "python-numpy")?.id).toBe("numpy");
    expect(visualSubjectFor("python", "python-lists")?.id).toBe("python");
    expect(visualSubjectFor("analytics", "excel-basics")).toBeNull();
  });

  it("every entry point links with an in-app <Link> to a real Visual Notes route", () => {
    const links: [string, RegExp][] = [
      ["pages/QuestionPage.tsx", /<Link to=\{`\/visual-notes\/sql\/\$\{q\.slug\}`\}/],
      ["pages/PythonPracticePages.tsx", /<Link to=\{`\/visual-notes\/python\/\$\{ex\.slug\}`\}[^\n]*Visual notes<\/Link>\n/],
      ["pages/PlaygroundPage.tsx", /ds\.kind === "builtin" && <Link to=\{`\/visual-notes\/dataset\/\$\{ds\.id\}`\}/],
      ["pages/SchemaPage.tsx", /<Link to="\/visual-notes\/dataset\/northwind"/],
      ["pages/MistakeNotebookPage.tsx", /note && <Link to=\{note\}/],
      ["pages/LearnPages.tsx", /<Link to=\{`\/visual-notes\/sql\/\$\{q\.slug\}`\}/],
      ["pages/LearnHubPages.tsx", /to: `\/visual-notes\/python\/\$\{e\.slug\}`/],
    ];
    for (const [file, re] of links) expect(read(file), file).toMatch(re);
    // The Python page has two: beside the theory link and on the exercise-complete banner.
    expect(read("pages/PythonPracticePages.tsx").match(/\/visual-notes\/python\//g)).toHaveLength(2);
    for (const p of ["/visual-notes", "/visual-notes/sql/q06-customers-above-average-revenue", "/visual-notes/dataset/northwind", "/visual-notes/subject/sql"]) {
      expect(matchRoute(p).route.path, p).not.toBe("*");
    }
  });

  // B stage 2 guest edit (D7, D13): /study-notes is "My solved-problem PDFs" under More.
  // Knowledge Library (klib stage 2, Agent B): Visual Notes moved from the main Learn list to More; the library took its slot.
  it("the nav has a Visual Notes entry in Learn (under More), the solved-problem PDFs beside it, and note pages sit under it", () => {
    const learn = NAV_GROUPS.find((g) => g.id === "learn")!.items!;
    const vn = learn.find((x) => x.to === "/visual-notes");
    expect(vn?.label).toBe("Visual Notes");
    expect(vn?.more).toBe(true);
    expect(learn.find((x) => x.to === "/knowledge-library")?.more).toBeFalsy();
    expect(learn.find((x) => x.to === "/study-notes")?.label).toBe("My solved-problem PDFs");
    expect(activeItem("/visual-notes/dataset/northwind")?.item.to).toBe("/visual-notes");
    expect(breadcrumbFor("/visual-notes/sql/q01-product-revenue")).toEqual([{ label: "Learn", to: "/learn" }, { label: "Visual Notes", to: "/visual-notes" }]);
  });
});
