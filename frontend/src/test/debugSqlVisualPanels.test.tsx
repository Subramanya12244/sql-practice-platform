/**
 * SQL Debug Studio panels (components/debug/sql) rendered from REAL stage runs: fixtures come from the SQL adapter over an
 * in-process PGlite with Northwind (as debugSqlAdapter.test.ts does), never hand-written rows. Each stage type renders its view
 * (join numbers, WHERE verdicts, groups, window frame highlighting after a row is selected, per-outer-row subquery table,
 * recursive iterations), the CTE graph opens a block, the unsupported panel explains itself, and the plan tree is keyboard
 * navigable.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import northwind from "../../public/data/northwind.sql?raw";
import type { SqlDb } from "../site/lib/sqlRunner";
import { handleExecutor, type Executor } from "../site/lib/visual/exec/stageRunner";
import { explainOn } from "../site/lib/visual/exec/plan";
import { SqlDebugAdapter } from "../site/lib/debug/sqlAdapter";
import type { DebugState } from "../site/lib/debug/types";
import { PlanPanel, StageDetailPanel, UnitsPanel, UnsupportedPanel } from "../site/components/debug/sql";
import { CHECKPOINTS_HEADER } from "../site/components/debug/sql/UnitsPanel";
import { PLAN_STATEMENT } from "../site/components/debug/sql/PlanPanel";

let db: PGlite;
let executor: Executor;
// jsdom's Blob has no arrayBuffer(); PGlite reads its file-system bundle with it.
Blob.prototype.arrayBuffer ??= function arrayBuffer(this: Blob) {
  return new Promise<ArrayBuffer>((resolve, reject) => { const fr = new FileReader(); fr.onload = () => resolve(fr.result as ArrayBuffer); fr.onerror = () => reject(fr.error); fr.readAsArrayBuffer(this); });
};
beforeAll(async () => {
  // jsdom has a window, so PGlite would fetch its assets; load them from disk instead (as siteClassicInteraction.test.tsx does).
  const dir = path.resolve(process.cwd(), "node_modules/@electric-sql/pglite/dist");
  const [pgliteWasmModule, initdbWasmModule, data] = await Promise.all([
    readFile(path.join(dir, "pglite.wasm")).then((b) => WebAssembly.compile(b)),
    readFile(path.join(dir, "initdb.wasm")).then((b) => WebAssembly.compile(b)),
    readFile(path.join(dir, "pglite.data")),
  ]);
  db = await PGlite.create({ pgliteWasmModule, initdbWasmModule, fsBundle: new Blob([data]) });
  await db.exec(northwind);
  executor = await handleExecutor(db as unknown as SqlDb);
}, 120_000);
afterAll(async () => { await db?.close(); });
afterEach(cleanup);

const make = () => new SqlDebugAdapter({ executor, dataset: "northwind", explain: (sql, o) => explainOn(db as unknown as SqlDb, sql, o) });
const n1 = async (sql: string) => Number(((await db.query(sql, [], { rowMode: "array" })).rows as unknown[][])[0][0]);

/** Start a real session and move to the first unit matching `pick`. */
async function stateAt(sql: string, pick: (s: DebugState["units"][number]) => boolean) {
  const a = make();
  const s0 = await a.start({ source: sql, docVersion: 1 }, new AbortController().signal);
  expect(s0.error ?? null).toBeNull();
  const i = s0.units.findIndex(pick);
  expect(i, s0.units.map((u) => u.id).join(", ")).toBeGreaterThanOrEqual(0);
  return { a, s: await a.goTo(i) };
}
const detail = (s: DebugState) => <StageDetailPanel stage={s.stage} unit={s.units[s.position]} notes={[]} />;

describe("stage list", () => {
  it("states what checkpoints are, keeps exact numbers and marks the current one", async () => {
    const { s } = await stateAt("SELECT product_name FROM products WHERE unit_price > 20", (u) => u.kind === "where");
    const onGo = vi.fn();
    render(<UnitsPanel units={s.units} position={s.position} onGo={onGo} disabled={false} />);
    expect(screen.getByText(CHECKPOINTS_HEADER)).toBeInTheDocument();
    const total = await n1("SELECT count(*) FROM products");
    const kept = await n1("SELECT count(*) FROM products WHERE unit_price > 20");
    const cur = document.querySelector('[data-current="true"]')!;
    expect(cur.textContent).toContain(`${total} in → ${kept} out`);
    expect(cur.getAttribute("aria-current")).toBe("step");
    expect(document.querySelectorAll('[data-current="true"]')).toHaveLength(1);
    // Keyboard: arrows move focus between checkpoints, Enter opens.
    (cur as HTMLButtonElement).focus();
    fireEvent.keyDown(cur, { key: "ArrowDown" });
    expect(document.activeElement).not.toBe(cur);
    fireEvent.click(document.activeElement as HTMLElement);
    expect(onGo).toHaveBeenCalledWith(s.position + 1);
  });

  it("CTE graph view: nodes open the first checkpoint of their block", async () => {
    const sql = "WITH a AS (SELECT customer_id FROM customers), b AS (SELECT customer_id, count(*) AS c FROM orders GROUP BY customer_id) SELECT * FROM a JOIN b USING (customer_id)";
    const { s } = await stateAt(sql, () => true);
    const onGo = vi.fn();
    render(<UnitsPanel units={s.units} position={0} onGo={onGo} disabled={false} />);
    fireEvent.click(screen.getByRole("button", { name: /CTE graph/ }));
    const graph = screen.getByTestId("debug-cte-graph");
    fireEvent.click(within(graph).getByRole("button", { name: /^b/ }));
    const first = s.units.findIndex((u) => u.block === "b");
    expect(onGo).toHaveBeenCalledWith(first);
    expect(within(graph).getByRole("button", { name: /main query/ }).textContent).toMatch(/reads a, b|reads b, a/);
  });
});

