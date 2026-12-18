import { defineHandwrittenNote } from "../../../lib/dual/types";

const SETUP = "CREATE TABLE customers (name text, country text);\nCREATE TABLE suppliers (name text, country text);\nINSERT INTO customers VALUES\n  ('Ann', 'UK'), ('Bob', 'UK'), ('Cy', 'France'), ('Di', NULL);\nINSERT INTO suppliers VALUES\n  ('Acme', 'UK'), ('Brit Ltd', 'UK'), ('Brie Co', 'France'),\n  ('Nordic', 'Norway'), ('Anon', NULL);";

/** Handwritten study version of the mind map content/mindmaps/set-operators.json (/mindmaps/set-operators). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "map:set-operators",
  sourceHash: "0a7feb238325",
  title: "SQL Set Operators: the mind map, drawn out",
  summary: "The SQL Set Operators map on paper: the operand rules, UNION, UNION ALL, INTERSECT and EXCEPT, how NULLs and duplicates behave, operator precedence, and the patterns each one solves.",
  author: "E1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. Column-count/type rules, NULL equality in set ops, INTERSECT ALL min-count and operator precedence correct; all 3 PGlite outputs (incl. transform) re-run and match. All node labels present.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
  sections: [
    {
      id: "overview",
      heading: "The map at a glance",
      kicker: "0",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Set Operators", md: "**Combine result sets vertically**: rows of one query stacked on, matched against or subtracted from rows of another. Joins combine **columns** side by side; set operators combine **rows**. ([UNION note](/notes/union))" },
        {
          type: "mindmap",
          center: "Set Operators",
          branches: [
            { label: "Rules", tone: "definition", children: ["Same column count", "Compatible types", "Names from first query", "ORDER BY at end"] },
            { label: "UNION", tone: "result", children: ["Two sources", "Three-way union", "Literal type labels", "Dedup across sources"] },
            { label: "UNION ALL", tone: "result", children: ["Faster", "Stack then aggregate", "Tag + conditional agg"] },
            { label: "INTERSECT", tone: "advanced", children: ["Common values", "INTERSECT ALL"] },
            { label: "EXCEPT", tone: "advanced", children: ["Find missing rows", "Compare two tables"] },
            { label: "NULLs are equal here", tone: "warning" },
            { label: "Precedence", tone: "warning" },
          ],
          caption: "Seven first-level branches, 15 leaves. Learn Rules first: the four operators all depend on it.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Learn-first order: Rules before every operator",
            desc: "Rules is the prerequisite of UNION, UNION ALL, INTERSECT and EXCEPT.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "rules", label: "Rules", sub: "operand requirements", tone: "definition", shape: "pill" },
              { id: "union", label: "UNION", tone: "result" },
              { id: "unionall", label: "UNION ALL", tone: "result" },
              { id: "intersect", label: "INTERSECT", tone: "advanced" },
              { id: "except", label: "EXCEPT", tone: "advanced" },
            ],
            edges: [
              { from: "rules", to: "union", label: "learn first" },
              { from: "rules", to: "unionall" },
              { from: "rules", to: "intersect" },
              { from: "rules", to: "except" },
            ],
          },
        },
        {
          type: "comparison",
          title: "The four operators side by side",
          columns: [{ title: "Returns" }, { title: "Duplicates" }],
          rows: [
            { label: "UNION", cells: ["rows in either result", "removed"] },
            { label: "UNION ALL", cells: ["rows in either result", "kept; no sort/hash step"], verdict: "good" },
            { label: "INTERSECT", cells: ["rows in both results", "removed (`ALL`: keeps the min count)"] },
            { label: "EXCEPT", cells: ["rows in the first, not in the second", "removed"] },
          ],
        },
      ],
    },
    {
      id: "rules",
      heading: "Rules",
      kicker: "1",
      tone: "definition",
      covers: ["Rules"],
      blocks: [
        { type: "callout", tone: "definition", title: "Rules", md: "**Requirements for operands**: every query on either side of a set operator must line up. ([UNION note](/notes/union))" },
        {
          type: "diagram",
          spec: {
            kind: "conceptmap",
            title: "Rules: four requirements for the operand queries",
            provenance: "conceptual",
            nodes: [
              { id: "rules", label: "Rules", sub: "operand requirements", tone: "definition", shape: "pill" },
              { id: "cols", label: "Same column count", sub: "matched by position" },
              { id: "types", label: "Compatible types", sub: "resolved like CASE" },
              { id: "names", label: "Names from first query", sub: "first SELECT names columns" },
              { id: "order", label: "ORDER BY at end", sub: "sorts the whole result", tone: "warning" },
            ],
            edges: [
              { from: "rules", to: "cols", kind: "relates" },
              { from: "rules", to: "types", kind: "relates" },
              { from: "rules", to: "names", kind: "relates" },
              { from: "rules", to: "order", kind: "relates" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Same column count", md: "Columns are matched **by position, not name**: the 2nd column of each query lands in the same output column. [Note](/notes/union) · [Q79](/questions/q79-customer-and-supplier-contact-directory)" },
            { term: "Compatible types", md: "Types are resolved **like CASE** branches; cast when they don't fit (`id::text`). [Note](/notes/union) · [Q80](/questions/q80-product-and-category-name-list)" },
            { term: "Names from first query", md: "Output column names come from the **first SELECT**; aliases in later branches are ignored. [Note](/notes/union) · [Q82](/questions/q82-contact-directory-with-type-label)" },
            { term: "ORDER BY at end", tone: "warning", md: "One `ORDER BY` after the last branch applies to the **whole result**; parenthesize a branch to sort or limit it on its own. [ORDER BY note](/notes/order-by)" },
          ],
        },
      ],
    },
    {
      id: "union",
      heading: "UNION",
      kicker: "2",
      tone: "result",
      covers: ["UNION"],
      blocks: [
        { type: "callout", tone: "definition", title: "UNION", md: "**Combine and remove duplicates.** Learn first: Rules. ([note](/notes/union))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A three-way UNION directory with literal type labels",
            desc: "Customers, suppliers and shippers each add a literal type column; UNION stacks the three branches and removes duplicate rows.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "c", label: "customers", sub: "'Customer' AS type", shape: "db" },
              { id: "s", label: "suppliers", sub: "'Supplier'", shape: "db" },
              { id: "sh", label: "shippers", sub: "'Shipper'", shape: "db" },
              { id: "u", label: "UNION", sub: "stack + dedup", tone: "result" },
              { id: "out", label: "one directory", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "c", to: "u" },
              { from: "s", to: "u" },
              { from: "sh", to: "u" },
              { from: "u", to: "out" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Two sources", md: "e.g. a **customer + supplier** list in one result. [Note](/notes/union) · [Q79](/questions/q79-customer-and-supplier-contact-directory), [Q80](/questions/q80-product-and-category-name-list)" },
            { term: "Three-way union", md: "**Chain multiple branches**: `A UNION B UNION C`. [Note](/notes/union) · [Q81](/questions/q81-company-name-directory), [Q83](/questions/q83-master-contact-directory)" },
            { term: "Literal type labels", tone: "result", md: "`SELECT 'Customer' AS type, ...` in each branch says where each row came from. [Note](/notes/union) · [Q82](/questions/q82-contact-directory-with-type-label), [Q84](/questions/q84-master-company-directory)" },
            { term: "Dedup across sources", md: "The **same value from two tables appears once** (e.g. a city with both customers and suppliers). [Note](/notes/union) · [Q85](/questions/q85-master-location-directory)" },
          ],
        },
        { type: "margin", tone: "warning", md: "With a type label in each branch, rows from different sources differ in that column, so UNION no longer merges them." },
      ],
    },
    {
      id: "union-all",
      heading: "UNION ALL",
      kicker: "3",
      tone: "result",
      covers: ["UNION ALL"],
      blocks: [
        { type: "callout", tone: "definition", title: "UNION ALL", md: "**Keep duplicates; no sort/hash step.** Learn first: Rules. ([note](/notes/union-all))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Stack then aggregate: UNION ALL in a CTE, then GROUP BY",
            desc: "Each source is tagged with its type and stacked with UNION ALL inside a CTE; the outer query groups by key and uses conditional aggregation to compare the sources per key.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "src", label: "customers / employees / suppliers", sub: "each tagged with a type", shape: "db" },
              { id: "ua", label: "UNION ALL in a CTE", sub: "keep every row", tone: "result" },
              { id: "gb", label: "GROUP BY country", sub: "COUNT(*) FILTER per type", tone: "advanced" },
              { id: "out", label: "per-key comparison", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "src", to: "ua" },
              { from: "ua", to: "gb", label: "Stack then aggregate" },
              { from: "gb", to: "out", label: "Tag + conditional agg" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Faster", tone: "result", md: "No duplicate-removal step. **Prefer it when duplicates are impossible or wanted.** [Note](/notes/union-all)" },
            { term: "Stack then aggregate", md: "`UNION ALL` in a CTE, then `GROUP BY`: counting with UNION would merge identical rows and undercount. [Note](/notes/union-all) · [Q86](/questions/q86-entity-record-count-summary), [Q93](/questions/q93-countries-with-balanced-business-entities)" },
            { term: "Tag + conditional agg", tone: "advanced", md: "Tag each branch, then compare the sources **per key** with conditional aggregation. [Conditional aggregation note](/notes/conditional-aggregation) · [pattern](/patterns/conditional-aggregation) · [Q92](/questions/q92-countries-with-more-customers-than-employees-and-suppliers), [Q97](/questions/q97-countries-with-more-customers-than-their-entity-average)" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Literal type labels with UNION ALL, sorted once at the end",
            lang: "sql",
            setup: SETUP,
            code: "SELECT 'Customer' AS type, name, country FROM customers\nUNION ALL\nSELECT 'Supplier', name, country FROM suppliers\nORDER BY country NULLS LAST, type, name;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["type", "name", "country"],
              rows: [["Customer", "Cy", "France"], ["Supplier", "Brie Co", "France"], ["Supplier", "Nordic", "Norway"], ["Customer", "Ann", "UK"], ["Customer", "Bob", "UK"], ["Supplier", "Acme", "UK"], ["Supplier", "Brit Ltd", "UK"], ["Customer", "Di", null], ["Supplier", "Anon", null]],
            },
            walkthrough: [
              { lines: [1, 1], md: "Column names (`type`, `name`, `country`) come from the first SELECT." },
              { lines: [3, 3], md: "The second branch needs no aliases: columns match by position." },
              { lines: [4, 4], md: "One ORDER BY at the end sorts the whole stacked result." },
            ],
          },
        },
      ],
    },
    {
      id: "intersect",
      heading: "INTERSECT",
      kicker: "4",
      tone: "advanced",
      covers: ["INTERSECT"],
      blocks: [
        { type: "callout", tone: "definition", title: "INTERSECT", md: "**Rows in both results.** Learn first: Rules. ([note](/notes/intersect))" },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["customers.country"], rows: [["UK"], ["UK"], ["France"], [null]] },
            { type: "table", columns: ["suppliers.country"], rows: [["UK"], ["UK"], ["France"], ["Norway"], [null]] },
          ],
          op: "INTERSECT",
          opLang: "sql",
          output: { type: "table", columns: ["country"], rows: [["France"], ["UK"], [null]] },
          caption: "**Common values**: countries with customers and suppliers. The NULLs match each other. Output from the PGlite run of `... INTERSECT ... ORDER BY country NULLS LAST` on the data in the example below.",
        },
        {
          type: "glossary",
          items: [
            { term: "Common values", md: "e.g. **countries with customers and suppliers**. [Note](/notes/intersect)" },
            { term: "INTERSECT ALL", tone: "advanced", md: "**Keeps the min duplicate count**: UK appears twice on both sides, so twice in the result (customers 2, suppliers 2 → 2). [Note](/notes/intersect)" },
          ],
        },
      ],
    },
    {
      id: "except",
      heading: "EXCEPT",
      kicker: "5",
      tone: "advanced",
      covers: ["EXCEPT"],
      blocks: [
        { type: "callout", tone: "definition", title: "EXCEPT", md: "**Rows in the first result that are not in the second.** Order matters. Learn first: Rules. ([note](/notes/except))" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Compare two tables: run EXCEPT both ways",
            desc: "A EXCEPT B lists rows only in A; B EXCEPT A lists rows only in B. Both empty means the two tables hold the same distinct rows.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "a", label: "table A", shape: "db" },
              { id: "b", label: "table B", shape: "db" },
              { id: "ab", label: "A EXCEPT B", sub: "only in A", tone: "advanced" },
              { id: "ba", label: "B EXCEPT A", sub: "only in B", tone: "advanced" },
              { id: "same", label: "both empty = same rows", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "a", to: "ab" },
              { from: "b", to: "ba" },
              { from: "ab", to: "same" },
              { from: "ba", to: "same" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "Find missing rows", tone: "result", md: "A **NULL-safe alternative to NOT IN** (which returns nothing when the list holds a NULL). [Note](/notes/except) · [missing records pattern](/patterns/missing-records)" },
            { term: "Compare two tables", md: "`A EXCEPT B` **and** `B EXCEPT A`: one direction alone misses the other side's extras. [Note](/notes/except) · [unmatched records pattern](/patterns/unmatched-records)" },
          ],
        },
        {
          type: "example",
          example: {
            title: "Every operator on the same two country lists",
            lang: "sql",
            setup: SETUP,
            code: "SELECT 'UNION' AS op, COUNT(*) AS result_rows\nFROM (SELECT country FROM customers UNION SELECT country FROM suppliers) t\nUNION ALL\nSELECT 'UNION ALL', COUNT(*)\nFROM (SELECT country FROM customers UNION ALL SELECT country FROM suppliers) t\nUNION ALL\nSELECT 'INTERSECT', COUNT(*)\nFROM (SELECT country FROM customers INTERSECT SELECT country FROM suppliers) t\nUNION ALL\nSELECT 'INTERSECT ALL', COUNT(*)\nFROM (SELECT country FROM customers INTERSECT ALL SELECT country FROM suppliers) t\nUNION ALL\nSELECT 'customers EXCEPT suppliers', COUNT(*)\nFROM (SELECT country FROM customers EXCEPT SELECT country FROM suppliers) t\nUNION ALL\nSELECT 'suppliers EXCEPT customers', COUNT(*)\nFROM (SELECT country FROM suppliers EXCEPT SELECT country FROM customers) t;",
            run: "pglite",
            output: {
              kind: "table",
              columns: ["op", "result_rows"],
              rows: [["UNION", "4"], ["UNION ALL", "9"], ["INTERSECT", "3"], ["INTERSECT ALL", "4"], ["customers EXCEPT suppliers", "0"], ["suppliers EXCEPT customers", "1"]],
            },
            walkthrough: [
              { lines: [1, 2], md: "UNION: UK, France, Norway and **one** NULL = 4 (the two NULLs count as duplicates)." },
              { lines: [4, 5], md: "UNION ALL keeps all 4 + 5 = 9 rows." },
              { lines: [7, 11], md: "INTERSECT: France, UK, NULL = 3. INTERSECT ALL keeps UK twice (min of 2 and 2) = 4." },
              { lines: [13, 17], md: "EXCEPT is directional: every customer country has a supplier (0), but Norway has no customer (1)." },
            ],
          },
        },
      ],
    },
    {
      id: "nulls-and-precedence",
      heading: "NULLs and precedence",
      kicker: "6",
      tone: "warning",
      covers: ["NULLs are equal here", "Precedence"],
      blocks: [
        {
          type: "compare",
          left: { title: "In WHERE / JOIN", tone: "warning", blocks: [{ type: "prose", md: "`NULL = NULL` is unknown: NULLs **never match**." }] },
          right: { title: "In set operators", tone: "result", blocks: [{ type: "prose", md: "**NULLs are equal here**: set ops treat NULLs as duplicates of each other, so UNION keeps one NULL and INTERSECT matches them." }] },
          verdict: "Same rule as DISTINCT and GROUP BY. ([NULL handling note](/notes/null-handling))",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Precedence: A UNION B INTERSECT C means A UNION (B INTERSECT C)",
            desc: "INTERSECT binds tighter than UNION and EXCEPT, so B INTERSECT C is evaluated first and its result is unioned with A. Parentheses override this.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "b", label: "B", shape: "db" },
              { id: "c", label: "C", shape: "db" },
              { id: "i", label: "B INTERSECT C", sub: "evaluated first", tone: "advanced" },
              { id: "a", label: "A", shape: "db" },
              { id: "u", label: "A UNION (...)", sub: "evaluated second", tone: "result" },
            ],
            edges: [
              { from: "b", to: "i" },
              { from: "c", to: "i" },
              { from: "i", to: "u" },
              { from: "a", to: "u" },
            ],
          },
        },
        {
          type: "glossary",
          items: [
            { term: "NULLs are equal here", tone: "warning", md: "Set ops treat NULLs **as duplicates of each other**. [NULL handling note](/notes/null-handling)" },
            { term: "Precedence", tone: "warning", md: "**INTERSECT binds tighter than UNION/EXCEPT**; UNION and EXCEPT run left to right. Add parentheses whenever you mix them. [INTERSECT note](/notes/intersect)" },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Set operators stack rows vertically; columns match by position, names come from the first SELECT.",
    "Same column count, compatible types, one ORDER BY at the very end.",
    "UNION removes duplicates; UNION ALL keeps them and is faster: use it to stack then aggregate.",
    "INTERSECT = rows in both (ALL keeps the min count); EXCEPT = in the first, not the second.",
    "EXCEPT is a NULL-safe NOT IN; compare tables with A EXCEPT B and B EXCEPT A.",
    "NULLs are equal to each other in set operators.",
    "INTERSECT binds tighter than UNION/EXCEPT: parenthesize mixed chains.",
  ],
});
