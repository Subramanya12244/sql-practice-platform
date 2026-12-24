import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a154.md (Daily analyst day 154). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a154",
  sourceHash: "e86a837a0ae2",
  title: "Day 154: Scenario 2: customer segmentation with RFM rules, profiles and expected return",
  summary: "Segmentation starts from the decision it supports: explicit, mutually exclusive RFM rules in one SQL CASE give a handful of segments, profiling describes them with measures not used in the rules, size, coverage and stability checks (a transition table at two dates) keep them honest, and each segment gets an expected return with stated assumptions and a test.",
  author: "TA08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed Example 3 caption (no recent single column at all) per HTA08 [minor].", "HX2 re-check: caption parenthesis equals HTA08's right text; the dataframe has only the columns active repeat, lapsed repeat, lapsed single, so the late table has no \"recent single\" column. One-line change. Gate day:a154 passed; static/PDF dl-fix-4 clean. DOM dl-fix-4 JSON not available at re-check time (content-only fix).", "Content: read side by side with daily/days/a154.md in full; every ##/### heading taught. Gate (handwrittenNotes, incl. sourceHash and verbatim code) passed. The 2 printed sql run blocks (Northwind in PGlite) and the 2 python run blocks re-run: identical. New CASE-order example re-run by the gate (E at exactly 365 days is active repeat; walkthrough ranges [2,2], [3,3], [5,7] cover the final statement). Expected-return formula matches the source. Every annotation line ref lands on the intended line.", "[minor] content | example-3 / dataframe 'early (rows) to late (columns)', caption (a154.ts:348) | wrong: '(that column is empty)' | right: '(the late table has no \"recent single\" column at all)'. The lesson's crosstab and the dataframe have only three columns, so there is no empty column to find.", "Visual (text evidence only): static check (TN_LABEL=daily-analyst-08) 6 drawn diagrams, broken/longLines/crowded all empty. PDF 14 pages: every heading and every code first/last line present, no out-of-page text, no overlaps, no blank pages. Diagram specs read: the rule tree's yes/no edges match the CASE order; tones match the content.", "DOM (lead's scan qa/tn/daily-analyst-08-visual-{desktop,mobile}.json, 390 and 1280 px, light and dark): status 200, overflow 0, switcher present, one h1, no heading skips, 7 SVGs none empty, clipped or overlapping, no contrast findings, no console errors. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Frame a segmentation around a **decision** (who to contact, with what, at what cost) before choosing any rules.",
          "Build **rule-based segments** from RFM measures in SQL; describe each by size, revenue share and behaviour.",
          "**Profile** segments beyond the rule variables; check sizes are large enough and **stable** over time.",
          "Turn profiles into recommendations with an **expected return**, stating the assumptions.",
          "Write a segmentation recommendation a marketing manager can act on.",
        ] },
      ],
    },
    {
      id: "start-from-decision",
      heading: "Start from the decision",
      kicker: "2",
      layout: "two-col",
      covers: ["Understand", "Start from the decision"],
      blocks: [
        { type: "callout", tone: "definition", title: "The scenario", md: "Marketing can contact **30 customers a week** with a personal offer and asks: \"who should we contact?\" Segmentation is a means, not a result." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "What the decision fixes",
            desc: "The question who should we contact fixes three things: the unit is the customer, one row per customer; the output must be actionable, a list or a few groups reachable with a message; and the segments must be few enough to act on and large enough to matter.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "q", label: "who should we contact?", shape: "pill", tone: "definition" },
              { id: "unit", label: "unit = customer", sub: "one row each (Day 145)" },
              { id: "act", label: "actionable", sub: "a list or a few groups" },
              { id: "size", label: "few and large", sub: "not 10 x 4 customers", tone: "warning" },
            ],
            edges: [
              { from: "q", to: "unit" },
              { from: "q", to: "act" },
              { from: "q", to: "size" },
            ],
          },
        },
        { type: "margin", md: "Asking for the decision first avoids the common failure: a beautiful segmentation that nobody uses." },
      ],
    },
    {
      id: "rfm-to-segments",
      heading: "From RFM measures to segments",
      kicker: "3",
      layout: "two-col",
      covers: ["From RFM measures to segments"],
      blocks: [
        { type: "prose", md: "Day 145 scored recency, frequency and monetary value. For a scenario, **explicit rules on the raw measures** are often better: they can be explained in one sentence. As-of date 1999-01-01:" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Four rules, every customer in exactly one",
            desc: "First ask whether the customer has two or more orders. If yes, a last order within 365 days gives active repeat, otherwise lapsed repeat. If no (one order), a last order within 365 days gives recent single, otherwise lapsed single. The four groups are mutually exclusive and cover every customer.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "c", label: "customer", shape: "pill" },
              { id: "f", label: "2+ orders?", shape: "diamond" },
              { id: "r1", label: "last ≤ 365 days?", shape: "diamond" },
              { id: "r2", label: "last ≤ 365 days?", shape: "diamond" },
              { id: "ar", label: "active repeat", tone: "result" },
              { id: "lr", label: "lapsed repeat", tone: "warning" },
              { id: "rs", label: "recent single", tone: "definition" },
              { id: "ls", label: "lapsed single", tone: "graphite" },
            ],
            edges: [
              { from: "c", to: "f" },
              { from: "f", to: "r1", label: "yes" },
              { from: "f", to: "r2", label: "no (1 order)" },
              { from: "r1", to: "ar", label: "yes" },
              { from: "r1", to: "lr", label: "no" },
              { from: "r2", to: "rs", label: "yes" },
              { from: "r2", to: "ls", label: "no" },
            ],
          },
        },
        { type: "callout", tone: "warning", title: "Thresholds are choices", md: "365 days and 2 orders are choices. Move them a little and check whether the conclusions change: a conclusion that depends on a lucky threshold is fragile." },
      ],
    },
    {
      id: "profiling",
      heading: "Profiling",
      kicker: "4",
      layout: "two-col",
      covers: ["Profiling"],
      blocks: [
        { type: "callout", tone: "definition", title: "Profiling", md: "Describe each segment with measures **not used to define it**, so you learn something new: average order value, number of countries, favourite categories, revenue share, shipping delay. It answers \"who are these people?\" and often shows a segment is just one country or one account." },
        { type: "bullets", style: "arrow", items: [
          "Compare with the overall figure as **lift** (Day 111): AOV 1.5 x the overall average = a high-value group.",
          "Always show the **number of customers** beside an average: an average of five customers is anecdote.",
        ] },
      ],
    },
    {
      id: "checking",
      heading: "Checking the segments",
      kicker: "5",
      layout: "two-col",
      covers: ["Checking the segments"],
      blocks: [
        { type: "steps", items: [
          { title: "Size", md: "enough customers for an average to mean something and a campaign to be worth running." },
          { title: "Coverage and exclusivity", md: "counts add up to the total; no customer in two segments." },
          { title: "Stability", md: "compute segments at **two dates** and cross-tabulate: the moves are **transitions**. If most customers change segment, it describes a moment, not a type, and a campaign built on it is out of date when it runs.", tone: "warning" },
        ] },
        { type: "example", example: {
          title: "The CASE order decides the segment; the boundary is included",
          lang: "sql",
          setup: "CREATE TABLE rfm (customer_id text, recency_days int, frequency int);\nINSERT INTO rfm VALUES ('A', 30, 5), ('B', 400, 3), ('C', 100, 1), ('D', 700, 1), ('E', 365, 2);",
          code: "SELECT customer_id,\n       CASE WHEN frequency >= 2 AND recency_days <= 365 THEN 'active repeat'\n            WHEN frequency >= 2 THEN 'lapsed repeat'\n            WHEN recency_days <= 365 THEN 'recent single'\n            ELSE 'lapsed single' END AS segment\nFROM rfm\nORDER BY customer_id;",
          run: "pglite",
          output: { kind: "table", columns: ["customer_id", "segment"], rows: [["A", "active repeat"], ["B", "lapsed repeat"], ["C", "recent single"], ["D", "lapsed single"], ["E", "active repeat"]] },
          walkthrough: [
            { lines: [2, 2], md: "Checked first: B (3 orders, 400 days) fails it ..." },
            { lines: [3, 3], md: "... and lands here: `frequency >= 2` alone is enough because the first branch already took the recent ones." },
            { lines: [5, 7], md: "`ELSE` catches everyone left, so every customer gets exactly one label. E at exactly 365 days is active: `<=` includes the boundary." },
          ],
        } },
      ],
    },
    {
      id: "expected-return",
      heading: "Recommendations with an expected return",
      kicker: "6",
      layout: "two-col",
      covers: ["Recommendations with an expected return"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Expected return of contacting a segment",
            desc: "Customers contacted times response rate times order value times margin gives the expected gross profit. Subtract the cost of contact to get the expected return. The response rate and margin are assumptions for a campaign that has not run.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "n", label: "customers contacted" },
              { id: "r", label: "x response rate", sub: "assumption", tone: "warning" },
              { id: "v", label: "x order value" },
              { id: "m", label: "x margin", sub: "assumption", tone: "warning" },
              { id: "c", label: "- cost of contact" },
              { id: "out", label: "expected return", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "n", to: "r" },
              { from: "r", to: "v" },
              { from: "v", to: "m" },
              { from: "m", to: "c" },
              { from: "c", to: "out" },
            ],
          },
        },
        { type: "compare",
          left: { title: "Not checkable", tone: "warning", blocks: [{ type: "prose", md: "\"Engage lapsed customers.\"" }] },
          right: { title: "Concrete", tone: "result", blocks: [{ type: "prose", md: "\"Contact the lapsed repeat customers first, with a personal offer, as a **test with a 20 percent holdout**.\"" }] },
          verdict: "State assumptions as variables, show how the ranking moves when they change, and test before a full roll-out (Day 148 measures the real value with a holdout).",
        },
      ],
    },
    {
      id: "misconception",
      heading: "Why it matters, and the misconception",
      kicker: "7",
      covers: ["Why it matters, and the misconception"],
      blocks: [
        { type: "prose", md: "Segmentation decides where limited marketing effort goes." },
        {
          type: "compare",
          left: { title: "Misconceptions", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["More segments = a better analysis.", "High past spend = high future value."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["Beyond a handful, groups get small, differences turn into noise and marketing cannot run separate messages.", "One large order long ago (a high-monetary \"lapsed single\") may never return."] }] },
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
        { type: "code", lang: "sql", code: `WITH rfm AS (
  SELECT customer_id,
         DATE '1999-01-01' - MAX(order_date)  AS recency_days,
         COUNT(DISTINCT order_id)             AS frequency,
         SUM(line_revenue)                    AS monetary
  FROM ... GROUP BY customer_id)
SELECT CASE WHEN frequency >= 2 AND recency_days <= 365 THEN 'active repeat' ... END AS segment,
       COUNT(*) AS customers, SUM(monetary) AS revenue
FROM rfm GROUP BY 1;`, caption: "Syntax sketch from the lesson (the `...` parts are filled in Example 1).", annotations: [
          { line: 3, note: "date minus date = whole days." },
          { line: 7, note: "One CASE: the first matching branch wins." },
        ] },
        { type: "code", lang: "python", code: `pd.crosstab(before, after, normalize="index")
expected_profit = n * response * order_value * margin - n * cost`, caption: "Transition table and expected profit (from the lesson).", annotations: [
          { line: 1, note: "Each row sums to 1: where a segment's customers went." },
        ] },
        { type: "table", columns: ["Function or formula", "Returns"], rows: [
          ["`CASE WHEN ... THEN ... END`", "A label chosen by ordered rules (the first match wins)."],
          ["`COUNT(*) / SUM(COUNT(*)) OVER ()`", "Segment share of customers."],
          ["`pd.crosstab(a, b)`", "Table of counts for each pair of values."],
          ["`normalize=\"index\"`", "Each row sums to 1: where customers from a segment went."],
          ["`n x response x value x margin`", "Expected gross profit of a campaign."],
          ["`AVG(x) / overall AVG`", "Lift of a segment on a measure."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: rule-based segments in SQL",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Rule-based segments in SQL"],
      blocks: [
        { type: "code", lang: "sql", code: `WITH rfm AS (
  SELECT o.customer_id,
         DATE '1999-01-01' - MAX(o.order_date) AS recency_days,
         COUNT(DISTINCT o.order_id) AS frequency,
         SUM(od.unit_price * od.quantity * (1 - od.discount)) AS monetary
  FROM orders o JOIN order_details od ON od.order_id = o.order_id
  GROUP BY o.customer_id
), seg AS (
  SELECT *,
         CASE WHEN frequency >= 2 AND recency_days <= 365 THEN 'active repeat'
              WHEN frequency >= 2 THEN 'lapsed repeat'
              WHEN recency_days <= 365 THEN 'recent single'
              ELSE 'lapsed single' END AS segment
  FROM rfm
)
SELECT segment,
       COUNT(*) AS customers,
       ROUND(SUM(monetary)::numeric, 0) AS revenue,
       ROUND((100 * SUM(monetary) / SUM(SUM(monetary)) OVER ())::numeric, 1) AS revenue_share_pct
FROM seg
GROUP BY segment
ORDER BY segment;`, caption: "Northwind, as-of date 1999-01-01 written in the query (from the lesson).", annotations: [
          { line: 3, note: "Recency in days at the as-of date." },
          { line: 10, note: "The four rules in order; `ELSE` closes the set." },
          { line: 19, note: "Window over the grouped rows: share of total revenue." },
        ] },
        { type: "code", lang: "text", code: "segment | customers | revenue | revenue_share_pct\nactive repeat | 7 | 31925 | 23.1\nlapsed repeat | 3 | 10595 | 7.7\nlapsed single | 54 | 68700 | 49.7\nrecent single | 25 | 27100 | 19.6", caption: "Output shown in the lesson (re-run here on the Northwind data in PGlite: identical)." },
        { type: "dataframe", name: "segments at 1999-01-01", columns: ["customers", "revenue", "revenue_share_pct"], index: ["active repeat", "lapsed repeat", "lapsed single", "recent single"], rows: [[7, 31925, 23.1], [3, 10595, 7.7], [54, 68700, 49.7], [25, 27100, 19.6]], highlight: { rows: [0], tone: "result" }, caption: "Check: counts add up to **89**, shares to **100%**. Seven active repeat customers hold 23% of revenue; 79 of 89 ordered only once (54 more than a year ago) and hold about 70%. The actions must differ by group (lesson output)." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: profile the segments",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: Profile the segments"],
      blocks: [
        { type: "code", lang: "sql", code: `WITH cust AS (
  SELECT o.customer_id, c.country,
         DATE '1999-01-01' - MAX(o.order_date) AS recency_days,
         COUNT(DISTINCT o.order_id) AS frequency,
         COUNT(*) AS lines,
         SUM(od.unit_price * od.quantity * (1 - od.discount)) AS monetary
  FROM orders o
  JOIN order_details od ON od.order_id = o.order_id
  JOIN customers c ON c.customer_id = o.customer_id
  GROUP BY o.customer_id, c.country
), seg AS (
  SELECT *,
         CASE WHEN frequency >= 2 AND recency_days <= 365 THEN 'active repeat'
              WHEN frequency >= 2 THEN 'lapsed repeat'
              WHEN recency_days <= 365 THEN 'recent single'
              ELSE 'lapsed single' END AS segment
  FROM cust
)
SELECT segment,
       COUNT(*) AS customers,
       COUNT(DISTINCT country) AS countries,
       ROUND((SUM(monetary) / SUM(frequency))::numeric, 0) AS aov,
       ROUND((SUM(lines)::numeric / SUM(frequency)), 1) AS lines_per_order,
       ROUND(((SUM(monetary) / SUM(frequency)) / (SELECT SUM(monetary) / SUM(frequency) FROM cust))::numeric, 2) AS aov_lift
FROM seg
GROUP BY segment
ORDER BY segment;`, caption: "Same rules; new measures describe the segments (from the lesson).", annotations: [
          { line: 9, note: "Country comes from `customers`: not a rule variable." },
          { line: 20, note: "Customer count beside every average." },
          { line: 22, note: "AOV = segment revenue / segment orders." },
          { line: 24, note: "Lift: segment AOV / overall AOV." },
        ] },
        { type: "code", lang: "text", code: "segment | customers | countries | aov | lines_per_order | aov_lift\nactive repeat | 7 | 5 | 2128 | 2.3 | 1.54\nlapsed repeat | 3 | 3 | 1766 | 2.8 | 1.28\nlapsed single | 54 | 19 | 1272 | 2.5 | 0.92\nrecent single | 25 | 12 | 1084 | 2.6 | 0.78", caption: "Output shown in the lesson (re-run here on the Northwind data in PGlite: identical)." },
        { type: "dataframe", name: "segment profiles", columns: ["customers", "countries", "aov", "lines_per_order", "aov_lift"], index: ["active repeat", "lapsed repeat", "lapsed single", "recent single"], rows: [[7, 5, 2128, 2.3, 1.54], [3, 3, 1766, 2.8, 1.28], [54, 19, 1272, 2.5, 0.92], [25, 12, 1084, 2.6, 0.78]], highlight: { cols: [4], tone: "result" }, caption: "Repeat customers have the highest order values (lift 1.54, 1.28); recent singles the lowest (0.78). The single-order groups span 19 and 12 countries, so a country campaign cuts across them. Lapsed repeat has **3** customers: its averages are anecdotes (lesson output)." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: are the segments stable?",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Are the segments stable?"],
      blocks: [
        { type: "code", lang: "python", code: `import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
n = 900
tx = pd.DataFrame({
    "order_id": np.arange(5001, 5001 + n),
    "customer_id": (rng.random(n) ** 2 * 200).astype(int) + 1,
    "order_date": pd.Timestamp("2025-01-01") + pd.to_timedelta(rng.integers(0, 360, n), unit="D"),
    "amount": rng.lognormal(3.6, 0.5, n).round(2),
})
def segments(as_of):
    d = tx[tx["order_date"] < as_of]
    c = d.groupby("customer_id").agg(last=("order_date", "max"), freq=("order_id", "size"))
    rec = (as_of - c["last"]).dt.days
    seg = np.where((c["freq"] >= 2) & (rec <= 90), "active repeat",
          np.where(c["freq"] >= 2, "lapsed repeat",
          np.where(rec <= 90, "recent single", "lapsed single")))
    return pd.Series(seg, index=c.index)

early = segments(pd.Timestamp("2025-07-01"))
late = segments(pd.Timestamp("2026-01-01"))
both = pd.concat([early.rename("early"), late.rename("late")], axis=1).dropna()
print("customers in both:", len(both))
print(pd.crosstab(both["early"], both["late"], normalize="index").round(2).to_string())
print("share staying in the same segment:", round(float((both["early"] == both["late"]).mean()), 2))`, caption: "A seeded one-year order table; \"recent\" shortened to 90 days (from the lesson).", annotations: [
          { line: 8, note: "Squaring a uniform number skews ids low: some customers order often." },
          { line: 13, note: "Only orders before the as-of date." },
          { line: 16, note: "The same four rules, as nested `np.where`." },
          { line: 23, note: "Customers present at both dates." },
          { line: 25, note: "Row-normalised transition table." },
        ] },
        { type: "code", lang: "text", code: "customers in both: 165\nlate           active repeat  lapsed repeat  lapsed single\nearly                                                     \nactive repeat           0.72           0.28           0.00\nlapsed repeat           0.60           0.40           0.00\nlapsed single           0.56           0.31           0.12\nrecent single           0.37           0.31           0.31\nshare staying in the same segment: 0.43", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "early (rows) to late (columns)", columns: ["active repeat", "lapsed repeat", "lapsed single"], index: ["active repeat", "lapsed repeat", "lapsed single", "recent single"], rows: [[0.72, 0.28, 0.0], [0.6, 0.4, 0.0], [0.56, 0.31, 0.12], [0.37, 0.31, 0.31]], highlight: { cells: [[0, 0], [1, 1], [2, 2]], tone: "result" }, caption: "Only **43%** stay in the same segment; no early \"recent single\" is a recent single six months later (the late table has no \"recent single\" column at all). Recency decays: refresh the snapshot when the campaign is planned (lesson output)." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: expected return per segment",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: Expected return per segment"],
      blocks: [
        { type: "code", lang: "python", code: `import pandas as pd

seg = pd.DataFrame({
    "segment": ["active repeat", "lapsed repeat", "recent single", "lapsed single"],
    "customers": [120, 300, 450, 900],
    "response": [0.12, 0.08, 0.05, 0.02],
    "order_value": [160.0, 140.0, 90.0, 70.0],
}).set_index("segment")
margin, cost_per_contact = 0.35, 1.5

def expected(resp_factor):
    n = seg["customers"]
    return n * seg["response"] * resp_factor * seg["order_value"] * margin - n * cost_per_contact

seg["profit"] = expected(1.0)
seg["profit_half_response"] = expected(0.5)
print(seg[["profit", "profit_half_response"]].round(0).to_string())
print("rank:", list(seg["profit"].sort_values(ascending=False).index))
print("rank at half response:", list(seg["profit_half_response"].sort_values(ascending=False).index))`, caption: "Assumed sizes, response rates, values and margin (from the lesson).", annotations: [
          { line: 6, note: "Assumed response rates: unknown before the campaign runs." },
          { line: 9, note: "Assumed margin and contact cost." },
          { line: 13, note: "`n x response x value x margin - n x cost`." },
          { line: 16, note: "Sensitivity: halve every response rate." },
        ] },
        { type: "code", lang: "text", code: "               profit  profit_half_response\nsegment                                    \nactive repeat   626.0                 223.0\nlapsed repeat   726.0                 138.0\nrecent single    34.0                -321.0\nlapsed single  -909.0               -1130.0\nrank: ['lapsed repeat', 'active repeat', 'recent single', 'lapsed single']\nrank at half response: ['active repeat', 'lapsed repeat', 'recent single', 'lapsed single']", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "comparison", title: "Ranking under two assumptions (lesson output)", rowHeader: "Segment", columns: [{ title: "Assumed response" }, { title: "Half response" }], rows: [
          { label: "active repeat", cells: ["626 (2nd)", "223 (1st)"], verdict: "good" },
          { label: "lapsed repeat", cells: ["726 (1st)", "138 (2nd)"], verdict: "good" },
          { label: "recent single", cells: ["34", "-321: a loss"], verdict: "neutral" },
          { label: "lapsed single", cells: ["-909", "-1130"], verdict: "bad" },
        ], note: "The two repeat segments **swap places**: a recommendation that depends on the assumptions should be a small test, which also measures the real response rate." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Segments at work", columns: [{ title: "How" }], rows: [
          { label: "Campaign targeting", cells: ["Example 1's segments decide which list gets which message; Example 4's expected return orders the roll-out"] },
          { label: "Customer service", cells: ["active repeat customers flagged for faster handling and a named account contact"] },
          { label: "Business reporting", cells: ["segment counts and revenue shares tracked monthly: is the lapsed share growing?"] },
          { label: "Product and pricing", cells: ["a segment buying few lines per order suggests cross-selling bundles"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "14",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "bullets", style: "cross", items: [
          "Overlapping rules: a customer in two segments or none. Use one `CASE` with a final `ELSE` and check the totals.",
          "Too many segments: groups of a few customers. Keep to a handful.",
          "A profile average without the customer count: a small group's average misleads.",
          "Segments assumed permanent: customers move. Measure transitions and refresh.",
          "An action without an expected return or a test: nobody can tell afterwards whether it worked.",
        ] },
        { type: "glossary", items: [
          { term: "segment rule", md: "one `CASE`; first matching branch wins; last branch `ELSE`" },
          { term: "checks", md: "size, coverage (counts add up), stability (transition table)" },
          { term: "profile", md: "measures not used in the rules, plus lift against the overall figure" },
          { term: "expected return", md: "`n x response x value x margin - n x cost`" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 155 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Define three segments of your own", md: "Northwind, as-of date 1999-01-01." },
          { title: "Show customers, revenue and share for each" },
          { title: "One sentence of recommendation per segment", md: "with an assumed response rate." },
          { title: "Check yourself", md: "counts add up to **89**, shares to **100%**.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 155 (campaign ROI)", md: "A discount email went to last year's top buyers, and they bought more the next month. What else, apart from the email, could explain it?" },
      ],
    },
  ],
  takeaways: [
    "Start from the decision, then define the unit and segments that can support it.",
    "Use explicit, mutually exclusive rules that cover every customer; check counts and shares add up.",
    "Profile with measures not used in the rules, and show the size beside every average.",
    "Test stability with a transition table at two dates.",
    "Give each recommendation an expected return with stated assumptions and, if uncertain, a test.",
  ],
});
