// The schema tool panel (components/editorTools/SchemaTool.tsx) with a fake catalog and a fake editor API: tables, types, PK/FK
// badges, FK jump, search, Insert at the caret (one applyEdits, quoting only when required), Preview disabled before the database
// runs, views + indexes + a NULL-styled preview once it runs (the database reads are mocked: schema/liveSchema.ts).
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import SchemaTool from "../site/components/editorTools/SchemaTool";
import type { EditorCatalog } from "../site/lib/sqlEditor/catalog";
import type { EditorApi } from "../site/lib/editor/api";
import type { ToolPanelProps } from "../site/lib/editorTools/types";
import { parseIndex } from "../site/components/editorTools/schema/liveSchema";

const live = vi.hoisted(() => ({ loadLiveExtras: vi.fn(), previewRows: vi.fn() }));
vi.mock("../site/components/editorTools/schema/liveSchema", async (orig) => ({ ...(await orig<object>()), ...live }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

function catalog(source: "static" | "live"): EditorCatalog {
  return {
    version: `${source}:1`,
    source,
    tables: [
      { name: "customers", columns: [{ name: "customer_id", type: "integer" }, { name: "name", type: "text" }] },
      { name: "orders", columns: [{ name: "order_id", type: "integer" }, { name: "customer_id", type: "integer" }, { name: "select", type: "text" }, { name: "OrderTotal", type: "numeric" }] },
    ],
    foreignKeys: [{ table: "orders", columns: ["customer_id"], refTable: "customers", refColumns: ["customer_id"] }],
    primaryKeys: { customers: ["customer_id"], orders: ["order_id"] },
  };
}

function fakeApi(text: string, caret: number, withApplyEdits = true) {
  let value = text;
  const api = {
    engine: "codemirror",
    language: "sql",
    getValue: () => value,
    setValue: vi.fn((t: string) => { value = t; }),
    getSelection: () => ({ from: caret, to: caret }),
    setSelection: vi.fn(),
    getVersion: () => 3,
    applyEdits: withApplyEdits ? vi.fn((edits: { from: number; to: number; text: string }[]) => { for (const e of edits) value = value.slice(0, e.from) + e.text + value.slice(e.to); return true; }) : undefined,
  };
  return { api: api as unknown as EditorApi, raw: api, value: () => value };
}

function renderTool(over: Partial<ToolPanelProps> = {}) {
  const p: ToolPanelProps = { host: "practice", language: "sql", editorApi: null, source: "", docKey: "q-1", dataset: "northwind", catalog: catalog("static"), onClose: () => undefined, ...over };
  return render(<SchemaTool {...p} />);
}

const expand = (name: string) => fireEvent.click(within(screen.getByTestId(`schema-rel-${name}`)).getByRole("button", { expanded: false }));

describe("SchemaTool", () => {
  it("lists tables with column types and PK / FK badges from the static catalog; Preview waits for the database", () => {
    renderTool();
    expect(screen.getByText("2 tables")).toBeTruthy();
    expect(screen.getByText(/From the schema file/)).toBeTruthy();
    expand("orders");
    const orders = screen.getByTestId("schema-rel-orders");
    expect(within(orders).getByText("PK")).toBeTruthy();
    expect(within(orders).getByRole("button", { name: /Foreign key to customers.customer_id/ })).toBeTruthy();
    expect(within(orders).getByText("numeric")).toBeTruthy();
    expect(within(orders).getByText("Indexes: shown once the database is running.")).toBeTruthy();
    const preview = within(orders).getByRole("button", { name: /Preview the first 10 rows of orders/ }) as HTMLButtonElement;
    expect(preview.disabled).toBe(true);
    expect(preview.getAttribute("aria-describedby")).toBeTruthy();
    expect(live.loadLiveExtras).not.toHaveBeenCalled();
  });

  it("Insert puts the identifier at the caret as one applyEdits, quoting only when PostgreSQL requires it", () => {
    const { api, raw, value } = fakeApi("SELECT  FROM x", 7);
    renderTool({ editorApi: api });
    fireEvent.click(screen.getByRole("button", { name: "Insert orders at the caret" }));
    expect(raw.applyEdits).toHaveBeenCalledWith([{ from: 7, to: 7, text: "orders" }], 3);
    expect(raw.setSelection).toHaveBeenCalledWith(13);
    expect(value()).toBe("SELECT orders FROM x");
    expect(screen.getByRole("status").textContent).toBe("Inserted orders at the caret.");
    expand("orders");
    fireEvent.click(screen.getByRole("button", { name: "Insert column select at the caret" }));
    expect(raw.applyEdits).toHaveBeenLastCalledWith([{ from: 7, to: 7, text: "\"select\"" }], 3);
    fireEvent.click(screen.getByRole("button", { name: "Insert column OrderTotal at the caret" }));
    expect(raw.applyEdits).toHaveBeenLastCalledWith([{ from: 7, to: 7, text: "\"OrderTotal\"" }], 3);
  });

  it("falls back to one setValue when the adapter has no applyEdits", () => {
    const { api, raw } = fakeApi("SELECT * FROM ", 14, false);
    renderTool({ editorApi: api });
    fireEvent.click(screen.getByRole("button", { name: "Insert customers at the caret" }));
    expect(raw.setValue).toHaveBeenCalledTimes(1);
    expect(raw.setValue).toHaveBeenCalledWith("SELECT * FROM customers");
    expect(raw.setSelection).toHaveBeenCalledWith(23);
  });

  it("a foreign key jumps to the table it references (opened and focused)", () => {
    renderTool();
    expand("orders");
    fireEvent.click(screen.getByRole("button", { name: /Foreign key to customers.customer_id/ }));
    const header = within(screen.getByTestId("schema-rel-customers")).getAllByRole("button")[0];
    expect(header.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(header);
    expect(within(screen.getByTestId("schema-rel-customers")).getByText(/Referenced by/)).toBeTruthy();
  });

  it("searches across table and column names", () => {
    renderTool();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search tables and columns" }), { target: { value: "total" } });
    expect(screen.queryByTestId("schema-rel-customers")).toBeNull();
    const orders = screen.getByTestId("schema-rel-orders");
    expect(within(orders).getByRole("button", { name: "Insert column OrderTotal at the caret" })).toBeTruthy();
    expect(within(orders).queryByRole("button", { name: "Insert column order_id at the caret" })).toBeNull();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "nothing_here" } });
    expect(screen.getByText(/Nothing matches/)).toBeTruthy();
  });

  it("once the database runs: views, indexes, and a bounded read-only preview with NULL styling", async () => {
    live.loadLiveExtras.mockResolvedValue({
      views: [{ name: "big_orders", columns: [{ name: "order_id", type: "integer" }] }],
      indexes: { orders: [parseIndex("orders_pkey", "CREATE UNIQUE INDEX orders_pkey ON public.orders USING btree (order_id)")], customers: [] },
    });
    live.previewRows.mockResolvedValue({ columns: ["order_id", "select"], rows: [[1, null], [2, "x".repeat(60)]] });
    renderTool({ catalog: catalog("live") });
    await act(async () => { await Promise.resolve(); });
    expect(live.loadLiveExtras).toHaveBeenCalledWith("northwind");
    expect(screen.getByText("2 tables · 1 view")).toBeTruthy();
    expect(screen.getByTestId("schema-rel-big_orders").textContent).toContain("view");
    expand("orders");
    const orders = screen.getByTestId("schema-rel-orders");
    expect(within(orders).getByText("orders_pkey")).toBeTruthy();
    expect(within(orders).getByText("unique")).toBeTruthy();
    expect(within(orders).getByText("(order_id)")).toBeTruthy();
    await act(async () => { fireEvent.click(within(orders).getByRole("button", { name: /Preview the first 10 rows of orders/ })); });
    expect(live.previewRows).toHaveBeenCalledWith("northwind", "orders");
    const table = within(orders).getByTestId("schema-preview");
    expect(within(table).getByText("NULL").className).toContain("italic");
    expect(within(table).getByTitle("x".repeat(60))).toBeTruthy();
    expand("customers");
    expect(within(screen.getByTestId("schema-rel-customers")).getByText("Indexes: none.")).toBeTruthy();
  });

  it("says when indexes cannot be listed, and shows a preview error in plain words", async () => {
    live.loadLiveExtras.mockResolvedValue({ views: [], indexes: null });
    live.previewRows.mockResolvedValue({ error: "relation \"orders\" does not exist" });
    renderTool({ catalog: catalog("live") });
    await act(async () => { await Promise.resolve(); });
    expand("orders");
    const orders = screen.getByTestId("schema-rel-orders");
    expect(within(orders).getByText("Indexes: not available for this dataset.")).toBeTruthy();
    await act(async () => { fireEvent.click(within(orders).getByRole("button", { name: /Preview the first 10 rows/ })); });
    expect(within(orders).getByRole("alert").textContent).toContain("does not exist");
  });

  it("unsupported and not-yet-available states", () => {
    const { unmount } = renderTool({ language: "python" });
    expect(screen.getByText(/for SQL editors/)).toBeTruthy();
    unmount();
    const r2 = renderTool({ catalog: null });
    expect(screen.getByText(/once the practice database has started/)).toBeTruthy();
    r2.unmount();
    renderTool({ catalog: undefined });
    expect(screen.getByRole("status").textContent).toContain("Loading the schema");
  });

  it("parseIndex reads unique and the column list", () => {
    expect(parseIndex("i", "CREATE INDEX i ON public.t USING btree (a, lower(b))")).toMatchObject({ unique: false, columns: "a, lower(b)" });
    expect(parseIndex("u", "CREATE UNIQUE INDEX u ON public.t USING btree (a) WHERE (a > 0)")).toMatchObject({ unique: true, columns: "a" });
  });
});
