/**
 * Renderer hardening B3 (agent R3): programming source text stays character-for-character identical through rendering,
 * highlighting and copying, and every code context turns font ligatures off.
 *
 * Two kinds of evidence, kept apart on purpose:
 *  - DOM and clipboard: rendered textContent and the string handed to navigator.clipboard.writeText (mocked) must equal
 *    the source exactly.
 *  - Glyph shaping: jsdom does not shape text or apply font features, so a computed style cannot show whether `>=` is drawn
 *    as one glyph. These tests parse the stylesheets instead and assert that each code selector declares
 *    `font-variant-ligatures: none` and `font-feature-settings: "liga" 0, "calt" 0`. Pixel output is not verified here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render } from "@testing-library/react";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { Md, NoteBlockView } from "../site/components/vnotes/blocks";
import { tokenize } from "../site/components/vnotes/blocks/code";
import { CodeBox } from "../site/components/klib/sheet/parts";
import { Markdown, highlightSql } from "../site/components/Markdown";
import { INK, TIP } from "../site/lib/vnotes/ink";
import { SLATE, contrast } from "../site/lib/vnotes/diagrams/palette";
import { renderDiagram } from "../site/lib/vnotes/diagrams";
import type { CodeBlock, TableBlock } from "../site/lib/vnotes/types";

const SRC = join(__dirname, "..");
const read = (p: string) => readFileSync(join(SRC, p), "utf8");
const wrap = (n: ReactNode) => <MemoryRouter>{n}</MemoryRouter>;

const SQL_SAMPLES = [
  "WHERE quantity >= 10",
  "WHERE status <> 'inactive'",
  "WHERE amount <= 500",
  "WHERE id != 10",
];
const PY_SAMPLE = "if x >= 10:\n    pass";
const ALL_SAMPLES = [...SQL_SAMPLES, PY_SAMPLE];
/** Characters a renderer must never introduce into code: ligature look-alikes, smart quotes, zero-width and no-break spaces. */
const FOREIGN = /[≥≤≠◇→‘’“”\u200b\u200c\u200d\u2060\ufeff\u00a0]/;

