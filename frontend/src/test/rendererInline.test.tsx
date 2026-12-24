/**
 * Renderer hardening R1: the shared inline-markdown tokenizer (lib/vnotes/inline.ts) and every React text renderer that
 * used to print title/label strings raw (callout titles, step titles, glossary terms and tags, compare side titles,
 * section headings, comparison grid title / row header / column titles / row labels, mistake titles, recall questions).
 * DOM and text assertions only. Report: docs/dual-format/qa/renderer/R1_REPORT.md.
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { inlinePlain, inlineRuns, inlineTokens, linkKind } from "../site/lib/vnotes/inline";
import { Md, NoteBlockView, NoteSectionView } from "../site/components/vnotes/blocks";
import { statusText } from "../site/components/vnotes/Player";
import { ComparisonGrid, MistakeCard, RecallCard, normalizeComparison } from "../site/components/klib/sheet/parts";
import { comparisonProblems, type ComparisonBlock } from "../site/lib/klib/types";
import type { HandwrittenNote } from "../site/lib/dual/types";
import type { NoteBlock } from "../site/lib/vnotes/types";

const wrap = (n: ReactNode) => <MemoryRouter>{n}</MemoryRouter>;
const md = (s: string) => render(wrap(<p data-testid="p"><Md md={s} /></p>)).getByTestId("p");
const block = (b: NoteBlock) => render(wrap(<NoteBlockView block={b} noteId="concept:t" sectionId="s" index={0} />)).container;

describe("inline tokenizer: brief cases", () => {
  it("Use `SELECT` to retrieve rows.", () => {
    expect(inlineTokens("Use `SELECT` to retrieve rows.")).toEqual([
      { type: "text", value: "Use " }, { type: "code", value: "SELECT" }, { type: "text", value: " to retrieve rows." },
    ]);
  });
  it("**Important**", () => {
    expect(inlineTokens("**Important**")).toEqual([{ type: "strong", children: [{ type: "text", value: "Important" }] }]);
  });
  it("Combine `JOIN` with **filter conditions**.", () => {
    expect(inlineRuns("Combine `JOIN` with **filter conditions**.")).toEqual([
      { text: "Combine " }, { text: "JOIN", code: true }, { text: " with " }, { text: "filter conditions", strong: true }, { text: "." },
    ]);
  });
});

describe("inline tokenizer: edge cases", () => {
  it("mixed bold + code, including code that contains asterisks inside bold", () => {
    expect(inlineRuns("**`COUNT(*)` instead of `COUNT(col)`**: wrong")).toEqual([
      { text: "COUNT(*)", strong: true, code: true }, { text: " instead of ", strong: true }, { text: "COUNT(col)", strong: true, code: true }, { text: ": wrong" },
    ]);
    // day:d036 callout: the old regex turned this into a stray "*" plus a broken italic.
    expect(inlineRuns("**Every aggregate except `COUNT(*)` ignores NULL values.** `SUM`")).toEqual([
      { text: "Every aggregate except ", strong: true }, { text: "COUNT(*)", strong: true, code: true }, { text: " ignores NULL values.", strong: true }, { text: " " }, { text: "SUM", code: true },
    ]);
  });
  it("nested emphasis, one level each way", () => {
    expect(inlineRuns("**How would revenue change *before* discounts?**")).toEqual([
      { text: "How would revenue change ", strong: true }, { text: "before", strong: true, em: true }, { text: " discounts?", strong: true },
    ]);
    expect(inlineRuns("*a **b** c*")).toEqual([{ text: "a ", em: true }, { text: "b", em: true, strong: true }, { text: " c", em: true }]);
  });
  it("intraword bold at a word start stays bold (day:d060 **A**tomicity, note:string-functions **w**ith)", () => {
    expect(inlineRuns("**A**tomicity")).toEqual([{ text: "A", strong: true }, { text: "tomicity" }]);
    expect(inlinePlain("`CONCAT_WS`: **w**ith **s**eparator")).toBe("CONCAT_WS: with separator");
  });
  it("literal asterisks outside code stay literal", () => {
    for (const s of [
      "SELECT * FROM t", "2 * 3 = 6", "COUNT(*) vs COUNT(col)", "Finding duplicate rows: HAVING COUNT(*) > 1 and COUNT(*) OVER",
      "In y = b0 + b1*x1 + b2*x2, b1 is the slope", "Examples 5 and 6: *args/**kwargs and a flexible report", "x**2 + y**2",
      "sum(od.unit_price*od.quantity*(1-od.discount))", "((a*256 + b)*256 + c)*256 + d", "0 0 13 * 5: day of month OR day of week",
      "Absolute: =B2*$F$1 filled down", "Practical example: select(\"*\") and an early cache", "*", "*/15", "* and /",
    ]) {
      expect(inlineRuns(s), s).toEqual([{ text: s }]);
    }
  });
  it("ordinary emphasis still works", () => {
    expect(inlineRuns("active customers are *censored*, so")).toEqual([{ text: "active customers are " }, { text: "censored", em: true }, { text: ", so" }]);
    expect(inlineRuns("*Who are you?* The credential")).toEqual([{ text: "Who are you?", em: true }, { text: " The credential" }]);
  });
  it("code keeps operators, asterisks and backslashes exactly", () => {
    for (const c of ["a >= 10", "status <> 'x'", "amount <= 500", "id != 10", "COUNT(*)", "x ** 2 * y", "\\d{4}-\\d{2}", "sep=\"\\n\"", "<b>&amp;</b>"]) {
      expect(inlineTokens("`" + c + "`")).toEqual([{ type: "code", value: c }]);
    }
  });
  it("double-backtick code spans may contain backticks (day:d072)", () => {
    expect(inlineRuns("backticks: `` `unit price` > 3 ``")).toEqual([{ text: "backticks: " }, { text: "`unit price` > 3", code: true }]);
  });
  it("backslash escapes for mark characters outside code; doubled backslash stays literal", () => {
    expect(inlineRuns("\\*not italic\\* and \\`not code\\`")).toEqual([{ text: "*not italic* and `not code`" }]);
    expect(inlineRuns("\\[not](/a-link)")).toEqual([{ text: "[not](/a-link)" }]);
    expect(inlinePlain("Writing '\\\\s+' in a standard string")).toBe("Writing '\\\\s+' in a standard string");
    expect(inlinePlain("a \\d b")).toBe("a \\d b");
  });
  it("malformed or unclosed marks stay literal", () => {
    for (const s of ["**bold never closed", "`code never closed", "*em never closed", "** spaced **", "* spaced *", "[label](", "[label]", "``", "`", "a ` b"]) {
      expect(inlinePlain(s), s).toBe(s);
    }
  });
  it("marks do not cross a newline; long and multiline strings keep every character", () => {
    const s = "line one **bold\nstill** and `a\nb`";
    expect(inlinePlain(s)).toBe(s);
    const long = Array.from({ length: 400 }, (_, i) => `word${i} \`c${i}\` **b${i}**`).join(" ");
    expect(inlinePlain(long)).toBe(long.replace(/`|\*\*/g, ""));
  });
  it("unclosed marks with many code spans cannot backtrack exponentially", () => {
    const bad = "**" + Array.from({ length: 60 }, (_, i) => `\`a${i}\` \`\`x\`\` \\* `).join("") + " no close";
    const t0 = performance.now();
    const plain = inlinePlain(bad);
    expect(performance.now() - t0).toBeLessThan(500);
    expect(plain.startsWith("**")).toBe(true);
  });
  it("Unicode, & and < > pass through as text", () => {
    expect(inlineRuns("x ≤ y ≪ z, α β, 日本語 & <tag> **naïve** `≥`")).toEqual([
      { text: "x ≤ y ≪ z, α β, 日本語 & <tag> " }, { text: "naïve", strong: true }, { text: " " }, { text: "≥", code: true },
    ]);
  });
  it("empty, null and non-string input", () => {
    expect(inlineTokens("")).toEqual([]);
    expect(inlineTokens(undefined)).toEqual([]);
    expect(inlineTokens(null)).toEqual([]);
    expect(inlinePlain(42)).toBe("42");
  });
  it("link kinds: unsafe schemes are flagged, labels keep their marks", () => {
    expect(linkKind("/notes/count")).toBe("internal");
    expect(linkKind("#top")).toBe("anchor");
    expect(linkKind("https://x.org")).toBe("external");
    for (const h of ["javascript:alert(1)", "data:text/html,x", "//evil.example", "vbscript:x", "mailto:a@b"]) expect(linkKind(h), h).toBe("unsafe");
    expect(inlinePlain("see [**the** `note`](/notes/count)")).toBe("see the note");
  });
});

