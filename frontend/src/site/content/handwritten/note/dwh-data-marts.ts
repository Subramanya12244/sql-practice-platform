import { defineHandwrittenNote } from "../../../lib/dual/types";

const DM_SETUP = `DROP TABLE IF EXISTS dm_mart_monthly_revenue, dm_mart_shipping, dm_order_details, dm_orders, dm_customers, dm_shippers;
CREATE TABLE dm_customers (customer_id TEXT PRIMARY KEY, country TEXT);
CREATE TABLE dm_shippers (shipper_id INT PRIMARY KEY, company_name TEXT);
CREATE TABLE dm_orders (order_id INT PRIMARY KEY, customer_id TEXT, order_date DATE, required_date DATE,
                        shipped_date DATE, ship_via INT, freight NUMERIC(10, 2));
CREATE TABLE dm_order_details (order_id INT, unit_price REAL, quantity INT, discount REAL);
INSERT INTO dm_customers VALUES ('ALFKI', 'Germany'), ('BONAP', 'France'), ('ERNSH', 'Austria'),
  ('QUICK', 'Germany'), ('SAVEA', 'USA');
INSERT INTO dm_shippers VALUES (1, 'Speedy Express'), (2, 'United Package'), (3, 'Federal Shipping');
INSERT INTO dm_orders VALUES
  (1, 'ALFKI', '1996-11-10', '1996-12-08', '1996-11-15', 1, 12.50),
  (2, 'BONAP', '1996-11-15', '1996-12-13', '1996-12-20', 2, 30.00),
  (3, 'ERNSH', '1996-12-03', '1996-12-31', '1996-12-10', 1, 40.00),
  (4, 'SAVEA', '1996-12-20', '1997-01-17', '1997-01-20', 3, 55.25),
  (5, 'QUICK', '1997-01-05', '1997-02-02', '1997-01-09', 2, 18.75),
  (6, 'ALFKI', '1997-01-18', '1997-02-15', '1997-01-25', 1,  9.80),
  (7, 'SAVEA', '1997-02-02', '1997-03-02', NULL,         3, 22.00);
INSERT INTO dm_order_details VALUES
  (1, 20.0, 10, 0), (1, 10.0, 5, 0.1), (2, 30.0, 4, 0), (3, 50.0, 10, 0.2),
  (4, 15.0, 20, 0), (4, 8.0, 10, 0.05), (5, 40.0, 5, 0), (6, 25.0, 12, 0), (7, 12.0, 10, 0.1);`;