describe("code text in the DOM equals the source", () => {
  it("inline code (`.vn-ic`) keeps every operator", () => {
    for (const s of SQL_SAMPLES) {
      const { container, unmount } = render(wrap(<Md md={`Filter with \`${s}\` here.`} />));
      const code = container.querySelector("code.vn-ic");
      expect(code?.textContent).toBe(s);
      unmount();
    }
  });

  it("notebook code blocks (vnotes CodeView) keep operators, quotes and indentation line by line", () => {
    const cases: CodeBlock[] = [
      { type: "code", lang: "sql", code: SQL_SAMPLES.join("\n") },
      { type: "code", lang: "python", code: PY_SAMPLE },
      { type: "code", lang: "text", code: "a -> b, x => y, p <=> q" },
    ];
    for (const block of cases) {
      const { container, unmount } = render(wrap(<NoteBlockView block={block} noteId="python:x" sectionId="s" index={0} />));
      const lines = [...container.querySelectorAll(".vn-lc")].map((e) => e.textContent);
      expect(lines.join("\n")).toBe(block.code);
      expect(lines.join("\n")).not.toMatch(FOREIGN);
      unmount();
    }
  });

  // Fixed by R1: an empty source line used to render a U+200B zero-width space so the line kept its height, and selecting +
  // copying the block put that character into the learner's code (Python rejects it: "invalid non-printable character
  // U+200B"). The JSX no longer emits it; `.vn-lc:empty::before` / `.kl-ln code:empty::before` (CSS) keep the line height.
  it("an empty code line carries no zero-width space in the DOM and is :empty for the CSS line-height rule", () => {
    const block: CodeBlock = { type: "code", lang: "python", code: "x = 1\n\nif x >= 1:\n    pass" };
    const { container, unmount } = render(wrap(<NoteBlockView block={block} noteId="python:x" sectionId="s" index={0} />));
    const lines = [...container.querySelectorAll(".vn-lc")];
    expect(lines.map((e) => e.textContent).join("\n")).toBe(block.code);
    expect(lines[1].matches(":empty")).toBe(true);
    unmount();
    const box = render(<CodeBox code={block.code} lang="python" />).container;
    const codes = [...box.querySelectorAll(".kl-ln code")];
    expect(codes.map((e) => e.textContent).join("\n")).toBe(block.code);
    expect(codes[1].matches(":empty")).toBe(true);
  });

  it("Knowledge Library code boxes (CodeBox) keep operators; line numbers are separate aria-hidden spans", () => {
    const code = [...SQL_SAMPLES, PY_SAMPLE].join("\n");
    const { container } = render(<CodeBox code={code} lang="sql" />);
    const lines = [...container.querySelectorAll(".kl-ln code")].map((e) => e.textContent);
    expect(lines.join("\n")).toBe(code);
    for (const n of container.querySelectorAll(".kl-ln > span:first-child")) expect(n.getAttribute("aria-hidden")).toBe("true");
  });

  it("the notebook tokenizer is lossless: tokens concatenate back to the line", () => {
    const lines = [
      ...ALL_SAMPLES.flatMap((s) => s.split("\n")),
      "SELECT 'it''s' AS q, \"col\" -- note >= <>",
      "s = 'a\\'b' # x != y",
      "\t  trailing   ",
      "unterminated 'string >=",
    ];
    for (const lang of ["sql", "python", "text"] as const) {
      for (const l of lines) expect(tokenize(l, lang).map((t) => t.s).join("")).toBe(l);
    }
  });

  it("the printed-page SQL highlighter is lossless after HTML decoding", () => {
    for (const s of [...SQL_SAMPLES, "SELECT a FROM t WHERE b <> 'x' AND c >= 2 -- done <= 3", "x != y && a -> b"]) {
      const el = document.createElement("code");
      el.innerHTML = highlightSql(s);
      expect(el.textContent).toBe(s);
    }
  });

  it("SVG table cells keep the operator characters (no ligature look-alikes)", () => {
    const block: TableBlock = { type: "table", columns: ["Criterion", "Meaning"], rows: SQL_SAMPLES.map((s) => [s, "x"]) };
    const { svg } = renderDiagram(block, { width: 640, seed: "r3", target: "web" });
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    const texts = [...doc.querySelectorAll("text")].map((t) => t.textContent ?? "");
    const joined = texts.join("\n");
    for (const op of [">=", "<>", "<=", "!="]) expect(joined).toContain(op);
    expect(joined).not.toMatch(/[≥≤≠◇]/);
    // Mono runs use a monospace family, which the global `svg text[font-family*="mono" i]` rule (index.css) targets.
    const mono = [...doc.querySelectorAll("text")].filter((t) => /mono/i.test(t.getAttribute("font-family") ?? ""));
    expect(mono.length).toBeGreaterThan(0);
  });

  // Known gap, owned by R2 (lib/vnotes/diagrams/core.ts, Ctx.text): mono SVG text replaces every space with U+00A0 so SVG does
  // not collapse indentation. The operators survive, but the DOM text (and possibly what a browser copies from a selection)
  // is not the source: SQL engines and Python treat U+00A0 as an invalid character. A fix that keeps indentation without
  // changing characters is `white-space: pre` / `xml:space="preserve"` on mono text. Delete `.fails` once that lands.
  it("SVG mono text keeps ordinary spaces (R2 change landed: xml:space=preserve + white-space:pre)", () => {
    const block: TableBlock = { type: "table", columns: ["Criterion"], rows: [["WHERE quantity >= 10"]] };
    const { svg } = renderDiagram(block, { width: 640, seed: "r3", target: "web" });
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    const texts = [...doc.querySelectorAll("text")].map((t) => t.textContent ?? "");
    expect(texts).toContain("WHERE quantity >= 10");
  });

  it("authored math symbols in prose stay exactly as authored, and outside code", () => {
    const prose = "Use ≤ and ≥ in maths, x → y, a ≠ b; the operator `>=` is code.";
    const { container } = render(wrap(<p data-testid="p"><Md md={prose} /></p>));
    const p = container.querySelector("p")!;
    expect(p.textContent).toBe("Use ≤ and ≥ in maths, x → y, a ≠ b; the operator >= is code.");
    expect(p.querySelector("code")?.textContent).toBe(">=");
    // The math characters live in plain text nodes, never inside a code element.
    for (const c of p.querySelectorAll("code")) expect(c.textContent).not.toMatch(/[≤≥→≠]/);
  });
});

