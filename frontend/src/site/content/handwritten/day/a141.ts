import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a141.md (Daily analyst day 141). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a141",
  sourceHash: "fb36645a80d8",
  title: "Day 141: Presenting insights to stakeholders",
  summary: "An observation has a number, an insight adds a comparison and a recommendation adds an action for someone; recommendations are sized with a stated scenario, caveats are computed from the data and only the decisive ones go up front, likely questions are answered in advance, and the written summary puts the recommendation first within a word budget.",
  author: "TA06",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: fixed Example 5 margin (83 is typed into the f-string) and code caption (hidden lines) per HTA06 [minor].", "HX2 re-check: margin and code caption equal HTA06's right text. Checked in the note's code: the f-string types 83 by hand while Example 3 (caveats) computes it; the Example 2 generator defines s24, both, monthly, t24, c24 and c25, the names now listed. Gate day:a141 passed; static/PDF dl-fix-3 clean. DOM dl-fix-3 JSON not available at re-check time (content-only fix).", "Content: read side by side with daily/days/a141.md in full. sourceHash gate passed (handwrittenNotes day:a141). All 5 printed python run blocks re-run with ./.venv-daily/bin/python -I: output identical. Script check: every non-omitted source block is in the note verbatim; each omittedCode excerpt is an exact line-suffix of its source block and the hidden prefix equals the first lines of the referenced example, as the caption says. Every annotation and walkthrough line lands on a non-blank code line; walkthrough ranges are ordered, do not overlap and cover the last statement. New cpython examples matched by the gate. Largest customer Customer 13 = 3,195.00 and UK 83 orders verified by run.", "Visual (text evidence only): static check 4 drawn diagrams, no broken, longLines or crowded entries. PDF 13 pages: every heading and every code first/last line present, no out-of-page text, overlaps or blank pages. Diagram specs read: edge directions follow the real flow, edge labels agree with the edge, node values match the code output, tones match content; no compare side title is a code token; longest unsplittable label token 19 characters.", "[minor] example-5 / margin | `Every number comes from the data, so the summary updates when the data does.` | `Every number except the caveat's 83 comes from the data and updates with it; 83 is typed into the f-string (Example 3 computes it), so a refresh would not update it.` Why: copies the printed error at a141.md:352 (REVIEW_ROUND_R point 7); excerpt line 8 has the literal 'Caveat: the UK has 83 orders'.", "[minor] example-5 / code caption | `After the same generator and 2024 lines (`s24`, `c24`, `c25`) as Example 2.` | `After the same generator and the 2024 and per-country lines (`s24`, `both`, `monthly`, `t24`, `c24`, `c25`) as Example 2.` Why: c25 is the 2025 total, and the 44 hidden lines also hold both, monthly and t24.", "Limitation: the lead's DOM JSON (qa/tn/daily-analyst-06-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast, heading order and console errors were not checked from the DOM. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Turn an **observation** into an **insight** and a **recommendation**; say what distinguishes them.",
          "**Size** a recommendation with a stated scenario, so the expected impact is honest.",
          "Find and state **caveats** from the data: small groups, gaps, incomplete periods, dependence on one month.",
          "Prepare for **questions** by computing likely answers in advance.",
          "Write a short **executive summary**, recommendation first, within a word budget.",
        ] },
      ],
    },
    {
      id: "ladder",
      heading: "Observation, insight, recommendation",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Observation, insight, recommendation"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Three rungs, two questions",
            desc: "An observation is a fact with a number: Spain revenue was 16,642.50. Asking compared with what turns it into an insight: Spain grew 62.6% against 68.1% for the UK, the slowest of four markets. Asking so what, and who should do what by when, turns it into a recommendation: review the Spain plan before the next planning round.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "obs", label: "Observation", sub: "a number", tone: "graphite" },
              { id: "ins", label: "Insight", sub: "+ a comparison", tone: "definition" },
              { id: "rec", label: "Recommendation", sub: "+ an action for someone", tone: "result" },
            ],
            edges: [
              { from: "obs", to: "ins", label: "compared with what?" },
              { from: "ins", to: "rec", label: "so what? who, by when?" },
            ],
          },
        },
        { type: "table", columns: ["Rung", "Example"], rows: [
          ["Observation", "Spain revenue was 16,642.50."],
          ["Insight", "Spain grew 62.6% against 68.1% for the UK, the slowest of the four markets."],
          ["Recommendation", "Review the Spain plan before the next planning round."],
        ] },
        { type: "callout", tone: "definition", title: "Three-question test", md: "Has a **number**? Compares it with **something** (target, previous period, another group, a benchmark)? Says **what to do**? First only: observation. First two: insight. All three: recommendation." },
        { type: "margin", md: "No answer to \"so what?\": the finding may be true but is not worth the stakeholder's time. Background, or leave it out." },
      ],
    },
    {
      id: "sizing",
      heading: "Sizing a recommendation",
      kicker: "3",
      layout: "two-col",
      covers: ["Sizing a recommendation"],
      blocks: [
        {
          type: "compare",
          left: { title: "Vague", tone: "warning", blocks: [{ type: "prose", md: "\"Improve Spain.\"" }] },
          right: { title: "Sized with a scenario", tone: "result", blocks: [{ type: "prose", md: "\"If Spain had grown at the UK's rate, revenue would have been **570.10** higher, **0.85%** of the total.\"" }] },
          verdict: "The assumption is visible, so the reader can disagree with it. The small figure is itself an insight: real gap, no emergency.",
        },
        { type: "bullets", style: "check", items: [
          "A scenario is an **estimate, not a forecast**: say so.",
          "Show the assumption **next to** the number.",
          "Honest sizing builds trust: a stakeholder who checks a large promise against a small result stops listening.",
        ] },
      ],
    },
    {
      id: "caveats",
      heading: "Caveats",
      kicker: "4",
      layout: "wide",
      covers: ["Caveats"],
      blocks: [
        { type: "callout", tone: "definition", title: "Caveat", md: "A limitation of the data or the analysis the reader needs to weigh the finding. Not apologising: it shows where the evidence is weak and protects the stakeholder from over-reading it. Prefer to **compute** them." },
        { type: "mindmap", center: "common caveats", branches: [
          { label: "Small groups", tone: "warning", children: ["83 orders can swing with a few customers"] },
          { label: "Gaps, incomplete periods", tone: "warning", children: ["days with no orders", "last month not complete"] },
          { label: "Concentration", tone: "warning", children: ["one month or customer drives it"] },
          { label: "Definitions", tone: "warning", children: ["returns, cancellations included?"] },
          { label: "Causation", tone: "warning", children: ["a pattern does not show why"] },
        ] },
        {
          type: "compare",
          left: { title: "Too many / none", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["ten caveats on slide one bury the message", "no caveats at all is not credible"] }] },
          right: { title: "Placed by impact", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["the one or two that change the decision: next to the recommendation", "the rest: appendix"] }] },
        },
      ],
    },
    {
      id: "questions",
      heading: "Handling questions",
      kicker: "5",
      layout: "two-col",
      covers: ["Handling questions"],
      blocks: [
        { type: "steps", items: [
          { title: "List five questions you would ask", md: "Is August a one-off? Which customers are behind Spain? Does it change without the largest customer? How was this calculated? What do you want us to do?" },
          { title: "Prepare a number or small table for each", md: "keep it in the appendix or a notebook." },
          { title: "In the room: answer what was asked, briefly", md: "then return to the recommendation.", tone: "result" },
        ] },
        { type: "comparison", title: "Two hard cases", columns: [{ title: "Do" }], rows: [
          { label: "You cannot answer", cells: ["say so, say how and by when you will find out; **never guess**"] },
          { label: "The definition is challenged", cells: ["reconcile to a figure they already trust"] },
        ] },
      ],
    },
    {
      id: "presenting",
      heading: "Presenting",
      kicker: "6",
      layout: "two-col",
      covers: ["Presenting"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The order of a presentation",
            desc: "Open with the recommendation and the decision you need. Then two or three supporting facts. Then the caveat that matters. End by asking for the decision or next step by name and date. Detail is offered on request.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "rec", label: "recommendation", sub: "+ decision needed", tone: "result", shape: "pill" },
              { id: "facts", label: "2-3 supporting facts", tone: "definition" },
              { id: "cav", label: "the caveat that matters", tone: "warning" },
              { id: "ask", label: "ask: name and date", tone: "result" },
            ],
            edges: [
              { from: "rec", to: "facts" },
              { from: "facts", to: "cav" },
              { from: "cav", to: "ask" },
            ],
            caption: "Day 138's SCR with the answer first.",
          },
        },
        { type: "bullets", style: "check", items: [
          "Written version: about **100 words**, readable just before the meeting.",
          "Spell out units and periods: \"revenue in 2025, in thousands\".",
          "Detail on request, not by default.",
        ] },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "7",
      layout: "two-col",
      covers: ["Why it matters"],
      blocks: [
        { type: "prose", md: "Insights stakeholders cannot use, or do not trust, are wasted analysis. **Trust**: visible method, honest sizing, stated limits. **Use**: a clear recommendation with an owner." },
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "prose", md: "More charts show more rigour." }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "prose", md: "Rigour is shown by the checks you did and the limits you state." }] },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "table", columns: ["Form", "Contains", "Example"], rows: [
          ["Observation", "A number", "Spain revenue was 16,642.50."],
          ["Insight", "A number and a comparison", "Spain grew 62.6% against 68.1% for the UK."],
          ["Recommendation", "Insight and an action for someone", "... so review the Spain plan before planning."],
          ["Scenario", "A stated assumption and its size", "If Spain grew at the UK rate: +570.10."],
          ["Caveat", "A limit that could change the reading", "UK has 83 orders."],
        ], caption: "A communication lesson: the tools are checklists and small Python functions." },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: observation, insight or recommendation",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Observation, insight or recommendation"],
      blocks: [
        { type: "code", lang: "python", code: "import re\n\nCOMPARE = (\"against\", \"than\", \"from\", \"versus\", \"compared\", \"slowest\", \"fastest\")\n\ndef classify(text):\n    t = text.lower()\n    has_number = bool(re.search(r\"\\d\", t))\n    has_comparison = any(w in t for w in COMPARE)\n    has_action = any(w in t for w in (\"recommend\", \"should\", \"review\", \"investigate\"))\n    if has_number and has_comparison and has_action:\n        return \"recommendation\"\n    if has_number and has_comparison:\n        return \"insight\"\n    if has_number:\n        return \"observation\"\n    return \"none\"\n\ndrafts = [\n    \"Revenue by country is shown below.\",\n    \"Spain revenue was 16,642.50.\",\n    \"Spain grew 62.6% against 68.1% for the UK.\",\n    \"Spain grew 62.6% against 68.1% for the UK, so we recommend a review of the Spain plan.\",\n]\nfor d in drafts:\n    print(classify(d).ljust(15), d)", annotations: [
          { line: 3, note: "Words that signal a comparison." },
          { line: 9, note: "Words that signal an action." },
          { line: 10, note: "Highest rung first." },
        ] },
        { type: "code", lang: "text", code: "none            Revenue by country is shown below.\nobservation     Spain revenue was 16,642.50.\ninsight         Spain grew 62.6% against 68.1% for the UK.\nrecommendation  Spain grew 62.6% against 68.1% for the UK, so we recommend a review of the Spain plan.", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "comparison", title: "The drafts climb the ladder", columns: [{ title: "Number" }, { title: "Comparison" }, { title: "Action" }], rows: [
          { label: "none", cells: ["no", "no", "no"], verdict: "bad" },
          { label: "observation", cells: ["16,642.50", "no", "no"], verdict: "neutral" },
          { label: "insight", cells: ["62.6%", "against", "no"], verdict: "neutral" },
          { label: "recommendation", cells: ["62.6%", "against", "recommend, review"], verdict: "good" },
        ], note: "Crude word lists, not language understanding. Most analysis stops at the second rung; the stakeholder needs the fourth." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: size the recommendation with a scenario",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: Size the recommendation with a scenario"],
      blocks: [
        { type: "code", lang: "python", code: "import numpy as np\nimport pandas as pd\n\nrng = np.random.default_rng(7)\ncountries = [\"UK\", \"Germany\", \"France\", \"Spain\"]\ncats = [\"Hardware\", \"Software\", \"Services\"]\ncustomers = pd.DataFrame({\n    \"customer_id\": range(1, 41),\n    \"customer_name\": [f\"Customer {i:02d}\" for i in range(1, 41)],\n    \"country\": [countries[i % 4] for i in range(40)],\n    \"segment\": [[\"Retail\", \"Corporate\"][(i // 4) % 2] for i in range(40)],\n})\nproducts = pd.DataFrame({\n    \"product_id\": range(1, 13),\n    \"product_name\": [f\"Product {i:02d}\" for i in range(1, 13)],\n    \"category\": [cats[i % 3] for i in range(12)],\n    \"unit_cost\": [float(10 + 5 * i) for i in range(12)],\n})\nn = 400\nsales = pd.DataFrame({\n    \"order_id\": range(1, n + 1),\n    \"order_date\": pd.to_datetime(\"2025-01-01\") + pd.to_timedelta(rng.integers(0, 365, n), unit=\"D\"),\n    \"customer_id\": rng.integers(1, 41, n),\n    \"product_id\": rng.integers(1, 13, n),\n    \"quantity\": rng.integers(1, 6, n),\n})\nsales[\"unit_price\"] = (sales[\"product_id\"].map(products.set_index(\"product_id\")[\"unit_cost\"]) * 1.5).round(2)\ncalendar = pd.DataFrame({\"date\": pd.date_range(\"2025-01-01\", \"2025-12-31\")})\ncalendar[\"year\"] = calendar[\"date\"].dt.year\ncalendar[\"quarter\"] = calendar[\"date\"].dt.quarter\ncalendar[\"month_number\"] = calendar[\"date\"].dt.month\ncalendar[\"month_name\"] = calendar[\"date\"].dt.strftime(\"%B\")\nsales[\"revenue\"] = sales[\"quantity\"] * sales[\"unit_price\"]\nfact = (sales.merge(customers, on=\"customer_id\").merge(products, on=\"product_id\")\n        .merge(calendar, left_on=\"order_date\", right_on=\"date\"))\ns24 = sales.copy()\ns24[\"order_date\"] = s24[\"order_date\"] - pd.DateOffset(years=1)\ns24[\"quantity\"] = (s24[\"quantity\"] + 1) // 2\ns24[\"revenue\"] = s24[\"quantity\"] * s24[\"unit_price\"]\nboth = pd.concat([s24, sales], ignore_index=True)\nmonthly = both.groupby(both[\"order_date\"].dt.to_period(\"M\"))[\"revenue\"].sum()\nt24 = s24.merge(customers, on=\"customer_id\")\nc24 = t24.groupby(\"country\")[\"revenue\"].sum()\nc25 = fact.groupby(\"country\")[\"revenue\"].sum()\nuk_rate = c25[\"UK\"] / c24[\"UK\"]\ngain = c24[\"Spain\"] * uk_rate - c25[\"Spain\"]\nprint(f\"UK growth factor {uk_rate:.4f}\")\nprint(f\"Spain 2025 {c25['Spain']:,.2f}; at the UK rate {c24['Spain'] * uk_rate:,.2f}\")\nprint(f\"Gap {gain:,.2f}, {gain / c25.sum() * 100:.2f}% of total revenue\")", caption: "Lines 1 to 35 build the sample model; the `s24` lines add a 2024 year (Day 138).", annotations: [
          { line: 45, note: "Assumption: the UK's growth factor, 2025 ÷ 2024." },
          { line: 46, note: "Spain 2024 × UK factor, minus Spain's actual 2025." },
          { line: 49, note: "The gap as a share of total revenue." },
        ] },
        { type: "code", lang: "text", code: "UK growth factor 1.6813\nSpain 2025 16,642.50; at the UK rate 17,212.60\nGap 570.10, 0.85% of total revenue", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The scenario, step by step",
            desc: "Assume Spain grew at the UK's factor of 1.6813. Spain's 2025 revenue would then be 17,212.60 instead of the actual 16,642.50. The gap is 570.10, 0.85% of total revenue: a review, not an emergency.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "a", label: "assumption", sub: "UK factor 1.6813", shape: "note", tone: "definition" },
              { id: "s", label: "Spain at UK rate", sub: "17,212.60" },
              { id: "act", label: "Spain actual", sub: "16,642.50" },
              { id: "g", label: "gap 570.10", sub: "0.85% of total", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "a", to: "s", label: "apply" },
              { from: "s", to: "g", label: "minus" },
              { from: "act", to: "g" },
            ],
          },
        },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: caveats from the data",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Caveats from the data"],
      blocks: [
        { type: "code", lang: "python", code: "def caveats(df, min_orders=100):\n    notes = []\n    orders = df.groupby(\"country\")[\"order_id\"].nunique()\n    for country, n in orders.items():\n        if n < min_orders:\n            notes.append(f\"{country}: only {n} orders, differences may be noise\")\n    days = pd.date_range(df[\"order_date\"].min(), df[\"order_date\"].max())\n    empty = len(days) - df[\"order_date\"].dt.normalize().nunique()\n    notes.append(f\"{empty} of {len(days)} days have no orders\")\n    by_month = df.groupby(df[\"order_date\"].dt.to_period(\"M\"))[\"order_id\"].nunique()\n    thin = by_month.idxmin()\n    notes.append(f\"thinnest month {thin} has {int(by_month.min())} orders\")\n    return notes\n\nfor note in caveats(fact):\n    print(note)", caption: "After the same imports and generator as Example 2.", annotations: [
          { line: 5, note: "Small groups: countries under `min_orders`." },
          { line: 7, note: "Gaps: every day between first and last order..." },
          { line: 8, note: "...minus days that had an order." },
          { line: 10, note: "The thinnest month." },
        ] },
        { type: "code", lang: "text", code: "UK: only 83 orders, differences may be noise\n114 of 364 days have no orders\nthinnest month 2025-04 has 28 orders", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "table", columns: ["Caveat", "Meaning", "Where"], rows: [
          ["UK: only 83 orders", "below the course threshold of 100: UK comparisons carry a caveat", "front"],
          ["114 of 364 days empty", "about a third: irrelevant for annual totals, matters for day-level work", "appendix"],
          ["April: 28 orders", "how much any single month can be trusted", "front"],
        ], highlightRows: [0, 2], caption: "Only the first and last would normally reach the front of a presentation (lesson output)." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: prepare the answers to likely questions",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: Prepare the answers to likely questions"],
      blocks: [
        { type: "code", lang: "python", code: "monthly = fact.groupby(fact[\"order_date\"].dt.to_period(\"M\"))[\"revenue\"].sum()\n\nanswers = {\n    \"Is August a one-off?\": lambda: f\"August {monthly['2025-08']:,.2f} against a monthly mean of {monthly.mean():,.2f}; July was {monthly['2025-07']:,.2f}\",\n    \"Which customers drive Spain?\": lambda: \", \".join(f\"{n} ({v:,.2f})\" for n, v in fact[fact[\"country\"] == \"Spain\"].groupby(\"customer_name\")[\"revenue\"].sum().nlargest(3).items()),\n    \"What if we exclude the largest customer?\": lambda: f\"{fact['revenue'].sum() - fact.groupby('customer_name')['revenue'].sum().max():,.2f} of {fact['revenue'].sum():,.2f}\",\n}\nfor q, f in answers.items():\n    print(q)\n    print(\"  \" + f())", caption: "After the same imports and generator as Example 2.", annotations: [
          { line: 3, note: "Question text maps to a function that computes the answer." },
          { line: 10, note: "Answers are computed only when printed." },
        ] },
        { type: "code", lang: "text", code: "Is August a one-off?\n  August 5,235.00 against a monthly mean of 5,594.38; July was 6,225.00\nWhich customers drive Spain?\n  Customer 16 (2,797.50), Customer 36 (2,505.00), Customer 08 (1,995.00)\nWhat if we exclude the largest customer?\n  63,937.50 of 67,132.50", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "comparison", title: "One line of numbers per question", columns: [{ title: "Prepared answer" }], rows: [
          { label: "Is August a one-off?", cells: ["5,235.00 against a mean of 5,594.38, July 6,225.00: a **dip, not a collapse**"] },
          { label: "Which customers drive Spain?", cells: ["Customer 16, Customer 36, Customer 08"] },
          { label: "Exclude the largest customer?", cells: ["63,937.50 of 67,132.50 (Customer 13 is 3,195.00)"] },
        ], note: "No prepared answer? \"I will find out and send it by Thursday.\"" },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: an executive summary with a word budget",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: An executive summary with a word budget"],
      blocks: [
        { type: "code", lang: "python", code: "growth = (c25 / c24 - 1) * 100\nslow = growth.idxmin()\ngain = c24[slow] * (c25[\"UK\"] / c24[\"UK\"]) - c25[slow]\nsummary = (\n    f\"Recommendation: review the {slow} plan before the next planning round. \"\n    f\"Revenue grew {(c25.sum() / c24.sum() - 1) * 100:.1f}% to {c25.sum():,.2f}, but {slow} grew only {growth[slow]:.1f}%, \"\n    f\"the slowest of four markets. Matching the UK growth rate would add about {gain:,.0f} \"\n    f\"({gain / c25.sum() * 100:.1f}% of revenue). Caveat: the UK has 83 orders, so market comparisons are indicative.\"\n)\nprint(summary)\nprint(len(summary.split()), len(summary.split()) <= 70)", caption: "After the same generator and the 2024 and per-country lines (`s24`, `both`, `monthly`, `t24`, `c24`, `c25`) as Example 2.", annotations: [
          { line: 2, note: "The slowest market, found, not typed." },
          { line: 5, note: "Recommendation first." },
          { line: 8, note: "The one caveat that matters, last." },
          { line: 11, note: "Word count against a 70-word budget." },
        ] },
        { type: "code", lang: "text", code: "Recommendation: review the Spain plan before the next planning round. Revenue grew 65.7% to 67,132.50, but Spain grew only 62.6%, the slowest of four markets. Matching the UK growth rate would add about 570 (0.8% of revenue). Caveat: the UK has 83 orders, so market comparisons are indicative.\n48 True", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "steps", items: [
          { title: "Recommendation", md: "review the Spain plan before the next planning round", tone: "result" },
          { title: "Two comparisons", md: "revenue +65.7%; Spain +62.6%, slowest of four", tone: "definition" },
          { title: "Sized scenario", md: "about 570 (0.8% of revenue)" },
          { title: "One caveat", md: "the UK has 83 orders", tone: "warning" },
        ] },
        { type: "margin", md: "48 words, within the budget. Every number except the caveat's 83 comes from the data and updates with it; 83 is typed into the f-string (Example 3 computes it), so a refresh would not update it. (0.8% here is the 0.85% of Example 2 printed to one decimal.)" },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Presenting on the job", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "Monthly business review notes", cells: ["summary, recommendation first (Ex. 5)", "circulated before the meeting"] },
          { label: "Project proposals", cells: ["stated scenario (Ex. 2)", "size the effect of a proposed change"] },
          { label: "Audit and governance", cells: ["computed caveats (Ex. 3)", "reviewers see where evidence is thin"] },
          { label: "Live presentations", cells: ["prepared answers (Ex. 4)", "the meeting stays on the decision"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "15",
      tone: "result",
      layout: "two-col",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "bullets", style: "cross", tone: "warning", items: [
          "Observations presented as insights: the stakeholder asks \"so what?\".",
          "Overstated impact: a small result later destroys trust.",
          "The one caveat that matters buried in a list of ten.",
          "Guessing an answer in a meeting instead of promising a follow-up.",
          "Treating correlation in the data as the cause.",
        ] },
        { type: "glossary", items: [
          { term: "Ladder", md: "number, comparison, action: observation, insight, recommendation" },
          { term: "Scenario", md: "state the assumption, compute the gap, express as share of total" },
          { term: "Caveats", md: "n, gaps, completeness, concentration, definitions, causation" },
          { term: "Delivery", md: "Q&A list with prepared numbers; BLUF summary within a word budget" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 142 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Write", md: "three insights, a recommendation sized with a scenario, a caveat check function (later day, without the lesson)." },
          { title: "Check yourself", md: "each insight has a number and a comparison; the recommendation names an action and a size; the caveat function flags any country under 100 orders.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 142 (executive dashboard and narrative project)", md: "List the three KPIs and the one recommendation you would put in front of an executive for the sample sales model." },
      ],
    },
  ],
  takeaways: [
    "An insight compares; a recommendation says who should do what.",
    "Size recommendations with a stated scenario, and say it is an estimate.",
    "Compute caveats (small groups, gaps, incomplete periods, concentration) and show the ones that matter.",
    "Anticipate questions with prepared numbers; say \"I will find out\" when you do not know.",
    "Recommendation first, short summary, ask for the decision.",
  ],
  omittedCode: [
    { index: 4, reason: "Repeats the full imports and data generator of Example 2 (block 2) unchanged; the caveats function and its call after it are shown verbatim as an excerpt." },
    { index: 6, reason: "Repeats the full imports and data generator of Example 2 (block 2) unchanged; the prepared-answers lines after it are shown verbatim as an excerpt." },
    { index: 8, reason: "Repeats the full imports, data generator and 2024 lines of Example 2 (block 2) unchanged; the summary lines after them are shown verbatim as an excerpt." },
  ],
});
