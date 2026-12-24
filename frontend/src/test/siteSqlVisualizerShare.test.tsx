/**
 * R14 + FE-3: the one SQL Visualizer and its share link.
 * - lib/vizShareLink: encode/decode round trip, the 4 KB cap, rejection of damaged params, dataset and step validation, the read-only pre-check.
 * - /query-visualizer reads ?sql=&db=&step= after mount, visualizes a read-only query at that step, holds back a data-changing one, and
 *   "Copy link" produces a URL that decodes back to the same query, dataset and step.
 * - No page imports VizView's visualizer component any more (source scan).
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
  MAX_SHARE_PARAM_CHARS, MAX_SHARE_SQL_BYTES, SHARE_DATASETS, buildShareUrl, decodeShareSql, encodeShareSql, looksReadOnly, parseShareParams,
} from "../site/lib/vizShareLink";

// The page's heavy children are stubbed: the editor shows its value, the visualizer shows the props it was given and reports a step.
vi.mock("../site/components/CodeEditor", () => ({ default: ({ value }: { value: string }) => <textarea data-testid="editor" value={value} readOnly /> }));
vi.mock("../site/components/visual/QueryCompare", () => ({ QueryCompare: () => null }));
vi.mock("../site/components/visual/VisualHelp", () => ({ VisualHelp: () => null }));
vi.mock("../site/components/SqlVisualizer", async () => {
  const { useEffect } = await import("react");
  return {
    SqlVisualizer: ({ sql, dataset, initialStep, defaultView, onStep }: { sql: string; dataset: string; initialStep?: number; defaultView?: string; onStep?: (i: number) => void }) => {
      useEffect(() => { onStep?.(initialStep ?? 0); }, [initialStep, onStep]);
      return <pre data-testid="viz-stub" data-dataset={dataset} data-step={initialStep ?? ""} data-view={defaultView}>{sql}</pre>;
    },
  };
});

afterEach(cleanup);

describe("share link encoding", () => {
  it("round-trips ASCII, newlines and non-ASCII text", () => {
    for (const sql of ["SELECT 1", "SELECT c.country,\n  COUNT(*)\nFROM customers c\tJOIN orders o ON o.customer_id = c.customer_id;", "SELECT 'Ä€漢字 — ✓' AS t"]) {
      const enc = encodeShareSql(sql);
      expect(enc.ok).toBe(true);
      if (!enc.ok) continue;
      expect(enc.param).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(decodeShareSql(enc.param)).toBe(sql.trim());
    }
  });

  it("caps the SQL at 4 KB of UTF-8 and accepts exactly the limit", () => {
    const at = `SELECT '${"x".repeat(MAX_SHARE_SQL_BYTES - 9)}'`;
    expect(new TextEncoder().encode(at).length).toBe(MAX_SHARE_SQL_BYTES);
    const ok = encodeShareSql(at);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.param.length).toBeLessThanOrEqual(MAX_SHARE_PARAM_CHARS);
      expect(decodeShareSql(ok.param)).toBe(at);
    }
    const over = encodeShareSql(`${at} `.replace(/ $/, "x"));
    expect(over.ok).toBe(false);
    expect(encodeShareSql("SELECT '€'".padEnd(MAX_SHARE_SQL_BYTES, "€")).ok).toBe(false); // bytes, not characters
    expect(encodeShareSql("   ").ok).toBe(false);
  });

  it("rejects damaged params: wrong alphabet, too long, impossible length, invalid UTF-8, control characters", () => {
    expect(decodeShareSql(null)).toBeNull();
    expect(decodeShareSql("")).toBeNull();
    expect(decodeShareSql("U0VMRUNUIDE=")).toBeNull(); // padding is not base64url
    expect(decodeShareSql("U0VM+RUNU")).toBeNull();
    expect(decodeShareSql("A".repeat(MAX_SHARE_PARAM_CHARS + 1))).toBeNull();
    expect(decodeShareSql("AAAAA")).toBeNull(); // length % 4 === 1
    expect(decodeShareSql("_w")).toBeNull(); // 0xFF is not UTF-8
    expect(decodeShareSql("U0VMRUNUAA")).toBeNull(); // "SELECT\0"
    expect(encodeShareSql("SELECT 1\u0000").ok).toBe(false);
  });

  it("builds /query-visualizer?sql=&db=&step= and parses it back; unknown datasets and bad steps fall back", () => {
    const sql = "SELECT name FROM employees ORDER BY name";
    const built = buildShareUrl({ sql, dataset: "hr", step: 3 }, "https://example.test");
    expect(built.ok).toBe(true);
    const url = new URL(built.url!);
    expect(url.pathname).toBe("/query-visualizer");
    expect(parseShareParams(url.search)).toEqual({ sql, dataset: "hr", step: 3 });
    expect(buildShareUrl({ sql, dataset: "northwind", step: 0 }).url).not.toContain("step=");
    expect(buildShareUrl({ sql, dataset: "custom-abc" }).ok).toBe(false);
    const p = encodeShareSql(sql);
    if (!p.ok) throw new Error("encode");
    expect(parseShareParams(`?sql=${p.param}&db=evil&step=-2`)).toEqual({ sql, dataset: "northwind", step: 0 });
    expect(parseShareParams(`?sql=${p.param}&step=99999`)?.step).toBe(0);
    expect(parseShareParams("?db=hr&step=2")).toBeNull();
    expect(SHARE_DATASETS).toHaveLength(6);
  });

  it("looksReadOnly: plain reads pass; data-changing, multi-statement and SELECT INTO do not", () => {
    for (const ok of ["SELECT 1", "with x as (select 1) select * from x;", "(SELECT 1) UNION SELECT 2", "SELECT 'delete me' AS note, update_date FROM t -- drop table t"]) expect(looksReadOnly(ok), ok).toBe(true);
    for (const bad of ["DELETE FROM orders", "UPDATE t SET a = 1", "WITH d AS (DELETE FROM t RETURNING *) SELECT * FROM d", "SELECT 1; DROP TABLE t", "SELECT * INTO copy FROM t", "INSERT INTO t VALUES (1)", "create table t(a int)"]) expect(looksReadOnly(bad), bad).toBe(false);
  });

  it("looksReadOnly tokenizes in one pass: a comment marker inside a string or identifier does not hide what follows, and vice versa", () => {
    for (const bad of [
      "SELECT '--'; DELETE FROM orders",
      "SELECT $$--$$; DELETE FROM orders",
      "SELECT $t$ /* $t$; DELETE FROM orders",
      "SELECT 1 /* ' */; DELETE FROM orders",
      "/* ' */ DELETE FROM orders",
      'SELECT "--" FROM t; DELETE FROM orders',
      "SELECT E'\\'--'; DELETE FROM orders",
    ]) expect(looksReadOnly(bad), bad).toBe(false);
    for (const ok of ['SELECT "--" AS x FROM t', "SELECT '/*' AS a, $$;$$ AS b", "SELECT 1 /* nested /* ; DELETE */ still comment */"]) expect(looksReadOnly(ok), ok).toBe(true);
  });
});