describe("copy buttons write the exact source", () => {
  let writeText: ReturnType<typeof vi.fn>;
  const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  beforeEach(() => {
    writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  });
  afterEach(() => {
    if (original) Object.defineProperty(navigator, "clipboard", original);
    else delete (navigator as unknown as { clipboard?: unknown }).clipboard;
  });

  const copyFrom = async (md: string) => {
    const { container, unmount } = render(wrap(<Markdown source={md} />));
    const btn = container.querySelector("button[data-copy]") as HTMLButtonElement;
    expect(btn).not.toBeNull();
    await act(async () => { fireEvent.click(btn); });
    unmount();
    return writeText.mock.calls.at(-1)?.[0] as string;
  };

  it("printed Markdown code blocks (SQL, highlighted) copy the fenced source byte for byte", async () => {
    for (const s of SQL_SAMPLES) expect(await copyFrom("```sql\n" + s + "\n```")).toBe(s);
    const multi = "SELECT id, 'it''s' AS q\nFROM t\nWHERE quantity >= 10\n  AND status <> 'inactive'   -- trailing spaces kept\n  AND id != 10";
    const got = await copyFrom("```sql\n" + multi + "\n```");
    expect(got).toBe(multi);
    expect(got).not.toMatch(FOREIGN);
  });

  it("printed Markdown Python blocks keep indentation, tabs and straight quotes", async () => {
    const py = "def f(x):\n    if x >= 10:\n\treturn \"big\"  \n    return 'small'";
    const got = await copyFrom("```python\n" + py + "\n```");
    expect(got).toBe(py);
  });

  it("CRLF policy: the copied text uses LF line endings (marked normalises CRLF before rendering)", async () => {
    const got = await copyFrom("```sql\r\nSELECT 1\r\nWHERE a >= 2\r\n```");
    expect(got).toBe("SELECT 1\nWHERE a >= 2");
  });

  it("every navigator.clipboard.writeText call site passes the stored string unchanged (static scan)", () => {
    // Copy handlers must hand over the source string itself: no trim/replace/normalize between source and clipboard.
    const files: string[] = [];
    const walk = (d: string) => {
      // withFileTypes: no stat call, so a temp file another process deletes mid-walk cannot throw.
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) { if (e.name !== "test" && e.name !== "content") walk(p); }
        else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
      }
    };
    walk(SRC);
    const sites: string[] = [];
    for (const f of files) {
      const txt = readFileSync(f, "utf8");
      for (const m of txt.matchAll(/clipboard\??\.writeText\(([^)]*)\)/g)) {
        sites.push(`${relative(SRC, f)}: ${m[1]}`);
        expect(m[1], `${relative(SRC, f)}`).not.toMatch(/\.(trim|trimEnd|trimStart|replace|replaceAll|normalize)\b/);
      }
    }
    expect(sites.length).toBeGreaterThanOrEqual(10);
  });
});

/* ── Stylesheet declarations ─────────────────────────────────────────────────────────────────────────────────────────── */

