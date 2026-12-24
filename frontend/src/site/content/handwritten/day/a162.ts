import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/a162.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "merged = src.merge(tgt, on=\"order_id\", how=\"outer\", suffixes=(\"_src\", \"_tgt\"), indicator=True)\nmissing = merged.loc[merged[\"_merge\"] == \"left_only\", \"order_id\"]      # in source only\nextra   = merged.loc[merged[\"_merge\"] == \"right_only\", \"order_id\"]     # in target only\nboth    = merged[merged[\"_merge\"] == \"both\"]",
  /* 1 */ "SELECT <key>, <columns> FROM source\nEXCEPT\nSELECT <key>, <columns> FROM target;\n\nSELECT COALESCE(s.<key>, t.<key>) AS key, s.<col> AS source_value, t.<col> AS target_value\nFROM source s FULL OUTER JOIN target t ON t.<key> = s.<key>\nWHERE s.<key> IS NULL OR t.<key> IS NULL OR s.<col> IS DISTINCT FROM t.<col>;",
  /* 2 */ "import os\nimport pandas as pd\nimport psycopg\n\nwith psycopg.connect(os.environ[\"SOURCE_DSN\"]) as src_conn, psycopg.connect(os.environ[\"TARGET_DSN\"]) as tgt_conn:\n    src = pd.read_sql_query(\"SELECT order_id, amount_eur FROM orders ORDER BY order_id\", src_conn)\n    tgt = pd.read_sql_query(\"SELECT order_id, amount_eur FROM sales_orders ORDER BY order_id\", tgt_conn)",
  /* 3 */ "import pandas as pd\n\nsrc = pd.DataFrame({\"order_id\": [1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008],\n                    \"amount_eur\": [1200.5, 310.0, 89.9, 50.0, 2050.0, 45.5, 99.0, 12.25]})\ntgt = pd.DataFrame({\"order_id\": [1001, 1002, 1003, 1005, 1006, 1007, 1008, 1009],\n                    \"amount_eur\": [1200.5, 310.0, 89.9, 2050.0, 54.5, 99.0, 12.25, 500.0]})\n\nrows = [\n    (\"row count\", len(src), len(tgt)),\n    (\"total amount\", round(float(src[\"amount_eur\"].sum()), 2), round(float(tgt[\"amount_eur\"].sum()), 2)),\n    (\"distinct keys\", int(src[\"order_id\"].nunique()), int(tgt[\"order_id\"].nunique())),\n]\nfor check, s, t in rows:\n    diff = round(t - s, 2)\n    print(f\"{check:14} {s:>9} {t:>9} {diff:>7} {'OK' if abs(diff) <= 0.005 else 'FAIL'}\")",
  /* 4 */ "row count              8         8       0 OK\ntotal amount     3857.15   4316.15   459.0 FAIL\ndistinct keys          8         8       0 OK",
  /* 5 */ "import pandas as pd\n\nsrc = pd.DataFrame({\"order_id\": [1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008],\n                    \"amount_eur\": [1200.5, 310.0, 89.9, 50.0, 2050.0, 45.5, 99.0, 12.25]})\ntgt = pd.DataFrame({\"order_id\": [1001, 1002, 1003, 1005, 1006, 1007, 1008, 1009],\n                    \"amount_eur\": [1200.5, 310.0, 89.9, 2050.0, 54.5, 99.0, 12.25, 500.0]})\n\nmerged = src.merge(tgt, on=\"order_id\", how=\"outer\", suffixes=(\"_src\", \"_tgt\"), indicator=True)\nprint(merged[\"_merge\"].value_counts().sort_index().to_dict())\nprint(\"missing in target:\", merged.loc[merged[\"_merge\"] == \"left_only\", \"order_id\"].tolist())\nprint(\"extra in target:\", merged.loc[merged[\"_merge\"] == \"right_only\", \"order_id\"].tolist())\nprint(\"duplicate keys in target:\", tgt.loc[tgt[\"order_id\"].duplicated(keep=False), \"order_id\"].tolist())",
  /* 6 */ "{'left_only': 1, 'right_only': 1, 'both': 7}\nmissing in target: [1004]\nextra in target: [1009]\nduplicate keys in target: []",
  /* 7 */ "import pandas as pd\n\nprint(\"0.1 + 0.2 == 0.3:\", 0.1 + 0.2 == 0.3, \"| within tolerance:\", abs((0.1 + 0.2) - 0.3) <= 0.005)\n\nsrc = pd.DataFrame({\"order_id\": [1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008],\n                    \"amount_eur\": [1200.5, 310.0, 89.9, 50.0, 2050.0, 45.5, 99.0, 12.25]})\ntgt = pd.DataFrame({\"order_id\": [1001, 1002, 1003, 1005, 1006, 1007, 1008, 1009],\n                    \"amount_eur\": [1200.5, 310.0, 89.9, 2050.0, 54.5, 99.0, 12.25, 500.0]})\nboth = src.merge(tgt, on=\"order_id\", how=\"inner\", suffixes=(\"_src\", \"_tgt\"))\nboth[\"diff\"] = (both[\"amount_eur_tgt\"] - both[\"amount_eur_src\"]).round(2)\nchanged = both[both[\"diff\"].abs() > 0.005]\nprint(\"compared:\", len(both), \"changed:\", len(changed))\nprint(changed.to_string(index=False))",
  /* 8 */ "0.1 + 0.2 == 0.3: False | within tolerance: True\ncompared: 7 changed: 1\n order_id  amount_eur_src  amount_eur_tgt  diff\n     1006            45.5            54.5   9.0",
  /* 9 */ "import pandas as pd\n\nsrc = pd.DataFrame({\"order_id\": [1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008],\n                    \"status\": [\"paid\", \"paid\", \"failed\", \"refunded\", \"paid\", \"paid\", \"failed\", \"paid\"],\n                    \"amount_eur\": [1200.5, 310.0, 89.9, 50.0, 2050.0, 45.5, 99.0, 12.25]})\ntgt = pd.DataFrame({\"order_id\": [1001, 1002, 1003, 1005, 1006, 1007, 1008, 1009],\n                    \"status\": [\"paid\", \"paid\", \"failed\", \"paid\", \"paid\", \"failed\", \"paid\", \"paid\"],\n                    \"amount_eur\": [1200.5, 310.0, 89.9, 2050.0, 54.5, 99.0, 12.25, 500.0]})\n\na = src.groupby(\"status\")[\"amount_eur\"].agg(source_rows=\"count\", source_total=\"sum\")\nb = tgt.groupby(\"status\")[\"amount_eur\"].agg(target_rows=\"count\", target_total=\"sum\")\nby_status = a.join(b, how=\"outer\").fillna(0)\nby_status[[\"source_rows\", \"target_rows\"]] = by_status[[\"source_rows\", \"target_rows\"]].astype(\"int64\")\nby_status[\"difference\"] = (by_status[\"target_total\"] - by_status[\"source_total\"]).round(2)\nprint(by_status.to_string())",
  /* 10 */ "          source_rows  source_total  target_rows  target_total  difference\nstatus                                                                    \nfailed              2        188.90            2        188.90         0.0\npaid                5       3618.25            6       4127.25       509.0\nrefunded            1         50.00            0          0.00       -50.0",
  /* 11 */ "DROP TABLE IF EXISTS rc_source;\nDROP TABLE IF EXISTS rc_target;\nCREATE TABLE rc_source (order_id integer PRIMARY KEY, amount_eur numeric(12,2));\nCREATE TABLE rc_target (order_id integer PRIMARY KEY, amount_eur numeric(12,2));\nINSERT INTO rc_source VALUES (1001, 1200.50), (1002, 310), (1003, 89.90), (1004, 50), (1005, 2050), (1006, 45.50), (1007, 99), (1008, 12.25);\nINSERT INTO rc_target VALUES (1001, 1200.50), (1002, 310), (1003, 89.90), (1005, 2050), (1006, 54.50), (1007, 99), (1008, 12.25), (1009, 500);\nSELECT COALESCE(s.order_id, t.order_id) AS order_id,\n       s.amount_eur AS source_amount,\n       t.amount_eur AS target_amount,\n       CASE WHEN t.order_id IS NULL THEN 'missing in target'\n            WHEN s.order_id IS NULL THEN 'extra in target'\n            ELSE 'changed' END AS problem\nFROM rc_source s\nFULL OUTER JOIN rc_target t ON t.order_id = s.order_id\nWHERE s.order_id IS NULL OR t.order_id IS NULL OR s.amount_eur IS DISTINCT FROM t.amount_eur\nORDER BY 1;",
  /* 12 */ "order_id | source_amount | target_amount | problem\n1004 | 50.00 | NULL | missing in target\n1006 | 45.50 | 54.50 | changed\n1009 | NULL | 500.00 | extra in target",
  /* 13 */ "import sqlite3\nimport pandas as pd\n\nconn = sqlite3.connect(\":memory:\")\nconn.execute(\"CREATE TABLE source (order_id INTEGER, amount_eur REAL)\")\nconn.execute(\"CREATE TABLE target (order_id INTEGER, amount_eur REAL)\")\nconn.executemany(\"INSERT INTO source VALUES (?, ?)\", [(1001, 1200.5), (1002, 310.0), (1003, 89.9), (1004, 50.0), (1005, 2050.0), (1006, 45.5), (1007, 99.0), (1008, 12.25)])\nconn.executemany(\"INSERT INTO target VALUES (?, ?)\", [(1001, 1200.5), (1002, 310.0), (1003, 89.9), (1005, 2050.0), (1006, 54.5), (1007, 99.0), (1008, 12.25), (1009, 500.0)])\nsrc = pd.read_sql_query(\"SELECT order_id, amount_eur FROM source ORDER BY order_id\", conn)\ntgt = pd.read_sql_query(\"SELECT order_id, amount_eur FROM target ORDER BY order_id\", conn)\nconn.close()\n\nrejected = {1004}                      # keys the loader rejected on purpose and logged\n\ndef reconcile(src, tgt, rejected, tol=0.005):\n    m = src.merge(tgt, on=\"order_id\", how=\"outer\", suffixes=(\"_s\", \"_t\"), indicator=True)\n    missing = sorted(set(m.loc[m[\"_merge\"] == \"left_only\", \"order_id\"]) - rejected)\n    extra = sorted(m.loc[m[\"_merge\"] == \"right_only\", \"order_id\"])\n    both = m[m[\"_merge\"] == \"both\"]\n    changed = sorted(both.loc[(both[\"amount_eur_t\"] - both[\"amount_eur_s\"]).abs() > tol, \"order_id\"])\n    dupes = sorted(tgt.loc[tgt[\"order_id\"].duplicated(), \"order_id\"])\n    checks = [\n        (\"keys missing in target (not rejected)\", missing),\n        (\"keys extra in target\", extra),\n        (\"amounts changed\", changed),\n        (\"duplicate keys in target\", dupes),\n    ]\n    return [(name, keys, \"OK\" if not keys else \"FAIL\") for name, keys in checks]\n\nreport = reconcile(src, tgt, rejected)\nfor name, keys, status in report:\n    print(f\"{status:4} {name}: {keys}\")\nprint(\"overall:\", \"PASS\" if all(s == \"OK\" for _, _, s in report) else \"FAIL\")",
  /* 14 */ "OK   keys missing in target (not rejected): []\nFAIL keys extra in target: [1009]\nFAIL amounts changed: [1006]\nOK   duplicate keys in target: []\noverall: FAIL",
];

