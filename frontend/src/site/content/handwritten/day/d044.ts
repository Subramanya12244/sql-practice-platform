import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d044.md (Daily day 44). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d044",
  sourceHash: "7a9494b5e4e2",
  title: "Day 44: INSERT, UPDATE, DELETE and RETURNING",
  summary: "INSERT adds rows (name the columns; omitted columns get their default, a serial id or NULL), UPDATE changes values with SET expressions evaluated on the old row, DELETE removes rows, and both UPDATE and DELETE touch every row when WHERE is missing; RETURNING shows the affected rows, constraints such as NOT NULL and foreign keys reject rule-breaking changes, and the safe habit is preview with SELECT, check the count, verify.",
  author: "TC06",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX1", notes: ["lead: fixed revision walkthrough step 3 lines [12, 15] -> [12, 16] per HTC06 [minor].", "Content: passed. Read side by side with d044.md in full. All 13 printed fences found verbatim in the note; every ##/### heading in covers. The note's own pglite examples re-run in fresh PGlite 0.5.10 (PostgreSQL 18): all match the stored output exactly. Verified: shippers 1-3 phones (dataframe rows 1-3) and Example 3 rows 4-5; old prices 6.00 / 9.65 / 9.50; order 10279 has 4 lines with quantities 40, 1, 2, 3 (two deleted); 250 lines; errors reproduced word for word (not-null on shippers.company_name, INSERT has more target columns than expressions, orders_customer_id_fkey). Revision summary: category_id 9; preview 10262, 10283, 10304, 10325, 10346; 10248 has one line (quantity 9), lines_left 249.", "Visual (text evidence only): changes-requested. Diagram specs read for edge direction, labels and tones; annotation and walkthrough line numbers checked mechanically. dualQaPdfTn (daily-common-06): PDF renders and reads back, every heading present, 0 code lines missing, 0 out-of-page, 0 overlaps, 0 blank pages. dualQaStaticTn: 0 broken ids, 0 long labels, 0 crowded.", "[minor] revision-task / example \"One possible solution\" walkthrough step 3 | `lines: [12, 15]` (line 15 is blank; the counting SELECT on line 16 is not covered) | `lines: [12, 16]`", "Limitation: the lead's DOM scan (qa/tn or qa/dl daily-common-06-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast, heading order and console errors were not checked from DOM evidence. No screenshots taken (round rule).", "HX1 re-check: diff = review block plus the one walkthrough range only. Rendered code string has 16 lines; [12, 16] covers '-- (3)', DELETE, WHERE, the interior blank line 15 and the COUNT query; line 11 (separator before it) is excluded. Steps 1 and 2 ([1, 4], [6, 10]) unchanged and still right. gate handwrittenNotes day:d044 passed; static and PDF checks passed (dl-fix-1); DOM visual JSON dl-fix-1-visual-desktop/mobile.json was not present at check time (limitation, not blocking a content-only fix)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "Add rows with `INSERT ... VALUES` (one or several rows) and `INSERT ... SELECT`.",
            "Change rows with `UPDATE ... SET ... WHERE`, including expressions on the current value.",
            "Remove rows with `DELETE ... WHERE`, and explain why the `WHERE` matters.",
            "Use `RETURNING` to see the rows a statement touched, including generated ids.",
            "Work safely: preview with `SELECT`, verify afterwards, read constraint errors.",
          ],
        },
      ],
    },
    {
      id: "read-write",
      heading: "Queries read, statements write",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Queries read, statements write"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One reader, three writers",
            desc: "SELECT reads a table and changes nothing. The three DML statements write: INSERT adds new rows, UPDATE changes values in existing rows, DELETE removes rows.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "sel", label: "SELECT", sub: "reads only", tone: "result" },
              { id: "t", label: "table", shape: "db" },
              { id: "ins", label: "INSERT", sub: "adds rows", tone: "definition" },
              { id: "upd", label: "UPDATE", sub: "changes values", tone: "warning" },
              { id: "del", label: "DELETE", sub: "removes rows", tone: "warning" },
            ],
            edges: [
              { from: "t", to: "sel", label: "rows out" },
              { from: "ins", to: "t", label: "new rows" },
              { from: "upd", to: "t", label: "new values" },
              { from: "del", to: "t", label: "rows gone" },
            ],
            caption: "**DML**, data manipulation language. A mistake is not harmless: an `UPDATE` without a condition rewrites every row.",
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A transaction: all or nothing",
            desc: "In a real database a transaction groups statements. COMMIT makes all of them take effect together; ROLLBACK undoes all of them. Without a transaction, each statement is committed as soon as it succeeds. The course's browser runner wraps every run in a transaction and always rolls it back, so Northwind is never changed, and it forbids writing BEGIN, COMMIT and ROLLBACK yourself.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "b", label: "transaction starts", shape: "pill" },
              { id: "s", label: "INSERT / UPDATE / DELETE", sub: "one or more" },
              { id: "ok", label: "checked?", shape: "diamond" },
              { id: "c", label: "COMMIT", sub: "all kept", tone: "result" },
              { id: "r", label: "ROLLBACK", sub: "all undone", tone: "warning" },
            ],
            edges: [{ from: "b", to: "s" }, { from: "s", to: "ok" }, { from: "ok", to: "c", label: "yes" }, { from: "ok", to: "r", label: "no" }],
            caption: "In the course's browser runner every run ends in `ROLLBACK`, so nothing you do is saved.",
          },
        },
      ],
    },
    {
      id: "insert",
      heading: "INSERT",
      kicker: "3",
      layout: "wide",
      covers: ["INSERT"],
      blocks: [
        {
          type: "comparison",
          title: "What each column of the new row gets",
          columns: [{ title: "Value" }],
          rows: [
            { label: "named in the column list", cells: ["the value at the same **position** in `VALUES`"] },
            { label: "left out, has a default", cells: ["the default (defined in the table, day 45)"] },
            { label: "left out, `SERIAL`", cells: ["the next number from its sequence (e.g. `shipper_id`)"], verdict: "good" },
            { label: "left out, no default", cells: ["NULL"] },
            {
              label: "left out, `NOT NULL`, no default",
              cells: ["error: `null value in column \"company_name\" ... violates not-null constraint`"],
              verdict: "bad",
            },
            { label: "fewer values than columns", cells: ["error: `INSERT has more target columns than expressions`"], verdict: "bad" },
          ],
          note: "Always name the columns. Both error texts were reproduced in PGlite on the course's Northwind copy.",
        },
        {
          type: "dataframe",
          name: "shippers after Example 3",
          columns: ["shipper_id", "company_name", "phone"],
          rows: [
            [1, "Speedy Express", "(503) 555-9831"],
            [2, "United Package", "(503) 555-3199"],
            [3, "Federal Shipping", "(503) 555-9931"],
            [4, "Northern Freight", "555-0101"],
            [5, "Coastal Haulage", null],
          ],
          highlight: { rows: [3, 4], tone: "result" },
          caption: "Rows 4 and 5 (highlighted) are Example 3's `RETURNING` output; rows 1 to 3 are the existing shippers (day 31). `shipper_id` came from the sequence. Rolled back after the run.",
        },
        {
          type: "compare",
          left: {
            title: "Several rows: `VALUES (...), (...)`",
            tone: "definition",
            blocks: [{ type: "prose", md: "One statement, many rows: faster than many statements." }],
          },
          right: {
            title: "Copy rows: `INSERT ... SELECT`",
            tone: "definition",
            blocks: [{ type: "prose", md: "Replace `VALUES` with a query that may filter, transform or join, as long as its columns match the target list." }],
          },
        },
      ],
    },
    {
      id: "update",
      heading: "UPDATE",
      kicker: "4",
      layout: "wide",
      covers: ["UPDATE"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["product_id", "unit_price"], rows: [[13, "6.00"], [41, "9.65"], [45, "9.50"]] }],
          op: "SET unit_price = ROUND(unit_price * 1.10, 2)\nWHERE category_id = 8 AND unit_price < 10",
          opLang: "sql",
          output: { type: "table", columns: ["product_id", "unit_price"], rows: [[13, "6.60"], [41, "10.62"], [45, "10.45"]] },
          caption: "Example 4: old prices as stated in the lesson (checked in PGlite), new prices from its `RETURNING`. The right side of `SET` uses the current value.",
        },
        {
          type: "callout",
          tone: "warning",
          title: "No WHERE, every row",
          md: "**Without a `WHERE` clause every row is updated.** The same is true of `DELETE`. The `WHERE` works exactly as in `SELECT` (day 33).",
        },
        {
          type: "example",
          example: {
            title: "SET reads the old values: a swap",
            lang: "sql",
            setup: "CREATE TABLE pair (id INTEGER PRIMARY KEY, a INTEGER, b INTEGER);\nINSERT INTO pair VALUES (1, 1, 2), (2, 3, 4);",
            code: "UPDATE pair\nSET a = b, b = a\nRETURNING id, a, b;",
            run: "pglite",
            output: { kind: "table", columns: ["id", "a", "b"], rows: [["1", "2", "1"], ["2", "4", "3"]] },
            walkthrough: [
              {
                lines: [1, 2],
                md: "Everything right of `=` is evaluated with the row's **old** values, so `a = b, b = a` swaps the columns instead of copying one into the other.",
              },
              { lines: [3, 3], md: "`RETURNING` shows the new values (its row order is not guaranteed)." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "A forgotten WHERE",
            lang: "sql",
            setup: "CREATE TABLE products (product_id INTEGER PRIMARY KEY, unit_price NUMERIC(10, 2));\nINSERT INTO products VALUES (1, 18.00), (2, 19.00), (3, 6.00), (4, 9.50);",
            code: "UPDATE products SET unit_price = 0;\n\nSELECT COUNT(*) FILTER (WHERE unit_price = 0) AS zero_priced,\n       COUNT(*) AS all_products\nFROM products;",
            run: "pglite",
            output: { kind: "table", columns: ["zero_priced", "all_products"], rows: [["4", "4"]] },
            walkthrough: [{ lines: [1, 1], md: "No `WHERE`: the statement succeeds and changes **every** row." }, { lines: [3, 5], md: "All 4 prices are now 0." }],
          },
        },
      ],
    },
    {
      id: "delete",
      heading: "DELETE",
      kicker: "5",
      layout: "wide",
      covers: ["DELETE"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A referenced parent cannot be deleted",
            desc: "DELETE FROM customers WHERE customer_id = ALFKI fails because rows of orders still hold ALFKI in their foreign key column customer_id. PostgreSQL refuses with: update or delete on table customers violates foreign key constraint orders_customer_id_fkey on table orders. Delete the child rows first, or design the constraint differently.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "del", label: "DELETE ALFKI", sub: "from customers", tone: "warning" },
              { id: "cust", label: "customers", sub: "ALFKI", shape: "db" },
              { id: "ord", label: "orders", sub: "customer_id = ALFKI", shape: "db" },
              { id: "err", label: "refused", sub: "orders_customer_id_fkey", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "del", to: "cust" },
              { from: "ord", to: "cust", label: "FK points here" },
              { from: "cust", to: "err", label: "still referenced" },
            ],
            caption: "Error text reproduced in PGlite on the course's Northwind copy. Like `UPDATE`, `DELETE` without `WHERE` removes everything.",
          },
        },
      ],
    },
    {
      id: "returning",
      heading: "RETURNING: see what you changed",
      kicker: "6",
      layout: "wide",
      covers: ["RETURNING: see what you changed"],
      blocks: [
        {
          type: "comparison",
          title: "`RETURNING column_list` returns",
          columns: [{ title: "Rows" }],
          rows: [
            { label: "after `INSERT`", cells: ["the new rows, with generated values such as ids"] },
            { label: "after `UPDATE`", cells: ["the rows with their new values"] },
            { label: "after `DELETE`", cells: ["the removed values"] },
          ],
          note: "A PostgreSQL feature (SQL Server uses `OUTPUT`). The order of the returned rows is **not** guaranteed.",
        },
      ],
    },
    {
      id: "safe-practice",
      heading: "Safe practice",
      kicker: "7",
      layout: "wide",
      covers: ["Safe practice"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Preview, change, check, verify",
            desc: "Write the WHERE first as a SELECT and look at the rows. Change the keyword to UPDATE or DELETE. Compare the affected row count with what you expected. Verify with RETURNING or a trailing SELECT. On a real database, commit only after checking. For single-row changes, prefer a key in the WHERE.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "p", label: "SELECT ... WHERE", sub: "preview the rows" },
              { id: "c", label: "UPDATE / DELETE", sub: "same WHERE", tone: "definition" },
              { id: "n", label: "count as expected?", shape: "diamond" },
              { id: "v", label: "RETURNING / SELECT", sub: "verify", tone: "result" },
              { id: "cm", label: "COMMIT", sub: "real database only", shape: "pill" },
            ],
            edges: [{ from: "p", to: "c" }, { from: "c", to: "n" }, { from: "n", to: "v", label: "yes" }, { from: "v", to: "cm" }],
            caption: "Prefer a key in the `WHERE` (`WHERE shipper_id = 3`) so a typo cannot widen the change.",
          },
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "8",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "\"UPDATE and DELETE touch one row\"",
            tone: "warning",
            blocks: [
              {
                type: "prose",
                md: "They touch **every** row the condition matches, and every row when there is none, and report success either way. And not any value fits any column: NOT NULL, foreign keys and the constraints of day 45 reject rule-breaking changes.",
              },
            ],
          },
          right: {
            title: "Why it matters",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "Analysts and engineers who maintain reference tables, fix bad values or load new data write every day. The three statements, `RETURNING` and the safety habits make changes reviewable and reversible.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "INSERT INTO table_name (column_1, column_2)\nVALUES (value_1, value_2), (value_3, value_4)\nRETURNING column_1, column_2;\n\nINSERT INTO table_name (column_1, column_2)\nSELECT expression_1, expression_2 FROM other_table WHERE condition\nRETURNING *;\n\nUPDATE table_name\nSET column_1 = expression, column_2 = expression\nWHERE condition\nRETURNING column_1;\n\nDELETE FROM table_name\nWHERE condition\nRETURNING *;",
          caption: "As printed in the lesson.",
          annotations: [
            { line: 2, note: "several value lists" },
            { line: 6, note: "a query instead of `VALUES`" },
            { line: 10, note: "may use the old values" },
            { line: 11, note: "missing: every row" },
            { line: 15, note: "missing: every row" },
          ],
        },
        {
          type: "comparison",
          title: "Parts",
          columns: [{ title: "Meaning" }],
          rows: [
            { label: "`INSERT INTO t (cols) VALUES (...)`", cells: ["new row; omitted columns get their default or NULL"] },
            { label: "`INSERT INTO t (cols) SELECT ...`", cells: ["new rows copied or computed from a query"] },
            { label: "`SET col = expr`", cells: ["new value; `expr` may use the old values of the row"] },
            { label: "`WHERE`", cells: ["which rows to change or delete; missing means all rows"], verdict: "bad" },
            { label: "`RETURNING cols`", cells: ["the affected rows after the change (PostgreSQL)"] },
          ],
        },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: insert one row, defaults",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Insert one row and read back its id", "Example 2: Defaults for the columns you leave out"],
      blocks: [
        {
          type: "prose",
          md: "In the course's browser runner every example is rolled back, and each statement ends by returning rows, as the runner requires.",
        },
        {
          type: "code",
          lang: "sql",
          code: "INSERT INTO shippers (company_name, phone)\nVALUES ('Northern Freight', '555-0101')\nRETURNING shipper_id, company_name, phone;",
          caption: "Example 1: `shipper_id` is generated, so it is not named.",
          annotations: [{ line: 1, note: "columns named" }, { line: 2, note: "values in the same order" }, { line: 3, note: "read back the generated id" }],
        },
        {
          type: "code",
          lang: "text",
          code: "shipper_id | company_name | phone\n4 | Northern Freight | 555-0101",
          caption: "Output shown in the lesson (re-run in PGlite on the course's Northwind copy: same). Three shippers exist, so the new one is 4.",
        },
        {
          type: "code",
          lang: "sql",
          code: "INSERT INTO products (product_name, category_id, unit_price)\nVALUES ('Test Tea', 1, 12.50)\nRETURNING product_id, product_name, category_id, unit_price, units_in_stock, discontinued;",
          caption: "Example 2: only three columns supplied.",
          annotations: [{ line: 1, note: "the rest take their defaults" }, { line: 3, note: "show the defaults" }],
        },
        {
          type: "code",
          lang: "text",
          code: "product_id | product_name | category_id | unit_price | units_in_stock | discontinued\n78 | Test Tea | 1 | 12.50 | 0 | false",
          caption: "Output shown in the lesson (re-run: same). Stock and discontinued come from the table's defaults (0 and false).",
        },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: several rows, UPDATE with an expression",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Several rows, and INSERT with SELECT", "Example 4: UPDATE with an expression and a condition"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "INSERT INTO shippers (company_name, phone)\nVALUES ('Northern Freight', '555-0101'),\n       ('Coastal Haulage', NULL)\nRETURNING shipper_id, company_name, phone;",
          caption: "Example 3: two value lists, the second with an explicit NULL.",
          annotations: [{ line: 3, note: "phone explicitly NULL" }],
        },
        {
          type: "code",
          lang: "text",
          code: "shipper_id | company_name | phone\n4 | Northern Freight | 555-0101\n5 | Coastal Haulage | NULL",
          caption: "Output shown in the lesson (re-run: same). `INSERT INTO shippers (company_name, phone) SELECT company_name || ' (backup)', phone FROM shippers WHERE shipper_id <= 2` would copy rows instead.",
        },
        {
          type: "code",
          lang: "sql",
          code: "UPDATE products\nSET unit_price = ROUND(unit_price * 1.10, 2)\nWHERE category_id = 8 AND unit_price < 10\nRETURNING product_id, product_name, unit_price;",
          caption: "Example 4: plus ten percent in category 8 below 10.",
          annotations: [{ line: 2, note: "uses the current value" }, { line: 3, note: "picks 3 of 77 products" }],
        },
        {
          type: "code",
          lang: "text",
          code: "product_id | product_name | unit_price\n13 | Konbu | 6.60\n41 | Jack's New England Clam Chowder | 10.62\n45 | Rogede sild | 10.45",
          caption: "Output shown in the lesson (re-run: same). Old prices 6.00, 9.65, 9.50.",
        },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: two columns at once, DELETE then verify",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 5: Several columns in one UPDATE", "Example 6: DELETE, then verify with a SELECT"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "UPDATE products\nSET discontinued = true, units_in_stock = 0\nWHERE product_id IN (1, 2)\nRETURNING product_id, product_name, discontinued, units_in_stock;",
          caption: "Example 5: retire two products.",
          annotations: [{ line: 2, note: "comma-separated `SET` list" }, { line: 3, note: "exactly the intended keys" }],
        },
        {
          type: "code",
          lang: "text",
          code: "product_id | product_name | discontinued | units_in_stock\n1 | Chai | true | 0\n2 | Chang | true | 0",
          caption: "Output shown in the lesson (re-run: same).",
        },
        {
          type: "code",
          lang: "sql",
          code: "DELETE FROM order_details\nWHERE order_id = 10279 AND quantity < 3;\n\nSELECT COUNT(*) AS lines_left FROM order_details;",
          caption: "Example 6: delete the small lines of order 10279, then count.",
          annotations: [{ line: 2, note: "quantities 1 and 2: two of its four lines" }, { line: 4, note: "same transaction: sees the delete" }],
        },
        {
          type: "code",
          lang: "text",
          code: "lines_left\n248",
          caption: "Output shown in the lesson (re-run: same). 250 - 2 = 248. The same `DELETE` on `orders` would be refused: lines still reference the order.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        {
          type: "comparison",
          title: "Where DML appears",
          columns: [{ title: "Statement" }, { title: "Practice" }],
          rows: [
            {
              label: "Loading reference data",
              cells: ["`INSERT` (Examples 1 to 3)", "multi-row `INSERT` or `INSERT ... SELECT` from a staging table"],
            },
            {
              label: "Corrections and business changes",
              cells: ["`UPDATE ... WHERE` (Examples 4, 5)", "review the affected rows with `SELECT` first: change control"],
            },
            { label: "Cleaning up", cells: ["`DELETE` with a precise `WHERE` (Example 6)", "foreign keys prevent orphaned data"] },
            { label: "Audit and feedback", cells: ["`RETURNING`", "the generated id, and a log of exactly which rows changed"] },
          ],
        },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      layout: "wide",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "Wrong",
            tone: "warning",
            blocks: [
              {
                type: "bullets",
                style: "cross",
                items: [
                  "`UPDATE products SET unit_price = 0` with no `WHERE`.",
                  "Values in a different order than the columns.",
                  "A `NOT NULL` column left out: `violates not-null constraint`.",
                  "Fewer values than columns: `INSERT has more target columns than expressions`.",
                  "Deleting a referenced parent: `violates foreign key constraint`.",
                  "Inserting `shipper_id` by hand, colliding with the sequence later.",
                  "Relying on the order of `RETURNING` rows.",
                ],
              },
            ],
          },
          right: {
            title: "Right",
            tone: "result",
            blocks: [
              {
                type: "bullets",
                style: "check",
                items: [
                  "Write the `WHERE` first; test it as a `SELECT`.",
                  "Name the columns; match the order.",
                  "Supply every required column.",
                  "One value per named column.",
                  "Delete or move the child rows first.",
                  "Let the database generate ids.",
                  "Sort with a `SELECT` if order matters.",
                ],
              },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "INSERT", md: "`INSERT INTO t (cols) VALUES (...)`; `INSERT ... SELECT`" },
            { term: "UPDATE / DELETE", md: "`UPDATE t SET c = expr WHERE cond`; `DELETE FROM t WHERE cond`; no `WHERE` means every row" },
            { term: "RETURNING", md: "shows new ids and changed rows" },
            { term: "Habit", md: "preview, count, verify" },
          ],
        },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 45 preview",
      kicker: "15",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Statement 1", md: "Insert a category `Snacks` with a description; return its generated id." },
            {
              title: "Statement 2",
              md: "Raise by 5 percent, rounded to two decimals, the `freight` of orders shipped via carrier 3 that are not yet shipped; return `order_id` and the new `freight`.",
            },
            { title: "Statement 3", md: "Delete the lines of order 10248 with quantity above 5; return the count of lines left in `order_details`." },
            { title: "Check", md: "New category id 9. Before (2) and (3), run the same `WHERE` as a `SELECT`." },
          ],
        },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1)\nINSERT INTO categories (category_name, description)\nVALUES ('Snacks', 'Crisps and nuts')\nRETURNING category_id;\n\n-- (2) preview first: SELECT order_id, freight FROM orders WHERE ship_via = 3 AND shipped_date IS NULL;\nUPDATE orders\nSET freight = ROUND(freight * 1.05, 2)\nWHERE ship_via = 3 AND shipped_date IS NULL\nRETURNING order_id, freight;\n\n-- (3)\nDELETE FROM order_details\nWHERE order_id = 10248 AND quantity > 5;\n\nSELECT COUNT(*) AS lines_left FROM order_details;",
            run: "none",
            output: {
              kind: "text",
              text: "statement 1: category_id 9\nstatement 2: the preview returns 5 orders (10262, 10283, 10304, 10325, 10346)\nstatement 3: the preview returns 1 line (quantity 9); lines_left 249",
            },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of PGlite runs against the course's Northwind copy, each in a fresh copy; the description text is an example.",
            walkthrough: [
              { lines: [1, 4], md: "Name the columns; `RETURNING` reads the new id." },
              { lines: [6, 10], md: "Preview with the same `WHERE`, then update; `ROUND(..., 2)` keeps two decimals." },
              { lines: [12, 16], md: "Delete, then count in the same run." },
            ],
          },
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 45 (CREATE TABLE and constraints, checkpoint)",
          md: "Which rules should a table enforce so that a shipper without a name, or a negative price, could never be stored?",
        },
      ],
    },
  ],
  takeaways: [
    "`INSERT` adds rows (name the columns), `UPDATE` changes values, `DELETE` removes rows.",
    "`UPDATE` and `DELETE` without `WHERE` affect every row.",
    "Omitted columns get defaults or NULL; `SERIAL` columns generate their own ids.",
    "`RETURNING` returns the affected rows; their order is not guaranteed.",
    "Constraints (NOT NULL, foreign keys) reject changes that break the rules.",
    "Preview with `SELECT`, check the count, verify afterwards.",
  ],
});