describe("/query-visualizer reads the share params after mount", () => {
  async function renderAt(url: string) {
    const { QueryVisualizerPage } = await import("../site/pages/QueryVisualizerPage");
    return render(<MemoryRouter initialEntries={[url]}><QueryVisualizerPage /></MemoryRouter>);
  }

  it("opens the shared query on its dataset at its step, under the single name SQL Visualizer", async () => {
    const sql = "SELECT department, COUNT(*) FROM employees GROUP BY department";
    const built = buildShareUrl({ sql, dataset: "hr", step: 2 });
    await renderAt(built.url!);
    const viz = await screen.findByTestId("viz-stub");
    expect(viz.textContent).toBe(sql);
    expect(viz.getAttribute("data-dataset")).toBe("hr");
    expect(viz.getAttribute("data-step")).toBe("2");
    expect(viz.getAttribute("data-view")).toBe("logical");
    expect((screen.getByTestId("viz-dataset") as HTMLSelectElement).value).toBe("hr");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("SQL Visualizer");
  });

  it("puts a data-changing shared statement in the editor but does not visualize it", async () => {
    const built = buildShareUrl({ sql: "DELETE FROM orders", dataset: "northwind" });
    await renderAt(built.url!);
    expect(await screen.findByTestId("share-held")).toBeTruthy();
    expect(screen.queryByTestId("viz-stub")).toBeNull();
    await waitFor(() => expect((screen.getByTestId("editor") as HTMLTextAreaElement).value).toBe("DELETE FROM orders"));
  });

  it("follows a client-side navigation to a new ?sql= while mounted", async () => {
    const { QueryVisualizerPage } = await import("../site/pages/QueryVisualizerPage");
    const { useNavigate } = await import("react-router-dom");
    const second = buildShareUrl({ sql: "SELECT 2 AS b", dataset: "sales", step: 1 }).url!;
    function Nav() { const go = useNavigate(); return <button type="button" onClick={() => go(second)}>go</button>; }
    render(<MemoryRouter initialEntries={[buildShareUrl({ sql: "SELECT 1 AS a", dataset: "hr" }).url!]}><Nav /><QueryVisualizerPage /></MemoryRouter>);
    expect((await screen.findByTestId("viz-stub")).textContent).toBe("SELECT 1 AS a");
    fireEvent.click(screen.getByRole("button", { name: "go" }));
    await waitFor(() => expect(screen.getByTestId("viz-stub").textContent).toBe("SELECT 2 AS b"));
    expect(screen.getByTestId("viz-stub").getAttribute("data-dataset")).toBe("sales");
    expect(screen.getByTestId("viz-stub").getAttribute("data-step")).toBe("1");
  });

  it("ignores a damaged link and shows the normal start", async () => {
    await renderAt("/query-visualizer?sql=%%%&db=hr&step=4");
    expect(await screen.findByText(/Pick an example or write a query/)).toBeTruthy();
    expect(screen.queryByTestId("viz-stub")).toBeNull();
  });

  it("Copy link copies a URL that decodes to the same query, dataset and current step", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const sql = "SELECT product_name FROM products ORDER BY unit_price DESC LIMIT 3";
    await renderAt(buildShareUrl({ sql, dataset: "northwind", step: 4 }).url!);
    await screen.findByTestId("viz-stub");
    await act(async () => { fireEvent.click(screen.getByTestId("viz-copy-link")); });
    expect(writeText).toHaveBeenCalledTimes(1);
    const url = new URL(writeText.mock.calls[0][0] as string);
    expect(url.pathname).toBe("/query-visualizer");
    expect(parseShareParams(url.search)).toEqual({ sql, dataset: "northwind", step: 4 });
    expect(screen.getByTestId("viz-share-note").textContent).toMatch(/Link copied/);
  });
});

