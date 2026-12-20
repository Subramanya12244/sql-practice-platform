import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/patterns/find-duplicates.md (/patterns/find-duplicates). Converter TP2. */
const CUST =
  "DROP TABLE IF EXISTS customers CASCADE;\nCREATE TABLE customers (customer_id text PRIMARY KEY, contact_name text, city text, country text);\nINSERT INTO customers VALUES\n  ('ALFKI', 'Maria Anders', 'Berlin', 'Germany'), ('ANTON', 'Antonio Moreno', 'México D.F.', 'Mexico'),\n  ('AROUT', 'Thomas Hardy', 'London', 'UK'), ('BOLID', 'Martín Sommer', 'Madrid', 'Spain'),\n  ('BONAP', 'Laurence Lebihan', 'Marseille', 'France'), ('BSBEV', 'Victoria Ashworth', 'London', 'UK'),\n  ('CONSH', 'Elizabeth Brown', 'London', 'UK'), ('FISSA', 'Diego Roel', 'Madrid', 'Spain'),\n  ('PARIS', 'Marie Bertrand', 'Paris', 'France'), ('TORTU', 'Miguel Angel Paolino', 'México D.F.', 'Mexico');";
const MESSY =
  "DROP TABLE IF EXISTS dup_emails CASCADE;\nCREATE TABLE dup_emails (id int PRIMARY KEY, email text);\nINSERT INTO dup_emails VALUES (1, 'A@x.com'), (2, 'a@x.com '), (3, NULL), (4, NULL), (5, 'b@x.com');";