describe("React Md: never injects HTML", () => {
  it("renders HTML-sensitive characters as text", () => {
    const p = md("<b>x</b> & <script>alert(1)</script> `<i>y</i>` **<u>z</u>**");
    expect(p.querySelector("b, script, i, u")).toBeNull();
    expect(p.textContent).toBe("<b>x</b> & <script>alert(1)</script> <i>y</i> <u>z</u>");
  });
  it("drops unsafe link targets and keeps the label", () => {
    const p = md("[click](javascript:alert(1)) and [ok](/notes/x)");
    expect(p.querySelectorAll("a")).toHaveLength(1);
    expect(p.querySelector("a")!.getAttribute("href")).toBe("/notes/x");
    expect(p.textContent).not.toContain("javascript");
  });
});

describe("React renderers: titles and labels go through the shared tokenizer", () => {
  it("callout title renders code and bold; the aria-label has no backticks", () => {
    const c = block({ type: "callout", tone: "warning", title: "`NULL` is **not** a value", md: "body" });
    const t = c.querySelector(".vn-callout-title")!;
    expect(t.querySelector("code.vn-ic")!.textContent).toBe("NULL");
    expect(t.querySelector("strong")!.textContent).toBe("not");
    expect(t.textContent).toBe("NULL is not a value");
    expect(c.querySelector("aside")!.getAttribute("aria-label")).toBe("watch out: NULL is not a value");
  });
  it("callout title with a literal asterisk stays literal", () => {
    const c = block({ type: "callout", tone: "tip", title: "COUNT(*) vs COUNT(col), and SELECT *", md: "b" });
    expect(c.querySelector(".vn-callout-title")!.textContent).toBe("COUNT(*) vs COUNT(col), and SELECT *");
    expect(c.querySelector(".vn-callout-title em, .vn-callout-title strong")).toBeNull();
  });
  it("step titles, glossary terms and tags", () => {
    let c = block({ type: "steps", items: [{ title: "Run `EXPLAIN` first", md: "x" }] });
    expect(c.querySelector(".vn-step-title code")!.textContent).toBe("EXPLAIN");
    c = block({ type: "glossary", items: [{ term: "Pair de-duplication (`a.id < b.id`)", tag: "`id < id`", md: "x" }] });
    expect(c.querySelector(".vn-term code")!.textContent).toBe("a.id < b.id");
    expect(c.querySelector(".vn-tag code")!.textContent).toBe("id < id");
    expect(c.querySelector("dt")!.textContent).not.toContain("`");
  });
  it("compare side titles render marks; the section aria-label is plain", () => {
    const c = block({ type: "compare", left: { title: "`WHERE` filters rows", blocks: [] }, right: { title: "`HAVING` filters **groups**", blocks: [] } });
    const sides = [...c.querySelectorAll("section.vn-side")];
    expect(sides.map((s) => s.getAttribute("aria-label"))).toEqual(["WHERE filters rows", "HAVING filters groups"]);
    expect(sides[1].querySelector(".vn-side-title code")!.textContent).toBe("HAVING");
    expect(sides[1].querySelector(".vn-side-title strong")!.textContent).toBe("groups");
  });
  it("section heading renders marks; its accessible name has no backticks", () => {
    render(wrap(<NoteSectionView noteId="concept:t" index={0} section={{ id: "with", heading: "What `with` expands to", blocks: [] }} />));
    const h = screen.getByRole("heading", { level: 2 });
    expect(h.querySelector("code")!.textContent).toBe("with");
    expect(screen.getByRole("region", { name: "What with expands to" })).toBeTruthy();
    expect(h.id).toBe("vnh-with");
  });
  it("Player status text uses the plain heading", () => {
    expect(statusText("paused", 0, 3, "What `with` expands to")).toBe("Paused. Section 1 of 3: What with expands to");
  });
  it("mistake title and recall question", () => {
    let c = render(wrap(<MistakeCard m={{ title: "Using `is` to compare values", wrong: { md: "a" }, right: { md: "b" }, why: "c" }} />)).container;
    expect(c.querySelector("h3 code")!.textContent).toBe("is");
    c = render(wrap(<RecallCard n={1} q="What is the difference between `is` and `==`?" a="x" />)).container;
    expect([...c.querySelectorAll(".kl-card-q code")].map((e) => e.textContent)).toEqual(["is", "=="]);
    expect(c.querySelector(".kl-card-q")!.textContent).toContain("What is the difference between is and ==?");
    expect(c.querySelector(".kl-card-q")!.textContent).not.toContain("`");
  });
});

