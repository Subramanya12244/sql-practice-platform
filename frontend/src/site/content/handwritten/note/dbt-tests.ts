import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/dbt/dbt-tests.md (/notes/dbt-tests). Converter TD3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:dbt-tests",
  sourceHash: "f6f51097c393",
  title: "dbt tests: queries that return the bad rows",
  summary: "A dbt data test is a SELECT that returns failing rows, so zero rows means pass: generic tests (unique, not_null, accepted_values, relationships) are attached in YAML, singular tests are .sql files, severity and thresholds turn failures into warnings, and dbt build stops bad data flowing downstream.",
  author: "TD3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTD3", notes: ["Content: passed. Four printed test queries stacked with UNION ALL on planted defects, walkthrough ranges 1-10/12-17/19-27/29-37 match; accepted_values counts per bad value; 'one order with a NULL employee' re-run by HTD3 on full northwind.sql: 1 failure, true.", "Checks: every printed code block verbatim (script diff vs sourcePath; Mermaid redrawn with same nodes/edges, listed in omittedCode); all covers headings taught; gate handwrittenNotes 154 passed (pglite/cpython outputs match); static 0 broken/0 long labels/0 crowded; PDF all headings + code lines, no out-of-page/overlap/blank; DOM 390/1280 light/dark: clean."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: a test looks for failures",
      kicker: "1",
      covers: ["Introduction", "Definition"],
      blocks: [
        { type: "callout", tone: "definition", title: "Data test", md: "A `SELECT` that returns **failing rows**. **Zero rows = pass.** Warehouses rarely enforce constraints, so tests are the safety net: a model that builds is not a model that is correct." },
        {
          type: "comparison",
          title: "Three kinds of test",
          columns: [{ title: "What it is" }, { title: "Where" }],
          rows: [
            { label: "Generic", cells: ["parameterised; built-in `unique`, `not_null`, `accepted_values`, `relationships`", "attached to columns in YAML"] },
            { label: "Singular", cells: ["a one-off query returning failing rows", "`.sql` file in `tests/`"] },
            { label: "Unit (dbt 1.8+)", cells: ["checks model **logic** against mocked inputs", "`unit_tests:` in YAML"] },
          ],
        },
      ],
    },
    {
      id: "why",
      heading: "Why it matters: catch breakage before the dashboard",
      kicker: "2",
      covers: ["Why it matters"],
      blocks: [
        { type: "prose", md: "Tests catch upstream breakage **before dashboards show wrong numbers**. With `dbt build`, a failing test stops downstream models from building on bad data." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: compile, count, judge",
      kicker: "3",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From a YAML line to pass, warn or fail",
            desc: "dbt compiles each test into a query, for example GROUP BY ... HAVING count(*) > 1 for unique. It runs it as select count(*) from the test query. A count of 0 passes. Above 0 fails, or warns when severity is warn, subject to warn_if and error_if thresholds. With store_failures the failing rows are saved to a table.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "yml", label: "test in YAML", sub: "e.g. unique", shape: "doc" },
              { id: "sql", label: "compiled query", sub: "returns bad rows", tone: "definition" },
              { id: "cnt", label: "count(*) of it", shape: "diamond" },
              { id: "pass", label: "0: pass", tone: "result" },
              { id: "fail", label: "> 0: fail or warn", sub: "severity, thresholds", tone: "warning" },
              { id: "store", label: "failures table", sub: "store_failures: true", shape: "db" },
            ],
            edges: [
              { from: "yml", to: "sql", label: "compile" },
              { from: "sql", to: "cnt", label: "wrap" },
              { from: "cnt", to: "pass", label: "0 rows" },
              { from: "cnt", to: "fail", label: "rows found" },
              { from: "fail", to: "store", label: "if configured", style: "dashed" },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax: generic tests in YAML, a singular test, commands",
      kicker: "4",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          caption: "`models/marts/schema.yml`",
          code: "version: 2\n\nmodels:\n  - name: fct_orders\n    columns:\n      - name: order_id\n        data_tests:\n          - unique\n          - not_null\n      - name: customer_id\n        data_tests:\n          - not_null\n          - relationships:\n              to: ref('dim_customers')\n              field: customer_id\n      - name: ship_via\n        data_tests:\n          - accepted_values:\n              values: [1, 2, 3]\n              quote: false\n      - name: employee_id\n        data_tests:\n          - not_null:\n              config:\n                severity: warn\n                store_failures: true",
          annotations: [
            { line: 8, note: "Primary key: `unique` + `not_null`.", tone: "definition" },
            { line: 13, note: "Every `customer_id` must exist in `dim_customers`." },
            { line: 20, note: "Numbers: do not quote them.", tone: "warning" },
            { line: 25, note: "Warn instead of fail, and keep the bad rows.", tone: "result" },
          ],
        },
        {
          type: "code", lang: "sql",
          caption: "Singular test, `tests/assert_no_negative_freight.sql`.",
          code: "select order_id, freight\nfrom {{ ref('fct_orders') }}\nwhere freight < 0",
          annotations: [{ line: 3, note: "Return the **bad** rows: negative freight.", tone: "warning" }],
        },
        {
          type: "code", lang: "text",
          code: "dbt test\ndbt test --select fct_orders\ndbt test --select test_type:generic\ndbt test --select test_type:singular\ndbt build --select fct_orders        # build, then test, then children",
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples: the four generic tests, compiled",
      kicker: "5",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "Each compiled test is wrapped the way dbt counts failures: `SELECT COUNT(*) AS failures FROM (<test>)`." },
        {
          type: "compare",
          left: {
            title: "unique on orders.order_id",
            tone: "definition",
            blocks: [{ type: "code", lang: "sql", code: "SELECT COUNT(*) AS failures\nFROM (\n  SELECT order_id AS unique_field, COUNT(*) AS n_records\n  FROM orders\n  WHERE order_id IS NOT NULL\n  GROUP BY order_id\n  HAVING COUNT(*) > 1\n) AS dbt_internal_test;" }],
          },
          right: {
            title: "not_null on employee_id",
            tone: "definition",
            blocks: [{ type: "code", lang: "sql", code: "SELECT COUNT(*) AS failures\nFROM (\n  SELECT employee_id FROM orders WHERE employee_id IS NULL\n) AS dbt_internal_test;" }, { type: "prose", md: "On the full Northwind data one order has a NULL employee, so this returns **1 failure**." }],
          },
        },
        {
          type: "compare",
          left: {
            title: "relationships: orders to customers",
            tone: "definition",
            blocks: [{ type: "code", lang: "sql", code: "SELECT COUNT(*) AS failures\nFROM (\n  SELECT o.customer_id AS from_field\n  FROM orders o\n  LEFT JOIN customers c ON c.customer_id = o.customer_id\n  WHERE o.customer_id IS NOT NULL AND c.customer_id IS NULL\n) AS dbt_internal_test;" }],
          },
          right: {
            title: "accepted_values on ship_via",
            tone: "definition",
            blocks: [{ type: "code", lang: "sql", code: "SELECT COUNT(*) AS failures\nFROM (\n  SELECT ship_via AS value_field, COUNT(*) AS n_records\n  FROM orders\n  GROUP BY ship_via\n  HAVING ship_via NOT IN (1, 2, 3)\n) AS dbt_internal_test;" }],
          },
        },
        {
          type: "example",
          example: {
            title: "All four tests on a sample with one defect each",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text PRIMARY KEY, company_name text);\nINSERT INTO customers VALUES ('VINET', 'Vins et alcools Chevalier'), ('TOMSP', 'Toms Spezialitäten'), ('VICTE', 'Victuailles en stock');\nCREATE TABLE orders (order_id int, customer_id text, employee_id int, ship_via int);\nINSERT INTO orders VALUES\n (10248, 'VINET', 5, 3),\n (10249, 'TOMSP', NULL, 1),\n (10250, 'ZZZZZ', 4, 2),\n (10251, 'VICTE', 3, 4),\n (10251, 'VICTE', 3, 4);",
            code: "SELECT 'unique' AS test, failures FROM (\n  SELECT COUNT(*) AS failures\n  FROM (\n    SELECT order_id AS unique_field, COUNT(*) AS n_records\n    FROM orders\n    WHERE order_id IS NOT NULL\n    GROUP BY order_id\n    HAVING COUNT(*) > 1\n  ) AS dbt_internal_test\n) t\nUNION ALL\nSELECT 'not_null', failures FROM (\n  SELECT COUNT(*) AS failures\n  FROM (\n    SELECT employee_id FROM orders WHERE employee_id IS NULL\n  ) AS dbt_internal_test\n) t\nUNION ALL\nSELECT 'relationships', failures FROM (\n  SELECT COUNT(*) AS failures\n  FROM (\n    SELECT o.customer_id AS from_field\n    FROM orders o\n    LEFT JOIN customers c ON c.customer_id = o.customer_id\n    WHERE o.customer_id IS NOT NULL AND c.customer_id IS NULL\n  ) AS dbt_internal_test\n) t\nUNION ALL\nSELECT 'accepted_values', failures FROM (\n  SELECT COUNT(*) AS failures\n  FROM (\n    SELECT ship_via AS value_field, COUNT(*) AS n_records\n    FROM orders\n    GROUP BY ship_via\n    HAVING ship_via NOT IN (1, 2, 3)\n  ) AS dbt_internal_test\n) t;",
            run: "pglite",
            output: { kind: "table", columns: ["test", "failures"], rows: [["unique", "1"], ["not_null", "1"], ["relationships", "1"], ["accepted_values", "1"]] },
            walkthrough: [
              { lines: [1, 10], md: "Order 10251 appears twice: one duplicated key." },
              { lines: [12, 17], md: "Order 10249 has no employee." },
              { lines: [19, 27], md: "Order 10250's customer `ZZZZZ` is not in `customers`: an orphan." },
              { lines: [29, 37], md: "`ship_via = 4` is not allowed. The count is per **bad value** (1), not per row (2)." },
            ],
            outputNote: "The four printed test queries, labelled and stacked with `UNION ALL`, on 5 orders written for this sheet with one planted defect per test.",
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: tests gate the children",
      kicker: "6",
      layout: "wide",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "dbt build: each model's tests run before its children",
            desc: "stg_orders is built, then its tests run, then fct_orders is built, then its tests run, then mart_sales. A failing error-severity test skips everything downstream.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "stg", label: "stg_orders" },
              { id: "t1", label: "tests on stg_orders", shape: "diamond" },
              { id: "fct", label: "fct_orders" },
              { id: "t2", label: "tests on fct_orders", shape: "diamond" },
              { id: "dash", label: "mart_sales", tone: "result" },
            ],
            edges: [
              { from: "stg", to: "t1" },
              { from: "t1", to: "fct" },
              { from: "fct", to: "t2" },
              { from: "t2", to: "dash" },
            ],
            caption: "The printed note's Mermaid diagram, redrawn with the same nodes and edges. An **error** on `t1` skips `fct_orders` and `mart_sales`.",
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: a custom generic test",
      kicker: "7",
      covers: ["Practical example"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Define it: tests/generic/ (or macros/)",
            tone: "definition",
            blocks: [{ type: "code", lang: "sql", code: "{% test positive_value(model, column_name) %}\nselect {{ column_name }}\nfrom {{ model }}\nwhere {{ column_name }} <= 0\n{% endtest %}", annotations: [{ line: 4, note: "Bad rows: zero or negative." }] }],
          },
          right: {
            title: "Use it in YAML",
            tone: "result",
            blocks: [{ type: "code", lang: "text", code: "      - name: order_amount\n        data_tests: [positive_value]" }, { type: "prose", md: "dbt fills `model` and `column_name` for you." }],
          },
        },
        { type: "margin", tone: "advanced", md: "`dbt_utils` and `dbt_expectations` add many more: `unique_combination_of_columns`, `expression_is_true`, ranges." },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "8",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "compare",
          left: { title: "run, then test", tone: "warning", blocks: [{ type: "prose", md: "`dbt run` then `dbt test` in production: bad data is **already published** when the test fails." }] },
          right: { title: "build", tone: "result", blocks: [{ type: "prose", md: "`dbt build` tests each node right after building it and **skips downstream** on failure." }] },
        },
        {
          type: "bullets", style: "cross",
          items: [
            "A singular test that returns **good** rows: tests must return the failures.",
            "Testing only marts: test **source keys** too, so the root cause is obvious.",
            "Numeric values in `accepted_values` without `quote: false`.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "9",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "bullets", style: "check",
          items: [
            "At minimum `unique` + `not_null` on every model's **primary key**.",
            "`where:` config or `dbt_utils` recency tests to limit expensive tests on huge tables.",
            "`store_failures` makes triage faster.",
            "Tag slow tests and run them less often.",
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "10",
      covers: [
        "Exercises",
        "Interview questions",
        "What are the four built-in generic tests?",
        "What is the difference between a generic and a singular test?",
        "How does dbt decide whether a test passed?",
        "Why use dbt build instead of run then test?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Which test catches an order whose customer was deleted?", md: "`relationships` with `to: ref('dim_customers')` and `field: customer_id`." },
            { title: "`not_null` on `employee_id` fails on one known legacy row.", md: "`severity: warn` (optionally `warn_if` / `error_if` thresholds) and `store_failures: true`, or a `where:` config, with the reason documented." },
            { title: "What must a singular test return to pass?", md: "**Zero rows.**" },
            { title: "The four built-in generic tests?", md: "`unique`, `not_null`, `accepted_values`, `relationships`." },
            { title: "Generic vs singular?", md: "Generic: a parameterised macro applied to many columns in YAML. Singular: one SQL file for one assertion." },
            { title: "How does dbt decide pass?", md: "It counts the returned rows: zero passes; otherwise fail or warn per `severity`, `error_if`, `warn_if`." },
            { title: "Why `dbt build` instead of run then test?", md: "It tests each node right after building it and skips downstream on failure." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Test = query returning failing rows; 0 rows = pass.",
    "Generic: unique, not_null, accepted_values, relationships.",
    "Singular: `.sql` files in `tests/`.",
    "`severity: warn`, `store_failures: true`, `where:` config.",
    "Custom generic tests with `{% test %}`.",
    "`dbt build` stops bad data flowing downstream.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 7, reason: "Mermaid flowchart source; redrawn natively as the build-and-test diagram in section 6 with the same nodes and edges." }],
});
