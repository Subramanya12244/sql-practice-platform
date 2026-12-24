import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d042.md (Daily day 42). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d042",
  sourceHash: "664ce7542008",
  title: "Day 42: Self joins, cross joins and multi-table joins",
  summary: "A self join puts the same table in a query twice under two aliases (employees and their managers, or pairs of rows where a.id < b.id removes self pairs and mirrored duplicates), a CROSS JOIN pairs every row of one table with every row of another (rows multiply), a chain of N tables needs N-1 join conditions with the grain checked after each step, and once an outer join appears, a later inner join on the optional table removes the unmatched rows again.",
  author: "TC06",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC06", notes: ["Content: passed. Read side by side with d042.md in full. All 14 printed fences found verbatim in the note; every ##/### heading in covers. The note's own pglite examples re-run in fresh PGlite 0.5.10 (PostgreSQL 18): all match the stored output exactly. Verified on public/data/northwind.sql: 179 / 88 (<>) / 44 (<) city pairs over 91 customers; Davolio reports_to 2; Example 5 chain without LIMIT returns 99 of 100 orders, order 10347 has NULL employee_id (converter's source note is correct and labelled); LEFT then inner chain gives 250 rows, 89 customers. Revision summary: q1 9 rows, NULL manager only for Fuller; q2 15 pairs, Davolio | Dodsworth first, 6 Sales Representatives; q3 the 6 listed lines. Diagrams: edge directions follow the lookup (e -> reports_to -> m) and the manager -> report hierarchy matches Example 1; 9 nodes max.", "Visual (text evidence only): passed. Diagram specs read for edge direction, labels and tones; annotation and walkthrough line numbers checked mechanically. dualQaPdfTn (daily-common-06): PDF renders and reads back, every heading present, 0 code lines missing, 0 out-of-page, 0 overlaps, 0 blank pages. dualQaStaticTn: 0 broken ids, 0 long labels, 0 crowded.", "Limitation: the lead's DOM scan (qa/tn or qa/dl daily-common-06-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast, heading order and console errors were not checked from DOM evidence. No screenshots taken (round rule)."] },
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
            "Join a table to itself with two aliases, for example employees and their managers.",
            "Build pairs of rows from one table without self pairs or mirrored duplicates.",
            "Use `CROSS JOIN` for every combination of two tables, and predict its row count.",
            "Chain three or more tables with several `JOIN ... ON` clauses and trace which key links which table.",
            "Explain why join order matters once outer and inner joins are mixed.",
          ],
        },
      ],
    },
    {
      id: "self-join",
      heading: "Self join: one table, two roles",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Self join: one table, two roles"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Self join",
          md: "An ordinary join in which the **same table appears twice** under different aliases. In `employees`, `reports_to` holds the `employee_id` of the manager, so each row points at another row of the same table.",
        },
        {
          type: "code",
          lang: "sql",
          code: "FROM employees e JOIN employees m ON e.reports_to = m.employee_id",
          caption: "`e` plays the employee, `m` plays the manager.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Two copies of one card file",
            desc: "The alias e walks through the employees. For each row it takes the reports_to number and looks up the row with that employee_id in the second copy, alias m. Davolio's reports_to is 2, which finds Fuller. Fuller's reports_to is NULL, so an inner self join finds no partner and drops him; a LEFT JOIN keeps him with a NULL manager.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "e", label: "employees e", sub: "the employee", tone: "definition", shape: "db" },
              { id: "rt", label: "e.reports_to", sub: "e.g. Davolio: 2" },
              { id: "m", label: "employees m", sub: "the manager", tone: "definition", shape: "db" },
              { id: "hit", label: "manager found", sub: "Davolio: Fuller", tone: "result", shape: "pill" },
              { id: "miss", label: "Fuller: NULL", sub: "no partner", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "e", to: "rt", label: "take the number" },
              { from: "rt", to: "m", label: "= m.employee_id" },
              { from: "m", to: "hit", label: "inner or left" },
              { from: "rt", to: "miss", label: "NULL never matches", style: "dashed" },
            ],
            caption: "Aliases are mandatory: without them the two copies cannot be told apart. Inner self join drops the top of the hierarchy (day 40); `LEFT JOIN` keeps it (day 41).",
          },
        },
      ],
    },
    {
      id: "pairs",
      heading: "Self join for pairs",
      kicker: "3",
      layout: "wide",
      covers: ["Self join for pairs"],
      blocks: [
        {
          type: "prose",
          md: "A self join also compares rows of one table with each other: customers in the same city, employees with the same title. The condition says what the pair shares: `a.city = b.city`. Alone it has two flaws, and `a.customer_id < b.customer_id` removes both.",
        },
        {
          type: "comparison",
          title: "Customers joined on the same city (Northwind)",
          columns: [{ title: "Result rows" }, { title: "What is in it" }],
          rows: [
            { label: "`a.city = b.city`", cells: ["179", "91 self pairs (AROUT with AROUT) + 88 ordered pairs"], verdict: "bad" },
            { label: "`... AND a.id <> b.id`", cells: ["88", "each pair twice: AROUT-BSBEV and BSBEV-AROUT"], verdict: "bad" },
            { label: "`... AND a.id < b.id`", cells: ["44", "each distinct pair once"], verdict: "good" },
          ],
          note: "Counts as given in the lesson, re-checked in PGlite on the course's Northwind copy (179 rows, 91 self pairs, 44 pairs); 88 = 179 - 91. A row never satisfies `<` against itself, and of two rows only one order satisfies it.",
        },
        {
          type: "example",
          example: {
            title: "Self pairs and mirror pairs on six rows",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id VARCHAR(5) PRIMARY KEY, city TEXT);\nINSERT INTO customers VALUES ('A', 'London'), ('B', 'London'), ('C', 'London'), ('D', 'Paris'), ('E', 'Paris'), ('F', 'Rome');",
            code: "SELECT 'a.city = b.city' AS join_condition, COUNT(*) AS result_rows\nFROM customers a JOIN customers b ON a.city = b.city\nUNION ALL\nSELECT '... AND a.id <> b.id', COUNT(*)\nFROM customers a JOIN customers b ON a.city = b.city AND a.customer_id <> b.customer_id\nUNION ALL\nSELECT '... AND a.id < b.id', COUNT(*)\nFROM customers a JOIN customers b ON a.city = b.city AND a.customer_id < b.customer_id;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["join_condition", "result_rows"],
              rows: [["a.city = b.city", "14"], ["... AND a.id <> b.id", "8"], ["... AND a.id < b.id", "4"]],
            },
            walkthrough: [
              { lines: [1, 2], md: "Same city only: London has 3 customers (3 x 3 = 9 rows), Paris 2 (4), Rome 1 (1): 14." },
              { lines: [3, 5], md: "`<>` removes the 6 self pairs but keeps both orders of every pair: 8." },
              { lines: [6, 8], md: "`<` keeps one order per pair: 3 London pairs + 1 Paris pair = 4, which is n x (n - 1) / 2 per city." },
            ],
          },
        },
      ],
    },
    {
      id: "cross-join",
      heading: "CROSS JOIN: every combination",
      kicker: "4",
      layout: "wide",
      covers: ["CROSS JOIN: every combination"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "8 categories x 3 shippers",
            desc: "A cross join has no join condition. Each of the 8 category rows is paired with each of the 3 shipper rows, so the result has 8 times 3, 24 rows: the Cartesian product.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "cat", label: "categories", sub: "8 rows", shape: "db" },
              { id: "x", label: "CROSS JOIN", sub: "no ON", tone: "definition", shape: "diamond" },
              { id: "sh", label: "shippers", sub: "3 rows", shape: "db" },
              { id: "res", label: "24 rows", sub: "every pair", tone: "result", shape: "pill" },
            ],
            edges: [{ from: "cat", to: "x" }, { from: "sh", to: "x" }, { from: "x", to: "res", label: "8 x 3" }],
            caption: "Rows of A times rows of B. On purpose: a complete grid to compare with real data. By accident (a forgotten `ON` between two big tables): millions of rows.",
          },
        },
        {
          type: "comparison",
          title: "Two spellings, one result",
          columns: [{ title: "Written" }, { title: "Note" }],
          rows: [
            { label: "`FROM a CROSS JOIN b`", cells: ["preferred", "the intention is visible"], verdict: "good" },
            { label: "`FROM a, b` (no `WHERE`)", cells: ["same rows in PostgreSQL", "reads like a forgotten condition"], verdict: "neutral" },
          ],
        },
      ],
    },
    {
      id: "chains",
      heading: "Joining three or more tables",
      kicker: "5",
      layout: "wide",
      covers: ["Joining three or more tables"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "FROM orders o\nJOIN customers c  ON c.customer_id = o.customer_id\nJOIN employees e  ON e.employee_id = o.employee_id\nJOIN shippers sh  ON sh.shipper_id = o.ship_via",
          caption: "From the lesson: each `JOIN` adds one table and one `ON` to a table already present.",
          annotations: [
            { line: 1, note: "start: one row per order" },
            { line: 2, note: "new table + its link" },
            { line: 3, note: "new table + its link" },
            { line: 4, note: "4 tables, 3 conditions" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Plan the path along foreign keys",
            desc: "A join result is itself a table, so another table can be joined to it. Each JOIN brings one new table and one ON condition that links it to a table already present. For N tables you need N minus 1 conditions. Joining orders to order_details changes the grain to one row per order line.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "od", label: "order_details", sub: "one row per line", shape: "db" },
              { id: "o", label: "orders", sub: "one row per order", shape: "db" },
              { id: "c", label: "customers", sub: "one per customer", shape: "db" },
              { id: "grain", label: "grain: order line", sub: "what one row means", tone: "warning", shape: "note" },
            ],
            edges: [
              { from: "od", to: "o", label: "od.order_id = o.order_id" },
              { from: "o", to: "c", label: "o.customer_id" },
              { from: "od", to: "grain", label: "after this join", style: "dashed" },
            ],
            caption: "N tables need N-1 join conditions. Add one table at a time and check the row count: a missing condition turns that step into a cross join.",
          },
        },
        { type: "margin", md: "Day 40's row multiplication applies to the whole chain: add the tables you need and no more.", tone: "warning" },
      ],
    },
    {
      id: "join-order",
      heading: "Join order",
      kicker: "6",
      layout: "wide",
      covers: ["Join order"],
      blocks: [
        {
          type: "comparison",
          title: "Does the written order matter?",
          columns: [{ title: "Answer" }],
          rows: [
            { label: "inner joins only", cells: ["no: the database may start from any table, same rows"], verdict: "good" },
            { label: "outer join, then inner join", cells: ["yes: each join works on the previous result"], verdict: "bad" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "customers LEFT JOIN orders, then JOIN order_details",
            desc: "Customers FISSA and PARIS have no orders, so after the left join their order_id is NULL. The following inner join needs od.order_id = o.order_id, which is unknown for NULL, so it removes them: 252 rows become 250 and 91 customers become 89. Making the second join a LEFT JOIN keeps them.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "c", label: "customers", sub: "91 rows", shape: "db" },
              { id: "l", label: "LEFT JOIN orders", sub: "FISSA, PARIS: NULL", tone: "definition" },
              { id: "inner", label: "JOIN order_details", sub: "NULL = id: unknown", tone: "warning" },
              { id: "left", label: "LEFT JOIN order_details", sub: "keeps NULL rows", tone: "result" },
              { id: "r1", label: "250 rows", sub: "89 customers", tone: "warning", shape: "pill" },
              { id: "r2", label: "252 rows", sub: "91 customers", tone: "result", shape: "pill" },
            ],
            edges: [{ from: "c", to: "l" }, { from: "l", to: "inner" }, { from: "l", to: "left" }, { from: "inner", to: "r1" }, { from: "left", to: "r2" }],
            caption: "The query started as a left join and ended as an inner join. When a chain must keep unmatched rows, make every join after the first outer join a `LEFT JOIN` too. Counts: Example 6 and a PGlite re-run with the last join inner.",
          },
        },
        {
          type: "example",
          example: {
            title: "The second join decides who survives",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id VARCHAR(5) PRIMARY KEY);\nCREATE TABLE orders (order_id INTEGER PRIMARY KEY, customer_id VARCHAR(5));\nCREATE TABLE order_details (order_id INTEGER, product_id INTEGER);\nINSERT INTO customers VALUES ('A'), ('B'), ('C');\nINSERT INTO orders VALUES (1, 'A'), (2, 'A'), (3, 'B');\nINSERT INTO order_details VALUES (1, 10), (2, 11), (3, 10);",
            code: "SELECT 'LEFT, then JOIN' AS chain, COUNT(DISTINCT c.customer_id) AS customers\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nJOIN order_details od ON od.order_id = o.order_id\nUNION ALL\nSELECT 'LEFT, then LEFT', COUNT(DISTINCT c.customer_id)\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nLEFT JOIN order_details od ON od.order_id = o.order_id;",
            run: "pglite",
            output: { kind: "table", columns: ["chain", "customers"], rows: [["LEFT, then JOIN", "2"], ["LEFT, then LEFT", "3"]] },
            walkthrough: [
              {
                lines: [1, 4],
                md: "`LEFT JOIN` keeps C with NULL order columns; the inner `JOIN` then needs `od.order_id = NULL`, which is unknown, so C goes: 2 customers.",
              },
              { lines: [5, 9], md: "Both joins left: C survives with NULLs: 3 customers." },
            ],
          },
        },
      ],
    },
    {
      id: "misconception-why",
      heading: "Common misconception, and why it matters",
      kicker: "7",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        {
          type: "compare",
          left: {
            title: "\"More joins are more complete\"",
            tone: "warning",
            blocks: [
              {
                type: "prose",
                md: "Each join can **add** rows (one-to-many), **remove** rows (inner), or both. A six-table query is only as trustworthy as each link. And a self join needs no special keyword: it is a normal join with aliases.",
              },
            ],
          },
          right: {
            title: "Why it matters",
            tone: "result",
            blocks: [
              {
                type: "prose",
                md: "Hierarchies (staff and managers, parent categories), comparisons inside one table (duplicates, pairs, before and after) and star-shaped reports (an order with customer, employee and shipper) are everyday joins of exactly these kinds.",
              },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "-- self join\nSELECT e.last_name AS employee, m.last_name AS manager\nFROM employees e\nLEFT JOIN employees m ON e.reports_to = m.employee_id;\n\n-- pairs without self-pairs or duplicates\nFROM customers a\nJOIN customers b ON a.city = b.city AND a.customer_id < b.customer_id\n\n-- cross join and a chain of joins\nFROM categories c CROSS JOIN shippers s\nFROM t1 JOIN t2 ON t2.fk = t1.pk JOIN t3 ON t3.fk = t2.pk",
          caption: "The four shapes of today, as printed in the lesson.",
          annotations: [
            { line: 4, note: "two aliases, one table" },
            { line: 8, note: "`<`: no self or mirror pairs" },
            { line: 11, note: "no `ON` at all" },
            { line: 12, note: "each new table links to one already joined" },
          ],
        },
        {
          type: "comparison",
          title: "Rules of thumb",
          columns: [{ title: "Rule" }],
          rows: [
            { label: "Self join", cells: ["two aliases of the same table; the condition links two columns of that table"] },
            { label: "Pair join", cells: ["add `a.id < b.id` to avoid self pairs and mirrored duplicates"] },
            { label: "`CROSS JOIN`", cells: ["no `ON`; rows = rows in A times rows in B"] },
            { label: "N tables", cells: ["N-1 `ON` conditions, each linking a new table to one already joined"] },
            { label: "Inner joins", cells: ["written order does not change the result"] },
            { label: "Outer then inner", cells: ["later inner joins on the optional table remove the unmatched rows again"], verdict: "bad" },
          ],
        },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: employees and managers, direct reports",
      kicker: "9",
      layout: "wide",
      covers: ["Learn by example", "Example 1: Employees and their managers", "Example 2: How many people report to each manager"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT e.employee_id, e.last_name AS employee, m.last_name AS manager\nFROM employees e\nLEFT JOIN employees m ON e.reports_to = m.employee_id\nORDER BY e.employee_id;",
          caption: "Example 1: `LEFT JOIN` keeps Fuller, whose `reports_to` is NULL.",
          annotations: [{ line: 1, note: "`e` columns and `m` column side by side" }, { line: 3, note: "the self join, kept for the top person" }],
        },
        {
          type: "code",
          lang: "text",
          code: "employee_id | employee | manager\n1 | Davolio | Fuller\n2 | Fuller | NULL\n3 | Leverling | Fuller\n4 | Peacock | Fuller\n5 | Buchanan | Fuller\n6 | Suyama | Buchanan\n7 | King | Buchanan\n8 | Callahan | Fuller\n9 | Dodsworth | Buchanan",
          caption: "Output shown in the lesson (re-run in PGlite on the course's Northwind copy: same rows).",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The hierarchy Example 1 prints",
            desc: "Fuller has no manager. Davolio, Leverling, Peacock, Buchanan and Callahan report to Fuller. Suyama, King and Dodsworth report to Buchanan.",
            provenance: "real",
            direction: "down",
            nodes: [
              { id: "ful", label: "Fuller", sub: "2: no manager", tone: "definition" },
              { id: "dav", label: "Davolio", sub: "1" },
              { id: "lev", label: "Leverling", sub: "3" },
              { id: "pea", label: "Peacock", sub: "4" },
              { id: "buc", label: "Buchanan", sub: "5", tone: "definition" },
              { id: "cal", label: "Callahan", sub: "8" },
              { id: "suy", label: "Suyama", sub: "6" },
              { id: "kin", label: "King", sub: "7" },
              { id: "dod", label: "Dodsworth", sub: "9" },
            ],
            edges: [
              { from: "ful", to: "dav" },
              { from: "ful", to: "lev" },
              { from: "ful", to: "pea" },
              { from: "ful", to: "buc" },
              { from: "ful", to: "cal" },
              { from: "buc", to: "suy" },
              { from: "buc", to: "kin" },
              { from: "buc", to: "dod" },
            ],
            caption: "Each arrow is one row of Example 1, drawn from manager to report. Example 2 counts the arrows per manager: 5 and 3.",
          },
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT m.last_name AS manager, COUNT(*) AS direct_reports\nFROM employees e\nJOIN employees m ON e.reports_to = m.employee_id\nGROUP BY m.employee_id, m.last_name\nORDER BY direct_reports DESC, manager;",
          caption: "Example 2: an inner join is right here, since only employees with a manager are counted.",
          annotations: [{ line: 3, note: "inner: Fuller's own row drops out" }, { line: 4, note: "group by the manager copy" }],
        },
        {
          type: "code",
          lang: "text",
          code: "manager | direct_reports\nFuller | 5\nBuchanan | 3",
          caption: "Output shown in the lesson (re-run: same). The span of control.",
        },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: pairs per city, every category with every shipper",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: Pairs of customers in the same city", "Example 4: Every category with every shipper"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT a.city, COUNT(*) AS pairs\nFROM customers a\nJOIN customers b ON a.city = b.city AND a.customer_id < b.customer_id\nGROUP BY a.city\nORDER BY pairs DESC, a.city\nLIMIT 4;",
          caption: "Example 3",
          annotations: [{ line: 3, note: "same city, one row per pair" }, { line: 4, note: "pairs counted per city" }],
        },
        {
          type: "code",
          lang: "text",
          code: "city | pairs\nLondon | 15\nMéxico D.F. | 10\nSão Paulo | 6\nBuenos Aires | 3",
          caption: "Output shown in the lesson (re-run: same). Six London customers give 6 x 5 / 2 = 15 pairs.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT c.category_id, c.category_name, s.shipper_id, s.company_name AS shipper\nFROM categories c\nCROSS JOIN shippers s\nORDER BY c.category_id, s.shipper_id\nLIMIT 6;",
          caption: "Example 4: no `ON` clause.",
          annotations: [{ line: 3, note: "every category x every shipper" }, { line: 5, note: "first 6 of the 24 rows" }],
        },
        {
          type: "code",
          lang: "text",
          code: "category_id | category_name | shipper_id | shipper\n1 | Beverages | 1 | Speedy Express\n1 | Beverages | 2 | United Package\n1 | Beverages | 3 | Federal Shipping\n2 | Condiments | 1 | Speedy Express\n2 | Condiments | 2 | United Package\n2 | Condiments | 3 | Federal Shipping",
          caption: "Output shown in the lesson (re-run: same). With a left join to real sales, this grid shows which combinations had no sales.",
        },
      ],
    },
    {
      id: "examples-5-6",
      heading: "Examples 5 and 6: a star-shaped order, keeping every customer",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 5: An order with customer, employee and shipper", "Example 6: Keeping every customer through a chain"],
      blocks: [
        {
          type: "code",
          lang: "sql",
          code: "SELECT o.order_id, c.company_name AS customer, e.last_name AS employee, sh.company_name AS shipper\nFROM orders o\nJOIN customers c ON c.customer_id = o.customer_id\nJOIN employees e ON e.employee_id = o.employee_id\nJOIN shippers sh ON sh.shipper_id = o.ship_via\nORDER BY o.order_id\nLIMIT 3;",
          caption: "Example 5: four tables, three conditions, each linking a new table to `orders`.",
          annotations: [
            { line: 3, note: "many-to-one: one customer per order" },
            { line: 4, note: "inner: an order with no employee drops out" },
            { line: 5, note: "many-to-one: one shipper per order" },
          ],
        },
        {
          type: "code",
          lang: "text",
          code: "order_id | customer | employee | shipper\n10248 | Alfreds Futterkiste | Davolio | Speedy Express\n10249 | Ana Trujillo Emparedados | Fuller | United Package\n10250 | Antonio Moreno Taquería | Leverling | Federal Shipping",
          caption: "Output shown in the lesson (re-run: same).",
        },
        {
          type: "callout",
          tone: "warning",
          title: "Checked: this chain returns 99 rows, not 100",
          md: "Every join here is many-to-one, so no row is **added**. But order 10347 has a NULL `employee_id` in the course's Northwind copy, so the inner join to `employees` **removes** it: the full chain (no `LIMIT`) returns 99 of the 100 orders (PGlite re-run). The lesson's warning that orders without an employee drop out is exactly what happens.",
        },
        {
          type: "code",
          lang: "sql",
          code: "SELECT COUNT(*) AS result_rows,\n       COUNT(DISTINCT c.customer_id) AS customers,\n       COUNT(od.product_id) AS order_lines\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.customer_id\nLEFT JOIN order_details od ON od.order_id = o.order_id;",
          caption: "Example 6: both joins are left joins.",
          annotations: [
            { line: 2, note: "every customer, once" },
            { line: 3, note: "`COUNT(col)` skips the NULLs: 250" },
            { line: 5, note: "left: customers without orders stay" },
            { line: 6, note: "left again: they still stay" },
          ],
        },
        {
          type: "code",
          lang: "text",
          code: "result_rows | customers | order_lines\n252 | 91 | 250",
          caption: "Output shown in the lesson (re-run: same). 250 order lines + 2 customers with no order = 252 rows; with an inner last join, 250 rows and 89 customers (PGlite re-run).",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "12",
      covers: ["Real-world applications"],
      blocks: [
        {
          type: "comparison",
          title: "Where these joins appear",
          columns: [{ title: "Shape" }, { title: "Use" }],
          rows: [
            {
              label: "Organisation charts",
              cells: ["self join (Examples 1, 2)", "headcount, span of control, escalation; also category trees and bills of materials"],
            },
            {
              label: "Duplicate and pair analysis",
              cells: ["pair join with `<` (Example 3)", "customers sharing an address, products with the same supplier, close events"],
            },
            {
              label: "Complete grids",
              cells: ["`CROSS JOIN` (Example 4)", "every month by region, every category by shipper: empty cells shown as zero"],
            },
            { label: "Star-shaped reports", cells: ["chains (Examples 5, 6)", "dashboards; knowing the grain after each join keeps totals right"] },
          ],
        },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "13",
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
                  "Same table twice without aliases: `table name \"employees\" specified more than once`.",
                  "A missing condition in a chain: a hidden cross join, a huge row count.",
                  "`a.id <> b.id`: every pair listed twice.",
                  "Inner self join for a hierarchy: the top person is lost.",
                  "`LEFT JOIN` followed by an inner `JOIN`: unmatched rows lost again.",
                  "Summing an order-level column after joining to order lines (day 40's trap, more tables).",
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
                  "Give each copy an alias.",
                  "Count rows after each added table.",
                  "`a.id < b.id`.",
                  "`LEFT JOIN employees m` keeps the top.",
                  "Keep every later join a `LEFT JOIN`.",
                  "Aggregate at the right grain first.",
                ],
              },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Self join", md: "`FROM t a JOIN t b ON a.fk = b.pk`, always with two aliases" },
            { term: "Pair", md: "`ON a.x = b.x AND a.id < b.id`" },
            { term: "`CROSS JOIN`", md: "8 categories x 3 shippers = 24" },
            { term: "Chain", md: "N tables, N-1 conditions; outer then inner undoes the outer join" },
          ],
        },
      ],
    },
    {
      id: "revision-task",
      heading: "Revision task and Day 43 preview",
      kicker: "14",
      layout: "wide",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        {
          type: "steps",
          items: [
            {
              title: "Query 1",
              md: "Every employee: `last_name`, `title`, and the manager's `last_name` as `manager`, keeping the employee with no manager.",
            },
            {
              title: "Query 2",
              md: "Pairs of employees with the same `title`, as `employee_a` and `employee_b`, each pair once, ordered by both names.",
            },
            {
              title: "Query 3",
              md: "Orders 10248 to 10250: order id, product name and category name, joining `order_details`, `products` and `categories`.",
            },
            { title: "Check", md: "9 rows with one NULL manager; 15 pairs; the lines of the three orders." },
          ],
        },
        {
          type: "example",
          example: {
            title: "One possible solution (try it yourself first)",
            lang: "sql",
            code: "-- (1) employees and managers, top person kept\nSELECT e.last_name, e.title, m.last_name AS manager\nFROM employees e\nLEFT JOIN employees m ON e.reports_to = m.employee_id\nORDER BY e.employee_id;\n\n-- (2) pairs with the same title, each pair once\nSELECT a.last_name AS employee_a, b.last_name AS employee_b\nFROM employees a\nJOIN employees b ON a.title = b.title AND a.employee_id < b.employee_id\nORDER BY employee_a, employee_b;\n\n-- (3) three tables for three orders\nSELECT od.order_id, p.product_name, c.category_name\nFROM order_details od\nJOIN products p ON p.product_id = od.product_id\nJOIN categories c ON c.category_id = p.category_id\nWHERE od.order_id BETWEEN 10248 AND 10250\nORDER BY od.order_id, p.product_name;",
            run: "none",
            output: {
              kind: "text",
              text: "query 1: 9 rows, manager NULL only for Fuller\nquery 2: 15 rows, Davolio | Dodsworth first (6 Sales Representatives: 6 x 5 / 2)\nquery 3: 6 rows\n10248 | Northwoods Cranberry Sauce | Condiments\n10249 | Pavlova | Confections\n10249 | Thüringer Rostbratwurst | Meat/Poultry\n10250 | Guaraná Fantástica | Beverages\n10250 | Ikura | Seafood\n10250 | Thüringer Rostbratwurst | Meat/Poultry",
            },
            outputNote: "Not run by the sheet's test, which has no Northwind database. Summary of a PGlite run of these queries against the course's Northwind copy.",
            walkthrough: [
              { lines: [1, 5], md: "`LEFT JOIN` on the manager copy keeps Fuller." },
              { lines: [7, 11], md: "Same title, `<` on the key: each pair once." },
              { lines: [13, 19], md: "Two joins along foreign keys: line to product to category." },
            ],
          },
        },
        {
          type: "callout",
          tone: "tip",
          title: "Before Day 43 (subqueries)",
          md: "Work out how to list the products priced above the average price with what you know. You will need two steps; a subquery combines them into one query.",
        },
      ],
    },
  ],
  takeaways: [
    "Self join: the same table twice with two aliases; `reports_to = employee_id` links employees to managers.",
    "Pairs inside one table need `a.id < b.id` to avoid self pairs and duplicates.",
    "`CROSS JOIN` has no condition and returns rows(A) x rows(B).",
    "A chain of N tables needs N-1 join conditions; add tables one at a time and check row counts.",
    "Inner joins are order independent; after an outer join, a later inner join on the optional table removes unmatched rows.",
  ],
});
