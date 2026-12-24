import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a153.md (Daily analyst day 153). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a153",
  sourceHash: "49d45b872a18",
  title: "Day 153: Scenario 1: diagnose a revenue drop with a hypothesis tree",
  summary: "A vague worry becomes a precise question (metric, comparison, size), a MECE hypothesis tree lists the causes, each leaf is tested with a query and a decision rule fixed in advance, revenue is decomposed into orders, lines per order and revenue per line, and the result is a five-part recommendation that claims no more than the evidence shows.",
  author: "TA08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTA08", notes: ["Content: read side by side with daily/days/a153.md in full; every ##/### heading taught. Gate (handwrittenNotes, incl. sourceHash and verbatim code) passed. The 3 printed sql run blocks (Northwind in PGlite) and the python run block re-run: identical. New COUNT(*) vs COUNT(DISTINCT) example re-run by the gate (4 lines, 2 orders). Hypothesis-tree verdicts match Examples 1 and 2 (lines per order 4.0 to 1.0 supported; units -9%, price -18%, discount under 10% rejected; 8 orders in each quarter); 'fewer customers' and 'ordering less often' rightly carry no verdict. Transform values checked: 556.3 = 17802 / 32, 415.4 = 3323 / 8; lines effect + revenue-per-line effect = AOV effect (algebra checked). Every annotation and walkthrough line ref lands on the intended line.", "Visual (text evidence only): static check (TN_LABEL=daily-analyst-08) 5 drawn diagrams, broken/longLines/crowded all empty. PDF 14 pages: every heading and every code first/last line present, no out-of-page text, no overlaps, no blank pages. Diagram specs read: edges follow the real flow, tones match the verdicts.", "DOM (lead's scan qa/tn/daily-analyst-08-visual-{desktop,mobile}.json, 390 and 1280 px, light and dark): status 200, overflow 0, switcher present, one h1, no heading skips, 6 SVGs none empty, clipped or overlapping, no contrast findings, no console errors. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Turn \"revenue looks low\" into a precise question: **which metric, compared with what, over which period**.",
          "Build a **hypothesis tree** whose branches are separate and together cover the possible causes.",
          "Test each hypothesis with a query or computation; record **supported, rejected or inconclusive**.",
          "Split a revenue change into an **orders effect** and a **basket-size effect**, then into lines per order and revenue per line.",
          "Write a short recommendation: finding, evidence, confidence, next step.",
        ] },
      ],
    },
    {
      id: "business-question",
      heading: "The business question",
      kicker: "2",
      layout: "two-col",
      covers: ["Understand", "The business question"],
      blocks: [
        { type: "callout", tone: "definition", title: "The message", md: "\"Revenue in the third quarter of 1998 was well below the quarter before. What happened?\" This is **not yet** an analysis question." },
        { type: "glossary", items: [
          { term: "Which metric?", md: "net revenue from order lines (Day 144)." },
          { term: "Compared with what?", md: "the previous quarter, **or** the same quarter a year ago, which removes seasonality." },
          { term: "How large?", md: "the change in amount and in percent." },
          { term: "For which decision?", md: "restock, change a price, call customers, or just report. A diagnosis that supports no decision is trivia." },
        ] },
      ],
    },
    {
      id: "structured-diagnosis",
      heading: "A structured diagnosis",
      kicker: "3",
      layout: "wide",
      covers: ["A structured diagnosis"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Four steps of a structured diagnosis",
            desc: "Step 1, confirm the drop is real: complete data, comparable periods, same season a year earlier. Step 2, decompose the metric with an identity. Step 3, localise the factor that moved by category, customer, country or channel. Step 4, explain what the evidence supports and recommend.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "c", label: "1. Confirm", sub: "complete? same season?", tone: "definition" },
              { id: "d", label: "2. Decompose", sub: "orders x AOV x ..." },
              { id: "l", label: "3. Localise", sub: "which category?" },
              { id: "e", label: "4. Explain + recommend", sub: "how sure? what next?", tone: "result" },
            ],
            edges: [
              { from: "c", to: "d" },
              { from: "d", to: "l", label: "factor that moved" },
              { from: "l", to: "e" },
            ],
            notes: [{ target: "c", md: "A \"drop\" caused by a late data load is a data engineering ticket, not a business problem.", side: "bottom" }],
          },
        },
        { type: "margin", md: "Random exploration finds a pattern and a plausible story, and the story may be wrong. The structure stops that." },
      ],
    },
    {
      id: "hypothesis-tree",
      heading: "The hypothesis tree",
      kicker: "4",
      layout: "wide",
      covers: ["The hypothesis tree"],
      blocks: [
        { type: "callout", tone: "definition", title: "MECE hypothesis tree", md: "Possible causes as branches, so that none is forgotten. **Mutually exclusive** (branches do not overlap) and **collectively exhaustive** (together they cover everything). Write it **before** querying: it stops you testing only the hypothesis you like." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Revenue drop: the tree and the verdicts",
            desc: "The first level follows revenue equals orders times AOV: fewer orders, smaller orders, or a data problem. Fewer orders splits into fewer customers or the same customers ordering less often. Smaller orders splits into fewer lines per order, fewer units per line, lower prices or higher discounts. The examples reject the data problem and fewer orders (8 orders in every quarter), support fewer lines per order, and reject units, price and discount as the main cause.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "root", label: "revenue fell", shape: "pill" },
              { id: "data", label: "data problem", sub: "rejected: 8 orders each", tone: "graphite" },
              { id: "fewer", label: "fewer orders", sub: "rejected: 8 = 8", tone: "graphite" },
              { id: "smaller", label: "smaller orders", sub: "AOV 2225 to 415", tone: "warning" },
              { id: "cust", label: "fewer customers" },
              { id: "freq", label: "ordering less often" },
              { id: "lines", label: "fewer lines/order", sub: "supported: 4.0 to 1.0", tone: "result" },
              { id: "units", label: "fewer units/line", sub: "rejected: -9%" },
              { id: "price", label: "lower price/unit", sub: "rejected: -18%" },
              { id: "disc", label: "higher discount", sub: "rejected: < 10% effect" },
            ],
            edges: [
              { from: "root", to: "data" },
              { from: "root", to: "fewer" },
              { from: "root", to: "smaller" },
              { from: "fewer", to: "cust" },
              { from: "fewer", to: "freq" },
              { from: "smaller", to: "lines" },
              { from: "smaller", to: "units" },
              { from: "smaller", to: "price" },
              { from: "smaller", to: "disc" },
            ],
            caption: "Verdicts come from Examples 1 and 2 (lesson output, 1997-Q3 vs 1998-Q3). Each leaf has a **test** and a **decision rule fixed beforehand**, e.g. a factor must change by more than 25% to explain a drop of more than 60%.",
          },
        },
      ],
    },
    {
      id: "testing-recording",
      heading: "Testing and recording",
      kicker: "5",
      layout: "two-col",
      covers: ["Testing and recording"],
      blocks: [
        { type: "comparison", title: "Three verdicts", rowHeader: "Verdict", columns: [{ title: "Means" }], rows: [
          { label: "supported", cells: ["the data shows the expected change, large enough to explain the drop"], verdict: "good" },
          { label: "rejected", cells: ["the data shows no relevant change"], verdict: "bad" },
          { label: "inconclusive", cells: ["the data cannot decide, e.g. the sample is too small"], verdict: "neutral" },
        ], note: "Keep the verdict table in the analysis: it is the skeleton of the final write-up." },
        { type: "bullets", style: "arrow", tone: "warning", items: [
          "**Large enough to matter is not the cause.** A basket-size drop says where the money went; the reason (a promotion, a lost large customer, a new customer type) needs another level or outside evidence.",
          "**Small samples.** With eight orders per quarter in this synthetic Northwind, one order can swing a quarter: state the sample size, treat the conclusion as a lead.",
        ] },
      ],
    },
    {
      id: "recommendation",
      heading: "Writing the recommendation",
      kicker: "6",
      layout: "two-col",
      covers: ["Writing the recommendation"],
      blocks: [
        { type: "steps", items: [
          { title: "Finding", md: "one sentence: \"Q3 revenue fell 62% from Q2 because the average order shrank, not because there were fewer orders.\"" },
          { title: "Evidence", md: "two or three numbers." },
          { title: "Confidence", md: "and its limits: sample, data quality." },
          { title: "Recommendation", md: "what to do." },
          { title: "Next step", md: "what would confirm it.", tone: "result" },
        ] },
        { type: "callout", tone: "warning", title: "Do not overreach", md: "If the analysis shows **where** but not **why**, the honest recommendation is a specific follow-up: look at the large customers of the earlier period and ask whether they stopped ordering." },
      ],
    },
    {
      id: "misconception",
      heading: "Why it matters, and the misconception",
      kicker: "7",
      covers: ["Why it matters, and the misconception"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Analysis means producing many charts."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["In a diagnosis the **discipline of the tree** matters more than the chart count: each query confirms or rejects a named hypothesis.", "A quick, correct diagnosis stops a team spending a week on the wrong cause, e.g. cutting prices when the problem is basket size."] }] },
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
        { type: "code", lang: "sql", code: `WITH q AS (
  SELECT date_trunc('quarter', o.order_date)::date AS quarter,
         COUNT(DISTINCT o.order_id) AS orders,
         COUNT(*) AS lines,
         SUM(od.quantity) AS units,
         SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
  FROM orders o JOIN order_details od ON od.order_id = o.order_id
  GROUP BY 1)
SELECT quarter, revenue / orders AS aov, lines::numeric / orders AS lines_per_order FROM q;`, caption: "The building blocks of the decomposition per quarter (syntax sketch from the lesson).", annotations: [
          { line: 3, note: "Orders: DISTINCT, because the join repeats each order once per line." },
          { line: 4, note: "After the join, `COUNT(*)` counts **lines**." },
          { line: 9, note: "AOV and lines per order from the same row." },
        ] },
        { type: "code", lang: "python", code: `orders_effect = (o1 - o0) * aov0
aov_effect = (aov1 - aov0) * o1        # the two add up to rev1 - rev0
lines_effect = o1 * (lpo1 - lpo0) * rpl0
rpl_effect = o1 * lpo1 * (rpl1 - rpl0)`, caption: "Sequential effects (from the lesson).", annotations: [
          { line: 1, note: "Change in orders at the **old** order value." },
          { line: 2, note: "Change in AOV at the **new** order count: the two sum exactly to the revenue change." },
          { line: 3, note: "AOV effect split: lines per order ..." },
          { line: 4, note: "... and revenue per line." },
        ] },
        { type: "table", columns: ["Function or formula", "Returns"], rows: [
          ["`date_trunc('quarter', d)`", "The first day of the quarter of `d`."],
          ["`COUNT(*)` after a join to lines", "The number of order lines."],
          ["`COUNT(DISTINCT order_id)`", "The number of orders."],
          ["`COALESCE(x, 0)`", "`0` when `x` is NULL (a category with no sales in a quarter)."],
          ["`SUM(x) FILTER (WHERE cond)`", "A sum for the rows that meet a condition, giving one column per period."],
          ["`(o1 - o0) * aov0`", "The effect of the change in orders at the old order value."],
        ] },
        { type: "example", example: {
          title: "COUNT(*) after the join counts lines, not orders",
          lang: "sql",
          setup: "CREATE TABLE orders (order_id int PRIMARY KEY, order_date date);\nCREATE TABLE order_details (order_id int, product_id int, quantity int);\nINSERT INTO orders VALUES (1, '1998-07-03'), (2, '1998-07-20');\nINSERT INTO order_details VALUES (1, 11, 5), (1, 42, 2), (1, 72, 1), (2, 14, 9);",
          code: "SELECT COUNT(*) AS lines,\n       COUNT(DISTINCT o.order_id) AS orders\nFROM orders o\nJOIN order_details od ON od.order_id = o.order_id;",
          run: "pglite",
          output: { kind: "table", columns: ["lines", "orders"], rows: [["4", "2"]] },
          walkthrough: [
            { lines: [1, 1], md: "Order 1 has three lines, order 2 one: the join yields 4 rows." },
            { lines: [2, 4], md: "`DISTINCT` over the joined rows gives the real order count, 2." },
          ],
        } },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: is the drop real, and how large?",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Is the drop real, and how large?"],
      blocks: [
        { type: "code", lang: "sql", code: `SELECT to_char(date_trunc('quarter', o.order_date), 'YYYY-"Q"Q') AS quarter,
       COUNT(DISTINCT o.order_id) AS orders,
       ROUND(SUM(od.unit_price * od.quantity * (1 - od.discount))::numeric, 0) AS revenue,
       ROUND((SUM(od.unit_price * od.quantity * (1 - od.discount)) / COUNT(DISTINCT o.order_id))::numeric, 0) AS aov
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
WHERE o.order_date >= DATE '1997-07-01' AND o.order_date < DATE '1998-10-01'
  AND date_trunc('quarter', o.order_date) IN (DATE '1997-07-01', DATE '1998-04-01', DATE '1998-07-01')
GROUP BY date_trunc('quarter', o.order_date)
ORDER BY 1;`, caption: "Northwind, 1998-Q3 against the quarter before and the same quarter a year earlier (from the lesson).", annotations: [
          { line: 2, note: "Order count: a missing data load would show as a missing count." },
          { line: 4, note: "AOV = revenue / orders." },
          { line: 8, note: "Previous quarter **and** same quarter last year." },
        ] },
        { type: "code", lang: "text", code: "quarter | orders | revenue | aov\n1997-Q3 | 8 | 17802 | 2225\n1998-Q2 | 8 | 8687 | 1086\n1998-Q3 | 8 | 3323 | 415", caption: "Output shown in the lesson (re-run here on the Northwind data in PGlite: identical)." },
        { type: "dataframe", name: "the drop", columns: ["orders", "revenue", "aov"], index: ["1997-Q3", "1998-Q2", "1998-Q3"], rows: [[8, 17802, 2225], [8, 8687, 1086], [8, 3323, 415]], highlight: { cols: [0, 2], tone: "result" }, caption: "Real and large: **-62%** on the quarter, **-81%** on the year. Orders are 8 in every quarter, so no load is missing and \"fewer orders\" looks unlikely; the order value fell from about 2,225 to about 415 (lesson output)." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: test the basket hypotheses",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: Test the basket hypotheses"],
      blocks: [
        { type: "prose", md: "Second level under \"smaller orders\", all four leaves in one query. Rule fixed in advance: a factor must change by **more than 25%** to explain a drop of more than 60%; the discount can only matter as much as the whole discount is worth." },
        { type: "code", lang: "sql", code: `SELECT to_char(date_trunc('quarter', o.order_date), 'YYYY-"Q"Q') AS quarter,
       ROUND(COUNT(*)::numeric / COUNT(DISTINCT o.order_id), 1) AS lines_per_order,
       ROUND(SUM(od.quantity)::numeric / COUNT(*), 1) AS units_per_line,
       ROUND((SUM(od.unit_price * od.quantity * (1 - od.discount)) / SUM(od.quantity))::numeric, 2) AS price_per_unit,
       ROUND((100 * (1 - SUM(od.unit_price * od.quantity * (1 - od.discount)) / SUM(od.unit_price * od.quantity)))::numeric, 1) AS discount_pct
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
WHERE date_trunc('quarter', o.order_date) IN (DATE '1997-07-01', DATE '1998-04-01', DATE '1998-07-01')
GROUP BY date_trunc('quarter', o.order_date)
ORDER BY 1;`, caption: "From the lesson.", annotations: [
          { line: 2, note: "Lines / orders." },
          { line: 3, note: "Units / lines." },
          { line: 4, note: "Net revenue / units." },
          { line: 5, note: "Discount as % of list revenue." },
        ] },
        { type: "code", lang: "text", code: "quarter | lines_per_order | units_per_line | price_per_unit | discount_pct\n1997-Q3 | 4.0 | 20.8 | 26.81 | 5.1\n1998-Q2 | 2.0 | 21.5 | 25.25 | 6.7\n1998-Q3 | 1.0 | 19.0 | 21.86 | 7.8", caption: "Output shown in the lesson (re-run here on the Northwind data in PGlite: identical)." },
        { type: "comparison", title: "Verdicts, 1997-Q3 to 1998-Q3", rowHeader: "Leaf", columns: [{ title: "Change" }, { title: "Verdict" }], rows: [
          { label: "lines per order", cells: ["4.0 to 1.0 (-75%): one product per order", "supported"], verdict: "good" },
          { label: "units per line", cells: ["20.8 to 19.0 (about -9%)", "rejected as main cause"], verdict: "bad" },
          { label: "price per unit", cells: ["26.81 to 21.86 (about -18%)", "rejected"], verdict: "bad" },
          { label: "discount", cells: ["5.1% to 7.8% of list; removing it all adds under 10%", "rejected"], verdict: "bad" },
        ] },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: localise by category",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Localise by category"],
      blocks: [
        { type: "code", lang: "sql", code: `SELECT c.category_name,
       ROUND(COALESCE(SUM(od.unit_price * od.quantity * (1 - od.discount)) FILTER (WHERE date_trunc('quarter', o.order_date) = DATE '1997-07-01'), 0)::numeric, 0) AS q3_1997,
       ROUND(COALESCE(SUM(od.unit_price * od.quantity * (1 - od.discount)) FILTER (WHERE date_trunc('quarter', o.order_date) = DATE '1998-07-01'), 0)::numeric, 0) AS q3_1998,
       ROUND((COALESCE(SUM(od.unit_price * od.quantity * (1 - od.discount)) FILTER (WHERE date_trunc('quarter', o.order_date) = DATE '1998-07-01'), 0)
            - COALESCE(SUM(od.unit_price * od.quantity * (1 - od.discount)) FILTER (WHERE date_trunc('quarter', o.order_date) = DATE '1997-07-01'), 0))::numeric, 0) AS change
FROM orders o
JOIN order_details od ON od.order_id = o.order_id
JOIN products p ON p.product_id = od.product_id
JOIN categories c ON c.category_id = p.category_id
GROUP BY c.category_name
ORDER BY change, c.category_name;`, caption: "From the lesson.", annotations: [
          { line: 2, note: "`FILTER`: one column per quarter; `COALESCE`: 0 for a category with no sales." },
          { line: 4, note: "Change = 1998 minus 1997." },
          { line: 11, note: "Largest loss first." },
        ] },
        { type: "code", lang: "text", code: "category_name | q3_1997 | q3_1998 | change\nMeat/Poultry | 5098 | 0 | -5098\nCondiments | 2589 | 0 | -2589\nBeverages | 2619 | 666 | -1953\nDairy Products | 2050 | 170 | -1880\nConfections | 1886 | 297 | -1589\nSeafood | 1400 | 18 | -1382\nProduce | 1446 | 1190 | -256\nGrains/Cereals | 714 | 982 | 268", caption: "Output shown in the lesson (re-run here on the Northwind data in PGlite: identical)." },
        { type: "dataframe", name: "change by category", columns: ["q3_1997", "q3_1998", "change"], index: ["Meat/Poultry", "Condiments", "Beverages", "Dairy Products", "Confections", "Seafood", "Produce", "Grains/Cereals"], rows: [[5098, 0, -5098], [2589, 0, -2589], [2618, 666, -1952], [2050, 170, -1880], [1886, 297, -1589], [1400, 18, -1382], [1446, 1190, -256], [714, 982, 268]], highlight: { rows: [0], tone: "warning" }, caption: "Seven of eight categories fell: a **broad** decline. Meat/Poultry alone (5,098 to 0) is about a third of the loss; with eight orders a quarter that could be one large customer who did not return, the next hypothesis (lesson output)." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: decomposition and written recommendation",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: The decomposition and the written recommendation"],
      blocks: [
        { type: "code", lang: "python", code: `r0, o0, lines0 = 17802.0, 8, 32      # third quarter of 1997
r1, o1, lines1 = 3323.0, 8, 8        # third quarter of 1998
aov0, aov1 = r0 / o0, r1 / o1
lpo0, lpo1 = lines0 / o0, lines1 / o1
rpl0, rpl1 = r0 / lines0, r1 / lines1

orders_effect = (o1 - o0) * aov0
lines_effect = o1 * (lpo1 - lpo0) * rpl0
rpl_effect = o1 * lpo1 * (rpl1 - rpl0)
print("revenue change:", round(r1 - r0))
print("orders effect:", round(orders_effect), "| lines per order effect:", round(lines_effect), "| revenue per line effect:", round(rpl_effect))
print("sum of effects:", round(orders_effect + lines_effect + rpl_effect))
print()
print("Finding: revenue fell", round((r1 / r0 - 1) * -100), "% year on year because orders became smaller, not fewer.")
print("Evidence: orders", o0, "to", o1, "| lines per order", lpo0, "to", lpo1)
print("Confidence: limited, since the sample is", o1, "orders per quarter.")
print("Next step: check whether the large customers of 1997 stopped ordering.")`, caption: "The query numbers go into Python (from the lesson).", annotations: [
          { line: 1, note: "Revenue, orders and lines from Examples 1 and 2." },
          { line: 7, note: "Orders effect at the old AOV." },
          { line: 8, note: "Lines effect at the old revenue per line." },
          { line: 9, note: "Revenue-per-line effect at the new lines per order." },
          { line: 12, note: "Check: the effects must add up to the change." },
          { line: 14, note: "The written recommendation, built from the evidence." },
        ] },
        { type: "code", lang: "text", code: "revenue change: -14479\norders effect: 0 | lines per order effect: -13352 | revenue per line effect: -1128\nsum of effects: -14479\n\nFinding: revenue fell 81 % year on year because orders became smaller, not fewer.\nEvidence: orders 8 to 8 | lines per order 4.0 to 1.0\nConfidence: limited, since the sample is 8 orders per quarter.\nNext step: check whether the large customers of 1997 stopped ordering.", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["", "1997-Q3", "1998-Q3"], rows: [["orders", 8, 8], ["lines per order", "4.0", "1.0"], ["revenue per line", "556.3", "415.4"], ["revenue", 17802, 3323]] }],
          op: "revenue = orders x lines/order x revenue/line",
          opLang: "text",
          output: { type: "table", columns: ["effect", "amount"], rows: [["orders", 0], ["lines per order", -13352], ["revenue per line", -1128], ["sum = change", -14479]], highlightRows: [1] },
          caption: "Almost the whole change comes from lines per order, a smaller part from revenue per line, none from orders. Revenue per line = revenue / lines (17802 / 32, 3323 / 8), rounded here; effects from the lesson output.",
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Where this diagnosis is used", columns: [{ title: "How" }], rows: [
          { label: "Weekly business review", cells: ["a hypothesis tree answers \"what happened?\" within a day; the verdict table becomes the meeting note"] },
          { label: "Data quality incidents", cells: ["step 1 (are order counts complete?) catches broken pipelines before anyone explains a business cause"] },
          { label: "Account management", cells: ["Example 3 finds a category or customer that stopped buying: the sales call list"] },
          { label: "Forecast review", cells: ["one unusual order explains a forecast miss and whether to adjust the method (Day 152)"] },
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
          "Starting with charts and no hypotheses: you find a story that fits, maybe not the cause. Write the tree first.",
          "Comparing with the previous quarter only and calling a seasonal dip a problem. Check year over year.",
          "`COUNT(*)` after a join to lines counts lines. Use `COUNT(DISTINCT order_id)`.",
          "Treating a basket-size finding as the reason: it says where the money went; the reason needs a further hypothesis.",
          "A conclusion without the sample size: with eight orders a quarter one customer changes everything.",
        ] },
        { type: "glossary", items: [
          { term: "steps", md: "confirm, decompose, localise, explain and recommend" },
          { term: "identity", md: "`revenue = orders x lines per order x revenue per line`; effects add up exactly when computed in sequence" },
          { term: "verdicts", md: "supported, rejected, inconclusive" },
          { term: "recommendation", md: "finding, evidence, confidence, recommendation, next step" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 154 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Compare 1997-Q1 with 1998-Q1 in Northwind" },
          { title: "Write the hypothesis tree and a query for each leaf" },
          { title: "Write a five-part recommendation" },
          { title: "Check yourself", md: "orders, lines and revenue-per-line effects add up to the revenue change; the sample size is stated.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 154 (customer segmentation)", md: "Run the Day 145 RFM query again. Which of your segments would you speak to first, and why?" },
      ],
    },
  ],
  takeaways: [
    "Make the question precise: metric, comparison, size of the change and the decision it supports.",
    "Check data completeness first; compare with the same season a year earlier.",
    "Decompose with identities and test the leaves of a MECE tree with decision rules set in advance.",
    "Record each hypothesis as supported, rejected or inconclusive.",
    "Recommend with finding, evidence, confidence and next step, claiming no more than the evidence shows.",
  ],
});