interface Rule { file: string; selectors: string[]; body: string }
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
/** Flat rule list (style rules nested in @media/@supports/@layer are included; @font-face and @keyframes bodies skipped). */
function rules(file: string): Rule[] {
  const css = stripComments(read(file));
  const out: Rule[] = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  for (const m of css.matchAll(re)) {
    const head = m[1].trim();
    if (head.startsWith("@") || /^(from|to|\d+%)/.test(head)) continue;
    const selectors = head.split(",").map((s) => s.trim().replace(/\s+/g, " ")).filter(Boolean);
    out.push({ file, selectors, body: m[2] });
  }
  return out;
}
const declares = (body: string, prop: string) => body.match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`))?.[1].trim();
const ligaturesOff = (body: string) => {
  const v = declares(body, "font-variant-ligatures");
  const f = declares(body, "font-feature-settings") ?? "";
  return v === "none" && /"liga"\s+(0|off)/.test(f) && /"calt"\s+(0|off)/.test(f);
};

const REQUIRED: Record<string, string[]> = {
  "index.css": ["code", "kbd", "samp", "pre", ".font-mono", 'svg text[font-family*="mono" i]', ".vn-svg-code"],
  "site/styles/vnotes.css": [".vn-ic", ".vn-code", ".vn-term"],
  "site/components/klib/sheet/sheet.css": [".kl-syn pre", ".kl-code ol", ".kl-table", ".kl-out pre", ".kl-side pre"],
  "site/components/klib/library/library.css": [".kl-code", ".kl-out table"],
  "site/components/klib/widgets/widgets.css": [".klw-mono", ".klw-pre", ".klw-kv dd", ".klw code"],
  "site/styles/ledger.css": [".ledger-mono"],
};

function allCss(dir = SRC): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...allCss(p));
    else if (e.name.endsWith(".css")) out.push(relative(SRC, p));
  }
  return out;
}

describe("stylesheets turn ligatures off in every code context (declarations, not computed styles)", () => {
  for (const [file, sels] of Object.entries(REQUIRED)) {
    it(`${file}: ${sels.join(", ")}`, () => {
      const rs = rules(file);
      for (const sel of sels) {
        const hit = rs.find((r) => r.selectors.includes(sel) && ligaturesOff(r.body));
        expect(hit, `${file} ${sel}`).toBeTruthy();
      }
    });
  }

  it("no stylesheet under src turns ligatures or contextual alternates back on", () => {
    for (const file of allCss()) {
      const css = stripComments(read(file));
      expect(css, file).not.toMatch(/font-variant-ligatures\s*:\s*(normal|common-ligatures|contextual|discretionary-ligatures)/);
      expect(css, file).not.toMatch(/"(liga|calt|dlig|clig)"\s*(1|on)?\s*[,;}]/);
    }
  });

  it("the ligature rules stay scoped: no prose or page-level selector carries them", () => {
    const prose = /^(html|body|\*|p|li|h[1-6]|\.prose-site|\.vn-paper|\.kl-sheet|:root)$/;
    for (const file of allCss()) {
      for (const r of rules(file)) {
        if (!ligaturesOff(r.body)) continue;
        for (const s of r.selectors) expect(prose.test(s), `${file} ${s}`).toBe(false);
      }
    }
  });

  it("selection never picks up code-block chrome: line numbers and language labels are unselectable", () => {
    const pick = (file: string, sel: string) => rules(file).filter((r) => r.selectors.includes(sel)).map((r) => r.body).join(";");
    expect(declares(pick("site/styles/vnotes.css", ".vn-ln"), "user-select")).toBe("none");
    expect(declares(pick("site/styles/vnotes.css", ".vn-code-lang"), "user-select")).toBe("none");
    expect(declares(pick("site/components/klib/sheet/sheet.css", ".kl-ln > span:first-child"), "user-select")).toBe("none");
    expect(declares(pick("site/components/klib/sheet/sheet.css", ".kl-code-lang"), "user-select")).toBe("none");
  });

  it("comparison-grid row labels wrap (d052 overflow) and code in them breaks at spaces first", () => {
    const rs = rules("site/components/klib/sheet/sheet.css");
    const th = rs.filter((r) => r.selectors.includes(".kl-cmp tbody th")).map((r) => r.body).join(";");
    expect(declares(th, "white-space")).toBe("normal");
    expect(declares(th, "overflow-wrap")).toBe("break-word");
    expect(th).not.toMatch(/nowrap/);
    const code = rs.filter((r) => r.selectors.includes(".kl-cmp tbody th .vn-ic")).map((r) => r.body).join(";");
    expect(declares(code, "overflow-wrap")).toBe("break-word");
  });
});

/* ── Contrast (PARKED B2s item 1) ────────────────────────────────────────────────────────────────────────────────────── */

describe("inline code chip contrast >= 4.5:1, computed from the declared colours", () => {
  const bgOf = (file: string, sel: string) => {
    const body = rules(file).filter((r) => r.selectors.includes(sel)).map((r) => r.body).join(";");
    return declares(body, "background")?.match(/#[0-9a-f]{6}/i)?.[0];
  };

  it("light sheet: every tone ink (and graphite) on the `.vn-ic` chip background", () => {
    const chip = bgOf("site/styles/vnotes.css", ".vn-ic");
    expect(chip).toBe("#f7f5f0");
    // The value the H1/H2 axe scans flagged: warning ink on the old chip colour.
    expect(contrast(INK.warning.ink, "#f0eee7")).toBeLessThan(4.5);
    const inks = { ...Object.fromEntries(Object.entries(INK).filter(([k]) => k !== "highlight").map(([k, v]) => [k, v.ink])), tip: TIP.ink, muted: "#55555b" };
    for (const [name, ink] of Object.entries(inks)) expect(contrast(ink, chip!), `${name} ${ink} on ${chip}`).toBeGreaterThanOrEqual(4.5);
  });

  it("dark slate sheet: every chalk ink on the dark `.vn-ic` chip background", () => {
    const sel = 'html.dark .kl-sheet:not([data-kl-sheet="paper"]) .vn-ic';
    const chip = bgOf("site/components/klib/sheet/sheet.css", sel);
    expect(chip).toBe("#2b3138");
    for (const role of ["graphite", "muted", "ink-definition", "ink-result", "ink-warning", "ink-advanced", "ink-tip"] as const) {
      expect(contrast(SLATE[role], chip!), `${role} on ${chip}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("code-block text and comments on the code background, light and dark", () => {
    expect(contrast("#2a2a2e", "#f6f4ee")).toBeGreaterThanOrEqual(4.5);
    expect(contrast("#55555b", "#f6f4ee")).toBeGreaterThanOrEqual(4.5);
    expect(contrast(SLATE.graphite, SLATE["code-bg"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(SLATE.muted, SLATE["code-bg"])).toBeGreaterThanOrEqual(4.5);
  });
});
