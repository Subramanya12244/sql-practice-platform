import { readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import northwind from "../../public/data/northwind.sql?raw";
import { execute, type SqlDb } from "../site/lib/sqlRunner";

/**
 * Stage 2 (agent D) host behaviour with a real PostgreSQL (PGlite): Learning | Database plan switch (S8), refusal of data-changing
 * SQL (S3) and of EXPLAIN ANALYZE for it (S4), the plan ledger, the structure tree <-> editor channel, the UNION ALL label.
 * Every number is checked against an independent query on the same database.
 */
let pg: PGlite;
const calls: string[] = [];
const batches: string[] = [];
vi.mock("../site/lib/browserDb", () => ({
  runQuery: async (sql: string) => { calls.push(sql); return execute(pg as unknown as SqlDb, sql); },
  // C's stage batch (one READ ONLY transaction, a savepoint per stage) on the same PGlite
  runStageBatch: async (items: { sql: string }[], o: Record<string, unknown>) => {
    const { runBatch } = await import("../site/lib/visual/exec/batch");
    batches.push(...items.map((i) => i.sql));
    return runBatch(pg as unknown as SqlDb, items as never, o as never);
  },
}));
vi.mock("../site/lib/queryGraph", () => ({ buildGraphs: async () => ({ ok: false, reason: "not in this test" }) }));
vi.mock("../site/components/QueryDiagram", () => ({ default: () => null }));
(globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
(Element.prototype as { scrollIntoView?: unknown }).scrollIntoView ??= () => {};

Blob.prototype.arrayBuffer ??= function arrayBuffer(this: Blob) {
  return new Promise<ArrayBuffer>((resolve, reject) => { const fr = new FileReader(); fr.onload = () => resolve(fr.result as ArrayBuffer); fr.onerror = () => reject(fr.error); fr.readAsArrayBuffer(this); });
};
beforeAll(async () => {
  const dir = path.resolve(process.cwd(), "node_modules/@electric-sql/pglite/dist");
  const [pgliteWasmModule, initdbWasmModule, data] = await Promise.all([
    readFile(path.join(dir, "pglite.wasm")).then((b) => WebAssembly.compile(b)),
    readFile(path.join(dir, "initdb.wasm")).then((b) => WebAssembly.compile(b)),
    readFile(path.join(dir, "pglite.data")),
  ]);
  pg = await PGlite.create({ pgliteWasmModule, initdbWasmModule, fsBundle: new Blob([data]) });
  await pg.exec(northwind);
}, 90_000);
beforeEach(() => {
  calls.length = 0; batches.length = 0; localStorage.clear();
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);
vi.setConfig({ testTimeout: 90_000 });


const rail = () => { const r = screen.queryByTestId("classic-step-rail"); return r ? within(r).queryAllByRole("button") : []; };
const count1 = async (sql: string) => Number((await pg.query<{ n: number }>(sql)).rows[0].n);

describe("refusal of data-changing SQL (S3, S4)", () => {
  for (const sql of ["DELETE FROM orders WHERE order_id = 10248", "WITH gone AS (DELETE FROM orders WHERE order_id = 10248 RETURNING *) SELECT count(*) FROM gone"]) {
    it(`Learning refuses, runs nothing but plain EXPLAIN, and the plan mode refuses EXPLAIN ANALYZE: ${sql.slice(0, 30)}`, async () => {
      const { VizViewClassic } = await import("../site/components/VizViewClassic");
      render(<MemoryRouter><VizViewClassic sql={sql} /></MemoryRouter>);
      await waitFor(() => expect(screen.getByTestId("classic-refusal").textContent).toMatch(/changes data/), { timeout: 30_000 });
      expect(rail()).toHaveLength(0);
      expect(screen.getByTestId("classic-viz").getAttribute("data-step-count")).toBe("0");
      expect(calls.filter((q) => !/^\s*explain\s*\(format json\)/i.test(q))).toEqual([]);
      fireEvent.click(screen.getByRole("radio", { name: "How PostgreSQL ran it" }));
      await waitFor(() => expect(screen.getByTestId("plan-estimate").textContent).toMatch(/Delete on orders|ModifyTable/));
      expect((screen.getByRole("button", { name: /EXPLAIN ANALYZE/ }) as HTMLButtonElement).disabled).toBe(true);
      expect(screen.getByText(/only for read-only queries/)).toBeTruthy();
      expect(screen.queryByTestId("plan-actual")).toBeNull();
      expect(await count1("SELECT count(*)::int AS n FROM orders WHERE order_id = 10248")).toBe(1);
    });
  }
});

describe("Learning | Database plan switch (S8)", () => {
  it("is a radio group; plan mode is the Execution plan tab with an estimate ledger; Learning comes back to the same steps", async () => {
    const { VizViewClassic } = await import("../site/components/VizViewClassic");
    render(<MemoryRouter><VizViewClassic sql="SELECT c.company_name, o.order_id FROM customers c JOIN orders o ON o.customer_id = c.customer_id WHERE c.country = 'Germany'" /></MemoryRouter>);
    await waitFor(() => expect(rail().length).toBeGreaterThan(0), { timeout: 30_000 });
    const before = rail().map((b) => b.textContent);
    const group = screen.getByRole("radiogroup", { name: /mode/i });
    expect(within(group).getByRole("radio", { name: "How SQL defines it" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.keyDown(within(group).getByRole("radio", { name: "How SQL defines it" }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: "Execution plan" }).getAttribute("aria-selected")).toBe("true");
    const ledger = await screen.findByTestId("plan-estimate");
    expect(ledger.textContent).toMatch(/Join|Scan/);
    expect(ledger.textContent).toMatch(/estimate/i);
    fireEvent.click(within(group).getByRole("radio", { name: "How SQL defines it" }));
    expect(screen.getByRole("tab", { name: "Logical steps" }).getAttribute("aria-selected")).toBe("true");
    expect(rail().map((b) => b.textContent)).toEqual(before);
  });

  it("EXPLAIN ANALYZE on a read-only query shows actual rows per loop and loops", async () => {
    const { VizViewClassic } = await import("../site/components/VizViewClassic");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<MemoryRouter><VizViewClassic sql="SELECT p.product_name FROM products p WHERE p.unit_price > (SELECT AVG(q.unit_price) FROM products q WHERE q.category_id = p.category_id)" /></MemoryRouter>);
    await waitFor(() => expect(rail().length).toBeGreaterThan(0), { timeout: 30_000 });
    fireEvent.click(screen.getByRole("radio", { name: "How PostgreSQL ran it" }));
    fireEvent.click(await screen.findByRole("button", { name: /EXPLAIN ANALYZE/ }));
    const actual = await screen.findByTestId("plan-actual", {}, { timeout: 30_000 });
    expect(actual.textContent).toMatch(/Actual rows \/ loop/);
    expect(within(actual).getAllByText(/SubPlan/).length).toBeGreaterThan(0);
    // the subplan ran once per outer product: its loop count is the number of products
    expect(actual.textContent).toContain(String(await count1("SELECT count(*)::int AS n FROM products")));
  });
});

describe("structure tree and CTE graph", () => {
  it("selecting a CTE in the tree sends its text range to the editor channel (onClause)", async () => {
    const { VizViewClassic } = await import("../site/components/VizViewClassic");
    const sql = "WITH big AS (SELECT order_id, SUM(quantity) AS q FROM order_details GROUP BY order_id), top AS (SELECT * FROM big WHERE q > (SELECT AVG(q) FROM big)) SELECT order_id, q FROM top ORDER BY q DESC, order_id";
    const onClause = vi.fn();
    render(<MemoryRouter><VizViewClassic sql={sql} onClause={onClause} /></MemoryRouter>);
    const tree = await screen.findByRole("tree", {}, { timeout: 30_000 });
    // S7: the Learning view runs on C's stages, so each CTE has its own steps, named on the rail
    expect(screen.getByTestId("classic-viz").getAttribute("data-source-pipeline")).toBe("stages");
    const names = rail().map((b) => b.textContent ?? "").join(" | ");
    expect(names).toContain("CTE big");
    expect(names).toContain("CTE top");
    expect(Number(screen.getByTestId("classic-viz").getAttribute("data-step-count"))).toBeGreaterThan(4);
    // every pipeline step has a row board in sync with the step (A's note: no blank step)
    for (let k = 0; k < rail().length; k++) {
      fireEvent.click(rail()[k]);
      await waitFor(() => expect(screen.getByTestId("rowflow").getAttribute("data-step-index")).toBe(String(k)));
      expect(screen.getByTestId("classic-tables").getAttribute("data-step-index")).toBe(String(k));
    }
    fireEvent.click(rail()[0]);
    // a treeitem is named by its own label: "CTE top" reads big, yet only one item is named after big
    expect(within(tree).getAllByRole("treeitem", { name: /big/ })).toHaveLength(1);
    fireEvent.click(within(tree).getByRole("treeitem", { name: /CTE top/ }));
    const r = onClause.mock.calls.at(-1)![0] as [number, number];
    expect(sql.slice(r[0], r[1])).toBe("SELECT * FROM big WHERE q > (SELECT AVG(q) FROM big)");
    // real CTE row count, shown in the tree
    const n = await count1("SELECT count(*)::int AS n FROM (SELECT order_id, SUM(quantity) q FROM order_details GROUP BY order_id) b WHERE q > (SELECT AVG(q) FROM (SELECT SUM(quantity) q FROM order_details GROUP BY order_id) x)");
    await waitFor(() => expect(within(tree).getByRole("treeitem", { name: /CTE top/ }).textContent).toContain(`(${n} rows)`));
    // keyboard: Down moves focus without moving the playback
    const step = screen.getByTestId("classic-viz").getAttribute("data-step-index");
    const first = within(tree).getAllByRole("treeitem")[0];
    first.focus();
    fireEvent.keyDown(first, { key: "End" });
    expect(screen.getByTestId("classic-viz").getAttribute("data-step-index")).toBe(step);
    // the Structure tab draws the dependency graph instead of mermaid
    fireEvent.click(screen.getByRole("tab", { name: "Structure" }));
    expect(screen.getByRole("group", { name: /CTE dependency graph/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /CTE top.*reads big/ })).toBeTruthy();
  });

  it("correlated subquery (C08): on its own step, the per-outer-row view shows the real category averages, labelled logical", async () => {
    const { VizViewClassic } = await import("../site/components/VizViewClassic");
    const sql = "SELECT p.product_id, p.product_name, p.category_id, p.unit_price FROM products p WHERE p.unit_price > (SELECT AVG(p2.unit_price) FROM products p2 WHERE p2.category_id = p.category_id) ORDER BY p.category_id, p.unit_price DESC";
    render(<MemoryRouter><VizViewClassic sql={sql} /></MemoryRouter>);
    await waitFor(() => expect(rail().length).toBeGreaterThan(0), { timeout: 30_000 });
    // the correlated subquery has its own step (C's subquery-eval stage), labelled as such on the rail
    const per = rail().findIndex((b) => /subquery|per row|correlated/i.test(`${b.textContent} ${b.title}`));
    expect(per, rail().map((b) => b.textContent).join(" | ")).toBeGreaterThanOrEqual(0);
    fireEvent.click(rail()[per]);
    const view = await screen.findByTestId("classic-correlated", {}, { timeout: 60_000 });
    expect(view.textContent).toMatch(/for each outer row/i);
    expect(view.textContent).not.toMatch(/runs first|evaluates it again/i);
    const avgs = (await pg.query<{ a: string }>("SELECT ROUND(AVG(unit_price), 2)::text AS a FROM products GROUP BY category_id")).rows.map((r) => r.a);
    expect(avgs.some((a) => view.textContent!.includes(a))).toBe(true);
    // every stage query C sent was read-only
    expect(batches.length).toBeGreaterThan(0);
    expect(batches.every((q) => /^\s*(SELECT|WITH|\(|VALUES|TABLE)/i.test(q))).toBe(true);
  });

  it("UNION ALL is labelled UNION ALL on the rail (D-03)", async () => {
    const { VizViewClassic } = await import("../site/components/VizViewClassic");
    render(<MemoryRouter><VizViewClassic sql="SELECT city FROM customers WHERE country = 'UK' UNION ALL SELECT city FROM suppliers WHERE country = 'UK'" /></MemoryRouter>);
    await waitFor(() => expect(rail().length).toBeGreaterThan(0), { timeout: 30_000 });
    const labels = rail().map((b) => b.textContent ?? "");
    expect(labels.some((t) => /UNION ALL$/.test(t)), labels.join(" | ")).toBe(true);
    expect(labels.some((t) => /UNION$/.test(t)), labels.join(" | ")).toBe(false);
  });
});

describe("editor caret selects the tree node (A's editorBridge)", () => {
  it("a cursor event inside a CTE marks that CTE selected; other text is ignored", async () => {
    const { VizViewClassic } = await import("../site/components/VizViewClassic");
    const { emitEditorCursor } = await import("../site/lib/sqlEditor/editorBridge");
    const sql = "WITH big AS (SELECT order_id, SUM(quantity) AS q FROM order_details GROUP BY order_id) SELECT order_id, q FROM big WHERE q > (SELECT AVG(q) FROM big) ORDER BY q DESC, order_id";
    render(<MemoryRouter><VizViewClassic sql={sql} /></MemoryRouter>);
    const tree = await screen.findByRole("tree", {}, { timeout: 30_000 });
    const item = () => within(tree).getByRole("treeitem", { name: /CTE big/ });
    emitEditorCursor({ editorId: "e", sql: `${sql};\n`, offset: sql.indexOf("SUM(quantity)"), selection: null });
    await waitFor(() => expect(item().getAttribute("aria-selected")).toBe("true"));
    emitEditorCursor({ editorId: "e", sql: "SELECT 1", offset: 3, selection: null });
    expect(item().getAttribute("aria-selected")).toBe("true");
  });
});