describe("stage detail", () => {
  it("JOIN: input counts, matched pairs, unmatched rows and NULL-extended rows", async () => {
    const on = "o.customer_id = c.customer_id AND o.freight > 100";
    const { s } = await stateAt(`SELECT c.customer_id, o.order_id FROM customers c LEFT JOIN orders o ON ${on}`, (u) => u.kind === "join");
    render(detail(s));
    const nums = screen.getByTestId("debug-join-numbers");
    const left = await n1("SELECT count(*) FROM customers");
    const pairs = await n1(`SELECT count(*) FROM customers c JOIN orders o ON ${on}`);
    const noMatch = ((await db.query(`SELECT c.customer_id FROM customers c WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE ${on})`, [], { rowMode: "array" })).rows as unknown[][]).map((r) => r[0]);
    expect(noMatch.length).toBeGreaterThan(0);
    expect(within(nums).getByText("Left input").nextSibling?.textContent).toBe(String(left));
    expect(within(nums).getByText("Matched pairs").nextSibling?.textContent).toBe(String(pairs));
    expect(within(nums).getByText("Output rows").nextSibling?.textContent).toBe(String(pairs + noMatch.length));
    expect(screen.getByText(new RegExp(`${pairs} matched pairs? \\+ ${noMatch.length} unmatched left rows? with NULLs`))).toBeInTheDocument();
    // Marked rows are exactly the shown rows whose customer had no match (independent NOT EXISTS).
    const out = screen.getByTestId("debug-join-output");
    const shown = s.stage!.output!.rows;
    const want = shown.filter((r) => noMatch.includes(r[0])).length;
    expect(want).toBeGreaterThan(0);
    expect(out.querySelectorAll('tbody tr[data-mark="nullext"]').length).toBe(want);
  });

  it("JOIN fan-out before an aggregate: prominent warning with the why", async () => {
    const { s } = await stateAt("SELECT c.customer_id, count(*) FROM customers c JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.customer_id", (u) => u.kind === "join");
    render(detail(s));
    expect(screen.getByText("Rows were multiplied before aggregation")).toBeInTheDocument();
    expect(screen.getByText(/Why:/).parentElement?.textContent).toMatch(/matched several right rows/);
  });

  it("WHERE: TRUE / FALSE / NULL split, three-valued logic note and removed rows", async () => {
    const { s } = await stateAt("SELECT company_name FROM customers WHERE region = 'BC'", (u) => u.kind === "where");
    render(detail(s));
    const nul = await n1("SELECT count(*) FROM customers WHERE (region = 'BC') IS NULL");
    expect(nul).toBeGreaterThan(0);
    const v = screen.getByTestId("debug-verdicts");
    expect(within(v).getByRole("list", { name: "Condition results" }).textContent).toContain(`NULL (removed)${nul}`);
    expect(screen.getByText("Why NULL removes rows")).toBeInTheDocument();
    expect(screen.getByTestId("debug-removed")).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: "null" }).length).toBeGreaterThan(0);
  });

  it("GROUP BY: groups formed and the key", async () => {
    const { s } = await stateAt("SELECT category_id, count(*) FROM products GROUP BY category_id", (u) => u.kind === "group");
    render(detail(s));
    const g = screen.getByTestId("debug-groups");
    expect(within(g).getByText("Groups formed").nextSibling?.textContent).toBe(String(await n1("SELECT count(DISTINCT category_id) FROM products")));
    expect(within(g).getByText("category_id")).toBeInTheDocument();
  });

  it("window: selecting a row highlights its frame (the independent query's frame size)", async () => {
    const sql = "SELECT order_id, employee_id, freight, sum(freight) OVER (PARTITION BY employee_id ORDER BY order_id) AS running FROM orders WHERE order_id < 10300";
    const { s } = await stateAt(sql, (u) => u.kind === "window");
    render(detail(s));
    const rows = screen.getByTestId("debug-window-rows");
    expect(screen.getByTestId("debug-window-summary").textContent).toMatch(/Select a row/);
    fireEvent.click(within(rows).getByRole("button", { name: "Select row 3" }));
    const rel = s.stage!.output!;
    const id = Number(rel.rows[2][0]);
    const frameSize = await n1(`SELECT n FROM (SELECT order_id, count(*) OVER (PARTITION BY employee_id ORDER BY order_id) AS n FROM orders WHERE order_id < 10300) t WHERE order_id = ${id}`);
    expect(rows.querySelectorAll('tr[data-mark="frame"]').length + 1).toBe(frameSize);
    expect(rows.querySelectorAll('tr[data-mark="selected"]')).toHaveLength(1);
    expect(screen.getByTestId("debug-window-summary").textContent).toContain(`frame holds ${frameSize} row`);
  });

  it("correlated subquery: per-outer-row table and EXISTS kept / dropped", async () => {
    const { s } = await stateAt("SELECT c.company_name FROM customers c WHERE EXISTS (SELECT 1 FROM orders o WHERE o.customer_id = c.customer_id AND o.freight > 100)", (u) => u.kind === "subquery");
    render(detail(s));
    const t = screen.getByTestId("debug-per-outer");
    expect(within(t).getAllByRole("row").length).toBeGreaterThan(1);
    expect(screen.getByTestId("debug-semi").textContent).toMatch(/semi-join/);
  });

  it("recursive CTE: iterations with running totals and the cap stated", async () => {
    const { s } = await stateAt("WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n WHERE x < 4) SELECT x FROM n", (u) => u.id.includes("recursive-iteration"));
    render(detail(s));
    const it = screen.getByTestId("debug-iterations");
    expect(within(it).getByRole("list", { name: "Rows added per iteration" }).children).toHaveLength(4);
    expect(it.textContent).toContain("= 4");
    expect(it.textContent).toMatch(/2,000 rows/);
  });

  it("unsupported / refused: a calm explanation and a way out", async () => {
    const a = make();
    const s = await a.start({ source: "DELETE FROM orders", docVersion: 1 }, new AbortController().signal);
    expect(s.error?.type).toBe("Refused");
    const onRun = vi.fn();
    render(<StageDetailPanel stage={s.stage} unit={undefined} notes={s.notes} error={s.error} source="DELETE FROM orders" onRun={onRun} />);
    expect(screen.getByTestId("debug-unsupported").textContent).toMatch(/read-only query only/);
    expect(screen.queryByRole("button", { name: /SQL Visualizer/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Run normally/ }));
    expect(onRun).toHaveBeenCalled();
    cleanup();
    render(<UnsupportedPanel error={{ type: "Unsupported", message: "No inspectable structure." }} source="SELECT 1" />);
    expect(screen.getByRole("button", { name: /Open in the SQL Visualizer/ })).toBeInTheDocument();
    expect(screen.getByText(/Use Run to see/)).toBeInTheDocument();
  });
});