describe("one visualizer: no page imports VizView's visualizer component", () => {
  const SITE = join(__dirname, "../site/");
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
    const f = join(dir, n);
    return statSync(f).isDirectory() ? walk(f) : /\.tsx?$/.test(n) && !/\.(test|spec)\.tsx?$/.test(n) ? [f] : [];
  });
  const noComments = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
  const target = (from: string, spec: string) => {
    if (!spec.startsWith(".")) return null;
    const abs = resolve(dirname(from), spec);
    return relative(SITE, abs).split(sep).join("/").replace(/\.(tsx?)$/, "");
  };

  it("finds no static, named or lazy import of the VizView component outside VizView.tsx", () => {
    const offenders: string[] = [];
    for (const file of walk(SITE)) {
      const rel = relative(SITE, file).split(sep).join("/");
      if (rel === "components/VizView.tsx") continue;
      const src = noComments(readFileSync(file, "utf8"));
      for (const m of src.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
        if (target(file, m[2]) === "components/VizView" && /\bVizView\b/.test(m[1])) offenders.push(`${rel}: import { VizView }`);
      }
      for (const m of src.matchAll(/import\(\s*["']([^"']+)["']\s*\)([^;\n]*)/g)) {
        if (target(file, m[1]) === "components/VizView" && /\.VizView\b/.test(m[2])) offenders.push(`${rel}: lazy VizView`);
      }
      if (/<VizView\b(?!Classic)/.test(src)) offenders.push(`${rel}: renders <VizView>`);
    }
    expect(offenders).toEqual([]);
  });

  it("the migrated surfaces mount the SqlVisualizer wrapper", () => {
    for (const f of ["pages/QueryVisualizerPage.tsx", "pages/ScenarioPages.tsx", "components/lab6/shared/LabUi.tsx", "workspace/visualizers/sql/ClassicSqlVisualizer.tsx"]) {
      expect(existsSync(join(SITE, f)), f).toBe(true);
      expect(noComments(readFileSync(join(SITE, f), "utf8")), f).toMatch(/<SqlVisualizer\b/);
    }
  });
});

describe("the engine opens where a share link says (real PGlite)", () => {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  it("initialStep seeks once the steps are built, onStep reports it, and the plan view carries the planner note", async () => {
    localStorage.setItem("sqlp.visual.reduceMotion", "reduce");
    const { VizViewClassic } = await import("../site/components/VizViewClassic");
    const seen: number[] = [];
    const onStep = (i: number) => seen.push(i);
    render(<MemoryRouter><VizViewClassic sql="SELECT country, COUNT(*) AS n FROM customers WHERE country <> 'USA' GROUP BY country ORDER BY n DESC LIMIT 3" initialStep={2} onStep={onStep} /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId("classic-viz").getAttribute("data-step-index")).toBe("2"), { timeout: 45_000 });
    await waitFor(() => expect(seen).toContain(2)); // passive effects flush after the commit that drew step 2
    expect(screen.getByRole("radio", { name: "How SQL defines it" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "How PostgreSQL ran it" }));
    expect(screen.getByTestId("classic-plan-note").textContent).toMatch(/reorder joins.*push filters down.*skip CTEs/);
  }, 60_000);
});
