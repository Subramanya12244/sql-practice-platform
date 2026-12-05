import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { NoteBlockView, NoteSectionView, Paper, Md, groupRows, linkKind } from "../site/components/vnotes/blocks";
import { FIXTURE_NOTE, FIXTURE_STRESS_NOTE } from "../site/lib/vnotes/fixtures";
import type { NoteBlock, NoteSection } from "../site/lib/vnotes/types";

const wrap = (n: ReactNode) => <MemoryRouter>{n}</MemoryRouter>;
const section = (id: string, note = FIXTURE_NOTE) => note.sections.find((s) => s.id === id)!;
const renderNote = (note = FIXTURE_NOTE, reveal = false, onReveal?: () => void) =>
  render(wrap(<Paper style="ruled">{note.sections.map((s, i) => <NoteSectionView key={s.id} noteId={note.id} section={s} index={i} revealSpoilers={reveal} onRevealSpoilers={onReveal} />)}</Paper>));

describe("vnotes blocks: every block type renders", () => {
  it("renders each fixture block with its marker attribute", () => {
    const { container } = renderNote(FIXTURE_NOTE, true);
    const blocks = [...container.querySelectorAll("[data-vn-block]")].map((e) => e.getAttribute("data-vn-block"));
    for (const t of ["prose", "bullets", "callout", "margin", "code", "steps", "glossary", "compare", "diagram"]) expect(blocks).toContain(t);
    const diagrams = [...container.querySelectorAll("[data-vn-diagram]")].map((e) => e.getAttribute("data-vn-diagram"));
    for (const t of ["flow", "mindmap", "er", "table", "doodle", "dataframe", "array", "transform", "trace"]) expect(diagrams).toContain(t);
    // Every callout tone, with its text label (the grayscale cue).
    for (const label of ["DEFINITION", "WATCH OUT", "KEY POINT", "ADVANCED", "TIP"]) expect(screen.getAllByText(label).length).toBeGreaterThan(0);
  });

  it("server-renders the whole stress note without throwing", () => {
    const html = renderToString(wrap(<Paper>{FIXTURE_STRESS_NOTE.sections.map((s, i) => <NoteSectionView key={s.id} noteId={FIXTURE_STRESS_NOTE.id} section={s} index={i} />)}</Paper>));
    expect(html).toContain('data-vn-section="flows"');
    expect(html).toContain("<svg");
    expect(html).not.toMatch(/NaN|undefined/);
  });

  it("sections carry the contract hooks: data-vn-section, hand heading text, stroke underline, kicker badge", () => {
    const { container } = renderNote();
    const sec = container.querySelector('[data-vn-section="text"]')!;
    expect(sec).toBeTruthy();
    expect(sec.hasAttribute("id")).toBe(false); // the page owns the #vn-<id> anchor
    const h2 = sec.querySelector("h2")!;
    expect(sec.getAttribute("aria-labelledby")).toBe(h2.id);
    expect(h2.querySelector('[data-vn-anim="text"]')!.textContent).toBe("Text blocks");
    const uline = h2.querySelector('path[data-vn-anim="stroke"]')!;
    expect(uline.getAttribute("pathLength")).toBe("1");
    expect(sec.querySelector(".vn-badge")!.textContent).toBe("1");
  });

  it("text blocks carry data-vn-anim; diagrams are role=img with a title", () => {
    const { container } = renderNote(FIXTURE_NOTE, true);
    expect(container.querySelector('.vn-prose[data-vn-anim="fade"]')).toBeTruthy();
    expect(container.querySelector('.vn-callout[data-vn-anim="pop"]')).toBeTruthy();
    expect(container.querySelector('.vn-steps li[data-vn-anim="pop"]')).toBeTruthy();
    expect(container.querySelector('.vn-anno[data-vn-anim="pop"]')).toBeTruthy();
    const svgs = container.querySelectorAll(".vn-svg svg");
    expect(svgs.length).toBeGreaterThan(8);
    svgs.forEach((s) => {
      expect(s.getAttribute("role")).toBe("img");
      expect(s.querySelector("title")!.textContent!.length).toBeGreaterThan(5);
      expect(s.querySelector("[data-vn-anim][data-vn-step]")).toBeTruthy();
    });
  });

  it("margin notes go to the gutter of the block before them", () => {
    const { container } = renderNote();
    const gutter = container.querySelector('[data-vn-section="text"] .vn-gutter')!;
    expect(gutter.textContent).toContain("price at sale");
    expect(gutter.parentElement!.querySelector(".vn-main [data-vn-block='callout']")).toBeTruthy();
    const rows = groupRows([{ type: "margin", md: "first" }, { type: "prose", md: "p" }, { type: "margin", md: "m" }] as NoteBlock[]);
    expect(rows).toHaveLength(1);
    expect(rows[0].margins.map((m) => m.index)).toEqual([0, 2]);
  });

  it("layouts are exposed for CSS: two-col and wide", () => {
    const { container } = renderNote(FIXTURE_STRESS_NOTE);
    expect(container.querySelector('[data-vn-section="doodles"]')!.getAttribute("data-layout")).toBe("two-col");
    expect(container.querySelector('[data-vn-section="flows"]')!.getAttribute("data-layout")).toBe("wide");
  });
});