describe("plan", () => {
  it("renders the real plan tree, asks before ANALYZE, and supports tree keys", async () => {
    const { a } = await stateAt("SELECT c.company_name, o.order_id FROM customers c JOIN orders o ON o.customer_id = c.customer_id WHERE o.freight > 10", () => true);
    render(<PlanPanel adapter={a} />);
    expect(screen.getByText(PLAN_STATEMENT)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Run EXPLAIN ANALYZE…" }));
    expect(screen.getByTestId("debug-plan-confirm")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("debug-plan-confirm")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show plan (EXPLAIN)" }));
    const tree = await screen.findByRole("tree", { name: "Execution plan" });
    const items = within(tree).getAllByRole("treeitem");
    expect(items.length).toBeGreaterThan(1);
    expect(screen.queryByTestId("debug-plan-mismatch")).toBeNull(); // no actual rows without ANALYZE
    const root = items[0];
    expect(root.getAttribute("aria-expanded")).toBe("true");
    root.focus();
    fireEvent.keyDown(root, { key: "ArrowLeft" });
    await waitFor(() => expect(within(tree).getAllByRole("treeitem")).toHaveLength(1));
    fireEvent.keyDown(within(tree).getAllByRole("treeitem")[0], { key: "ArrowRight" });
    await waitFor(() => expect(within(tree).getAllByRole("treeitem").length).toBe(items.length));
    fireEvent.keyDown(within(tree).getAllByRole("treeitem")[0], { key: "ArrowDown" });
    await waitFor(() => expect(within(tree).getAllByRole("treeitem")[1].getAttribute("aria-selected")).toBe("true"));
    // ANALYZE after confirmation: actual rows appear.
    fireEvent.click(screen.getByRole("button", { name: "Run EXPLAIN ANALYZE…" }));
    fireEvent.click(screen.getByRole("button", { name: "Run EXPLAIN ANALYZE" }));
    await screen.findByText(/EXPLAIN ANALYZE: this ran the query/);
    expect(within(screen.getByRole("tree")).getAllByText(/actual \d/).length).toBeGreaterThan(0);
  });
});