const GRID: ComparisonBlock = {
  type: "comparison", title: "`ROWS` vs `RANGE`", rowHeader: "**Frame**",
  columns: [{ title: "Meaning" }, { title: "`RANGE` frame" }],
  rows: [
    { label: "`SUM(x) OVER (ORDER BY t)`", cells: ["running total", "peers share a value"] },
    { label: "`COUNT(*)` with **ties**", cells: ["counts rows", "counts peers"], verdict: "good" },
  ],
};

describe("comparison grid (PARKED B2s item 5 + lead finding on day:d052)", () => {
  it("title, row header, column titles and row labels render marks, not literal backticks", () => {
    const c = render(wrap(<ComparisonGrid block={GRID} seed="g" />)).container;
    expect(c.querySelector(".kl-cmp-t")!.textContent).toBe("ROWS vs RANGE");
    const heads = [...c.querySelectorAll("thead th")];
    expect(heads.map((h) => h.textContent)).toEqual(["Frame", "Meaning", "RANGE frame"]);
    expect(heads[0].querySelector("strong")).not.toBeNull();
    const rowHeads = [...c.querySelectorAll("tbody th")];
    expect(rowHeads[0].querySelector("code")!.textContent).toBe("SUM(x) OVER (ORDER BY t)");
    expect(rowHeads[1].textContent).toBe("Good fit: COUNT(*) with ties");
    expect(c.querySelector("table")!.textContent).not.toContain("`");
  });
  it("data-col (shown by CSS on narrow sheets) is the plain column title", () => {
    const c = render(wrap(<ComparisonGrid block={GRID} seed="g" />)).container;
    expect([...c.querySelectorAll("tbody tr:first-child td")].map((td) => td.getAttribute("data-col"))).toEqual(["Meaning", "RANGE frame"]);
  });
  it("the label column always has a header (visually hidden when the author gives none)", () => {
    const c = render(wrap(<ComparisonGrid block={{ ...GRID, rowHeader: undefined }} seed="g" />)).container;
    const first = c.querySelector("thead th")!;
    expect(first.getAttribute("scope")).toBe("col");
    expect(first.querySelector(".kl-sr")!.textContent).toBe("Compared");
  });
  it("cell/column mismatch is reported and never shifts cells into the wrong column", () => {
    const bad: ComparisonBlock = { type: "comparison", columns: [{ title: "A" }, { title: "B" }], rows: [{ label: "short", cells: ["only A"] }, { label: "long", cells: ["a", "b", "extra"] }] };
    expect(comparisonProblems(bad)).toEqual(['row 1 "short": 1 cells for 2 columns', 'row 2 "long": 3 cells for 2 columns']);
    const c = render(wrap(<ComparisonGrid block={bad} seed="g" />)).container;
    const rows = [...c.querySelectorAll("tbody tr")];
    expect(rows.map((r) => r.querySelectorAll("td").length)).toEqual([2, 2]);
    expect(rows[0].querySelectorAll("td")[1].textContent).toBe("");
    expect(c.textContent).not.toContain("extra");
  });
  it("a grid whose first column title is really the row header is read that way (klib sql-logical-order)", () => {
    const shifted: ComparisonBlock = { type: "comparison", columns: [{ title: "Clause" }, { title: "Step" }, { title: "Aliases?" }], rows: [{ label: "WHERE", cells: ["2", "No"] }, { label: "HAVING", cells: ["4", "No"] }] };
    expect(normalizeComparison(shifted)).toMatchObject({ rowHeader: "Clause", columns: [{ title: "Step" }, { title: "Aliases?" }] });
    const c = render(wrap(<ComparisonGrid block={shifted} seed="g" />)).container;
    expect([...c.querySelectorAll("thead th")].map((h) => h.textContent)).toEqual(["Clause", "Step", "Aliases?"]);
    expect([...c.querySelectorAll("tbody tr:first-child td")].map((td) => [td.getAttribute("data-col"), td.textContent])).toEqual([["Step", "2"], ["Aliases?", "No"]]);
    // Not applied when the author gave a rowHeader, or when only some rows are short.
    expect(normalizeComparison({ ...shifted, rowHeader: "X" })).toEqual({ ...shifted, rowHeader: "X" });
    const mixed = { ...shifted, rows: [...shifted.rows, { label: "full", cells: ["a", "b", "c"] }] };
    expect(normalizeComparison(mixed)).toBe(mixed);
  });
  it("every Knowledge Library comparison grid lines up after normalisation (handwritten grids: handwrittenNotes gate)", async () => {
    const mods = import.meta.glob("../site/content/klib/*/*.ts");
    const bad: string[] = [];
    let n = 0;
    const walk = (v: unknown, id: string): void => {
      if (Array.isArray(v)) { v.forEach((x) => walk(x, id)); return; }
      if (!v || typeof v !== "object") return;
      const o = v as Record<string, unknown>;
      if (o.type === "comparison") { n++; const p = comparisonProblems(normalizeComparison(o as unknown as ComparisonBlock)); if (p.length) bad.push(`${id}: ${p.join("; ")}`); }
      Object.values(o).forEach((x) => walk(x, id));
    };
    for (const [path, load] of Object.entries(mods)) walk(((await load()) as { default: unknown }).default, path);
    expect(n).toBeGreaterThan(30);
    expect(bad).toEqual([]);
  });
  it("server render matches (no hydration-only markup)", () => {
    const html = renderToString(wrap(<ComparisonGrid block={GRID} seed="g" />));
    expect(html).toContain('<code class="vn-ic">SUM(x) OVER (ORDER BY t)</code>');
    expect(html).not.toContain("`");
  });
});

