import { defineHandwrittenNote } from "../../../lib/dual/types";

const CUSTOMERS_SETUP =
  "CREATE TABLE customers (customer_id text PRIMARY KEY, city text, postal_code text, region text);\nINSERT INTO customers VALUES\n  ('CACTU', 'Buenos Aires', '1010', NULL), ('OCEAN', 'Buenos Aires', '1010', NULL),\n  ('RANCH', 'Buenos Aires', '1010', NULL), ('DUMON', 'Nantes', '44000', NULL),\n  ('FRANR', 'Nantes', '44000', NULL), ('ALFKI', 'Berlin', '12209', NULL), ('LAZYK', 'Walla Walla', '99362', 'WA');";

/** Handwritten counterpart of content/concepts/find-duplicates.md (/concepts/find-duplicates). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "guide:find-duplicates",
  sourceHash: "41b639ca7a77",
  title: "Finding duplicate rows: HAVING COUNT(*) > 1 and COUNT(*) OVER",
  summary: "Duplicates are rows sharing the values that should be unique; GROUP BY ... HAVING COUNT(*) > 1 lists the repeated values, COUNT(*) OVER (PARTITION BY ...) returns every duplicated row, and ROW_NUMBER keeps one per group.",
  author: "C1",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "H2", notes: ["Content: passed. All 4 source code blocks verbatim; GROUP BY/HAVING vs window count, dedupe with ROW_NUMBER, pairs with a.id < b.id, every mistake, use table and interview answers match. Converter point checked: both tables labelled \"same rows when re-run\" re-run on northwind.sql in PGlite: identical (3 duplicate groups; 7 customer rows CACTU..FRANR). Supplier margin \"USA (4), France (3), Germany (3)\" also matches the re-run. 6 new pglite examples verified by test.", "Visual: passed. Playwright scan (e2e/dual-qa-h2.spec.ts) at 390 and 1280 px, light and dark, reduced motion: status, overflow, switcher, SVG, clipping, heading order and console checks clean; the only hits are engine-wide (E1 .vn-ic contrast 4.41:1, edge-label overlaps), which are reported to the lead and do not fail notes. PDF check (dualQaPdfH2.test.ts) passed; screenshots sampled."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea",
      kicker: "1",
      covers: [],
      blocks: [
        { type: "callout", tone: "definition", title: "Duplicate", md: "Rows that share the same values in the columns that **should be unique**, such as two customers with the same city **and** postal code. First decide which columns define \"duplicate\"." },
        {
          type: "compare",
          left: { title: "GROUP BY ... HAVING", tone: "definition", blocks: [{ type: "prose", md: "**Which values** repeat, and how often. Collapses each group to one row." }] },
          right: { title: "COUNT(*) OVER (PARTITION BY ...)", tone: "advanced", blocks: [{ type: "prose", md: "**Which rows** are duplicates, with full detail (IDs, names). Keeps every row." }] },
          verdict: "Same group count; one collapses rows, the other attaches the count to each row.",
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
          code: "-- Which values are duplicated, and how often\nSELECT col_a, col_b, COUNT(*) AS n\nFROM some_table\nGROUP BY col_a, col_b\nHAVING COUNT(*) > 1;\n\n-- Every row that belongs to a duplicate group\nSELECT *\nFROM (\n    SELECT t.*, COUNT(*) OVER (PARTITION BY col_a, col_b) AS n\n    FROM some_table t\n) x\nWHERE n > 1;",
          annotations: [
            { line: 4, note: "Group only by the columns that define a duplicate." },
            { line: 5, note: "`HAVING` filters groups, after counting." },
            { line: 10, note: "Window count: same number, every row kept." },
            { line: 13, note: "Window results are filtered in an outer query." },
          ],
        },
      ],
    },
    {
      id: "worked-example",
      heading: "Worked example: customers sharing city + postal code",
      kicker: "3",
      layout: "wide",
      covers: ["Example"],
      blocks: [
        { type: "prose", md: "**Business question:** which city and postal code combinations are shared by more than one customer?" },
        {
          type: "code", lang: "sql",
          code: "SELECT city, postal_code, COUNT(*) AS customers\nFROM customers\nGROUP BY city, postal_code\nHAVING COUNT(*) > 1\nORDER BY customers DESC, city;",
          annotations: [{ line: 4, note: "Keep only groups with 2+ members." }],
        },
        { type: "prose", md: "**Result as printed in the guide** (re-run on this site's Northwind data during conversion: same rows):" },
        { type: "table", columns: ["city", "postal_code", "customers"], rows: [["Buenos Aires", "1010", 3], ["México D.F.", "05033", 2], ["Nantes", "44000", 2]] },
        { type: "prose", md: "That tells you *which values* repeat. To see *which customers* they are, use a window count:" },
        {
          type: "code", lang: "sql",
          code: "SELECT *\nFROM (\n    SELECT customer_id, company_name, city, postal_code,\n           COUNT(*) OVER (PARTITION BY city, postal_code) AS dup_count\n    FROM customers\n) t\nWHERE dup_count > 1\nORDER BY city, customer_id;",
          annotations: [{ line: 4, note: "Each row gets its group's size." }],
        },
        { type: "table", columns: ["customer_id", "company_name", "city", "postal_code", "dup_count"], rows: [["CACTU", "Cactus Comidas para llevar", "Buenos Aires", "1010", 3], ["OCEAN", "Océano Atlántico Ltda.", "Buenos Aires", "1010", 3], ["RANCH", "Rancho grande", "Buenos Aires", "1010", 3], ["PERIC", "Pericles Comidas clásicas", "México D.F.", "05033", 2], ["TORTU", "Tortuga Restaurante", "México D.F.", "05033", 2], ["DUMON", "Du monde entier", "Nantes", "44000", 2], ["FRANR", "France restauration", "Nantes", "44000", 2]], caption: "As printed in the guide (same rows when re-run on the site's Northwind data)." },
        { type: "prose", md: "The same pattern on a **single column**, suppliers per country:" },
        {
          type: "code", lang: "sql",
          code: "SELECT country, COUNT(*) AS suppliers\nFROM suppliers\nGROUP BY country\nHAVING COUNT(*) > 1\nORDER BY suppliers DESC, country;",
        },
        { type: "margin", tone: "result", md: "Top rows: USA (4), France (3), Germany (3)." },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works",
      kicker: "4",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "GROUP BY gathers identical values", md: "Rows with the same values in the chosen columns land in one group." },
            { title: "HAVING COUNT(*) > 1 keeps multi-member groups", md: "`WHERE` runs **before** grouping and cannot see `COUNT(*)`; `HAVING` runs after." },
            { title: "The window version attaches instead of collapsing", md: "Same group count on every row, so IDs and names stay." },
          ],
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["customer_id", "city", "postal_code"], rows: [["ALFKI", "Berlin", "12209"], ["CACTU", "Buenos Aires", "1010"], ["OCEAN", "Buenos Aires", "1010"], ["RANCH", "Buenos Aires", "1010"], ["DUMON", "Nantes", "44000"], ["FRANR", "Nantes", "44000"], ["LAZYK", "Walla Walla", "99362"]], caption: "customers (sample)" },
          ],
          op: "COUNT(*) OVER (PARTITION BY city, postal_code) · ROW_NUMBER() OVER (... ORDER BY customer_id)",
          opLang: "sql",
          output: { type: "table", columns: ["customer_id", "city", "postal_code", "dup_count", "rn"], rows: [["ALFKI", "Berlin", "12209", "1", "1"], ["CACTU", "Buenos Aires", "1010", "3", "1"], ["OCEAN", "Buenos Aires", "1010", "3", "2"], ["RANCH", "Buenos Aires", "1010", "3", "3"], ["DUMON", "Nantes", "44000", "2", "1"], ["FRANR", "Nantes", "44000", "2", "2"], ["LAZYK", "Walla Walla", "99362", "1", "1"]], highlightRows: [2, 3, 5], tone: "result" },
          caption: "Real result of the example below (PGlite). `dup_count > 1` marks every duplicated row; `rn > 1` (highlighted) marks the extra copies to remove.",
        },
        {
          type: "example",
          example: {
            title: "Group size and copy number on every row",
            lang: "sql",
            setup: CUSTOMERS_SETUP,
            code: "SELECT customer_id, city, postal_code,\n       COUNT(*) OVER (PARTITION BY city, postal_code) AS dup_count,\n       ROW_NUMBER() OVER (PARTITION BY city, postal_code ORDER BY customer_id) AS rn\nFROM customers\nORDER BY city, customer_id;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "city", "postal_code", "dup_count", "rn"], rows: [["ALFKI", "Berlin", "12209", "1", "1"], ["CACTU", "Buenos Aires", "1010", "3", "1"], ["OCEAN", "Buenos Aires", "1010", "3", "2"], ["RANCH", "Buenos Aires", "1010", "3", "3"], ["DUMON", "Nantes", "44000", "2", "1"], ["FRANR", "Nantes", "44000", "2", "2"], ["LAZYK", "Walla Walla", "99362", "1", "1"]] },
            walkthrough: [
              { lines: [2, 2], md: "Group size beside each row: 3 in Buenos Aires 1010, 2 in Nantes 44000." },
              { lines: [3, 3], md: "Numbering restarts per group; `ORDER BY customer_id` decides which copy is 1." },
            ],
          },
        },
        { type: "callout", tone: "tip", title: "Removing duplicates", md: "Keep one row per group: number rows with `ROW_NUMBER() OVER (PARTITION BY dup_cols ORDER BY id)` and treat every `rn > 1` as a duplicate. Same technique as [top N per group](/concepts/top-n-per-group) with N = 1." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Delete extras, keep one per group",
            desc: "Partition rows by the duplicate columns, number them by id, keep row number 1 and delete rows numbered above 1 by joining back on the primary key.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "part", label: "PARTITION BY city, postal_code", sub: "one group per value", tone: "definition" },
              { id: "num", label: "ROW_NUMBER() ORDER BY id", sub: "1, 2, 3 per group", tone: "advanced" },
              { id: "test", label: "rn > 1?", shape: "diamond" },
              { id: "keep", label: "keep", sub: "the survivor", tone: "result" },
              { id: "del", label: "DELETE", sub: "join back on primary key", tone: "warning" },
            ],
            edges: [
              { from: "part", to: "num" },
              { from: "num", to: "test" },
              { from: "test", to: "keep", label: "no (rn = 1)" },
              { from: "test", to: "del", label: "yes" },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "Delete duplicates, keep the first copy",
            lang: "sql",
            setup: CUSTOMERS_SETUP,
            code: "WITH numbered AS (\n    SELECT customer_id,\n           ROW_NUMBER() OVER (PARTITION BY city, postal_code ORDER BY customer_id) AS rn\n    FROM customers\n)\nDELETE FROM customers c\nUSING numbered n\nWHERE n.customer_id = c.customer_id\n  AND n.rn > 1;\n\nSELECT customer_id, city, postal_code\nFROM customers\nORDER BY city, customer_id;",
            run: "pglite",
            output: { kind: "table", columns: ["customer_id", "city", "postal_code"], rows: [["ALFKI", "Berlin", "12209"], ["CACTU", "Buenos Aires", "1010"], ["DUMON", "Nantes", "44000"], ["LAZYK", "Walla Walla", "99362"]] },
            walkthrough: [
              { lines: [1, 5], md: "Number the copies in each city + postal code group." },
              { lines: [6, 9], md: "Delete every row whose number is above 1, joining back on the primary key." },
              { lines: [11, 13], md: "One customer per combination remains: OCEAN, RANCH and FRANR are gone." },
            ],
          },
        },
        { type: "prose", md: "**Listing duplicate pairs** is a self-join on the duplicate columns with `a.id < b.id`: each pair once, as in [Customers Sharing the Same Postal Code](/questions/q70-customers-sharing-the-same-postal-code). See [self join](/concepts/self-join)." },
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
          type: "compare",
          left: { title: "Error", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "WHERE COUNT(*) > 1" }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "sql", code: "GROUP BY city, postal_code HAVING COUNT(*) > 1" }] },
          verdict: "Aggregates are not allowed in `WHERE`.",
        },
        {
          type: "compare",
          left: { title: "Never finds duplicates", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "GROUP BY customer_id, city" }] },
          right: { title: "Only the defining columns", tone: "result", blocks: [{ type: "code", lang: "sql", code: "GROUP BY city, postal_code" }] },
          verdict: "Every `customer_id` is unique, so grouping by the primary key makes every group size 1.",
        },
        {
          type: "compare",
          left: { title: "Each pair twice", tone: "warning", blocks: [{ type: "code", lang: "sql", code: "a.id <> b.id  -- A-B and B-A" }] },
          right: { title: "Each pair once", tone: "result", blocks: [{ type: "code", lang: "sql", code: "a.id < b.id" }] },
          verdict: "Self-join pairs: use a strict `<`.",
        },
        {
          type: "example",
          example: {
            title: "Pairs with < vs <>",
            lang: "sql",
            setup: CUSTOMERS_SETUP,
            code: "SELECT (SELECT COUNT(*) FROM customers a JOIN customers b\n          ON a.city = b.city AND a.postal_code = b.postal_code AND a.customer_id < b.customer_id) AS pairs_lt,\n       (SELECT COUNT(*) FROM customers a JOIN customers b\n          ON a.city = b.city AND a.postal_code = b.postal_code AND a.customer_id <> b.customer_id) AS pairs_ne;",
            run: "pglite",
            output: { kind: "table", columns: ["pairs_lt", "pairs_ne"], rows: [["4", "8"]] },
            walkthrough: [
              { lines: [1, 2], md: "3 Buenos Aires customers give 3 pairs, 2 Nantes customers give 1: 4." },
              { lines: [3, 4], md: "`<>` returns each pair in both orders: 8." },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "GROUP BY treats NULLs as one group",
            lang: "sql",
            setup: CUSTOMERS_SETUP,
            code: "SELECT region, COUNT(*) AS n\nFROM customers\nGROUP BY region\nHAVING COUNT(*) > 1;",
            run: "pglite",
            output: { kind: "table", columns: ["region", "n"], rows: [[null, "6"]] },
            walkthrough: [{ lines: [3, 4], md: "Six NULL regions form one \"duplicate\" group. Decide whether that counts; if not, add `WHERE region IS NOT NULL`." }],
          },
        },
        {
          type: "example",
          example: {
            title: "Case and whitespace hide duplicates",
            lang: "sql",
            setup: "CREATE TABLE cities (id int, city text);\nINSERT INTO cities VALUES (1, 'London'), (2, 'london '), (3, 'LONDON'), (4, 'Paris');",
            code: "SELECT 'raw' AS key_form, COUNT(DISTINCT city) AS distinct_values,\n       (SELECT COUNT(*) FROM (SELECT city FROM cities GROUP BY city HAVING COUNT(*) > 1) d) AS dup_groups\nFROM cities\nUNION ALL\nSELECT 'LOWER(TRIM(city))', COUNT(DISTINCT LOWER(TRIM(city))),\n       (SELECT COUNT(*) FROM (SELECT LOWER(TRIM(city)) FROM cities GROUP BY LOWER(TRIM(city)) HAVING COUNT(*) > 1) d)\nFROM cities;",
            run: "pglite",
            output: { kind: "table", columns: ["key_form", "distinct_values", "dup_groups"], rows: [["raw", "4", "0"], ["LOWER(TRIM(city))", "2", "1"]] },
            walkthrough: [
              { lines: [1, 3], md: "Raw values: 'London', 'london ' and 'LONDON' are all different, so no duplicate group." },
              { lines: [5, 7], md: "Normalised: they collapse into one group of 3." },
            ],
          },
        },
        { type: "bullets", style: "cross", items: ["**`COUNT(col)` vs `COUNT(*)`**: `COUNT(col)` skips NULLs; see [COUNT(*) vs COUNT(column)](/concepts/count-star-vs-count-column)."] },
      ],
    },
    {
      id: "when-to-use",
      heading: "When to use it vs alternatives",
      kicker: "6",
      covers: ["When to use it vs alternatives"],
      blocks: [
        {
          type: "comparison",
          title: "Goal → pattern",
          columns: [{ title: "Pattern", tone: "result" }],
          rows: [
            { label: "List duplicated values and counts", cells: ["`GROUP BY ... HAVING COUNT(*) > 1`"] },
            { label: "Show every duplicated row with details", cells: ["`COUNT(*) OVER (PARTITION BY ...)`"] },
            { label: "Keep one row per group / delete extras", cells: ["`ROW_NUMBER() OVER (PARTITION BY ...)`, keep `rn = 1`"] },
            { label: "Show duplicate pairs", cells: ["Self-join with `a.id < b.id`"] },
            { label: "Check whether a single row has a twin", cells: ["`EXISTS` with a correlated subquery"] },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Interview questions",
      kicker: "7",
      covers: [
        "Interview questions",
        "How do you find duplicate rows in SQL?",
        "How do you delete duplicates but keep one row?",
        "Why use HAVING instead of WHERE here?",
        "How do you list duplicates as pairs?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Find duplicate rows?", md: "Group by the columns that should be unique, keep `HAVING COUNT(*) > 1`. For each row, compute `COUNT(*) OVER (PARTITION BY those columns)` in a subquery and filter above 1." },
            { title: "Delete duplicates, keep one?", md: "`ROW_NUMBER() OVER (PARTITION BY dup_cols ORDER BY id)` in a CTE; delete rows numbered above 1, joining back on the primary key. The `ORDER BY` decides which copy survives." },
            { title: "Why HAVING, not WHERE?", md: "`WHERE` filters rows before grouping, when the group count does not exist yet. `HAVING` filters after `GROUP BY` and can use `COUNT(*)`." },
            { title: "Duplicates as pairs?", md: "Self-join on the duplicate columns with `a.id < b.id`: the strict inequality removes self-matches and mirrored pairs." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Define \"duplicate\" first: group only by those columns, never by the primary key.",
    "`GROUP BY ... HAVING COUNT(*) > 1` = which values repeat; `COUNT(*) OVER (PARTITION BY ...)` = which rows.",
    "Dedupe: `ROW_NUMBER()` per group, keep `rn = 1`; its `ORDER BY` picks the survivor.",
    "Pairs: self-join with `a.id < b.id` (`<>` doubles them).",
    "NULLs group together; normalise text with `LOWER(TRIM(col))`.",
  ],
  omitted: [{ heading: "Practice", reason: "The printed guide's Practice section is a list of question links rendered by the page; the sheet links back to the printed page instead." }],
});
