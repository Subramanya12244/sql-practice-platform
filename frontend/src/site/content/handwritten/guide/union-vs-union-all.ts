import { defineHandwrittenNote } from "../../../lib/dual/types";

const CS_SETUP =
  "CREATE TABLE customers (company_name text, country text);\nCREATE TABLE suppliers (company_name text, country text);\nINSERT INTO customers VALUES ('Alfreds', 'Germany'), ('Blauer See', 'Germany'), ('Bon app', 'France'), ('Unknown Co', NULL);\nINSERT INTO suppliers VALUES ('Heli', 'Germany'), ('Aux joyeux', 'France'), ('Mystery Ltd', NULL);";

/** Handwritten counterpart of content/concepts/union-vs-union-all.md (/concepts/union-vs-union-all). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:union-vs-union-all",
  sourceHash: "7330c0595c39",
  title: "UNION vs UNION ALL",
  summary: "UNION and UNION ALL stack the results of several SELECTs into one result set; UNION removes duplicate rows across the whole output, UNION ALL keeps every row, which makes it faster and the right choice whenever duplicates matter, such as counting.",
  author: "C3r",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2", notes: ["Content: passed. Both source SQL blocks verbatim; rules, dedup across branches, NULLs equal for dedup, branch parentheses, counting CTE, all six mistakes and the operator table match. Every printed and added Northwind value re-run in PGlite against the whole of public/data/northwind.sql (H2 pattern 1 checked). Directory first 3 rows, 129 rows, 91/29/9/3 counts and customer_id varchar verified; the UNION type and parenthesis error texts reproduced.", "Visual: passed. Playwright scan (e2e/dual-qa-p2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, overlap, heading order, axe contrast and console checks clean (qa/p2-visual-*.json). PDF check (dualQaPdfP2.test.ts) passed: every heading present, no out-of-page text, overlaps or blank pages. Screenshots sampled; the only hit is engine defect 7 (mid-token word splits in phone table headers and sequence lanes), which does not fail a note."] },
  sections: [
    {
      id: "big-idea",
      heading: "Stack results vertically",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "UNION / UNION ALL", md: "Stack the results of two or more `SELECT` statements into **one result set**. `UNION` **removes duplicate rows** from the combined output; `UNION ALL` **keeps every row**." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["country"], rows: [["Germany"], ["Germany"], ["France"], [null]], caption: "customers" },
            { type: "table", columns: ["country"], rows: [["Germany"], ["France"], [null]], caption: "suppliers" },
          ],
          op: "UNION (deduplicate the whole stack)",
          opLang: "sql",
          output: { type: "table", columns: ["country"], rows: [["France"], ["Germany"], [null]], tone: "result" },
          caption: "Real result of the examples below (PGlite). `UNION ALL` would return all 7 rows; `UNION` returns 3, collapsing the duplicate Germany **inside** customers and the two NULLs too.",
        },
        { type: "margin", tone: "result", md: "`UNION ALL` skips the deduplication step, so it is faster." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and the four rules",
      kicker: "2",
      layout: "wide",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "SELECT col1, col2 FROM table_a\nUNION            -- or UNION ALL\nSELECT col1, col2 FROM table_b\nORDER BY col1;   -- applies to the whole combined result",
          annotations: [
            { line: 1, note: "Output column names come from this **first** `SELECT`." },
            { line: 4, note: "One `ORDER BY`, at the end, for everything." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Branches are matched by position",
            desc: "Column 1 of the first SELECT lines up with column 1 of the second, column 2 with column 2. Names in the second branch are ignored; the output takes the first branch's names. Every branch must have the same number of columns, with compatible types.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a1", label: "branch 1, col 1", sub: "AS name ← output name", tone: "definition" },
              { id: "b1", label: "branch 2, col 1", sub: "its name is ignored" },
              { id: "o1", label: "output col 1: name", tone: "result" },
              { id: "a2", label: "branch 1, col 2", sub: "text" },
              { id: "b2", label: "branch 2, col 2", sub: "must be compatible", tone: "warning" },
              { id: "o2", label: "output col 2", tone: "result" },
            ],
            edges: [
              { from: "a1", to: "o1" },
              { from: "b1", to: "o1", label: "position 1" },
              { from: "a2", to: "o2" },
              { from: "b2", to: "o2", label: "position 2" },
            ],
          },
        },
        {
          type: "bullets", style: "check",
          items: [
            "Every `SELECT` returns the **same number of columns**.",
            "Corresponding columns have **compatible types**.",
            "Columns are matched **by position**, not by name.",
            "Output column names come from the **first** `SELECT`.",
          ],
        },
      ],
    },
    {
      id: "example",
      heading: "Worked example: one labelled contact directory",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** build one contact directory of customers, suppliers and employees, labelled by type." },
        {
          type: "code", lang: "sql",
          code: "SELECT contact_name AS name, city, country, 'Customer' AS contact_type\nFROM customers\nUNION ALL\nSELECT contact_name, city, country, 'Supplier'\nFROM suppliers\nUNION ALL\nSELECT first_name || ' ' || last_name, city, country, 'Employee'\nFROM employees\nORDER BY contact_type, name;",
          annotations: [
            { line: 1, note: "Aliases here name the output columns." },
            { line: 4, note: "A literal label per branch: where did this row come from?" },
            { line: 7, note: "Build the name so the column count and types line up." },
            { line: 9, note: "Sorts the whole directory, using first-branch names." },
          ],
        },
        { type: "table", columns: ["name", "city", "country", "contact_type"], rows: [["Alejandra Camino", "Madrid", "Spain", "Customer"], ["Alexander Feuer", "Leipzig", "Germany", "Customer"], ["Ana Trujillo", "México D.F.", "Mexico", "Customer"]], caption: "**Illustrative result** as the guide labels it. Re-running it on the site's Northwind data in PGlite gave the same first three rows (129 rows in all)." },
        { type: "callout", tone: "tip", title: "Why UNION ALL here", md: "The literal label already makes rows from different sources distinct, so deduplication would only cost time." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: dedup, ordering, counting",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "UNION = UNION ALL + deduplicate everything",
            desc: "Both operators run each query and concatenate the rows. UNION ALL stops there. UNION then removes duplicate rows across the entire combined set, including duplicates inside a single branch. Rows are duplicates only if every column matches, and NULLs count as equal for this purpose.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q1", label: "SELECT … (branch 1)", shape: "db" },
              { id: "q2", label: "SELECT … (branch 2)", shape: "db" },
              { id: "cat", label: "concatenate rows", tone: "definition" },
              { id: "all", label: "UNION ALL result", sub: "every row kept", tone: "result", shape: "pill" },
              { id: "dedup", label: "remove duplicates", sub: "whole set · NULL = NULL here", tone: "warning" },
              { id: "uni", label: "UNION result", sub: "distinct rows", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "q1", to: "cat" },
              { id: "e2", from: "q2", to: "cat" },
              { id: "e3", from: "cat", to: "all", label: "UNION ALL" },
              { id: "e4", from: "cat", to: "dedup", label: "UNION" },
              { id: "e5", from: "dedup", to: "uni" },
            ],
            steps: [
              { label: "Run every branch", show: ["q1", "q2"] },
              { label: "Concatenate", show: ["cat", "e1", "e2"] },
              { label: "UNION ALL stops here", show: ["all", "e3"] },
              { label: "UNION deduplicates the whole stack", show: ["dedup", "uni", "e4", "e5"] },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Row counts: UNION ALL vs UNION",
            lang: "sql",
            setup: CS_SETUP,
            code: "SELECT 'UNION ALL' AS op, COUNT(*) AS rows_out\nFROM (SELECT country FROM customers UNION ALL SELECT country FROM suppliers) a\nUNION ALL\nSELECT 'UNION', COUNT(*)\nFROM (SELECT country FROM customers UNION SELECT country FROM suppliers) u;",
            run: "pglite",
            output: { kind: "table", columns: ["op", "rows_out"], rows: [["UNION ALL", "7"], ["UNION", "3"]] },
            walkthrough: [
              { lines: [2, 2], md: "4 + 3 rows, untouched." },
              { lines: [5, 5], md: "Only Germany, France and one NULL survive." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Duplicates inside one branch and NULLs collapse too",
            lang: "sql",
            setup: CS_SETUP,
            code: "SELECT country FROM customers\nUNION\nSELECT country FROM suppliers\nORDER BY country NULLS LAST;",
            run: "pglite",
            output: { kind: "table", columns: ["country"], rows: [["France"], ["Germany"], [null]] },
            walkthrough: [
              { lines: [1, 1], md: "customers alone has Germany twice: `UNION` keeps one." },
              { lines: [4, 4], md: "Two NULL countries become one row: for deduplication NULLs compare as equal." },
            ],
          },
        },
        { type: "prose", md: "An `ORDER BY` at the end sorts the **final** result. To sort or limit **one branch**, wrap it in parentheses." },
        {
          type: "example",
          example: {
            title: "Sort and limit inside a branch with parentheses",
            lang: "sql",
            setup: "CREATE TABLE customers (company_name text, city text);\nCREATE TABLE suppliers (company_name text, city text);\nINSERT INTO customers VALUES ('Alfreds', 'Berlin'), ('Bon app', 'Marseille'), ('Wolski', 'Walla');\nINSERT INTO suppliers VALUES ('Heli', 'Berlin'), ('Aux joyeux', 'Paris');",
            code: "(SELECT company_name, city FROM customers ORDER BY company_name DESC LIMIT 1)\nUNION ALL\n(SELECT company_name, city FROM suppliers ORDER BY company_name LIMIT 1)\nORDER BY company_name;",
            run: "pglite",
            output: { kind: "table", columns: ["company_name", "city"], rows: [["Aux joyeux", "Paris"], ["Wolski", "Walla"]] },
            walkthrough: [
              { lines: [1, 1], md: "Last customer alphabetically. Without the parentheses, PGlite reports `syntax error at or near \"UNION\"`." },
              { lines: [4, 4], md: "The final `ORDER BY` sorts the two survivors." },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Counting across tables needs UNION ALL", md: "Identical rows from different branches must not merge, or counts break." },
        {
          type: "code", lang: "sql",
          code: "WITH entity_rows AS (\n    SELECT 'Customers' AS entity, customer_id::text AS id FROM customers\n    UNION ALL\n    SELECT 'Suppliers', supplier_id::text FROM suppliers\n    UNION ALL\n    SELECT 'Employees', employee_id::text FROM employees\n    UNION ALL\n    SELECT 'Shippers',  shipper_id::text FROM shippers\n)\nSELECT entity, COUNT(*) AS record_count\nFROM entity_rows\nGROUP BY entity\nORDER BY record_count DESC;",
          annotations: [
            { line: 2, note: "`customer_id` is `VARCHAR`; the other ids are integers. `::text` makes them type-compatible." },
            { line: 10, note: "Every stacked row must survive to be counted." },
          ],
        },
        { type: "table", columns: ["entity", "record_count"], rows: [["Customers", "91"], ["Suppliers", "29"], ["Employees", "9"], ["Shippers", "3"]], caption: "Not printed in the guide: the converter ran it on the site's Northwind data in PGlite.", tone: "result" },
        {
          type: "example",
          example: {
            title: "UNION in a counting CTE loses rows",
            lang: "sql",
            setup: "CREATE TABLE orders_1997 (customer_id text);\nCREATE TABLE orders_1998 (customer_id text);\nINSERT INTO orders_1997 VALUES ('ALFKI'), ('ALFKI'), ('BONAP');\nINSERT INTO orders_1998 VALUES ('ALFKI');",
            code: "WITH all_orders AS (\n    SELECT customer_id FROM orders_1997\n    UNION\n    SELECT customer_id FROM orders_1998\n)\nSELECT 'UNION' AS combined_with, COUNT(*) AS orders FROM all_orders\nUNION ALL\nSELECT 'UNION ALL', COUNT(*)\nFROM (SELECT customer_id FROM orders_1997\n      UNION ALL\n      SELECT customer_id FROM orders_1998) t;",
            run: "pglite",
            output: { kind: "table", columns: ["combined_with", "orders"], rows: [["UNION", "2"], ["UNION ALL", "4"]] },
            walkthrough: [
              { lines: [1, 5], md: "Three ALFKI order rows collapse into one: 4 orders are counted as 2." },
              { lines: [8, 11], md: "`UNION ALL` keeps all 4." },
            ],
          },
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "5",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "**Inconsistent label case.** Recorded on this site (Q82-Q84): one branch used `'employee'`, the others `'Customer'` and `'Supplier'`. String comparison is case-sensitive, so `WHERE contact_type = 'Employee'` silently returns nothing.",
            "**`UNION` inside a counting CTE.** Recorded on Q86: `UNION` can collapse rows and break counts. Use `UNION ALL` when every row must survive.",
            "**Wrong alias in the first branch.** Names come only from the first `SELECT`. A recorded slip: aliasing it `Name` when the spec required `Company_Name`.",
            "**Mismatched column order.** `SELECT city, country` in one branch and `SELECT country, city` in another runs without error but mixes the data.",
            "**Type mismatch.** `customer_id` (`VARCHAR`) with `supplier_id` (`INTEGER`) fails (PGlite: `UNION types character varying and integer cannot be matched`). Cast explicitly.",
            "**Missing `ORDER BY`.** The order of a union is not guaranteed without it.",
          ],
        },
        {
          type: "example",
          example: {
            title: "Swapped columns run silently; names come from branch 1",
            lang: "sql",
            setup: "CREATE TABLE customers (company_name text, city text, country text);\nCREATE TABLE suppliers (company_name text, city text, country text);\nINSERT INTO customers VALUES ('Alfreds', 'Berlin', 'Germany');\nINSERT INTO suppliers VALUES ('Heli', 'Berlin', 'Germany');",
            code: "SELECT company_name AS company, city, country FROM customers\nUNION ALL\nSELECT company_name AS supplier, country, city FROM suppliers;",
            run: "pglite",
            output: { kind: "table", columns: ["company", "city", "country"], rows: [["Alfreds", "Berlin", "Germany"], ["Heli", "Germany", "Berlin"]] },
            walkthrough: [
              { lines: [1, 1], md: "Output names: `company`, `city`, `country`." },
              { lines: [3, 3], md: "The alias `supplier` is ignored, and Heli's country lands in `city`: no error, wrong data." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "One label in the wrong case",
            lang: "sql",
            setup: "CREATE TABLE contacts (name text, contact_type text);\nINSERT INTO contacts VALUES ('Ana', 'Customer'), ('Heli', 'Supplier'), ('Nancy', 'employee');",
            code: "SELECT 'Employee' AS filter, COUNT(*) AS matches FROM contacts WHERE contact_type = 'Employee'\nUNION ALL\nSELECT 'employee', COUNT(*) FROM contacts WHERE contact_type = 'employee';",
            run: "pglite",
            output: { kind: "table", columns: ["filter", "matches"], rows: [["Employee", "0"], ["employee", "1"]] },
            walkthrough: [
              { lines: [1, 1], md: "The filter written in the style of the other labels finds nobody." },
            ],
          },
        },
      ],
    },
    {
      id: "when-to-use",
      heading: "Set operators compared",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Combining two query results",
          columns: [{ title: "Result" }, { title: "Duplicates" }],
          rows: [
            { label: "`UNION ALL`", cells: ["All rows from all queries", "Kept"], verdict: "good" },
            { label: "`UNION`", cells: ["All distinct rows", "Removed"] },
            { label: "`INTERSECT`", cells: ["Rows in both queries", "Removed (`INTERSECT ALL` keeps)"] },
            { label: "`EXCEPT`", cells: ["Rows in first, not second", "Removed (`EXCEPT ALL` keeps)"] },
            { label: "`FULL OUTER JOIN`", cells: ["Both sources side by side in columns", "n/a"] },
          ],
          note: "Default to `UNION ALL`. Switch to `UNION` only when you specifically need distinct rows, such as a unique list of countries across customers and suppliers. See also [INTERSECT and EXCEPT](/concepts/intersect-except).",
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "What is the difference between UNION and UNION ALL?",
        "What are the rules for using UNION?",
        "Does UNION remove duplicates within a single query too?",
        "How do you tell which table a row came from after a UNION?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "UNION vs UNION ALL?", md: "`UNION` removes duplicate rows across the whole output; `UNION ALL` keeps every row and is faster because it does not sort or hash to deduplicate." },
            { title: "Rules for UNION?", md: "Same number of columns, compatible types in the same positions. Output names from the first query. One `ORDER BY` at the end sorts the combined result." },
            { title: "Duplicates within a single query too?", md: "Yes. `UNION` deduplicates the entire combined result, so duplicates from the same branch collapse as well. Use `UNION ALL` to preserve them." },
            { title: "Which table did a row come from?", md: "Add a literal label column to each branch, such as `'Customer' AS contact_type`, with consistent spelling and case." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`UNION ALL` = concatenate; `UNION` = concatenate, then deduplicate everything.",
    "`UNION` also collapses duplicates inside one branch, and treats NULLs as equal.",
    "Same column count, compatible types, matched by position; names from branch 1.",
    "Default to `UNION ALL`, always when counting.",
    "One `ORDER BY` at the end; parentheses to sort or limit a branch.",
    "Label each branch with a literal, in one consistent case.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