/** Handwritten counterpart of content/notes/warehousing/dwh-data-marts.md (/notes/dwh-data-marts). Converter TD5. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dwh-data-marts",
  sourceHash: "16d4512df107",
  title: "Data marts: one subject, one team, same core",
  summary: "A data mart is a subject-focused slice of the warehouse for one team: star schemas plus pre-aggregated summaries. Build marts from the central core (dependent) so conformed dimensions keep numbers consistent, materialise heavy aggregates and refresh them after each load, and grant access per mart schema.",
  author: "TD5",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD5", notes: ["Content: passed. Read in full against dwh-data-marts.md: definition, dependent/independent/hybrid, why, conformed dimensions, materialise-and-refresh, syntax template, sales and logistics examples, Mermaid flow, exercises and interview answers present. 3 of 4 printed code blocks verbatim; annotation lines checked. All three PGlite examples re-run by HTD5 on fresh PGlite (stale 108.00 then 200.00; 776.00 / 500.00 / 365.00; six shipper rows) and rerun on the same DB without error; hand-checked arithmetic (order 4 = 376, order 7 NULL ship date not late). New MV example and its unique index are labelled as written for the sheet; GRANT correctly not run. Margin on CONCURRENTLY refusing a never-populated MV is correct. 'One customer, two marts' edges run fact to dimension (FK direction), correct.","Visual: passed (text evidence only). DOM scan clean; static clean; PDF 9 pages, 0 missing headings/code lines, 0 out-of-page/overlap/blank. Limitation: rendered appearance not inspected (no screenshots by protocol)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: each team gets a mart for its questions",
      kicker: "1",
      layout: "wide",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Data mart", md: "A **subject-oriented subset** of the warehouse for one department or use case: usually one or more **star schemas** plus **pre-aggregated summary tables**. Finance gets revenue, logistics gets shipping times, both on top of the **same warehouse**." },
        {
          type: "diagram",
          spec: {
            kind: "lanes",
            title: "Dependent, independent, hybrid",
            desc: "A dependent mart is built from the central warehouse, which is built from the sources; this is the recommended pattern. An independent mart is built directly from the sources: fast, but it creates a silo. A hybrid mart mixes both: it reads from the warehouse and also directly from a source.",
            provenance: "conceptual",
            direction: "right",
            lanes: [
              { id: "dep", label: "Dependent" },
              { id: "ind", label: "Independent" },
              { id: "hyb", label: "Hybrid" },
            ],
            nodes: [
              { id: "d0", label: "sources", lane: "dep", shape: "db" },
              { id: "d1", label: "central warehouse", lane: "dep", tone: "definition" },
              { id: "d2", label: "mart", sub: "recommended", lane: "dep", tone: "result" },
              { id: "i0", label: "sources", lane: "ind", shape: "db" },
              { id: "i1", label: "mart", sub: "fast, but a silo", lane: "ind", tone: "warning" },
              { id: "h0", label: "sources", lane: "hyb", shape: "db" },
              { id: "h1", label: "central warehouse", lane: "hyb", tone: "definition" },
              { id: "h2", label: "mart", sub: "mixes both", lane: "hyb" },
            ],
            edges: [
              { from: "d0", to: "d1" },
              { from: "d1", to: "d2" },
              { from: "i0", to: "i1" },
              { from: "h0", to: "h1" },
              { from: "h1", to: "h2" },
              { from: "h0", to: "h2", label: "direct", style: "dashed" },
            ],
          },
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: small models, clear ownership",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "Users get **small, fast, understandable** models.",
            "Security and **ownership per team** become easy to apply.",
          ],
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: shared dimensions, materialised aggregates",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "One customer, two marts",
            desc: "The sales mart's fact table and the logistics mart's fact table both reference the same conformed customer dimension from the warehouse, so customer means the same thing in sales and logistics.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "sales", label: "sales mart", tone: "result" },
              { id: "core", label: "warehouse core", tone: "definition" },
              { id: "logi", label: "logistics mart", tone: "result" },
            ],
            nodes: [
              { id: "fs", label: "sales facts", group: "sales" },
              { id: "dc", label: "dim_customer", sub: "conformed", group: "core" },
              { id: "fl", label: "shipment facts", group: "logi" },
            ],
            edges: [
              { from: "fs", to: "dc", label: "customer key" },
              { from: "fl", to: "dc", label: "customer key" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Materialise once per load",
            desc: "A load updates the warehouse facts. Then the mart's heavy aggregates are refreshed. Dashboards read the precomputed aggregate many times instead of scanning the fact table on every view.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "load", label: "load finishes", tone: "definition" },
              { id: "fact", label: "warehouse facts", shape: "db" },
              { id: "ref", label: "refresh aggregates", sub: "once per load", tone: "warning" },
              { id: "agg", label: "mart aggregate", shape: "db", tone: "result" },
              { id: "dash", label: "dashboards", sub: "read many times", shape: "actor" },
            ],
            edges: [
              { from: "load", to: "fact" },
              { from: "fact", to: "ref" },
              { from: "ref", to: "agg" },
              { from: "agg", to: "dash" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: a mart schema, a materialized view, a grant",
      kicker: "4",
      layout: "wide",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "CREATE SCHEMA mart_sales;\nCREATE MATERIALIZED VIEW mart_sales.monthly_revenue AS\nSELECT ... FROM core.fact_sales ... GROUP BY ...;\nREFRESH MATERIALIZED VIEW CONCURRENTLY mart_sales.monthly_revenue;  -- needs a unique index\nGRANT SELECT ON ALL TABLES IN SCHEMA mart_sales TO sales_analysts;",
          caption: "The printed syntax template. The `...` are placeholders, so it does not run as written.",
          annotations: [
            { line: 1, note: "One **schema per mart**.", tone: "definition" },
            { line: 2, note: "The aggregate is **stored**, not recomputed per query." },
            { line: 4, note: "Readers are **not blocked** during the refresh; it needs a unique index.", tone: "warning" },
            { line: 5, note: "Access **per mart**: one grant covers the schema's tables.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "A materialized view goes stale, then refreshes",
            lang: "sql",
            setup: "DROP TABLE IF EXISTS dm_snapshot;\nDROP MATERIALIZED VIEW IF EXISTS dm_monthly_revenue_mv;\nDROP TABLE IF EXISTS dm_fact_sales;\nCREATE TABLE dm_fact_sales (sale_id INT PRIMARY KEY, sale_date DATE, amount NUMERIC(10, 2));\nINSERT INTO dm_fact_sales VALUES (1, '1997-01-05', 200.00), (2, '1997-01-18', 300.00), (3, '1997-02-02', 108.00);\nCREATE MATERIALIZED VIEW dm_monthly_revenue_mv AS\nSELECT date_trunc('month', sale_date)::date AS month, SUM(amount) AS revenue\nFROM dm_fact_sales\nGROUP BY 1;\nCREATE UNIQUE INDEX ON dm_monthly_revenue_mv (month);\nINSERT INTO dm_fact_sales VALUES (4, '1997-02-20', 92.00);   -- a new load arrives",
            code: "CREATE TEMP TABLE dm_snapshot AS\nSELECT 'before refresh' AS state, * FROM dm_monthly_revenue_mv;\n\nREFRESH MATERIALIZED VIEW CONCURRENTLY dm_monthly_revenue_mv;\n\nSELECT * FROM dm_snapshot\nUNION ALL\nSELECT 'after refresh', * FROM dm_monthly_revenue_mv\nORDER BY state DESC, month;",
            run: "pglite",
            output: { kind: "table", columns: ["state", "month", "revenue"], rows: [["before refresh", "1997-01-01", "500.00"], ["before refresh", "1997-02-01", "108.00"], ["after refresh", "1997-01-01", "500.00"], ["after refresh", "1997-02-01", "200.00"]] },
            walkthrough: [
              { lines: [1, 2], md: "Save what the view says **now**: the setup inserted a 92.00 sale **after** the view was built, so February still shows 108.00." },
              { lines: [4, 4], md: "`CONCURRENTLY` works because the setup created a **unique index** on `month`." },
              { lines: [6, 9], md: "After the refresh, February is 108 + 92 = **200.00**." },
            ],
            outputNote: "Written for this sheet to show the printed `REFRESH ... CONCURRENTLY` line at work; run in PGlite on four made-up sales. The `GRANT` line is not run, because it needs a `sales_analysts` role.",
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: a sales mart summary",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "CREATE TEMP TABLE mart_monthly_revenue AS\nSELECT date_trunc('month', o.order_date)::date AS month,\n       c.country,\n       COUNT(DISTINCT o.order_id) AS orders,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\nFROM orders o\nJOIN customers c      ON c.customer_id = o.customer_id\nJOIN order_details od ON od.order_id = o.order_id\nGROUP BY 1, 2;\n\nSELECT month, SUM(revenue) AS revenue\nFROM mart_monthly_revenue\nGROUP BY month\nORDER BY revenue DESC\nLIMIT 3;",
          caption: "As printed: a monthly revenue summary for a sales mart.",
          annotations: [
            { line: 2, note: "Grain: **month x country**.", tone: "definition" },
            { line: 4, note: "`DISTINCT`: an order has many detail lines." },
            { line: 5, note: "Net revenue after discount." },
            { line: 11, note: "Dashboards query the **small summary**, not the fact.", tone: "result" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The sales mart on seven sample orders",
            lang: "sql",
            setup: DM_SETUP,
            code: "CREATE TEMP TABLE dm_mart_monthly_revenue AS\nSELECT date_trunc('month', o.order_date)::date AS month,\n       c.country,\n       COUNT(DISTINCT o.order_id) AS orders,\n       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 2) AS revenue\nFROM dm_orders o\nJOIN dm_customers c      ON c.customer_id = o.customer_id\nJOIN dm_order_details od ON od.order_id = o.order_id\nGROUP BY 1, 2;\n\nSELECT month, SUM(revenue) AS revenue\nFROM dm_mart_monthly_revenue\nGROUP BY month\nORDER BY revenue DESC\nLIMIT 3;",
            run: "pglite",
            output: { kind: "table", columns: ["month", "revenue"], rows: [["1996-12-01", "776.00"], ["1997-01-01", "500.00"], ["1996-11-01", "365.00"]] },
            walkthrough: [
              { lines: [1, 9], md: "One mart row per month and country. Order 4: 15 x 20 + 8 x 10 x 0.95 = 376." },
              { lines: [11, 13], md: "Roll countries up to months: December 1996 = Austria 400 + USA 376 = **776.00**." },
              { lines: [14, 15], md: "Top 3 months; February 1997 (108.00) is cut." },
            ],
            outputNote: "The query is printed in the note; table names carry a `dm_` prefix and the sample rows are made up here so it runs in PGlite.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: one core, many marts",
      kicker: "6",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Marts fed from the same core",
            desc: "The core warehouse, with conformed dimensions and facts, feeds the sales mart, the logistics mart and the HR mart. The sales mart feeds finance dashboards; the logistics mart feeds ops dashboards.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "core", label: "Core warehouse", sub: "conformed dims, facts", tone: "definition", shape: "db" },
              { id: "sales", label: "Sales mart", tone: "result" },
              { id: "logistics", label: "Logistics mart", tone: "result" },
              { id: "hr", label: "HR mart", tone: "result" },
              { id: "bi", label: "Finance dashboards", shape: "actor" },
              { id: "ops", label: "Ops dashboards", shape: "actor" },
            ],
            edges: [
              { from: "core", to: "sales" },
              { from: "core", to: "logistics" },
              { from: "core", to: "hr" },
              { from: "sales", to: "bi" },
              { from: "logistics", to: "ops" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges. Every mart is fed from the **same core**, so shared dimensions stay consistent.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a logistics mart table",
      kicker: "7",
      layout: "wide",
      covers: ["Practical example"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "CREATE TEMP TABLE mart_shipping AS\nSELECT EXTRACT(YEAR FROM o.order_date)::int AS year,\n       s.company_name AS shipper,\n       COUNT(*) AS orders,\n       COUNT(*) FILTER (WHERE o.shipped_date > o.required_date) AS late,\n       SUM(o.freight) AS freight\nFROM orders o\nJOIN shippers s ON s.shipper_id = o.ship_via\nGROUP BY 1, 2;\n\nSELECT * FROM mart_shipping ORDER BY year, shipper LIMIT 6;",
          caption: "As printed: shipping performance per shipper and year.",
          annotations: [
            { line: 2, note: "Grain: **year x shipper**.", tone: "definition" },
            { line: 5, note: "Late = shipped **after** the required date.", tone: "warning" },
          ],
        },
        {
          type: "example",
          example: {
            title: "The logistics mart on the same seven orders",
            lang: "sql",
            setup: DM_SETUP,
            code: "CREATE TEMP TABLE dm_mart_shipping AS\nSELECT EXTRACT(YEAR FROM o.order_date)::int AS year,\n       s.company_name AS shipper,\n       COUNT(*) AS orders,\n       COUNT(*) FILTER (WHERE o.shipped_date > o.required_date) AS late,\n       SUM(o.freight) AS freight\nFROM dm_orders o\nJOIN dm_shippers s ON s.shipper_id = o.ship_via\nGROUP BY 1, 2;\n\nSELECT * FROM dm_mart_shipping ORDER BY year, shipper LIMIT 6;",
            run: "pglite",
            output: { kind: "table", columns: ["year", "shipper", "orders", "late", "freight"], rows: [["1996", "Federal Shipping", "1", "1", "55.25"], ["1996", "Speedy Express", "2", "0", "52.50"], ["1996", "United Package", "1", "1", "30.00"], ["1997", "Federal Shipping", "1", "0", "22.00"], ["1997", "Speedy Express", "1", "0", "9.80"], ["1997", "United Package", "1", "0", "18.75"]] },
            walkthrough: [
              { lines: [2, 2], md: "The year comes from the **order** date: order 4 (ordered December 1996, shipped January 1997) counts in 1996." },
              { lines: [5, 5], md: "Orders 2 and 4 shipped after their required date. Order 7 has **not shipped**: `NULL > date` is NULL, so it is not counted as late." },
              { lines: [11, 11], md: "Six year-shipper rows; `LIMIT 6` keeps them all." },
            ],
            outputNote: "The query is printed in the note; table names carry a `dm_` prefix and the sample rows are made up here so it runs in PGlite.",
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes and best practices",
      kicker: "8",
      covers: ["Common mistakes", "Performance and best practices"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Mistakes",
            tone: "warning",
            blocks: [{
              type: "bullets", style: "cross",
              items: [
                "Independent marts with **their own definitions** of revenue or customer.",
                "Forgetting to **refresh** materialized views after a load.",
                "Copying the **whole warehouse** into every mart.",
              ],
            }],
          },
          right: {
            title: "Best practices",
            tone: "result",
            blocks: [{
              type: "bullets", style: "check",
              items: [
                "`REFRESH MATERIALIZED VIEW CONCURRENTLY` (PostgreSQL) to avoid blocking readers; it needs a **unique index**.",
                "Keep aggregates at a grain dashboards **actually use**.",
                "**Grant access** per mart schema.",
              ],
            }],
          },
        },
        { type: "margin", tone: "advanced", md: "PostgreSQL also refuses `CONCURRENTLY` on a materialized view that has never been populated, so the first fill is a plain `REFRESH`." },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "9",
      covers: ["Exercises", "Interview questions", "What is a data mart?", "Data mart vs data warehouse?", "How do you keep marts consistent?"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Which mart type avoids conflicting numbers?", md: "**Dependent**, because all marts share the warehouse's conformed dimensions and cleaned facts." },
            { title: "Why materialise mart aggregates?", md: "Dashboards hit them **repeatedly**; computing once per load is cheaper than scanning the fact on every view." },
            { title: "What is a data mart?", md: "A **subject-specific subset** of the warehouse, such as sales or HR, optimised for one group of users.", tone: "result" },
            { title: "Data mart versus data warehouse?", md: "The warehouse **integrates all subjects** with conformed dimensions; a mart serves **one subject** and is usually derived from it." },
            { title: "How do you keep marts consistent?", md: "Build them from the **same core** and conformed dimensions, and **define metrics once** (for example in dbt or a semantic layer).", tone: "advanced" },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Mart = subject-focused slice of the warehouse.",
    "Dependent marts come from the core; prefer them.",
    "Materialise heavy aggregates; refresh after loads.",
    "Conformed dimensions keep marts consistent.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 2, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 6 with the same nodes and edges." }],
});
