/**
 * Fixture note using every block type (stage 0; Agent A may extend, never remove a block).
 * Content is real Northwind schema/SQL so the fixture is also a fair rendering test. Used by tests and the design review.
 */
import type { VisualNote } from "./types";

export const FIXTURE_NOTE: VisualNote = {
  version: 1, id: "sql:fixture-every-block", kind: "sql", subject: "sql", title: "Fixture: every block type",
  summary: "Rendering fixture covering each Visual Notes block.", difficulty: "Medium", topic: "Fixture",
  source: { datasetId: "northwind" }, tags: ["fixture"], related: [{ href: "/questions", label: "SQL questions", kind: "problem" }],
  validation: { status: "needs-review", checks: [], missing: ["fixture only"] },
  sections: [
    { id: "text", heading: "Text blocks", kicker: "1", blocks: [
      { type: "prose", md: "Revenue per line is `unit_price * quantity * (1 - discount)` from **order_details**." },
      { type: "bullets", style: "check", items: ["Join on `order_id`", "Group by customer"] },
      { type: "callout", tone: "definition", title: "Revenue", md: "Money from sold lines after discount." },
      { type: "callout", tone: "warning", md: "Use `order_details.unit_price`, not `products.unit_price`." },
      { type: "callout", tone: "result", md: "Every non-aggregated column goes in `GROUP BY`." },
      { type: "callout", tone: "advanced", md: "A window function avoids the second pass." },
      { type: "callout", tone: "tip", md: "Start from the table that holds the measure." },
      { type: "margin", md: "price at sale ≠ catalogue price", tone: "warning" },
      { type: "glossary", items: [{ term: "customer_id", md: "5-letter code, PK of customers", tag: "PK", tone: "definition" }] },
      { type: "steps", items: [{ title: "Join", md: "orders → order_details" }, { title: "Aggregate", md: "SUM per customer" }, { title: "Compare", md: "with the average", tone: "result" }] },
    ] },
    { id: "code", heading: "Code", kicker: "2", blocks: [
      { type: "code", lang: "sql", spoiler: true, code: "SELECT o.customer_id,\n       SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id\nGROUP BY o.customer_id;", annotations: [{ line: 2, note: "revenue per line, summed", tone: "definition" }, { line: 5, note: "one row per customer", tone: "result" }] },
      { type: "compare", left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT customer_id, SUM(freight)\nFROM orders;" }] }, right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT customer_id, SUM(freight)\nFROM orders\nGROUP BY customer_id;" }] }, verdict: "Aggregates need `GROUP BY` for the other columns." },
    ] },
    { id: "diagrams", heading: "Diagrams", kicker: "3", layout: "wide", blocks: [
      { type: "flow", direction: "right", nodes: [{ id: "a", label: "Customer orders", shape: "db" }, { id: "b", label: "Customer revenue", sub: "SUM per customer" }, { id: "c", label: "Average revenue", tone: "definition" }, { id: "d", label: "Compare", shape: "diamond" }, { id: "e", label: "Return customers", tone: "result", shape: "pill" }], edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "b", to: "d" }, { from: "c", to: "d", dashed: true }, { from: "d", to: "e", label: "revenue > avg" }] },
      { type: "mindmap", center: "Northwind", branches: [{ label: "Sales", tone: "definition", children: ["orders", "order_details"] }, { label: "Catalogue", children: ["products", "categories", "suppliers"] }, { label: "People", tone: "advanced", children: ["customers", "employees", "shippers"] }] },
      { type: "er", columns: "keys", focus: ["orders"], tables: [
        { name: "customers", columns: [{ name: "customer_id", type: "varchar(5)", pk: true }, { name: "company_name", type: "varchar(40)" }] },
        { name: "orders", columns: [{ name: "order_id", type: "integer", pk: true }, { name: "customer_id", type: "varchar(5)", fk: { table: "customers", column: "customer_id" } }] },
        { name: "order_details", columns: [{ name: "order_id", type: "integer", pk: true, fk: { table: "orders", column: "order_id" } }, { name: "product_id", type: "integer", pk: true }] },
      ], relations: [{ from: { table: "orders", column: "customer_id" }, to: { table: "customers", column: "customer_id" } }, { from: { table: "order_details", column: "order_id" }, to: { table: "orders", column: "order_id" } }] },
      { type: "table", columns: ["customer_id", "revenue"], rows: [["QUICK", 110277.31], ["ERNSH", 104874.98]], highlightRows: [0], totalRows: 89, caption: "Illustrative layout only (fixture)" },
      { type: "doodle", name: "database", caption: "fixture doodle" },
    ] },
    { id: "python", heading: "Python visuals", kicker: "4", blocks: [
      { type: "dataframe", name: "df", columns: ["store", "sales"], index: [0, 1, 2], rows: [["A", 10], ["B", 5], ["A", 7]], dtypes: ["object", "int64"], highlight: { cols: [1] } },
      { type: "array", name: "a", values: [[1, 2, 3], [4, 5, 6]], dtype: "int64", highlight: { axis: 0 } },
      { type: "transform", op: "df.groupby('store')['sales'].sum()", opLang: "python", inputs: [{ type: "dataframe", columns: ["store", "sales"], rows: [["A", 10], ["B", 5], ["A", 7]] }], output: { type: "dataframe", columns: ["sales"], index: ["A", "B"], rows: [[17], [5]] } },
      { type: "trace", code: "total = 0\nfor x in [2, 3]:\n    total += x", steps: [{ line: 1, vars: { total: "0" } }, { line: 3, vars: { total: "2", x: "2" } }, { line: 3, vars: { total: "5", x: "3" }, note: "loop ends" }] },
    ] },
  ],
};