const SETUP_A = "CREATE TABLE rc_source (order_id integer PRIMARY KEY, amount_eur numeric(12,2));\nCREATE TABLE rc_target (order_id integer PRIMARY KEY, amount_eur numeric(12,2));\nINSERT INTO rc_source VALUES (1001, 1200.50), (1002, 310), (1003, 89.90), (1004, 50), (1005, 2050), (1006, 45.50), (1007, 99), (1008, 12.25);\nINSERT INTO rc_target VALUES (1001, 1200.50), (1002, 310), (1003, 89.90), (1005, 2050), (1006, 54.50), (1007, 99), (1008, 12.25), (1009, 500);";
const EX_A = "SELECT 'missing in target' AS side, order_id FROM (\n  SELECT order_id FROM rc_source\n  EXCEPT\n  SELECT order_id FROM rc_target) AS m\nUNION ALL\nSELECT 'extra in target', order_id FROM (\n  SELECT order_id FROM rc_target\n  EXCEPT\n  SELECT order_id FROM rc_source) AS e\nUNION ALL\nSELECT 'row differs', order_id FROM (\n  SELECT order_id, amount_eur FROM rc_target\n  EXCEPT\n  SELECT order_id, amount_eur FROM rc_source) AS d\nORDER BY order_id, side;";

