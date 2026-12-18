import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/lessons/10-set-operations.md (/learn/set-operations). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "lesson:set-operations",
  sourceHash: "05e86eaa03a1",
  title: "Set operations: stack two results",
  summary: "UNION, UNION ALL, INTERSECT and EXCEPT stack the results of two queries vertically; both must return the same number of columns with compatible types, and the column names come from the first query.",
  author: "C",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HL1", notes: ["Content: passed. sourceHash matches; read side by side with lessons/10-set-operations.md in full; code blocks verbatim (gate: 78 passed for the 7 HL1 ids); every annotation and walkthrough line checked against the code line it names; every re-run count, value and error message re-run on the site's Northwind (public/data/northwind.sql) in PGlite: match; all links resolve to built routes. Checked: 91 + 29 = 120 contact rows, INTERSECT 12 / EXCEPT 9 country lists, 93 vs 120 cities, the 3 PGlite error texts.", "Visual: passed. 1440 and 390 px, light and dark: HTTP 200, 0 console errors, 0 horizontal overflow, 0 clipped SVG text, 0 SVG overlaps, 0 contrast failures, one h1, no heading skips (qa/hl1-visual-desktop.json, qa/hl1-visual-mobile.json); figures sampled from qa/screens/HL1. PDF 7 pages: every section heading present, no text outside the page, no blank pages (qa/hl1-pdf.json)."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      layout: "wide",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Set operation", md: "Stacks the results of two queries **vertically**. Both queries must return the **same number of columns** with **compatible types**; column **names come from the first** query." },
        {
          type: "comparison",
          title: "The four operators",
          columns: [{ title: "Result", tone: "definition" }],
          rows: [
            { label: "`UNION`", cells: ["rows in either, duplicates removed"] },
            { label: "`UNION ALL`", cells: ["rows in either, duplicates kept (faster)"] },
            { label: "`INTERSECT`", cells: ["rows in both"] },
            { label: "`EXCEPT`", cells: ["rows in the first but not the second"] },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["country"], rows: [["Germany"], ["Germany"], ["Mexico"], ["UK"]], caption: "customers.country (4 sample rows)" },
            { type: "table", columns: ["country"], rows: [["UK"], ["Japan"], ["Germany"]], caption: "suppliers.country (3 sample rows)" },
          ],
          op: "UNION · UNION ALL · INTERSECT · EXCEPT",
          opLang: "text",
          output: { type: "table", columns: ["operator", "countries"], rows: [["UNION", "Germany, Japan, Mexico, UK"], ["UNION ALL", "Germany, Germany, Germany, Japan, Mexico, UK, UK"], ["INTERSECT", "Germany, UK"], ["EXCEPT", "Mexico"]], tone: "result" },
          caption: "Real output of the executed example below, each result folded into one line. `UNION ALL` keeps all 4 + 3 = 7 rows; the other three remove duplicates.",
        },
        {
          type: "example",
          example: {
            title: "One pair of inputs, four operators",
            lang: "sql",
            setup: "CREATE TABLE customers (customer_id text, country text);\nCREATE TABLE suppliers (supplier_id int, country text);\nINSERT INTO customers VALUES ('ALFKI', 'Germany'), ('BLAUS', 'Germany'), ('ANATR', 'Mexico'), ('AROUT', 'UK');\nINSERT INTO suppliers VALUES (1, 'UK'), (4, 'Japan'), (11, 'Germany');",
            code: "SELECT 'UNION' AS operator, string_agg(country, ', ' ORDER BY country) AS countries\nFROM (SELECT country FROM customers UNION SELECT country FROM suppliers) r\nUNION ALL\nSELECT 'UNION ALL', string_agg(country, ', ' ORDER BY country)\nFROM (SELECT country FROM customers UNION ALL SELECT country FROM suppliers) r\nUNION ALL\nSELECT 'INTERSECT', string_agg(country, ', ' ORDER BY country)\nFROM (SELECT country FROM customers INTERSECT SELECT country FROM suppliers) r\nUNION ALL\nSELECT 'EXCEPT', string_agg(country, ', ' ORDER BY country)\nFROM (SELECT country FROM customers EXCEPT SELECT country FROM suppliers) r;",
            run: "pglite",
            output: { kind: "table", columns: ["operator", "countries"], rows: [["UNION", "Germany, Japan, Mexico, UK"], ["UNION ALL", "Germany, Germany, Germany, Japan, Mexico, UK, UK"], ["INTERSECT", "Germany, UK"], ["EXCEPT", "Mexico"]] },
            walkthrough: [
              { lines: [2, 2], md: "`UNION`: every country in either list, once each." },
              { lines: [5, 5], md: "`UNION ALL`: no de-duplication, Germany appears 3 times." },
              { lines: [8, 8], md: "`INTERSECT`: in both lists." },
              { lines: [11, 11], md: "`EXCEPT`: customer countries with no supplier. Order matters: `suppliers EXCEPT customers` would give Japan." },
            ],
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax",
      kicker: "2",
      covers: ["Syntax"],
      blocks: [
        {
          type: "code", lang: "sql",
          code: "SELECT a, b FROM t1\nUNION [ALL] | INTERSECT | EXCEPT\nSELECT a, b FROM t2\nORDER BY a;   -- applies to the combined result",
          annotations: [
            { line: 1, note: "The first query names the output columns: `a`, `b`." },
            { line: 3, note: "Same number of columns, compatible types, matched by **position**, not name." },
            { line: 4, note: "One `ORDER BY`, at the very end." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Two queries, one stacked result",
            desc: "Query 1 and query 2 each produce rows with the same column layout. The set operator combines them, matching columns by position and taking the names from query 1. The final ORDER BY sorts the combined rows.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q1", label: "query 1 rows", sub: "names the columns", shape: "db" },
              { id: "q2", label: "query 2 rows", sub: "same column count", shape: "db" },
              { id: "op", label: "set operator", sub: "match by position", tone: "definition" },
              { id: "sort", label: "ORDER BY", sub: "combined result" },
              { id: "out", label: "one result", tone: "result", shape: "pill" },
            ],
            edges: [
              { id: "e1", from: "q1", to: "op" },
              { id: "e2", from: "q2", to: "op" },
              { id: "e3", from: "op", to: "sort" },
              { id: "e4", from: "sort", to: "out" },
            ],
          },
        },
      ],
    },
    {
      id: "examples",
      heading: "Examples on Northwind",
      kicker: "3",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        { type: "prose", md: "**Contact directory with a type label:**" },
        {
          type: "code", lang: "sql",
          code: "SELECT contact_name, company_name, 'Customer' AS type FROM customers\nUNION ALL\nSELECT contact_name, company_name, 'Supplier' FROM suppliers\nORDER BY type, company_name;",
          annotations: [
            { line: 1, note: "The literal `'Customer' AS type` labels each row; its name comes from here." },
            { line: 2, note: "`UNION ALL`: the two lists cannot overlap (different labels), so skip the dedupe work." },
            { line: 4, note: "Sorts the combined 120 rows: 91 customers, then 29 suppliers (re-run)." },
          ],
        },
        { type: "prose", md: "**Countries with both customers and suppliers:**" },
        { type: "code", lang: "sql", code: "SELECT country FROM customers\nINTERSECT\nSELECT country FROM suppliers;" },
        { type: "prose", md: "**Countries with customers but no suppliers:**" },
        { type: "code", lang: "sql", code: "SELECT country FROM customers\nEXCEPT\nSELECT country FROM suppliers;" },
        {
          type: "comparison",
          title: "Re-run on this site's Northwind data (PGlite)",
          columns: [{ title: "Rows" }, { title: "Countries", tone: "result" }],
          rows: [
            { label: "`INTERSECT`", cells: ["12", "Brazil, Canada, Denmark, Finland, France, Germany, Italy, Norway, Spain, Sweden, UK, USA"] },
            { label: "`EXCEPT`", cells: ["9", "Argentina, Austria, Belgium, Ireland, Mexico, Poland, Portugal, Switzerland, Venezuela"] },
          ],
          note: "21 customer countries = 12 shared + 9 customer-only. The lesson's queries have no `ORDER BY`; listed here alphabetically.",
        },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "4",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "comparison",
          title: "Column count or type mismatch (PGlite errors on Northwind)",
          columns: [{ title: "Error", tone: "warning" }],
          rows: [
            { label: "`SELECT country ... UNION SELECT company_name, city ...`", cells: ["`each UNION query must have the same number of columns`"] },
            { label: "`SELECT customer_id ... UNION SELECT supplier_id ...`", cells: ["`UNION types character varying and integer cannot be matched`"] },
          ],
        },
        {
          type: "compare",
          left: { title: "Loses duplicates", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT city FROM customers UNION SELECT city FROM suppliers" }] },
          right: { title: "Keeps every row", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT city FROM customers UNION ALL SELECT city FROM suppliers" }] },
          verdict: "Re-run: 93 distinct cities with `UNION`, 120 rows with `UNION ALL`. Right for a list of cities, wrong if you meant one row per company: `UNION` silently drops legitimate duplicate rows.",
        },
        {
          type: "compare",
          left: { title: "Syntax error", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "SELECT ... ORDER BY country UNION SELECT ..." }] },
          right: { title: "At the end", tone: "result", blocks: [{ type: "code", lang: "sql", code: "SELECT ... UNION SELECT ... ORDER BY country" }] },
          verdict: "`ORDER BY` inside the first query fails (PGlite: `syntax error at or near \"UNION\"`); it belongs at the end and sorts the combined result.",
        },
        {
          type: "example",
          example: {
            title: "Names come from the first query",
            lang: "sql",
            code: "SELECT 'Alfreds' AS company, 'Customer' AS type\nUNION ALL\nSELECT 'Exotic Liquids', 'Supplier'\nORDER BY type DESC;",
            run: "pglite",
            output: { kind: "table", columns: ["company", "type"], rows: [["Exotic Liquids", "Supplier"], ["Alfreds", "Customer"]] },
            walkthrough: [
              { lines: [3, 3], md: "The second query needs no aliases; its values fill the columns by position." },
              { lines: [4, 4], md: "The final `ORDER BY` may use the first query's names." },
            ],
          },
        },
      ],
    },
    {
      id: "exercises",
      heading: "Exercises",
      kicker: "5",
      covers: ["Exercises"],
      blocks: [
        { type: "prose", md: "The lesson's three practice prompts, each with its solution as printed in the lesson. Try them at [/learn/set-operations](/learn/set-operations) first." },
        { type: "steps", items: [{ title: "1. All distinct customer or supplier cities." }] },
        { type: "code", lang: "sql", code: "SELECT city FROM customers UNION SELECT city FROM suppliers;", caption: "Solution (from the lesson). Re-run: 93 cities." },
        { type: "steps", items: [{ title: "2. Countries with both customers and suppliers." }] },
        { type: "code", lang: "sql", code: "SELECT country FROM customers INTERSECT SELECT country FROM suppliers;", caption: "Solution (from the lesson). Re-run: 12 countries." },
        { type: "steps", items: [{ title: "3. Countries with customers but no suppliers." }] },
        { type: "code", lang: "sql", code: "SELECT country FROM customers EXCEPT SELECT country FROM suppliers;", caption: "Solution (from the lesson). Re-run: 9 countries." },
        {
          type: "bullets",
          items: [
            "**Related SQL Practice questions:** [Customer and supplier contact directory](/questions/q79-customer-and-supplier-contact-directory), [Company name directory](/questions/q81-company-name-directory), [Contact directory with type label](/questions/q82-contact-directory-with-type-label), [Master location directory](/questions/q85-master-location-directory).",
            "**Concept guides:** [UNION vs UNION ALL](/concepts/union-vs-union-all), [INTERSECT and EXCEPT](/concepts/intersect-except).",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Set operations stack two results vertically: same column count, compatible types, matched by position.",
    "Column names come from the first query.",
    "`UNION` removes duplicates; `UNION ALL` keeps them and is faster.",
    "`INTERSECT` = in both; `EXCEPT` = in the first but not the second (order matters).",
    "One `ORDER BY`, at the end, for the combined result.",
  ],
  omittedCode: [
    { index: 4, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 5, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
    { index: 6, reason: "Exercise fence (prompt + solution): the prompt is a step and the solution SQL is kept verbatim as its own code block; the fence's prompt line is not code." },
  ],
});