/**
 * Stress fixture (Agent A, design review and renderer tests): long and awkward labels (<, &, quotes), wrapping flows, a
 * top-down flow with a back edge, the full Northwind key graph (columns copied from public/data/schema.json), 1-D / 3-D
 * arrays, NULLs and booleans, a trace that revisits a line, every doodle. Not a real note; never listed by a provider.
 */
const NW = {
  categories: { name: "categories", columns: [{ name: "category_id", type: "integer", pk: true }, { name: "category_name", type: "varchar(50)" }, { name: "description", type: "text" }] },
  suppliers: { name: "suppliers", columns: [{ name: "supplier_id", type: "integer", pk: true }, { name: "company_name", type: "varchar(100)" }, { name: "country", type: "varchar(50)" }] },
  products: { name: "products", columns: [{ name: "product_id", type: "integer", pk: true }, { name: "product_name", type: "varchar(100)" }, { name: "supplier_id", type: "integer", fk: { table: "suppliers", column: "supplier_id" } }, { name: "category_id", type: "integer", fk: { table: "categories", column: "category_id" } }, { name: "unit_price", type: "numeric(10,2)" }, { name: "discontinued", type: "boolean" }] },
  customers: { name: "customers", columns: [{ name: "customer_id", type: "varchar(10)", pk: true }, { name: "company_name", type: "varchar(100)" }, { name: "city", type: "varchar(50)" }, { name: "country", type: "varchar(50)" }] },
  employees: { name: "employees", columns: [{ name: "employee_id", type: "integer", pk: true }, { name: "last_name", type: "varchar(50)" }, { name: "first_name", type: "varchar(50)" }, { name: "title", type: "varchar(50)" }] },
  shippers: { name: "shippers", columns: [{ name: "shipper_id", type: "integer", pk: true }, { name: "company_name", type: "varchar(100)" }, { name: "phone", type: "varchar(30)" }] },
  orders: { name: "orders", columns: [{ name: "order_id", type: "integer", pk: true }, { name: "customer_id", type: "varchar(10)", fk: { table: "customers", column: "customer_id" } }, { name: "employee_id", type: "integer", fk: { table: "employees", column: "employee_id" } }, { name: "order_date", type: "date" }, { name: "ship_via", type: "integer", fk: { table: "shippers", column: "shipper_id" } }, { name: "freight", type: "numeric(10,2)" }] },
  order_details: { name: "order_details", columns: [{ name: "order_id", type: "integer", pk: true, fk: { table: "orders", column: "order_id" } }, { name: "product_id", type: "integer", pk: true, fk: { table: "products", column: "product_id" } }, { name: "unit_price", type: "numeric(10,2)" }, { name: "quantity", type: "integer" }, { name: "discount", type: "numeric(4,2)" }] },
} as const satisfies Record<string, import("./types").ErTable>;
const rel = (ft: string, fc: string, tt: string, tc: string) => ({ from: { table: ft, column: fc }, to: { table: tt, column: tc } });
const NW_RELS = [
  rel("products", "supplier_id", "suppliers", "supplier_id"), rel("products", "category_id", "categories", "category_id"),
  rel("orders", "customer_id", "customers", "customer_id"), rel("orders", "employee_id", "employees", "employee_id"),
  rel("orders", "ship_via", "shippers", "shipper_id"), rel("order_details", "order_id", "orders", "order_id"),
  rel("order_details", "product_id", "products", "product_id"),
];