/** Real handwritten content: every title/label field that now goes through the tokenizer shows no literal backtick or `**`. */
/** A balanced code span or bold pair left as raw characters (a lone `**` as in Python `f(**options)` is literal by design). */
const RAW_MARK = /`[^`]+`|\*\*[^*\s][^*]*\*\*/;
const NOTES = {
  "day:d052": () => import("../site/content/handwritten/day/d052"),
  "day:d060": () => import("../site/content/handwritten/day/d060"),
  "day:d072": () => import("../site/content/handwritten/day/d072"),
  "day:d016": () => import("../site/content/handwritten/day/d016"),
  "guide:find-duplicates": () => import("../site/content/handwritten/guide/find-duplicates"),
  "note:self-join": () => import("../site/content/handwritten/note/self-join"),
} as const;

function visit(blocks: unknown[], fn: (b: Record<string, unknown>) => void) {
  for (const b of blocks as Record<string, unknown>[]) {
    fn(b);
    if (b.type === "compare") for (const side of ["left", "right"] as const) visit((b[side] as { blocks: unknown[] }).blocks, fn);
  }
}

describe("real content renders through the tokenizer", () => {
  for (const [id, load] of Object.entries(NOTES)) {
    it(`${id}: comparison grids, callouts, steps, glossary and compare titles show no raw marks`, async () => {
      const note = (await load()).default as HandwrittenNote;
      expect(note.sourceId).toBe(id);
      let checked = 0;
      for (const s of note.sections) {
        visit(s.blocks, (b) => {
          if (b.type === "comparison") {
            const c = render(wrap(<ComparisonGrid block={b as unknown as ComparisonBlock} seed="x" />)).container;
            for (const th of c.querySelectorAll("th, figcaption")) expect(th.textContent, th.textContent!).not.toMatch(RAW_MARK);
            for (const td of c.querySelectorAll("td")) expect(td.getAttribute("data-col")).not.toContain("`");
            checked++;
          } else if (["callout", "steps", "glossary", "compare"].includes(b.type as string)) {
            const c = block(b as unknown as NoteBlock);
            for (const el of c.querySelectorAll(".vn-callout-title, .vn-step-title, .vn-term, .vn-tag, .vn-side-title")) expect(el.textContent, el.textContent!).not.toMatch(RAW_MARK);
            checked++;
          }
        });
      }
      expect(checked).toBeGreaterThan(0);
    });
  }

  it("intentionally literal strings stay literal: SELECT *, COUNT(*), *args/**kwargs", async () => {
    const d016 = (await NOTES["day:d016"]()).default as HandwrittenNote;
    const fd = (await NOTES["guide:find-duplicates"]()).default as HandwrittenNote;
    expect(inlinePlain(fd.title)).toBe(fd.title);
    for (const s of d016.sections) expect(inlinePlain(s.heading)).toBe(s.heading);
    expect(d016.sections.some((s) => s.heading.includes("*args"))).toBe(true);
  });
});