describe("vnotes blocks: spoilers", () => {
  it("hides spoiler code until revealed and calls onRevealSpoilers", () => {
    const onReveal = vi.fn();
    const { container, unmount } = renderNote(FIXTURE_NOTE, false, onReveal);
    expect(container.textContent).not.toContain("SUM(od.unit_price");
    const btn = screen.getByRole("button", { name: "Reveal solution" });
    fireEvent.click(btn);
    expect(onReveal).toHaveBeenCalledTimes(1);
    // Non-spoiler code (the compare block) stays visible.
    expect(container.textContent).toContain("GROUP BY customer_id;");
    unmount();
    const revealed = renderNote(FIXTURE_NOTE, true, onReveal);
    expect(revealed.container.textContent).toContain("SUM(od.unit_price");
    expect(screen.queryByRole("button", { name: "Reveal solution" })).toBeNull();
  });

  it("hides a spoiler section and a spoiler trace", () => {
    const onReveal = vi.fn();
    const { container } = renderNote(FIXTURE_STRESS_NOTE, false, onReveal);
    expect(screen.queryByText(/Hidden until revealed/)).toBeNull();
    const gate = container.querySelector('[data-vn-section="answer"] [data-vn-block="spoiler"]')!;
    expect(container.querySelectorAll('[data-vn-block="spoiler"]')).toHaveLength(1);
    fireEvent.click(gate.querySelector("button")!);
    expect(onReveal).toHaveBeenCalled();
    const trace: NoteBlock = { type: "trace", spoiler: true, code: "x = 1", steps: [{ line: 1, vars: { x: "1" } }] };
    const r = render(wrap(<NoteBlockView block={trace} noteId="python:x" sectionId="s" index={0} />));
    expect(r.container.querySelector("svg")).toBeNull();
    expect(within(r.container).getByRole("button", { name: "Reveal solution" })).toBeDisabled(); // no handler given
  });
});

describe("vnotes blocks: markdown subset", () => {
  const md = (s: string) => render(wrap(<p data-testid="p"><Md md={s} /></p>)).getByTestId("p");

  it("bold, italic, code, internal and external links", () => {
    const p = md("**bold** and *it* with `a * b` see [questions](/questions) or [docs](https://www.postgresql.org/docs/)");
    expect(p.querySelector("strong")!.textContent).toBe("bold");
    expect(p.querySelector("em")!.textContent).toBe("it");
    expect(p.querySelector("code")!.textContent).toBe("a * b");
    const [internal, external] = [...p.querySelectorAll("a")];
    expect(internal.getAttribute("href")).toBe("/questions");
    expect(internal.getAttribute("target")).toBeNull();
    expect(external.getAttribute("target")).toBe("_blank");
    expect(external.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("never renders raw HTML or unsafe links", () => {
    const p = md(`<img src=x onerror="alert(1)"> [click](javascript:alert(1)) [x](//evil.example) a * b * c`);
    expect(p.querySelector("img")).toBeNull();
    expect(p.querySelector("a")).toBeNull();
    expect(p.textContent).toContain("<img src=x");
    expect(p.textContent).toContain("click");
    expect(p.querySelector("em")).toBeNull(); // spaced asterisks are maths, not italics
    expect(linkKind("/a")).toBe("internal");
    expect(linkKind("#x")).toBe("anchor");
    expect(linkKind("data:text/html,x")).toBe("unsafe");
  });
});

describe("vnotes Paper", () => {
  it("sets the paper style and falls back to plain", () => {
    const { container, rerender } = render(<Paper style="dotted"><p>x</p></Paper>);
    expect(container.querySelector(".vn-paper")!.getAttribute("data-vn-paper")).toBe("dotted");
    rerender(<Paper style={"weird" as never}><p>x</p></Paper>);
    expect(container.querySelector(".vn-paper")!.getAttribute("data-vn-paper")).toBe("plain");
  });

  it("code blocks keep every line and its annotations", () => {
    const s: NoteSection = section("code");
    const { container } = render(wrap(<NoteSectionView noteId={FIXTURE_NOTE.id} section={s} index={1} revealSpoilers />));
    const fig = container.querySelector(".vn-code")!;
    expect(fig.querySelectorAll(".vn-line")[0].textContent).toContain("SELECT o.customer_id,");
    expect(fig.getAttribute("aria-label")).toMatch(/SQL code, 5 lines, 2 annotations/);
    expect(fig.querySelectorAll(".vn-line[data-annotated]")).toHaveLength(2);
    expect(fig.querySelector(".vn-t-kw")!.textContent).toBe("SELECT");
  });
});
