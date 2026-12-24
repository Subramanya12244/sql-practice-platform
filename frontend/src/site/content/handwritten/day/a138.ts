import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a138.md (Daily analyst day 138). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a138",
  sourceHash: "379fef526308",
  title: "Day 138: Story structure for data",
  summary: "A data story is organised for the reader's decision: describe the audience by role, decision and time, structure the message as situation, complication and resolution with the answer first, write action titles that state the finding with one message per slide, and compute every headline number in code so it stays traceable.",
  author: "TA06",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTA06", notes: ["Content: read side by side with daily/days/a138.md in full. sourceHash gate passed (handwrittenNotes day:a138). All 5 printed python run blocks re-run with ./.venv-daily/bin/python -I: output identical. Script check: every non-omitted source block is in the note verbatim; each omittedCode excerpt is an exact line-suffix of its source block and the hidden prefix equals the first lines of the referenced example, as the caption says. Every annotation and walkthrough line lands on a non-blank code line; walkthrough ranges are ordered, do not overlap and cover the last statement. New cpython examples matched by the gate.", "Visual (text evidence only): static check 6 drawn diagrams, no broken, longLines or crowded entries. PDF 16 pages: every heading and every code first/last line present, no out-of-page text, overlaps or blank pages. Diagram specs read: edge directions follow the real flow, edge labels agree with the edge, node values match the code output, tones match content; no compare side title is a code token; longest unsplittable label token 19 characters.", "Limitation: the lead's DOM JSON (qa/tn/daily-analyst-06-visual-{desktop,mobile}.json) did not exist when this review ended, so overflow, clipping, contrast, heading order and console errors were not checked from the DOM. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Describe an audience by the **decision** it must make, and match the detail to it.",
          "Structure a story as **situation, complication, resolution**, with the answer first.",
          "Write **action titles** that state the finding; one message per slide.",
          "Compute the story's facts in pandas so every headline number is **traceable**.",
          "Check a slide outline against written rules with a Python function.",
        ] },
      ],
    },
    {
      id: "not-yet-a-story",
      heading: "Analysis is not yet a story",
      kicker: "2",
      layout: "two-col",
      covers: ["Understand", "Analysis is not yet a story"],
      blocks: [
        {
          type: "compare",
          left: { title: "Analysis", tone: "definition", blocks: [{ type: "bullets", items: ["answers a question", "complete when the numbers are right", "follows the order you **found** things"] }] },
          right: { title: "Data story", tone: "result", blocks: [{ type: "bullets", items: ["gets a particular person to understand and act", "complete when a 2-minute reader can say what happened, why it matters, what to do", "follows the order the reader **needs** to hear"] }] },
          verdict: "Same tools in Power BI or pandas; the output is organised differently. Many strong analyses are ignored because the reader had to work out the point.",
        },
      ],
    },
    {
      id: "audience",
      heading: "Start with the audience",
      kicker: "3",
      layout: "wide",
      covers: ["Start with the audience"],
      blocks: [
        { type: "callout", tone: "definition", title: "First question", md: "Not \"what did I find?\" but **\"who is reading and what must they decide?\"**" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "One audience line fixes three things",
            desc: "Describe the audience in one line: role, decision owned and time available. That line fixes the amount of detail, the vocabulary and the evidence.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "line", label: "audience line", sub: "role, decision, time", shape: "pill", tone: "definition" },
              { id: "detail", label: "amount of detail", sub: "exec: 3 findings", tone: "result" },
              { id: "vocab", label: "vocabulary", sub: "\"orders\", not columns", tone: "result" },
              { id: "evid", label: "evidence", sub: "what convinces them", tone: "result" },
            ],
            edges: [
              { from: "line", to: "detail" },
              { from: "line", to: "vocab" },
              { from: "line", to: "evid" },
            ],
          },
        },
        { type: "table", columns: ["Part", "Examples"], rows: [
          ["Role", "commercial director, finance analyst, regional manager"],
          ["Decision", "shift budget, approve a hire, change a price"],
          ["Time", "a two-minute email, a ten-minute meeting, a read-at-leisure report"],
        ] },
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "prose", md: "More detail makes a story more credible." }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "prose", md: "Beyond what the decision needs, detail **hides the point** and invites questions about the wrong things." }] },
        },
      ],
    },
    {
      id: "scr",
      heading: "Situation, complication, resolution",
      kicker: "4",
      layout: "wide",
      covers: ["Situation, complication, resolution"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "SCR: accept, feel the tension, act",
            desc: "Situation: shared background the reader accepts, revenue grew 65.7% this year. Complication: what changed or is wrong, August fell 15.9% from July. Resolution: the recommendation, investigate August and rebalance effort towards the slowest market.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "s", label: "Situation", sub: "revenue grew 65.7%", tone: "definition" },
              { id: "c", label: "Complication", sub: "August fell 15.9%", tone: "warning" },
              { id: "r", label: "Resolution", sub: "investigate August", tone: "result" },
            ],
            edges: [
              { from: "s", to: "c", label: "but" },
              { from: "c", to: "r", label: "so" },
            ],
            caption: "From consulting practice. It mirrors how people think: accept the context, feel the tension, then hear the answer.",
          },
        },
        { type: "comparison", title: "Missing a part", columns: [{ title: "Result" }], rows: [
          { label: "Situation, no complication", cells: ["a **report**: nothing needs telling"], verdict: "bad" },
          { label: "Complication, no resolution", cells: ["reader worried, no next step"], verdict: "bad" },
          { label: "All three", cells: ["a story the reader can act on"], verdict: "good" },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Pyramid principle: answer first",
            desc: "The top of the story is the conclusion. Supporting points sit underneath it, and the data under those. The chronological order of the analysis goes to the appendix. A reader who stops after the first slide still has the recommendation.",
            provenance: "conceptual",
            direction: "down",
            groups: [{ id: "main", label: "the story", tone: "definition" }, { id: "app", label: "appendix", tone: "graphite", style: "dashed" }],
            nodes: [
              { id: "top", label: "conclusion", sub: "the recommendation", group: "main", tone: "result", shape: "pill" },
              { id: "p1", label: "supporting point", group: "main" },
              { id: "p2", label: "supporting point", sub: "second", group: "main" },
              { id: "data", label: "data", sub: "under each point", group: "main" },
              { id: "how", label: "how you got there", sub: "chronological method", group: "app", shape: "doc" },
            ],
            edges: [
              { from: "top", to: "p1" },
              { from: "top", to: "p2" },
              { from: "p1", to: "data" },
              { from: "p2", to: "data" },
              { from: "data", to: "how", style: "dashed", label: "if asked" },
            ],
          },
        },
      ],
    },
    {
      id: "action-titles",
      heading: "Action titles and one message per slide",
      kicker: "5",
      layout: "two-col",
      covers: ["Action titles and one message per slide"],
      blocks: [
        {
          type: "compare",
          left: { title: "Topic title", tone: "warning", blocks: [{ type: "prose", md: "\"Revenue by country\": names the subject; the reader must find the point in the chart." }] },
          right: { title: "Action title", tone: "result", blocks: [{ type: "prose", md: "\"Spain grew 62.6%, the slowest of four markets\": states the finding; the chart is the evidence." }] },
          verdict: "Test: read only the titles in order. They should tell the story as a short paragraph.",
        },
        { type: "callout", tone: "definition", title: "Course rule for an action title", md: "At least **six words**, contains a **number**, contains a **verb of movement** (grew, fell, rose, dropped, accounts for)." },
        { type: "callout", tone: "definition", title: "One message per slide", md: "Each slide (report page, email paragraph) proves **one claim with one chart**. Two claims on a slide: the reader cannot tell which one the chart supports, and the presenter loses the room. Two messages, two slides." },
        { type: "margin", md: "It keeps the chart honest: one comparison with the relevant bar highlighted beats a chart that shows everything." },
      ],
    },
    {
      id: "traceable",
      heading: "Numbers must be traceable",
      kicker: "6",
      layout: "two-col",
      covers: ["Numbers must be traceable"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From data to headline in code",
            desc: "Compute the facts in code, store them in a dictionary, build the titles with formatted strings. A number cannot drift from the data, a reviewer can rerun it, and a refresh updates the headline.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "data", label: "sales data", sub: "2025 + added 2024", shape: "db" },
              { id: "facts", label: "facts dict", sub: "computed once", tone: "definition" },
              { id: "title", label: "f-string titles", tone: "result" },
            ],
            edges: [
              { from: "data", to: "facts", label: "pandas" },
              { from: "facts", to: "title", label: "format" }
            ],
          },
        },
        { type: "bullets", style: "check", items: [
          "A number cannot drift from the data.",
          "A reviewer can rerun the code.",
          "When the data refreshes, the headline updates with it.",
        ] },
        { type: "margin", md: "Data: the sample sales model with a 2024 year added, as on Day 131." },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "7",
      covers: ["Why it matters"],
      blocks: [
        { type: "callout", tone: "result", title: "Judged by decisions changed", md: "A finding that is not heard has the same effect as one never made. Structure is the **cheapest** way to raise the impact of work already done. Audience first, answer first, action titles, one message: for a dashboard, an email and a presentation alike." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "table", columns: ["Element", "Rule"], rows: [
          ["Audience line", "Role, decision, time available."],
          ["Situation", "A fact the reader already accepts."],
          ["Complication", "What changed or what is wrong, with a number."],
          ["Resolution", "A recommendation the reader can act on."],
          ["Action title", "At least six words, a number and a verb of movement."],
          ["Slide", "One message, one visual, one action title."],
        ] },
        { type: "code", lang: "python", code: "facts = {\"growth\": 65.7, \"worst_month\": \"August\", \"worst_drop\": 15.9}\ntitle = f\"Revenue grew {facts['growth']:.1f}% but {facts['worst_month']} fell {facts['worst_drop']:.1f}%\"", caption: "A fact dictionary and a formatted headline.", annotations: [
          { line: 1, note: "Facts stored once." },
          { line: 2, note: "`:.1f` formats each number to one decimal inside the title." },
        ] },
        { type: "example", example: {
          title: "The formatted headline passes the action-title rule",
          lang: "python",
          code: "import re\n\nVERBS = {\"grew\", \"fell\", \"rose\", \"dropped\", \"accounts\", \"slowed\", \"peaked\"}\n\ndef is_action_title(title):\n    words = title.split()\n    has_number = bool(re.search(r\"\\d\", title))\n    has_verb = any(w.lower().strip(\",.\") in VERBS for w in words)\n    return len(words) >= 6 and has_number and has_verb\n\nfacts = {\"growth\": 65.7, \"worst_month\": \"August\", \"worst_drop\": 15.9}\ntitle = f\"Revenue grew {facts['growth']:.1f}% but {facts['worst_month']} fell {facts['worst_drop']:.1f}%\"\nprint(title)\nprint(len(title.split()), \"words, action title:\", is_action_title(title))",
          run: "cpython",
          output: { kind: "text", text: "Revenue grew 65.7% but August fell 15.9%\n7 words, action title: True" },
          walkthrough: [
            { lines: [3, 9], md: "The course rule from Example 3: six words, a number, a verb of movement." },
            { lines: [11, 12], md: "The syntax block's fact dictionary and f-string title." },
            { lines: [13, 14], md: "Seven words with numbers and \"grew\"/\"fell\": an action title, built from facts." },
          ],
        } },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: the audience decides the detail",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: The audience decides the detail"],
      blocks: [
        { type: "code", lang: "python", code: "import numpy as np\nimport pandas as pd\n\nrng = np.random.default_rng(7)\ncountries = [\"UK\", \"Germany\", \"France\", \"Spain\"]\ncats = [\"Hardware\", \"Software\", \"Services\"]\ncustomers = pd.DataFrame({\n    \"customer_id\": range(1, 41),\n    \"customer_name\": [f\"Customer {i:02d}\" for i in range(1, 41)],\n    \"country\": [countries[i % 4] for i in range(40)],\n    \"segment\": [[\"Retail\", \"Corporate\"][(i // 4) % 2] for i in range(40)],\n})\nproducts = pd.DataFrame({\n    \"product_id\": range(1, 13),\n    \"product_name\": [f\"Product {i:02d}\" for i in range(1, 13)],\n    \"category\": [cats[i % 3] for i in range(12)],\n    \"unit_cost\": [float(10 + 5 * i) for i in range(12)],\n})\nn = 400\nsales = pd.DataFrame({\n    \"order_id\": range(1, n + 1),\n    \"order_date\": pd.to_datetime(\"2025-01-01\") + pd.to_timedelta(rng.integers(0, 365, n), unit=\"D\"),\n    \"customer_id\": rng.integers(1, 41, n),\n    \"product_id\": rng.integers(1, 13, n),\n    \"quantity\": rng.integers(1, 6, n),\n})\nsales[\"unit_price\"] = (sales[\"product_id\"].map(products.set_index(\"product_id\")[\"unit_cost\"]) * 1.5).round(2)\ncalendar = pd.DataFrame({\"date\": pd.date_range(\"2025-01-01\", \"2025-12-31\")})\ncalendar[\"year\"] = calendar[\"date\"].dt.year\ncalendar[\"quarter\"] = calendar[\"date\"].dt.quarter\ncalendar[\"month_number\"] = calendar[\"date\"].dt.month\ncalendar[\"month_name\"] = calendar[\"date\"].dt.strftime(\"%B\")\nsales[\"revenue\"] = sales[\"quantity\"] * sales[\"unit_price\"]\nfact = (sales.merge(customers, on=\"customer_id\").merge(products, on=\"product_id\")\n        .merge(calendar, left_on=\"order_date\", right_on=\"date\"))\ns24 = sales.copy()\ns24[\"order_date\"] = s24[\"order_date\"] - pd.DateOffset(years=1)\ns24[\"quantity\"] = (s24[\"quantity\"] + 1) // 2\ns24[\"revenue\"] = s24[\"quantity\"] * s24[\"unit_price\"]\nboth = pd.concat([s24, sales], ignore_index=True)\nmonthly = both.groupby(both[\"order_date\"].dt.to_period(\"M\"))[\"revenue\"].sum()\nt24 = s24.merge(customers, on=\"customer_id\")\nc24 = t24.groupby(\"country\")[\"revenue\"].sum()\nc25 = fact.groupby(\"country\")[\"revenue\"].sum()\ngrowth = ((c25 / c24 - 1) * 100).round(1).sort_values()\nprint(growth.to_string())\n\naudiences = {\n    \"commercial director\": {\"findings\": 2, \"table\": False},\n    \"finance analyst\": {\"findings\": 4, \"table\": True},\n}\nfor name, spec in audiences.items():\n    shown = list(growth.index[: spec[\"findings\"]])\n    print(name, shown, \"with table\" if spec[\"table\"] else \"no table\")", caption: "Lines 1 to 35 build the sample model; the next lines add a 2024 year.", annotations: [
          { line: 37, note: "2024 = the 2025 orders shifted back one year..." },
          { line: 38, note: "...with roughly half the quantity." },
          { line: 45, note: "Growth per country, slowest first." },
          { line: 48, note: "Each audience: how many findings, table or not." },
          { line: 53, note: "Same data, different slice." },
        ] },
        { type: "code", lang: "text", code: "country\nSpain      62.6\nGermany    65.8\nFrance     66.7\nUK         68.1\ncommercial director ['Spain', 'Germany'] no table\nfinance analyst ['Spain', 'Germany', 'France', 'UK'] with table", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["country", "growth %"], rows: [["Spain", 62.6], ["Germany", 65.8], ["France", 66.7], ["UK", 68.1]] }],
          op: "growth.index[: spec[\"findings\"]]",
          opLang: "python",
          output: { type: "table", columns: ["audience", "shown", "table"], rows: [["commercial director", "Spain, Germany", "no"], ["finance analyst", "all four", "yes"]] },
          caption: "The data is identical: the audience decides how much to show (lesson output).",
        },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: compute the facts, then write SCR",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: Compute the facts, then write SCR"],
      blocks: [
        { type: "code", lang: "python", code: "rev25 = float(monthly[\"2025\"].sum())\nrev24 = float(monthly[\"2024\"].sum())\nmom = monthly[\"2025\"].pct_change() * 100\nworst = mom.idxmin()\nfacts = {\n    \"revenue\": rev25,\n    \"growth\": (rev25 / rev24 - 1) * 100,\n    \"worst_month\": worst.strftime(\"%B\"),\n    \"worst_drop\": -float(mom.min()),\n    \"slowest_country\": \"Spain\",\n}\nprint(f\"Situation: revenue grew {facts['growth']:.1f}% to {facts['revenue']:,.2f}.\")\nprint(f\"Complication: {facts['worst_month']} fell {facts['worst_drop']:.1f}% from the month before.\")\nprint(f\"Resolution: find out what happened in {facts['worst_month']} and review the plan in {facts['slowest_country']}.\")", caption: "After the same generator and 2024 lines (`s24`, `both`, `monthly`) as Example 1.", annotations: [
          { line: 3, note: "Month-on-month change within 2025." },
          { line: 4, note: "The month with the largest fall." },
          { line: 5, note: "Every fact in one dictionary." },
          { line: 12, note: "Situation, complication, resolution built from the facts." },
        ] },
        { type: "code", lang: "text", code: "Situation: revenue grew 65.7% to 67,132.50.\nComplication: August fell 15.9% from the month before.\nResolution: find out what happened in August and review the plan in Spain.", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "steps", items: [
          { title: "Situation: revenue grew 65.7% to 67,132.50", md: "what the reader agrees with", tone: "definition" },
          { title: "Complication: August fell 15.9%", md: "the tension, with a number", tone: "warning" },
          { title: "Resolution: investigate August, review Spain", md: "an action with an object", tone: "result" },
        ] },
        { type: "margin", md: "Refresh the data and a different worst month flows into the text." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: topic titles against action titles",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Topic titles against action titles"],
      blocks: [
        { type: "code", lang: "python", code: "import re\n\nVERBS = {\"grew\", \"fell\", \"rose\", \"dropped\", \"accounts\", \"slowed\", \"peaked\"}\n\ndef is_action_title(title):\n    words = title.split()\n    has_number = bool(re.search(r\"\\d\", title))\n    has_verb = any(w.lower().strip(\",.\") in VERBS for w in words)\n    return len(words) >= 6 and has_number and has_verb\n\ntitles = [\n    \"Revenue by country\",\n    \"Spain grew 62.6%, the slowest of four markets\",\n    \"August fell 15.9% from July\",\n    \"Germany accounts for 29.0% of revenue, the largest share\",\n]\nfor t in titles:\n    print(\"action\" if is_action_title(t) else \"topic \", t)", annotations: [
          { line: 7, note: "Any digit." },
          { line: 8, note: "A verb from the list, ignoring case and trailing , or ." },
          { line: 9, note: "All three conditions." },
        ] },
        { type: "code", lang: "text", code: "topic  Revenue by country\naction Spain grew 62.6%, the slowest of four markets\ntopic  August fell 15.9% from July\naction Germany accounts for 29.0% of revenue, the largest share", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "comparison", title: "Why each title passes or fails", columns: [{ title: "Words" }, { title: "Number" }, { title: "Verb" }], rows: [
          { label: "Revenue by country", cells: ["3", "no", "no"], verdict: "bad" },
          { label: "Spain grew 62.6%, the slowest…", cells: ["8", "yes", "grew"], verdict: "good" },
          { label: "August fell 15.9% from July", cells: ["5", "yes", "fell"], verdict: "neutral" },
          { label: "Germany accounts for 29.0%…", cells: ["9", "yes", "accounts"], verdict: "good" },
        ], note: "The August title fails only on length. A rule is a screening tool: accept it, or add context (\"…, the largest monthly drop\"). The point is to notice what a title commits to." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: one message per slide",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: One message per slide"],
      blocks: [
        { type: "code", lang: "python", code: "slides = [\n    {\"title\": \"Revenue grew 65.7% to 67,132.50 in 2025\", \"messages\": [\"growth\"], \"charts\": 1},\n    {\"title\": \"Spain grew 62.6%, the slowest market, and August fell 15.9%\", \"messages\": [\"spain slow\", \"august dip\"], \"charts\": 2},\n    {\"title\": \"Germany accounts for 29.0% of revenue\", \"messages\": [\"germany share\"], \"charts\": 1},\n]\n\ndef check_slides(slides):\n    problems = []\n    for i, s in enumerate(slides, start=1):\n        if len(s[\"messages\"]) != 1:\n            problems.append(f\"slide {i}: {len(s['messages'])} messages\")\n        if s[\"charts\"] > 1:\n            problems.append(f\"slide {i}: {s['charts']} charts\")\n    return problems\n\nprint(check_slides(slides))\nsplit = [{\"title\": \"Spain grew 62.6%, the slowest market\", \"messages\": [\"spain slow\"], \"charts\": 1},\n         {\"title\": \"August fell 15.9% from July\", \"messages\": [\"august dip\"], \"charts\": 1}]\nprint(check_slides(split))", annotations: [
          { line: 3, note: "Slide 2: two messages, two charts." },
          { line: 10, note: "Exactly one message per slide." },
          { line: 12, note: "At most one chart." },
          { line: 17, note: "Slide 2 split into two slides." },
        ] },
        { type: "code", lang: "text", code: "['slide 2: 2 messages', 'slide 2: 2 charts']\n[]", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Split a two-message slide",
            desc: "Slide 2 claims that Spain grew slowest and that August fell, with two charts, so the checker flags it twice. Split into two slides, each with one claim and one chart, the checker returns an empty list.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "s2", label: "slide 2", sub: "2 messages, 2 charts", tone: "warning" },
              { id: "a", label: "Spain grew 62.6%", sub: "1 message, 1 chart", tone: "result" },
              { id: "b", label: "August fell 15.9%", sub: "1 message, 1 chart", tone: "result" },
            ],
            edges: [
              { from: "s2", to: "a", label: "split" },
              { from: "s2", to: "b", label: "split" },
            ],
            caption: "Cost: one more slide. Gain: each chart supports exactly one sentence.",
          },
        },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: assemble the outline, answer first",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: Assemble the outline, answer first"],
      blocks: [
        { type: "code", lang: "python", code: "outline = [\n    (\"Resolution\", \"Investigate August and review Spain before the next planning round\"),\n    (\"Situation\", \"Revenue grew 65.7% to 67,132.50 in 2025\"),\n    (\"Complication\", \"August fell 15.9% from July and Spain grew slowest at 62.6%\"),\n    (\"Appendix\", \"Revenue by country and month, with the method\"),\n]\nfor number, (role, title) in enumerate(outline, start=1):\n    print(f\"{number}. [{role}] {title}\")\ntitles_only = \" \".join(t for r, t in outline if r != \"Appendix\")\nprint(len(titles_only.split()))", annotations: [
          { line: 2, note: "Resolution first." },
          { line: 5, note: "Data and method last, in the appendix." },
          { line: 9, note: "The story without the appendix." },
        ] },
        { type: "code", lang: "text", code: "1. [Resolution] Investigate August and review Spain before the next planning round\n2. [Situation] Revenue grew 65.7% to 67,132.50 in 2025\n3. [Complication] August fell 15.9% from July and Spain grew slowest at 62.6%\n4. [Appendix] Revenue by country and month, with the method\n28", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "steps", items: [
          { title: "1. Resolution", md: "what to do", tone: "result" },
          { title: "2. Situation", md: "the growth fact", tone: "definition" },
          { title: "3. Complication", md: "what changed", tone: "warning" },
          { title: "4. Appendix", md: "what a sceptical reader may check" },
        ] },
        { type: "callout", tone: "result", title: "The outline test", md: "The first three titles tell the whole story in **28 words**: what to do, why, and what changed." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Story structure on the job", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "Monthly business review", cells: ["computed facts, answer first (Ex. 2, 5)", "one-page email: recommendation, growth fact, complication"] },
          { label: "Dashboard captions", cells: ["action titles from a measure (Ex. 3)", "tell readers what to look at"] },
          { label: "Executive presentations", cells: ["one message per slide (Ex. 4)", "a ten-minute slot stays on the decision"] },
          { label: "Analyst hand-offs", cells: ["stored fact dictionary (Ex. 2)", "the story is reproducible after a refresh"] },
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
          "Method and data first, conclusion on the last slide. Fix: recommendation first.",
          "Topic titles (\"Revenue by country\"): the reader must find the point.",
          "Two findings on one slide: which one does the chart show?",
          "Numbers typed into slides by hand: a refresh makes the headline wrong.",
          "A complication with no number sounds like an opinion.",
        ] },
        { type: "glossary", items: [
          { term: "Audience", md: "role, decision, time" },
          { term: "SCR", md: "situation, complication, resolution; answer first (pyramid)" },
          { term: "Action title", md: "a sentence with a number and a verb" },
          { term: "Slide", md: "one message, one chart" },
          { term: "Facts", md: "dictionary in code, formatted headlines" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 139 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "New seed", md: "rebuild the sample model with seed 11 (later day, without the lesson)." },
          { title: "Facts", md: "the total, the share of the largest country, the best and worst month." },
          { title: "SCR", md: "three sentences from the facts with f-strings." },
          { title: "Check yourself", md: "every number matches a direct pandas computation; printed as an outline, the recommendation comes first.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 139 (dashboard design principles)", md: "Take a dashboard or report you use and write one sentence naming its **purpose** and the **decision** it supports." },
      ],
    },
  ],
  takeaways: [
    "A story is organised for the reader's decision, not the order of discovery.",
    "Describe the audience by role, decision and time; size the detail to it.",
    "Situation, complication, resolution, with the answer first.",
    "Action titles state the finding; one message and one visual per slide.",
    "Compute facts in code and build headlines from them.",
  ],
  omittedCode: [
    { index: 3, reason: "Repeats the full imports, data generator and 2024 lines of Example 1 (block 1) unchanged; the facts and SCR lines after them are shown verbatim as an excerpt." },
  ],
});
