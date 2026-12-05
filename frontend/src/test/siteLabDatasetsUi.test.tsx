// Phase 6 datasets UI: /datasets index and /datasets/:slug. The real loader and the real sales dataset; usePage is a double and
// the mermaid ER diagram is replaced by a stub that prints its source (mermaid does not run in jsdom).
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { act } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { StaticRouter } from "react-router-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { DatasetDoc } from "../site/lib/lab/contract";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const page = vi.hoisted(() => ({ data: {} as Record<string, unknown>, params: {} as Record<string, string> }));
vi.mock("../site/SiteApp", () => ({ usePage: () => ({ data: page.data, params: page.params, path: "/", notFound: false, loading: false }) }));
vi.mock("../components/ErDiagram", () => ({ ErDiagram: ({ source }: { source: string }) => <pre data-testid="er-source">{source}</pre> }));

import { datasetSlugs, loadDataset, toCsv } from "../site/lib/lab/datasets/loader";
import { DatasetsPage } from "../site/pages/DatasetsPage";
import { DatasetDetailPage } from "../site/pages/DatasetDetailPage";
import { DatasetDetailRoute, DatasetsRoute, datasetDetailLoad, datasetDetailPaths, datasetsIndexLoad } from "../site/components/lab6/datasets/DatasetRoutes";
import { datasetMeta, indexEntry, totalRows } from "../site/components/lab6/datasets/meta";
import { csvFile, downloadCsv } from "../site/components/lab6/datasets/csvDownload";
import { answerColumns } from "../site/components/lab6/datasets/DatasetOutcomes";
import { relationships, schemaTables } from "../site/components/lab6/datasets/DatasetSchema";
import { PREVIEW_ROWS } from "../site/components/lab6/datasets/DatasetTableSection";
import type { PageData } from "../site/types";

let sales: DatasetDoc;
let all: DatasetDoc[];
const base = async () => ({ index: [], topics: [] }) as unknown as PageData;
const ssr = (el: React.ReactElement, at = "/") => renderToString(<StaticRouter location={at}>{el}</StaticRouter>);
const fmt = (n: number) => n.toLocaleString("en-US");
/** jsdom's Blob has no text(); FileReader reads it. */
const blobText = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsText(b); });