/** Handwritten counterpart of content/daily/days/a162.md (Daily analyst day 162). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a162",
  sourceHash: "6d835109a78f",
  title: "Day 162: Source-to-target validation and reconciliation",
  summary: "After a load, compare source and target on a ladder of checks (row counts, totals, key sets, values per key with a tolerance) and use group totals to locate a difference, in pandas with an outer merge and indicator=True or in SQL with EXCEPT and a full outer join, then write a reconciliation report where every difference is explained by a counted reason or fails the job.",
  author: "TA09",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTA09", notes: [
    "Content: a162.md read side by side. Source blocks verbatim (gate); the 5 printed `python run` blocks re-run (match); Example 5 SQL re-run in PGlite (match). TA09 source issue (intro says EXCEPT both ways, code runs only the FULL OUTER JOIN) handled by the added EXCEPT example (gate-verified; 1009 appears twice, explained). Ladder, explained-or-failed and FULL OUTER JOIN diagrams correct; all annotation lines checked. The by_status dataframe is a 3-of-5-column excerpt whose headers match the code.",
    "Visual (text evidence only, no screenshots): static check drawn 7, broken/longLines/crowded all empty; PDF 18 pages, no missing headings or code lines, no out-of-page text, overlaps or blank pages; diagram specs read against the code (edge direction, node labels, tones).",
    "DOM: lead scan qa/tn/daily-analyst-09-visual-{desktop,mobile}.json (2026-12-24, 1280 and 390 px, light and dark): status 200, overflow 0, switcher 1, 20 sections, 10 SVGs with none empty, clipped or overlapping, one h1 with no heading skips, no contrast failures, no console errors."
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Compare source and target on **row counts** and **totals**; say what each can and cannot catch.",
          "Name the rows that differ with a **key comparison**: missing in the target, extra in the target, duplicated.",
          "Compare **values** for keys on both sides, with a **tolerance** for decimal amounts.",
          "Locate a difference with **totals per group**; write a reconciliation report with OK or FAIL per check.",
          "Run the comparison in SQL (`EXCEPT`, outer join) on the PostgreSQL-compatible database and in pandas on tables read with `read_sql_query`.",
        ] },
      ],
    },
    {
      id: "what-for",
      heading: "What reconciliation is for",
      kicker: "2",
      layout: "two-col",
      covers: ["Understand", "What reconciliation is for"],
      blocks: [
        { type: "glossary", items: [
          { term: "Source-to-target validation", md: "compare what was **supposed to arrive** with what is in the table. Question: is the target a faithful copy of the source?", tone: "definition" },
          { term: "Reconciliation", md: "the same comparison written up as a **report**: which checks passed, which failed, by how much, which rows.", tone: "definition" },
        ] },
        { type: "bullets", style: "cross", tone: "warning", items: [
          "An extract filter is a day short.",
          "A type conversion truncates a decimal.",
          "A retry duplicates a batch.",
          "A test row is left in the target.",
          "A header change shifts a column.",
        ] },
        { type: "margin", tone: "warning", md: "None of these raises an error. All produce wrong reports, found weeks later." },
      ],
    },
    {
      id: "ladder",
      heading: "The ladder of checks",
      kicker: "3",
      layout: "wide",
      covers: ["The ladder of checks"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From cheap and coarse to expensive and exact",
            desc: "Row counts catch lost batches and duplicated loads but not a lost row balanced by an extra one. Totals catch changed values and truncated decimals but can be fooled by cancelling errors. The key comparison is the first check that names rows: missing, extra, duplicated. The value comparison checks each column for keys on both sides and is the most expensive. Group totals sit beside the ladder as a locator: they show where a difference is.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "cnt", label: "row counts", sub: "lost / doubled batch" },
              { id: "tot", label: "totals", sub: "changed values" },
              { id: "key", label: "key comparison", sub: "names the rows", tone: "definition" },
              { id: "val", label: "value comparison", sub: "per key, per column", tone: "advanced" },
              { id: "grp", label: "group totals", sub: "a locator", shape: "note" },
            ],
            edges: [
              { from: "cnt", to: "tot", label: "+ changed values" },
              { from: "tot", to: "key", label: "+ names the rows" },
              { from: "key", to: "val", label: "+ values per key" },
              { from: "tot", to: "grp", label: "where?", style: "dashed" },
            ],
            caption: "Each rung adds what the rung before it misses (grid below). Edge labels: what the next rung adds.",
          },
        },
        { type: "comparison", title: "What each check can and cannot catch", columns: [{ title: "Catches" }, { title: "Misses" }], rows: [
          { label: "Row counts", cells: ["lost batches, duplicated loads; fast", "a lost row balanced by an extra one"] },
          { label: "Totals (sum; min, max, distinct)", cells: ["changed values, truncated decimals", "errors that cancel: one +9, another -9"] },
          { label: "Key comparison", cells: ["exactly which keys are **missing**, **extra**, **duplicated**", "a changed value on a key both sides have"] },
          { label: "Value comparison", cells: ["the row whose amount went 45.5 to 54.5", "nothing on the compared columns; costly, so often sampled"], verdict: "good" },
          { label: "Group totals", cells: ["**where**: one month, or everywhere", "not a rung of exactness"], verdict: "neutral" },
        ] },
      ],
    },
    {
      id: "tolerances",
      heading: "Tolerances and expected differences",
      kicker: "4",
      layout: "two-col",
      covers: ["Tolerances and expected differences"],
      blocks: [
        { type: "callout", tone: "warning", title: "A perfect-match rule raises false alarms", md: "Floats carry tiny binary errors: `0.1 + 0.2` is `0.30000000000000004`. Compare money with a **tolerance** (difference at most `0.005` for two decimals) or round both sides first. Text can differ by invisible whitespace or case: Day 160's cleaning removes that before comparing." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Every difference: explained or failed",
            desc: "Each difference found is checked against named, counted reasons such as the reject list of rows the load refused on purpose. If it is explained, it is subtracted and counted. Otherwise it is reported as a failure. A few rows are always different is how real problems get ignored.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "d", label: "a difference", shape: "pill" },
              { id: "q", label: "named, counted reason?", sub: "e.g. reject list", shape: "diamond" },
              { id: "ok", label: "subtract and count", tone: "result" },
              { id: "fail", label: "report as FAIL", tone: "warning" },
            ],
            edges: [
              { from: "d", to: "q" },
              { from: "q", to: "ok", label: "yes" },
              { from: "q", to: "fail", label: "no" },
            ],
          },
        },
      ],
    },
    {
      id: "where-it-runs",
      heading: "Where the comparison runs",
      kicker: "5",
      layout: "wide",
      covers: ["Where the comparison runs"],
      blocks: [
        {
          type: "compare",
          left: { title: "Both tables in one database: SQL", tone: "definition", blocks: [
            { type: "bullets", style: "dot", items: ["`EXCEPT`: rows of one query the other lacks.", "`FULL OUTER JOIN` on the key: both sides side by side, `NULL` on the side that lacks the row.", "Data stays in the database; only the differences travel."] },
          ] },
          right: { title: "Source is a file or another system: pandas", tone: "advanced", blocks: [
            { type: "bullets", style: "dot", items: ["Load both into DataFrames.", "`merge(..., how=\"outer\", indicator=True)` adds `_merge`: `left_only`, `right_only` or `both`."] },
          ] },
          verdict: "Both are shown in this lesson and give the same answer (Examples 2 and 5).",
        },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["order_id"], rows: [[1003], [1004], [1006]], caption: "src (excerpt)" },
            { type: "table", columns: ["order_id"], rows: [[1003], [1006], [1009]], caption: "tgt (excerpt)" },
          ],
          op: "src.merge(tgt, on=\"order_id\", how=\"outer\", indicator=True)",
          opLang: "python",
          output: { type: "table", columns: ["order_id", "_merge"], rows: [[1003, "both"], [1004, "left_only"], [1006, "both"], [1009, "right_only"]], highlightRows: [1, 3] },
          caption: "The indicator splits keys three ways. Excerpt of the lesson's data: 1004 only in the source (missing), 1009 only in the target (extra).",
        },
      ],
    },
    {
      id: "report",
      heading: "What a good report contains",
      kicker: "6",
      layout: "two-col",
      covers: ["What a good report contains"],
      blocks: [
        { type: "table", columns: ["check", "source", "target", "difference", "status"], rows: [
          ["row count", 8, 8, 0, "OK"],
          ["total amount", 3857.15, 4316.15, 459.0, "FAIL"],
        ], caption: "One row per check (values from Example 1's output). Below it, detail lists name the keys behind each failure: \"keys 1004 and 1010 missing\" is actionable, \"2 keys missing\" is not." },
        { type: "steps", items: [
          { title: "Produced by code on every load" },
          { title: "Stored with the load log" },
          { title: "Any FAIL raises an error", md: "so a person is told.", tone: "warning" },
        ] },
        { type: "margin", md: "A report that is only printed and never acted on is decoration." },
      ],
    },
    {
      id: "misconception",
      heading: "Why it matters, and the misconception",
      kicker: "7",
      layout: "two-col",
      covers: ["Why it matters, and the misconception"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["\"The counts match, so the load is fine.\"", "\"A mismatch means the target is wrong.\""] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Counts are the cheapest and weakest check: this lesson's data has equal counts with one missing row, one extra row and one changed amount.", "The source may have changed between the extract and the check: record **when** each side was read."] }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "wide",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: SRC[0], caption: "The pandas key comparison.", annotations: [
          { line: 1, note: "Outer: keep keys from both sides. `indicator=True` adds `_merge`." },
          { line: 4, note: "Keys on both sides: ready for the value comparison." },
        ] },
        { type: "code", lang: "sql", code: SRC[1], caption: "The SQL templates (marked `sql-syntax` in the lesson: angle brackets are placeholders).", annotations: [
          { line: 2, note: "Rows of the source that the target lacks." },
          { line: 5, note: "`COALESCE`: the key from whichever side has it." },
          { line: 7, note: "Missing, extra, or a value that differs (null-safe)." },
        ] },
        { type: "code", lang: "python", code: SRC[2], caption: "With PostgreSQL and `psycopg`: two databases read into pandas. As printed in the lesson; needs servers, not run here.", annotations: [
          { line: 5, note: "Two connections, DSNs from environment variables." },
        ] },
        { type: "table", columns: ["Function or clause", "Returns or does"], rows: [
          ["`a.merge(b, on=key, how=\"outer\", indicator=True)`", "Both sides side by side; `_merge` is `left_only`, `right_only` or `both`."],
          ["`df[key].duplicated()`", "True for repeated keys; `duplicated(keep=False)` marks all copies."],
          ["`set(a) - set(b)`", "Keys in `a` but not in `b`."],
          ["`(x - y).abs() > tol`", "Mask of values that differ by more than the tolerance."],
          ["`df.groupby(col)[measure].sum()`", "Totals per group, to locate a difference."],
          ["`EXCEPT`", "Rows of the first query that the second does not return."],
          ["`FULL OUTER JOIN ... IS DISTINCT FROM`", "All keys of both sides; null-safe comparison of values."],
        ] },
      ],
    },
    {
      id: "the-data",
      heading: "Learn by example: one flawed load",
      kicker: "9",
      layout: "wide",
      covers: ["Learn by example"],
      blocks: [
        { type: "dataframe", name: "src vs tgt (amount_eur)", columns: ["src", "tgt"], index: [1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008, 1009], rows: [[1200.5, 1200.5], [310.0, 310.0], [89.9, 89.9], [50.0, null], [2050.0, 2050.0], [45.5, 54.5], [99.0, 99.0], [12.25, 12.25], [null, 500.0]], highlight: { rows: [3, 5, 8], tone: "warning" }, caption: "Eight orders each. 1004 **missing**, test order 1009 **extra**, 1006 typed 54.5 instead of 45.5. The counts agree." },
        { type: "margin", md: "`sqlite3` stands in for PostgreSQL where tables are needed (`?` not `%s`, loose types; older SQLite writes null-safe `IS DISTINCT FROM` as `IS NOT`), so the SQL comparison runs on the PostgreSQL-compatible database in Example 5." },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: counts and totals",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 1: Counts and totals"],
      blocks: [
        { type: "code", lang: "python", code: SRC[3], annotations: [
          { line: 8, note: "One tuple per check: name, source value, target value." },
          { line: 10, note: "Totals rounded to cents." },
          { line: 14, note: "Difference target minus source." },
          { line: 15, note: "OK within half a cent, else FAIL." },
        ] },
        { type: "code", lang: "text", code: SRC[4], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
        { type: "callout", tone: "warning", title: "Count-only would pass", md: "Counts and distinct keys agree; the total is **459.0 higher** in the target. It proves something differs, but not what." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: the key comparison",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 2: The key comparison"],
      blocks: [
        { type: "code", lang: "python", code: SRC[5], annotations: [
          { line: 8, note: "Outer merge with the indicator column." },
          { line: 9, note: "How many keys fall in each group." },
          { line: 10, note: "`left_only` = in source only = missing in target." },
          { line: 11, note: "`right_only` = extra in target." },
          { line: 12, note: "`keep=False` lists every copy of a repeated key." },
        ] },
        { type: "code", lang: "text", code: SRC[6], caption: "Output shown in the lesson (re-run: matches)." },
        { type: "prose", md: "Now the report **names rows**: 1004 was lost, 1009 should not be there. The empty duplicate list is an answer too." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: values, with a tolerance",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: Values for the keys on both sides, with a tolerance"],
      blocks: [
        { type: "code", lang: "python", code: SRC[7], annotations: [
          { line: 3, note: "Why a tolerance: `==` fails on float noise, half a cent does not." },
          { line: 9, note: "Inner merge: only the seven keys on both sides." },
          { line: 10, note: "Difference per key, rounded to cents." },
          { line: 11, note: "Changed = more than half a cent apart." },
        ] },
        { type: "code", lang: "text", code: SRC[8], caption: "Output shown in the lesson (re-run: matches)." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["order_id", "amount_eur_src", "amount_eur_tgt"], rows: [[1005, 2050.0, 2050.0], [1006, 45.5, 54.5], [1007, 99.0, 99.0]], caption: "both (3 of 7 rows)" }],
          op: "both[both[\"diff\"].abs() > 0.005]",
          opLang: "python",
          output: { type: "table", columns: ["order_id", "amount_eur_src", "amount_eur_tgt", "diff"], rows: [[1006, 45.5, 54.5, 9.0]], tone: "warning" },
          caption: "The one row no count or key check could find. A difference divisible by 9 is the classic sign of **transposed digits**: 455 vs 545 differ by 90, 45.5 vs 54.5 by 9.0.",
        },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: locate with group totals",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 4: Locate a difference with group totals"],
      blocks: [
        { type: "code", lang: "python", code: SRC[9], annotations: [
          { line: 10, note: "Rows and total per status, source side." },
          { line: 11, note: "The same for the target." },
          { line: 12, note: "Outer join: a status on one side only still appears; `fillna(0)` for the missing side." },
          { line: 13, note: "Back to integers after `fillna`." },
          { line: 14, note: "Difference per group." },
        ] },
        { type: "code", lang: "text", code: SRC[10], caption: "Output shown in the lesson (re-run: matches)." },
        { type: "dataframe", name: "by_status", columns: ["source_total", "target_total", "difference"], index: ["failed", "paid", "refunded"], rows: [["188.90", "188.90", 0.0], ["3618.25", "4127.25", 509.0], ["50.00", "0.00", -50.0]], highlight: { rows: [1, 2], tone: "warning" }, caption: "`refunded` lost 50.0 (order 1004); `paid` gained 509.0 (extra 500.0 + the 9.0 change); `failed` agrees. Groups move in different directions." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: the comparison in SQL",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 5: The comparison in SQL"],
      blocks: [
        { type: "code", lang: "sql", code: SRC[11], caption: "Runs on the PostgreSQL-compatible browser database (re-run in PGlite: matches).", annotations: [
          { line: 3, note: "`numeric(12,2)`: exact decimals, so equality is safe here." },
          { line: 7, note: "The key from whichever side has the row." },
          { line: 10, note: "Label the kind of problem." },
          { line: 14, note: "Full outer join on the key keeps unmatched rows of both sides." },
          { line: 15, note: "Keep only missing, extra or changed rows." },
        ] },
        { type: "code", lang: "text", code: SRC[12], caption: "Output shown in the lesson." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "FULL OUTER JOIN sorts every key into one of four",
            desc: "Each key from rc_source and rc_target lands in the joined result. Source-only keys (target NULL) are missing in target: 1004. Target-only keys (source NULL) are extra: 1009. Keys on both sides with distinct amounts are changed: 1006. Keys on both sides with equal amounts are filtered out by the WHERE: five rows.",
            provenance: "real",
            direction: "down",
            nodes: [
              { id: "j", label: "rc_source ⟗ rc_target", sub: "ON order_id", shape: "db" },
              { id: "m", label: "missing in target", sub: "1004", tone: "warning" },
              { id: "x", label: "extra in target", sub: "1009", tone: "warning" },
              { id: "c", label: "changed", sub: "1006", tone: "warning" },
              { id: "eq", label: "equal: filtered out", sub: "5 rows", tone: "result" },
            ],
            edges: [
              { from: "j", to: "m", label: "t is NULL" },
              { from: "j", to: "x", label: "s is NULL" },
              { from: "j", to: "c", label: "IS DISTINCT FROM" },
              { from: "j", to: "eq", label: "same amount", style: "dashed" },
            ],
            caption: "With float columns you would compare with a tolerance, as in Example 3.",
          },
        },
        { type: "example", example: {
          title: "EXCEPT in both directions on the same two tables",
          lang: "sql",
          setup: SETUP_A,
          code: EX_A,
          run: "pglite",
          output: { kind: "table", columns: ["side", "order_id"], rows: [["missing in target", "1004"], ["row differs", "1006"], ["extra in target", "1009"], ["row differs", "1009"]] },
          walkthrough: [
            { lines: [1, 4], md: "Keys of the source that the target lacks: 1004." },
            { lines: [6, 9], md: "Keys of the target that the source lacks: 1009." },
            { lines: [11, 15], md: "Whole rows (key and amount) of the target not in the source: the changed 1006, **and** the extra 1009 again. A row-level `EXCEPT` mixes extra rows with changed ones, so run the key-only `EXCEPT` too, or use the full outer join that labels each problem." },
          ],
        } },
      ],
    },
    {
      id: "example-6",
      heading: "Example 6: a reconciliation report",
      kicker: "15",
      layout: "two-col",
      covers: ["Example 6: A reconciliation report from two tables"],
      blocks: [
        { type: "code", lang: "python", code: SRC[13], annotations: [
          { line: 9, note: "Both sides read with `read_sql_query` (`sqlite3` stands in for two PostgreSQL connections)." },
          { line: 13, note: "Keys rejected on purpose and logged: an explained difference." },
          { line: 17, note: "Missing keys minus the reject list." },
          { line: 20, note: "Changed amounts beyond the tolerance." },
          { line: 21, note: "Duplicate keys in the target." },
          { line: 28, note: "Each check: name, keys, OK when the list is empty." },
          { line: 33, note: "Overall status. A scheduled job would raise an error here." },
        ] },
        { type: "code", lang: "text", code: SRC[14], caption: "Output shown in the lesson (re-run: matches)." },
        { type: "table", columns: ["status", "check", "keys"], rows: [
          ["OK", "keys missing in target (not rejected)", "[]"],
          ["FAIL", "keys extra in target", "[1009]"],
          ["FAIL", "amounts changed", "[1006]"],
          ["OK", "duplicate keys in target", "[]"],
        ], highlightRows: [1, 2], caption: "overall: FAIL. Order 1004 is explained by the reject list; the other problems remain." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "16",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Reconciliation on the job", columns: [{ title: "Checks" }, { title: "Use" }], rows: [
          { label: "After every scheduled load", cells: ["counts, totals, keys (Ex. 1, 2)", "stop the pipeline when a key is missing, before a dashboard refreshes on wrong data"] },
          { label: "Migrating a table", cells: ["group totals + key comparison (Ex. 4, 5)", "where the new warehouse differs: a filter, a type or a time zone?"] },
          { label: "Finance sign-off", cells: ["source total, target total, difference + reject list (Ex. 6)", "attached to the month-end close"] },
          { label: "Data-quality monitoring", cells: ["share of rows with changed values over time", "a sudden jump points to a source-system change"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "17",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "bullets", style: "cross", items: [
          "Trusting equal row counts: a lost row and a test row cancel. Always compare the keys.",
          "Comparing float amounts with `==`: tiny binary errors cause false alarms. Use `abs(diff) <= tolerance` or round both sides.",
          "An **inner** merge for the key comparison drops exactly the rows you are looking for. Use `how=\"outer\"` with `indicator=True`.",
          "Counting duplicates after a join: a join repeats rows (Day 159). Check `duplicated()` on each table before joining.",
          "Ignoring a known difference without recording it. Keep an explicit reject list so expected differences are counted.",
        ] },
        { type: "glossary", items: [
          { term: "checks", md: "count, total, distinct keys, key sets, values per key, totals per group" },
          { term: "indicator", md: "`merge(how=\"outer\", indicator=True)` gives `left_only`, `right_only`, `both`" },
          { term: "duplicates", md: "`duplicated(keep=False)` shows all copies of a repeated key" },
          { term: "tolerance", md: "`abs(target - source) <= 0.005` for two-decimal amounts" },
          { term: "SQL", md: "`EXCEPT` both ways, or `FULL OUTER JOIN ... WHERE ... IS DISTINCT FROM`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 163 preview",
      kicker: "18",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "On a later day, without the lesson: two order DataFrames (about 10 rows); the target has one missing key, one extra key, one changed amount." },
          { title: "Write", md: "`reconcile(src, tgt)` returning the three lists." },
          { title: "Check yourself", md: "the counts are equal, the function still reports the three problems, and a reject set removes the missing key from the report.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 163 (REST API data)", md: "HTTP basics, API keys, pagination, rate limits. Open the docs of any public API you know and find: how requests are authenticated, how long lists are split into pages, and the limit on requests per minute." },
      ],
    },
  ],
  takeaways: [
    "Compare in a ladder: counts, totals, keys, values; group totals locate a difference.",
    "Equal counts do not mean equal tables: a missing and an extra row cancel.",
    "A key comparison names the rows: missing, extra, duplicated.",
    "Compare decimals with a tolerance (or exact `numeric`), never `==` on floats.",
    "Every difference is explained by a counted reason, such as a reject list, or reported as a failure.",
    "Reports are produced by code on every load and fail the job when a check fails.",
  ],
});