export const FIXTURE_STRESS_NOTE: VisualNote = {
  version: 1, id: "sql:fixture-stress", kind: "sql", subject: "sql", title: "Fixture: rendering stress cases",
  summary: "Awkward inputs for the Visual Notes renderers.", topic: "Fixture", source: { datasetId: "northwind" }, tags: ["fixture"], related: [],
  validation: { status: "needs-review", checks: [], missing: ["fixture only"] },
  sections: [
    { id: "flows", heading: "Logical order of a query", kicker: "1", tone: "definition", layout: "wide", blocks: [
      { type: "flow", direction: "down", nodes: [{ id: "from", label: "FROM + JOIN", sub: "build the row set", shape: "db" }, { id: "where", label: "WHERE", sub: "filter rows" }, { id: "group", label: "GROUP BY", sub: "one row per group" }, { id: "having", label: "HAVING", sub: "filter groups", tone: "warning" }, { id: "select", label: "SELECT", sub: "compute columns", tone: "definition" }, { id: "order", label: "ORDER BY / LIMIT", shape: "pill", tone: "result" }], edges: [{ from: "from", to: "where" }, { from: "where", to: "group" }, { from: "group", to: "having" }, { from: "having", to: "select" }, { from: "select", to: "order" }], caption: "SQL runs clauses in this logical order, not in the order you write them." },
      { type: "margin", md: "aliases from SELECT are not visible in WHERE", tone: "warning" },
      { type: "flow", direction: "right", nodes: [{ id: "a", label: "orders & order_details", shape: "db" }, { id: "b", label: "price \"at sale\" < catalogue?", shape: "diamond", tone: "warning" }, { id: "c", label: "line revenue = unit_price × quantity × (1 − discount)" }, { id: "d", label: "SUM per customer_id", tone: "definition" }, { id: "e", label: "AVG of the customer totals", shape: "note" }, { id: "f", label: "keep customers above the average", tone: "result" }, { id: "g", label: "ORDER BY revenue DESC", shape: "pill" }], edges: [{ from: "a", to: "b" }, { from: "b", to: "c", label: "use order_details.unit_price" }, { from: "c", to: "d" }, { from: "d", to: "e" }, { from: "e", to: "f", label: "compare" }, { from: "d", to: "f", dashed: true }, { from: "f", to: "g" }] },
    ] },
    { id: "schema", heading: "Northwind keys", kicker: "2", layout: "wide", blocks: [
      { type: "er", columns: "keys", tables: Object.values(NW).map((t) => ({ ...t, columns: [...t.columns] })), relations: NW_RELS, caption: "Every crow's foot sits on the column that holds the foreign key." },
      { type: "er", columns: "all", focus: ["order_details"], tables: [{ ...NW.orders, columns: [...NW.orders.columns] }, { ...NW.order_details, columns: [...NW.order_details.columns] }, { ...NW.products, columns: [...NW.products.columns] }], relations: [rel("order_details", "order_id", "orders", "order_id"), rel("order_details", "product_id", "products", "product_id"), { from: { table: "orders", column: "freight" }, to: { table: "products", column: "unit_price" }, label: "not a key" }] },
    ] },
    { id: "data", heading: "Tables & arrays", kicker: "3", blocks: [
      { type: "table", columns: ["product_name", "unit_price", "discontinued", "note <&>"], rows: [["Chef Anton's Gumbo Mix", 21.35, true, null], ["Côte de Blaye", 263.5, false, "most expensive \"premium\" wine & more text that wraps inside its column"], ["Tofu", 23.25, false, "<b>not bold</b>"]], highlightRows: [1], highlightCols: [1], totalRows: 77 },
      { type: "dataframe", name: "sales", columns: ["region", "q1", "q2"], index: ["north", "south", "east", "west"], rows: [["N", 120.5, 98], ["S", 87, 110.25], ["E", null, 64], ["W", 45, 51]], dtypes: ["object", "float64", "int64"], highlight: { cells: [[1, 2], [2, 1]], tone: "warning" } },
      { type: "array", name: "v", values: [3, 1, 4, 1, 5, 9, 2, 6], dtype: "int64", highlight: { cells: [[2], [5]], axis: 0 } },
      { type: "array", name: "cube", values: [[[1, 2, 3], [4, 5, 6]], [[7, 8, 9], [10, 11, 12]]], dtype: "int64", highlight: { cells: [[1, 0, 2]], tone: "result" } },
      { type: "array", name: "m", values: [[0.5, 1.25, -3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18]], dtype: "float64", highlight: { axis: 1 } },
      { type: "transform", op: "a + b   # b broadcasts across the rows", opLang: "python", inputs: [{ type: "array", name: "a", values: [[1, 2, 3], [4, 5, 6]] }, { type: "array", name: "b", values: [10, 20, 30] }], output: { type: "array", name: "a + b", values: [[11, 22, 33], [14, 25, 36]] } },
    ] },
    { id: "trace", heading: "Tracing a loop", kicker: "4", tone: "advanced", blocks: [
      { type: "trace", code: "nums = [4, 7, 1]\nbest = nums[0]\nfor n in nums[1:]:\n    if n > best:  # strictly greater, so ties keep the first value\n        best = n\nprint(best)", steps: [{ line: 1, vars: { nums: "[4, 7, 1]" } }, { line: 2, vars: { nums: "[4, 7, 1]", best: "4" } }, { line: 3, vars: { nums: "[4, 7, 1]", best: "4", n: "7" } }, { line: 4, vars: { nums: "[4, 7, 1]", best: "4", n: "7" }, note: "7 > 4 is **True**" }, { line: 5, vars: { nums: "[4, 7, 1]", best: "7", n: "7" } }, { line: 3, vars: { nums: "[4, 7, 1]", best: "7", n: "1" } }, { line: 4, vars: { nums: "[4, 7, 1]", best: "7", n: "1" }, note: "1 > 7 is False, skip" }, { line: 3, vars: { nums: "[4, 7, 1]", best: "7", n: "1" }, note: "loop ends" }, { line: 3, vars: { nums: "[4, 7, 1]", best: "7", n: "1" } }, { line: 6, vars: { nums: "[4, 7, 1]", best: "7", n: "1" }, note: "prints 7" }] },
    ] },
    { id: "doodles", heading: "Doodles", kicker: "5", layout: "two-col", blocks: (["database", "table", "key", "link", "magnifier", "lightbulb", "warning", "check", "cross", "funnel", "gear", "clock", "arrow-loop", "stack", "array", "dataframe", "pipeline", "chart", "pencil", "star"] as const).map((name, i) => ({ type: "doodle" as const, name, caption: name, tone: (["graphite", "definition", "result", "warning", "advanced"] as const)[i % 5] })) },
    { id: "answer", heading: "Solution walk-through", kicker: "6", spoiler: true, blocks: [
      { type: "prose", md: "Hidden until revealed: the whole section is solution material." },
    ] },
  ],
};