beforeAll(async () => {
  sales = await loadDataset("sales");
  all = await Promise.all(datasetSlugs().map((s) => loadDataset(s)));
});
beforeEach(() => {
  page.data = { index: [], topics: [] };
  page.params = {};
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Text and date cells of the first rows, as they would appear between tags. Row data must not be in the prerendered HTML. */
function rowMarkers(doc: DatasetDoc): string[] {
  return doc.tables.flatMap((t) =>
    t.rows.slice(0, PREVIEW_ROWS).flatMap((r) => r.filter((v, j) => v !== null && t.columns[j].type !== "int").map((v) => `>${String(v)}<`)),
  );
}

describe("route data", () => {
  it("prerender embeds an index entry for every dataset, client navigation does not", async () => {
    const pre = (await datasetsIndexLoad(base, true)) as PageData & { labDatasets?: unknown[] };
    expect(pre.labDatasets).toEqual(all.map(indexEntry));
    const nav = (await datasetsIndexLoad(base, false)) as PageData & { labDatasets?: unknown[] };
    expect(nav.labDatasets).toBeUndefined();
  });
  it("detail data is metadata only; an unknown slug is null (the router's 404)", async () => {
    const d = (await datasetDetailLoad(base, "sales")) as PageData & { labDataset?: ReturnType<typeof datasetMeta> };
    expect(d.labDataset).toEqual(datasetMeta(sales));
    expect(JSON.stringify(d)).not.toContain('"rows":[[');
    expect(await datasetDetailLoad(base, "no-such-dataset")).toBeNull();
    expect(await datasetDetailLoad(base, undefined)).toBeNull();
  });
  it("prerenders one detail path per dataset, none hardcoded", async () => {
    expect(await datasetDetailPaths()).toEqual(datasetSlugs().map((s) => `/datasets/${s}`));
    expect(datasetSlugs()).toContain("sales");
  });
  it("meta counts come from the rows", () => {
    const m = datasetMeta(sales);
    expect(m.tables.map((t) => t.rows)).toEqual(sales.tables.map((t) => t.rows.length));
    expect(totalRows(m)).toBe(sales.tables.reduce((n, t) => n + t.rows.length, 0));
  });
});

describe("/datasets index", () => {
  it("lists every dataset with its table count and row counts, from page data", () => {
    page.data = { ...page.data, labDatasets: all.map(indexEntry) };
    render(<MemoryRouter><DatasetsPage /></MemoryRouter>);
    const list = screen.getByTestId("dataset-list");
    for (const d of all) {
      const link = within(list).getByRole("link", { name: d.title });
      expect(link).toHaveAttribute("href", `/datasets/${d.id}`);
    }
    const salesItem = within(list).getByRole("link", { name: sales.title }).closest("li")!;
    const rows = sales.tables.reduce((n, t) => n + t.rows.length, 0);
    expect(within(salesItem).getByTestId("dataset-counts").textContent).toContain(`${sales.tables.length} tables`);
    expect(within(salesItem).getByTestId("dataset-counts").textContent).toContain(`${fmt(rows)} rows`);
    const orders = sales.tables.find((t) => t.name === "orders")!;
    expect(within(salesItem).getByRole("list", { name: `Tables in ${sales.title}` }).textContent).toContain(`orders${fmt(orders.rows.length)} rows`);
    expect(screen.getByTestId("row-count").textContent).toBe(`(${all.length} ${all.length === 1 ? "dataset" : "datasets"})`);
  });
  it("loads the list after mount when the page data has none (client navigation)", async () => {
    render(<MemoryRouter><DatasetsPage /></MemoryRouter>);
    expect(screen.getByText("Loading the datasets...")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("dataset-list")).toBeInTheDocument());
    expect(screen.getAllByTestId("dataset-counts")).toHaveLength(all.length);
  });
  it("server HTML (route element after its loader) is stable, lists the datasets and holds no row data", async () => {
    page.data = (await datasetsIndexLoad(base, true)) as unknown as Record<string, unknown>;
    const html = ssr(<DatasetsRoute />, "/datasets");
    expect(ssr(<DatasetsRoute />, "/datasets")).toBe(html);
    expect(html).not.toContain("<!--$!-->");
    expect(html).toContain("<h1");
    for (const d of all) expect(html).toContain(`href="/datasets/${d.id}"`);
    for (const m of rowMarkers(sales)) expect(html).not.toContain(m);
  });
});

describe("/datasets/:slug detail", () => {
  it("server HTML is the metadata head only: stable, no row data, no dictionary or preview yet", async () => {
    page.params = { slug: "sales" };
    page.data = (await datasetDetailLoad(base, "sales")) as unknown as Record<string, unknown>;
    const html = ssr(<DatasetDetailRoute />, "/datasets/sales");
    expect(ssr(<DatasetDetailRoute />, "/datasets/sales")).toBe(html);
    expect(html).not.toContain("<!--$!-->");
    expect(html).toContain(sales.title);
    expect(html).toContain(sales.context);
    for (const o of sales.objectives) expect(html).toContain(o);
    for (const t of sales.tables) expect(html).toContain(`href="#table-${t.name}"`);
    expect(html).toContain(`${fmt(2027)} rows`);
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain("preview-table");
    expect(html).not.toContain("data-dictionary");
    for (const m of rowMarkers(sales)) expect(html).not.toContain(m);
    // Outcome answers are values from the data too; they arrive with the body.
    expect(html).not.toContain(sales.outcomes[0].answer[0][0]);
  });

  it("hydrates the server HTML without a mismatch", async () => {
    page.params = { slug: "sales" };
    page.data = { ...page.data, labDataset: datasetMeta(sales) };
    const html = ssr(<DatasetDetailPage />, "/datasets/sales");
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.appendChild(host);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await act(async () => {
      hydrateRoot(host, <MemoryRouter initialEntries={["/datasets/sales"]}><DatasetDetailPage /></MemoryRouter>);
    });
    await waitFor(() => expect(host.querySelector('[data-testid="dataset-body"]')).not.toBeNull());
    expect(errors.mock.calls.filter((c) => /hydrat|did not match/i.test(String(c[0])))).toEqual([]);
    host.remove();
  });

  it("first load: the route element keeps the server HTML while its chunk loads, then swaps in the page (no error, no fallback)", async () => {
    page.params = { slug: "sales" };
    page.data = (await datasetDetailLoad(base, "sales")) as unknown as Record<string, unknown>;
    const html = ssr(<DatasetDetailRoute />, "/datasets/sales");
    vi.resetModules();
    const fresh = await import("../site/components/lab6/datasets/DatasetRoutes"); // chunk not preloaded, as in a fresh browser
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.appendChild(host);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await act(async () => {
      hydrateRoot(host, <MemoryRouter initialEntries={["/datasets/sales"]}><fresh.DatasetDetailRoute /></MemoryRouter>);
    });
    expect(host.querySelector("h1")?.textContent).toBe(sales.title);
    expect(host.querySelector('[data-testid="dataset-body-wait"]')).not.toBeNull();
    await waitFor(() => expect(host.querySelector('[data-testid="dataset-body"]')).not.toBeNull());
    expect(host.querySelector("h1")?.textContent).toBe(sales.title);
    expect(errors.mock.calls.map((c) => String(c[0]).slice(0, 160))).toEqual([]);
    host.remove();
  });

  it("after mount: dictionary, ER diagram source, real preview rows and outcomes", async () => {
    page.params = { slug: "sales" };
    page.data = { ...page.data, labDataset: datasetMeta(sales) };
    render(<MemoryRouter><DatasetDetailPage /></MemoryRouter>);
    await waitFor(() => expect(screen.getAllByTestId("preview-table")).toHaveLength(sales.tables.length));

    const customers = document.getElementById("table-customers")!;
    const dict = within(customers).getByRole("table", { name: /Data dictionary/ });
    const regionRow = within(dict).getByText("region_id").closest("tr")!;
    expect(within(regionRow).getByText("integer")).toBeInTheDocument();
    expect(within(regionRow).getByText("no")).toBeInTheDocument();
    expect(within(regionRow).getByText("references regions.region_id")).toBeInTheDocument();
    expect(within(dict).getAllByRole("row")).toHaveLength(sales.tables[1].columns.length + 1);
    const products = document.getElementById("table-products")!;
    expect(within(within(products).getByRole("table", { name: /Data dictionary/ })).getByText("numeric(12,2)")).toBeInTheDocument();

    const preview = within(customers).getByRole("table", { name: /First \d+ of 120 rows/ });
    const first = sales.tables[1].rows[0];
    const cells = within(within(preview).getAllByRole("row")[1]).getAllByRole("cell").map((c) => c.textContent);
    expect(cells).toEqual(first.map((v) => String(v)));
    expect(within(preview).getAllByRole("row")).toHaveLength(Math.min(PREVIEW_ROWS, 120) + 1);

    const er = screen.getByTestId("er-source").textContent!;
    expect(er).toContain("erDiagram");
    expect(er).toContain('customers ||--o{ orders : "customer_id"');
    expect(screen.getByRole("list", { name: "Foreign keys" }).textContent).toContain("order_items.product_id");

    const outcomes = screen.getAllByTestId("dataset-outcome");
    expect(outcomes).toHaveLength(sales.outcomes.length);
    const byRegion = sales.outcomes.find((o) => o.id === "revenue-by-region")!;
    const item = outcomes[sales.outcomes.indexOf(byRegion)];
    expect(within(item).getByText(byRegion.question)).toBeInTheDocument();
    expect(item.querySelector("pre code")!.textContent).toBe(byRegion.sql);
    const answer = within(item).getByRole("table", { name: "Answer" });
    expect(within(answer).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["name", "revenue"]);
    expect(within(answer).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell").map((c) => c.textContent))).toEqual(byRegion.answer);
  });

  it("client navigation without page meta loads the head too", async () => {
    page.params = { slug: "sales" };
    render(<MemoryRouter><DatasetDetailPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { level: 1, name: "Dataset" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("heading", { level: 1, name: sales.title })).toBeInTheDocument());
  });

  it("unknown slug shows a not-found state with a way back", async () => {
    page.params = { slug: "no-such-dataset" };
    render(<MemoryRouter><DatasetDetailPage /></MemoryRouter>);
    await waitFor(() => expect(screen.getByTestId("dataset-not-found")).toBeInTheDocument());
    expect(screen.getByRole("heading", { level: 1, name: "Dataset not found" })).toBeInTheDocument();
    expect(screen.getByText('ERROR: dataset "no-such-dataset" does not exist')).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All datasets" })).toHaveAttribute("href", "/datasets");
    expect(screen.getByTestId("row-count").textContent).toBe("(0 rows)");
  });
});

describe("CSV download", () => {
  it("builds the loader's CSV text under the Python file name", () => {
    const f = csvFile(sales, "orders");
    expect(f.name).toBe("sales_orders.csv");
    expect(f.text).toBe(toCsv(sales, "orders"));
    const lines = f.text.trimEnd().split("\n");
    expect(lines[0]).toBe("order_id,customer_id,order_date,status");
    expect(lines).toHaveLength(sales.tables[3].rows.length + 1);
    expect(lines[1]).toBe(sales.tables[3].rows[0].join(","));
  });

  it("downloadCsv hands a CSV Blob to a temporary link and revokes the URL", async () => {
    vi.useFakeTimers();
    const blobs: Blob[] = [];
    const revoked: string[] = [];
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe("sales_products.csv");
      expect(this.getAttribute("href")).toBe("blob:test-1");
      expect(document.body.contains(this)).toBe(true);
    });
    const f = downloadCsv(sales, "products", { createObjectURL: (b) => (blobs.push(b), "blob:test-1"), revokeObjectURL: (u) => revoked.push(u), document });
    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a[download]')).toBeNull();
    vi.runAllTimers();
    vi.useRealTimers();
    expect(revoked).toEqual(["blob:test-1"]);
    expect(blobs[0].type).toBe("text/csv;charset=utf-8");
    expect(await blobText(blobs[0])).toBe(toCsv(sales, "products"));
    expect(f.text).toBe(toCsv(sales, "products"));
  });

  it("the Download CSV button builds the right text in the browser", async () => {
    const blobs: Blob[] = [];
    Object.assign(URL, { createObjectURL: vi.fn((b: Blob) => (blobs.push(b), "blob:ui")), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    page.params = { slug: "sales" };
    page.data = { ...page.data, labDataset: datasetMeta(sales) };
    render(<MemoryRouter><DatasetDetailPage /></MemoryRouter>);
    const btn = await screen.findByRole("button", { name: "Download regions as CSV (4 rows)" });
    fireEvent.click(btn);
    expect(await blobText(blobs[0])).toBe(toCsv(sales, "regions"));
    expect(await blobText(blobs[0])).toBe("region_id,name\n1,North\n2,South\n3,East\n4,West\n");
    expect(within(document.getElementById("table-regions")!).getByRole("status").textContent).toBe("Downloaded sales_regions.csv: 4 rows, built in your browser.");
  });
});

describe("helpers", () => {
  it("answerColumns takes aliases and plain columns, labels the rest by position", () => {
    expect(answerColumns("SELECT g.name, SUM(x)::numeric(12,2) AS revenue FROM t", 2)).toEqual(["name", "revenue"]);
    expect(answerColumns("SELECT SUM(a * b) FROM t", 1)).toEqual(["column 1"]);
    expect(answerColumns("select distinct region, count(*) as n from t group by 1", 2)).toEqual(["region", "n"]);
    expect(answerColumns("SELECT COALESCE(a, ',') AS v, b FROM t", 2)).toEqual(["v", "b"]);
    // A list that does not match the answer width is never guessed.
    expect(answerColumns("SELECT a FROM t", 2)).toEqual(["column 1", "column 2"]);
  });
  it("schemaTables and relationships follow the dictionary", () => {
    const st = schemaTables(sales.tables);
    expect(st.map((t) => t.name)).toEqual(sales.tables.map((t) => t.name));
    expect(st[1].columns.find((c) => c.name === "region_id")).toEqual({ name: "region_id", type: "integer", pk: false, notNull: true, fk: { table: "regions", column: "region_id" } });
    expect(relationships(sales.tables)).toEqual([
      { from: "customers.region_id", to: "regions.region_id" },
      { from: "orders.customer_id", to: "customers.customer_id" },
      { from: "order_items.order_id", to: "orders.order_id" },
      { from: "order_items.product_id", to: "products.product_id" },
    ]);
  });
});