export default defineHandwrittenNote({
  version: 1,
  sourceId: "pattern:find-duplicates",
  sourceHash: "a57350684839",
  title: "Find duplicates",
  summary: "How to find key values that occur more than once with GROUP BY … HAVING COUNT(*) > 1, list every duplicated row with COUNT(*) OVER (PARTITION BY …), and handle case, whitespace and NULL keys.",
  author: "TP2",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTP2", notes: ["Content: passed. Read side by side with patterns/find-duplicates.md; 3/3 printed code verbatim; all brief items present (problem, GROUP BY/HAVING and window PostgreSQL, 10 real customers checked row by row, gate-run outputs, logic, transform + WHERE/HAVING order diagram, performance, mistakes with added case/whitespace/NULL-key example, when to use remove-duplicates next). Whole-site re-run in PGlite: 91 contact names all distinct; same 2 duplicated emails; city/country groups = 10 (London 6, México D.F. 5, São Paulo 4, three of 3, four of 2), so the tie labels are right. The toy email key with a space is labelled. NULL keys form one group, unique constraint allows many NULLs by default: correct.", "Visual: passed. Static 0 broken/long/crowded; PDF 8 pages, 0 missing headings or code lines, 0 out-of-page/overlap/blank; DOM scan 390/1280 light/dark clean. Logical-order diagram FROM > WHERE > GROUP BY > HAVING > ORDER BY is correct. Limitation: no screenshot; layout judged from spec and DOM text."] },
  sections: [
    {
      id: "problem",
      heading: "The problem: values that should be unique",
      kicker: "1",
      layout: "wide",
      covers: ["Problem", "When to use it"],
      blocks: [
        {
          type: "callout",
          tone: "definition",
          title: "Problem",
          md: "Find values that appear **more than once** in columns that should be unique, for example two contact rows with the same email. Northwind has no natural duplicate rows (checked on the whole site data: all 91 contact names are distinct), so the examples build a small table with a CTE.",
        },
        {
          type: "bullets",
          style: "check",
          items: [
            "Data-quality checks **before you add a unique constraint**.",
            "Interview prompts such as \"find duplicate emails\" or \"customers sharing a city\".",
            "Checking a join for **fan-out** (one key matching several rows).",
          ],
        },
      ],
    },
    {
      id: "solution",
      heading: "Solution: GROUP BY … HAVING COUNT(*) > 1",
      kicker: "2",
      layout: "wide",
      covers: ["Solution", "How it works"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Duplicated emails",
            lang: "sql",
            setup: CUST,
            code: "WITH contacts(contact_id, email) AS (\n  SELECT customer_id, lower(contact_name) || '@example.com' FROM customers\n  UNION ALL\n  SELECT 'DUP' || customer_id, lower(contact_name) || '@example.com'\n  FROM customers WHERE customer_id IN ('ALFKI', 'BONAP')\n)\nSELECT email, COUNT(*) AS copies\nFROM contacts\nGROUP BY email\nHAVING COUNT(*) > 1\nORDER BY copies DESC, email;",
            run: "pglite",
            walkthrough: [
              { lines: [1, 6], md: "Build an email per customer, then append copies of two of them with `UNION ALL`." },
              { lines: [9, 9], md: "One group per distinct email." },
              { lines: [10, 10], md: "`HAVING` filters **groups**, after counting." },
            ],
            outputNote: "Printed solution, run on ten real Northwind customers. The whole site data gives the same two rows. The made-up emails keep the space from the contact name; it is a toy key.",
            output: { kind: "table", columns: ["email", "copies"], rows: [["laurence lebihan@example.com", "2"], ["maria anders@example.com", "2"]] },
          },
        },
        {
          type: "transform",
          inputs: [
            {
              type: "table",
              caption: "contacts (part)",
              columns: ["contact_id", "email"],
              rows: [["ALFKI", "maria anders@…"], ["BONAP", "laurence lebihan@…"], ["PARIS", "marie bertrand@…"], ["DUPALFKI", "maria anders@…"], ["DUPBONAP", "laurence lebihan@…"]],
              highlightRows: [0, 1, 3, 4],
            },
          ],
          op: "GROUP BY email HAVING COUNT(*) > 1",
          opLang: "sql",
          output: {
            type: "table",
            caption: "one row per duplicated value",
            columns: ["email", "copies"],
            rows: [["laurence lebihan@…", "2"], ["maria anders@…", "2"]],
            tone: "result",
          },
          caption: "`GROUP BY` collapses equal keys into one group; groups with a count of 1 (like PARIS) are dropped by `HAVING`. Values from the run above, emails shortened.",
        },
      ],
    },
    {
      id: "alternatives",
      heading: "Alternatives: keep every duplicated row",
      kicker: "3",
      layout: "wide",
      covers: ["Alternatives"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Every duplicated row with a window count",
            lang: "sql",
            setup: CUST,
            code: "WITH contacts(contact_id, email) AS (\n  SELECT customer_id, lower(contact_name) || '@example.com' FROM customers\n  UNION ALL\n  SELECT 'DUP' || customer_id, lower(contact_name) || '@example.com'\n  FROM customers WHERE customer_id IN ('ALFKI', 'BONAP')\n)\nSELECT *\nFROM (\n  SELECT c.*, COUNT(*) OVER (PARTITION BY email) AS copies\n  FROM contacts c\n) t\nWHERE copies > 1\nORDER BY email, contact_id;",
            run: "pglite",
            walkthrough: [
              { lines: [9, 9], md: "Same count, but **attached to every row** instead of collapsing them." },
              { lines: [12, 12], md: "A window result can only be filtered one level up, hence the subquery." },
            ],
            outputNote: "Printed query on the sample; same rows on the whole site data. You see which ids to fix.",
            output: {
              kind: "table",
              columns: ["contact_id", "email", "copies"],
              rows: [
                ["BONAP", "laurence lebihan@example.com", "2"],
                ["DUPBONAP", "laurence lebihan@example.com", "2"],
                ["ALFKI", "maria anders@example.com", "2"],
                ["DUPALFKI", "maria anders@example.com", "2"],
              ],
            },
          },
        },
        {
          type: "example",
          example: {
            title: "Customers sharing a country and city",
            lang: "sql",
            setup: CUST,
            code: "SELECT country, city, COUNT(*) AS customers\nFROM customers\nGROUP BY country, city\nHAVING COUNT(*) > 1\nORDER BY customers DESC;",
            run: "pglite",
            walkthrough: [
              { lines: [3, 3], md: "The key is the **pair** (country, city)." },
              { lines: [5, 5], md: "Only sorted by the count: groups with equal counts have no fixed order." },
            ],
            outputNote: "Printed query on the sample: Madrid and México D.F. tie on 2. On the whole site data it returns 10 groups: London 6, México D.F. 5, São Paulo 4, then three groups of 3 and four of 2 whose order inside each tie is not fixed. A duplicate *value*, not a bad row.",
            output: {
              kind: "table",
              columns: ["country", "city", "customers"],
              rows: [["UK", "London", "3"], ["Spain", "Madrid", "2"], ["Mexico", "México D.F.", "2"]],
            },
          },
        },
        {
          type: "comparison",
          title: "GROUP BY or window?",
          rowHeader: "Form",
          columns: [{ title: "Returns" }, { title: "Cost" }],
          rows: [
            { label: "`GROUP BY … HAVING`", cells: ["One row per duplicated value", "Cheaper: collapses rows"], verdict: "good" },
            { label: "`COUNT(*) OVER (PARTITION BY …)`", cells: ["Every duplicated row with its id", "Returns every row first"], verdict: "neutral" },
          ],
        },
      ],
    },
    {
      id: "walkthrough",
      heading: "Execution walkthrough",
      kicker: "4",
      layout: "two-col",
      covers: ["Execution walkthrough"],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "1. Build", md: "The CTE builds the customer emails, then appends 2 copies with `UNION ALL`." },
            { title: "2. Group", md: "`GROUP BY email` forms one group per distinct email." },
            { title: "3. Count", md: "`COUNT(*)` counts rows per group. The two copied emails get 2." },
            { title: "4. Filter groups", md: "`HAVING COUNT(*) > 1` drops all groups with a count of 1." },
            { title: "5. Sort", md: "`ORDER BY` sorts the remaining duplicated emails.", tone: "result" },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Where the filter runs",
            provenance: "conceptual",
            direction: "down",
            desc: "Logical order: FROM, then WHERE on rows, then GROUP BY, then HAVING on groups, then ORDER BY. COUNT(*) only exists after grouping, so it can be tested in HAVING but not in WHERE.",
            nodes: [
              { id: "f", label: "FROM contacts", shape: "db" },
              { id: "w", label: "WHERE", sub: "rows; no aggregates", tone: "warning" },
              { id: "g", label: "GROUP BY email", sub: "COUNT(*) per group" },
              { id: "h", label: "HAVING COUNT(*) > 1", sub: "groups", tone: "result" },
              { id: "o", label: "ORDER BY" },
            ],
            edges: [
              { from: "f", to: "w" },
              { from: "w", to: "g" },
              { from: "g", to: "h" },
              { from: "h", to: "o" },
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
      layout: "wide",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "example",
          example: {
            title: "Normalise keys and decide about NULLs",
            lang: "sql",
            setup: MESSY,
            code: "SELECT email AS raw_key, lower(trim(email)) AS clean_key,\n       COUNT(*) OVER (PARTITION BY email) AS raw_copies,\n       COUNT(*) OVER (PARTITION BY lower(trim(email))) AS clean_copies\nFROM dup_emails\nORDER BY id;",
            run: "pglite",
            walkthrough: [
              { lines: [2, 2], md: "Raw keys: `'A@x.com'` and `'a@x.com '` are different strings, so neither looks duplicated." },
              { lines: [3, 3], md: "`lower(trim(...))` makes them one key: 2 copies." },
              { lines: [2, 3], md: "The two NULL emails form **one group** of 2 in both: decide whether NULLs count as duplicates." },
            ],
            outputNote: "Added example (not in the source), five made-up rows.",
            output: {
              kind: "table",
              columns: ["raw_key", "clean_key", "raw_copies", "clean_copies"],
              rows: [
                ["A@x.com", "a@x.com", "1", "2"],
                ["a@x.com ", "a@x.com", "1", "2"],
                [null, null, "2", "2"],
                [null, null, "2", "2"],
                ["b@x.com", "b@x.com", "1", "1"],
              ],
            },
          },
        },
        {
          type: "bullets",
          style: "cross",
          items: [
            "Putting `COUNT(*) > 1` in `WHERE`. Aggregates are not allowed there, so use `HAVING`.",
            "Grouping by the **primary key** as well. Each group then has one row, so nothing is found.",
            "Forgetting case and whitespace. `'A@x.com'` and `'a@x.com '` differ unless you normalise them with `lower(trim(...))`.",
            "NULL keys form a **single group** in `GROUP BY` (and one partition in a window). Decide whether NULLs count as duplicates; a unique constraint allows many NULLs by default.",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and next steps",
      kicker: "6",
      covers: ["Performance"],
      blocks: [
        {
          type: "bullets",
          style: "check",
          items: [
            "Both forms need a **sort or a hash** over the key columns.",
            "An index on those columns lets PostgreSQL group from an ordered scan.",
            "On large tables `GROUP BY` is cheaper than the window form, because the window form must return every row.",
            "Finding is step one: the remove-duplicates pattern keeps one row per key with `ROW_NUMBER`.",
          ],
        },
      ],
    },
  ],
  takeaways: [
    "`GROUP BY key HAVING COUNT(*) > 1`: one row per duplicated value.",
    "`COUNT(*) OVER (PARTITION BY key)`: every duplicated row.",
    "Aggregates go in `HAVING`, not `WHERE`.",
    "Never include the primary key in the group key.",
    "Normalise with `lower(trim(...))`; decide about NULL keys.",
  ],
});
