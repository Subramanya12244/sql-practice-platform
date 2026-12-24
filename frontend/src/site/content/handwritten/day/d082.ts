import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/d082.md (Daily day 82). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:d082",
  sourceHash: "bce29fd23ed2",
  title: "Day 82: concat, pivot and reshaping",
  summary: "The same facts can be long (one row per observation) or wide (one column per month): concat stacks tables by column name, pivot_table spreads a two-key groupby into a grid with an explicit aggfunc, crosstab counts pairs of categories and turns them into shares, and melt turns wide columns back into long rows.",
  author: "TC10",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTC10", notes: ["Content: passed. sourceHash matches shasum -a 1 of the printed source; read side by side with daily/days/d082.md in full; every ##/### heading is in covers (none omitted); all source fences verbatim (scripted compare); every source python run block re-run on .venv-daily/bin/python -I (pandas 2.3.3, numpy 2.5.5) and matches the printed output, so the 're-run here: identical' captions are true; added example(s) re-run: output matches and the handwrittenNotes gate passes; every annotation and walkthrough line reference checked against the code lines. Checked: concat transform keeps the printed NaN/None text in coupon on purpose (that is what pandas prints for the two missing values); pivot grid, crosstab shares and melt transforms are Examples 2-4 output; groupby-unstack equality, pivot duplicate ValueError, concat-twice duplicates and axis=1 NaN match the added run.","Visual: passed. Evidence is text only (no screenshots): dualQaStaticTn (0 broken refs, 0 label lines over 24 chars, 0 crowded diagrams) and dualQaPdfTn (every heading and code first/last line present; 0 out-of-page, 0 overlaps, 0 blank pages); diagram specs read for edge direction, labels and tones. DOM scan (qa/tn/daily-common-10-visual-{desktop,mobile}.json, checked 13:08 and 13:09 UTC): 390 and 1280 px, light and dark: HTTP 200, 0 horizontal overflow, switcher present, 0 empty SVGs, 0 clipped labels, 0 SVG overlaps, one h1 and no heading skips, 0 contrast failures, 0 console errors; batch 'bad' list empty."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Stack tables with `pd.concat` along rows and side by side; explain what happens to the index and to columns that do not match.",
          "Summarise a table into a grid with `pivot_table`, choosing the aggregation and filling empty cells.",
          "Count combinations of two categories with `crosstab`, including shares per row.",
          "Turn a wide table (one column per month) into a long one with `melt`, and say when each shape is useful.",
        ] },
      ],
    },
    {
      id: "shape",
      heading: "Shape is a choice",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "Shape is a choice"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Wide and long: the same facts, two layouts",
            desc: "A wide table has one row per product and one column per month. melt turns it into a long table with one row per product and month. pivot_table turns a long table back into a grid. concat stacks tables that already have the same kind of columns.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "wide", label: "wide", sub: "product, jan, feb, mar", tone: "definition", shape: "db" },
              { id: "long", label: "long", sub: "product, month, sales", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "wide", to: "long", label: "melt" },
              { from: "long", to: "wide", label: "pivot_table", style: "dashed" },
            ],
          },
        },
        { type: "comparison", title: "Neither shape is right in general", rowHeader: "Shape", columns: [{ title: "One row per" }, { title: "Suits" }], rows: [
          { label: "long", cells: ["observation: product and month", "`groupby`, plotting libraries, databases: a new month adds **rows**"] },
          { label: "wide", cells: ["product, one column per month", "people: the grid shows comparisons at a glance"] },
        ], note: "Day 81's `merge` joined side by side on a key; `concat` is the simpler job of **stacking**." },
      ],
    },
    {
      id: "concat",
      heading: "concat: stacking tables",
      kicker: "3",
      layout: "wide",
      covers: ["concat: stacking tables"],
      blocks: [
        { type: "callout", tone: "definition", title: "pd.concat([a, b, c])", md: "Puts tables one under another: pandas' SQL `UNION ALL`. For files that arrive in pieces, such as one export per month. Columns are matched **by name**, not by position." },
        {
          type: "transform",
          inputs: [
            { type: "dataframe", name: "jan", columns: ["order_id", "amount"], index: [0, 1], rows: [[1, 10], [2, 20]] },
            { type: "dataframe", name: "feb", columns: ["order_id", "amount", "coupon"], index: [0, 1], rows: [[3, 30, "X"], [4, 40, null]] },
          ],
          op: "pd.concat([jan, feb], ignore_index=True)",
          opLang: "python",
          output: { type: "dataframe", name: "both", columns: ["order_id", "amount", "coupon"], index: [0, 1, 2, 3], rows: [[1, 10, "NaN"], [2, 20, "NaN"], [3, 30, "X"], [4, 40, "None"]], highlight: { cells: [[0, 2], [1, 2]], tone: "warning" } },
          caption: "Example 1's output: `coupon` is missing in January, so those cells are `NaN`; renumbered 0 to 3.",
        },
        { type: "comparison", title: "Options", rowHeader: "Option", columns: [{ title: "Effect" }], rows: [
          { label: "none", cells: ["original labels kept: 0, 1, 0, 1, which surprises `loc` later"], verdict: "bad" },
          { label: "`ignore_index=True`", cells: ["renumbers rows from 0"], verdict: "good" },
          { label: "`keys=[\"jan\", \"feb\"]`", cells: ["extra index level naming the source: `('jan', 0)`"] },
          { label: "`join=\"inner\"`", cells: ["only shared columns: `['order_id', 'amount']`"] },
          { label: "`axis=1`", cells: ["side by side, matched by **index label**; no partner gives `NaN`. Use `merge` for a key column."], verdict: "bad" },
        ] },
      ],
    },
    {
      id: "pivot-table",
      heading: "pivot_table: summarising into a grid",
      kicker: "4",
      layout: "wide",
      covers: ["pivot_table: summarising into a grid"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "sales", columns: ["region", "product", "amount"], index: [0, 1, 2, 3, 4], rows: [["N", "pen", 10], ["N", "ink", 20], ["S", "pen", 5], ["N", "pen", 30], ["S", "pen", 15]] }],
          op: "pivot_table(index=\"region\", columns=\"product\", values=\"amount\", aggfunc=\"sum\", fill_value=0, margins=True)",
          opLang: "python",
          output: { type: "dataframe", name: "grid", columns: ["ink", "pen", "All"], index: ["N", "S", "All"], rows: [[20, 40, 60], [0, 20, 20], [20, 60, 80]], highlight: { cells: [[1, 0]], tone: "warning" } },
          caption: "Example 2's output. `index` values become rows, `columns` values become headings, each cell aggregates `values`. (S, ink) never occurs: `fill_value=0`. `margins=True` adds the `All` totals.",
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A pivot table is a groupby in disguise",
            desc: "Grouping by region and product and summing gives one value per existing pair with a two-level index. unstack moves the inner key, product, into the columns. The result is the same grid as pivot_table with aggfunc sum; the run below checks it with equals.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "g", label: "groupby([r, p])", sub: "[\"amount\"].sum()", tone: "definition" },
              { id: "u", label: ".unstack()", sub: "inner key to columns", tone: "definition" },
              { id: "grid", label: "same grid", sub: "as pivot_table", tone: "result", shape: "db" },
            ],
            edges: [
              { from: "g", to: "u" },
              { from: "u", to: "grid" },
            ],
          },
        },
        { type: "compare",
          left: { title: "`pivot`", tone: "warning", blocks: [{ type: "prose", md: "only reshapes; **fails** when a key pair appears twice" }] },
          right: { title: "`pivot_table`", tone: "result", blocks: [{ type: "prose", md: "always aggregates the duplicates: the safe choice. `aggfunc`: a name, a list or a dictionary." }] },
        },
      ],
    },
    {
      id: "crosstab",
      heading: "crosstab: counting combinations",
      kicker: "5",
      layout: "wide",
      covers: ["crosstab: counting combinations"],
      blocks: [
        { type: "callout", tone: "definition", title: "pd.crosstab(a, b)", md: "Counts how often each pair of values occurs: a pivot table with the aggregate **fixed to a count**." },
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "counts", columns: ["returned", "shipped"], index: ["UK", "US"], rows: [[1, 2], [1, 1]] }],
          op: "normalize=\"index\"",
          opLang: "python",
          output: { type: "dataframe", name: "shares per row", columns: ["returned", "shipped"], index: ["UK", "US"], rows: [[0.33, 0.67], [0.5, 0.5]] },
          caption: "Example 3's output: each cell divided by its **row** total, so each row adds to 1. `normalize=\"all\"` divides by the grand total.",
        },
        { type: "bullets", style: "arrow", items: [
          "Quickest view of how two categorical columns relate, e.g. status by country.",
          "A cleaning check: after standardising country names, no stray spellings should remain.",
        ] },
      ],
    },
    {
      id: "melt",
      heading: "melt: wide to long",
      kicker: "6",
      layout: "wide",
      covers: ["melt: wide to long"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "wide", columns: ["product", "jan", "feb", "mar"], index: [0, 1, 2], rows: [["pen", 10, 12, 11], ["ink", 20, 18, 25], ["pad", 5, 9, 7]], highlight: { cols: [0], tone: "definition" } }],
          op: "pd.melt(wide, id_vars=\"product\", var_name=\"month\", value_name=\"sales\")",
          opLang: "python",
          output: { type: "dataframe", name: "long (first 4 of 9 rows)", columns: ["product", "month", "sales"], rows: [["pen", "jan", 10], ["ink", "jan", 20], ["pad", "jan", 5], ["pen", "feb", 12]] },
          caption: "Example 4's output, shape `(9, 3)`. `id_vars` stay; every other column is stacked into `var_name` (the old column name) and `value_name` (the value).",
        },
        { type: "bullets", style: "arrow", items: [
          "Rows after melt = id rows x melted columns: 3 products x 4 month columns would give 12.",
          "`value_vars` melts only some columns.",
          "After melting: group, filter by month, or plot with month as a variable.",
        ] },
      ],
    },
    {
      id: "misconception",
      heading: "Common misconception and why it matters",
      kicker: "7",
      covers: ["Common misconception", "Why it matters"],
      blocks: [
        { type: "compare",
          left: { title: "Belief", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "a pivot table changes the data",
            "repeated pairs are summed",
            "`concat` removes duplicates",
          ] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "it only reorganises a summary",
            "the default `aggfunc` is `mean`: money without `aggfunc=\"sum\"` shows plausible **averages**",
            "never: the same file twice gives every row twice; check with `duplicated` (Day 75)",
          ] }] },
        },
        {
          type: "example",
          example: {
            title: "concat traps, pivot vs pivot_table, run",
            lang: "python",
            code: "import pandas as pd\n\njan = pd.DataFrame({\"order_id\": [1, 2], \"amount\": [10, 20]})\ntwice = pd.concat([jan, jan])\nprint(len(twice), twice.duplicated().sum(), len(twice.loc[0]))\nside = pd.concat([jan, pd.DataFrame({\"note\": [\"a\", \"b\"]}, index=[1, 2])], axis=1)\nprint(side.to_string())\nsales = pd.DataFrame({\"region\": [\"N\", \"N\", \"S\"], \"product\": [\"pen\", \"pen\", \"pen\"], \"amount\": [10, 30, 5]})\ntry:\n    sales.pivot(index=\"region\", columns=\"product\", values=\"amount\")\nexcept ValueError as e:\n    print(\"ValueError:\", e)\ngrid = sales.pivot_table(index=\"region\", columns=\"product\", values=\"amount\", aggfunc=\"sum\")\nprint(grid.equals(sales.groupby([\"region\", \"product\"])[\"amount\"].sum().unstack()))",
            run: "cpython",
            output: { kind: "text", text: "4 2 2\n   order_id  amount note\n0       1.0    10.0  NaN\n1       2.0    20.0    a\n2       NaN     NaN    b\nValueError: Index contains duplicate entries, cannot reshape\nTrue" },
            walkthrough: [
              { lines: [3, 5], md: "Stacking a table twice: 4 rows, 2 duplicates, and `loc[0]` returns 2 rows." },
              { lines: [6, 7], md: "`axis=1` matches index labels 0, 1, 2: unmatched rows get `NaN`." },
              { lines: [8, 12], md: "(N, pen) twice: plain `pivot` refuses." },
              { lines: [13, 14], md: "`pivot_table(aggfunc=\"sum\")` equals `groupby(...).sum().unstack()`." },
            ],
          },
        },
        { type: "callout", tone: "result", title: "Why it matters", md: "Monthly files, regional exports and survey waves arrive as separate tables that must be stacked. Reports are read as grids; analysis code wants long tables. Move between them correctly and **check row counts before and after**." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "8",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "pd.concat([a, b], ignore_index=True)           # stack rows\npd.concat([a, b], axis=1)                      # side by side, by index\ndf.pivot_table(index=\"r\", columns=\"c\", values=\"v\", aggfunc=\"sum\", fill_value=0)\npd.crosstab(df[\"r\"], df[\"c\"], normalize=\"index\")\npd.melt(wide, id_vars=\"id\", var_name=\"month\", value_name=\"sales\")", annotations: [
          { line: 2, note: "by index label, not a key" },
          { line: 3, note: "state `aggfunc`" },
        ] },
        { type: "table", columns: ["Call", "Returns"], rows: [
          ["`pd.concat(list, ignore_index=True)`", "rows stacked, columns matched by name"],
          ["`pd.concat(list, join=\"inner\")`", "only the columns shared by all tables"],
          ["`pd.concat(list, keys=[...])`", "an index level naming each source"],
          ["`df.pivot_table(...)`", "grid of aggregates; `NaN` for missing pairs"],
          ["`margins=True`", "adds an `All` row and column"],
          ["`pd.crosstab(a, b)`", "counts for each pair of values"],
          ["`normalize=\"index\"`", "shares per row"],
          ["`pd.melt(...)`", "long table: id columns, a variable column, a value column"],
        ] },
      ],
    },
    {
      id: "examples-1-2",
      heading: "Examples 1 and 2: stack monthly files, a pivot table",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Stack monthly files", "Example 2: A pivot table"],
      blocks: [
        { type: "code", lang: "python", code: "import pandas as pd\njan = pd.DataFrame({\"order_id\": [1, 2], \"amount\": [10, 20]})\nfeb = pd.DataFrame({\"order_id\": [3, 4], \"amount\": [30, 40], \"coupon\": [\"X\", None]})\nboth = pd.concat([jan, feb], ignore_index=True)\nprint(both.to_string())\nprint(pd.concat([jan, feb], join=\"inner\", ignore_index=True).columns.tolist())\nprint(pd.concat([jan, feb], keys=[\"jan\", \"feb\"]).index.tolist())", caption: "Example 1: February has an extra `coupon` column.", annotations: [
          { line: 4, note: "renumbered 0 to 3" },
          { line: 6, note: "shared columns only" },
          { line: 7, note: "source recorded in the index" },
        ] },
        { type: "code", lang: "text", code: "   order_id  amount coupon\n0         1      10    NaN\n1         2      20    NaN\n2         3      30      X\n3         4      40   None\n['order_id', 'amount']\n[('jan', 0), ('jan', 1), ('feb', 0), ('feb', 1)]", caption: "Output shown in the lesson (re-run here on pandas 2.3.3: identical)." },
        { type: "code", lang: "python", code: "import pandas as pd\nsales = pd.DataFrame({\n    \"region\": [\"N\", \"N\", \"S\", \"N\", \"S\"],\n    \"product\": [\"pen\", \"ink\", \"pen\", \"pen\", \"pen\"],\n    \"amount\": [10, 20, 5, 30, 15],\n})\ngrid = sales.pivot_table(index=\"region\", columns=\"product\", values=\"amount\", aggfunc=\"sum\", fill_value=0, margins=True)\nprint(grid.to_string())\navg = sales.pivot_table(index=\"region\", columns=\"product\", values=\"amount\")\nprint(avg.to_string())", caption: "Example 2", annotations: [
          { line: 7, note: "sum, zeros, totals" },
          { line: 9, note: "no `aggfunc`: means" },
        ] },
        { type: "code", lang: "text", code: "product  ink  pen  All\nregion                \nN         20   40   60\nS          0   20   20\nAll       20   60   80\nproduct   ink   pen\nregion             \nN        20.0  20.0\nS         NaN  10.0", caption: "Output shown in the lesson (re-run here: identical). The second grid shows means (N, pen: (10 + 30) / 2 = 20) and `NaN` for the empty pair." },
      ],
    },
    {
      id: "examples-3-4",
      heading: "Examples 3 and 4: crosstab shares, melt then group",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 3: Crosstab with shares", "Example 4: Melt wide to long, then group"],
      blocks: [
        { type: "code", lang: "python", code: "import pandas as pd\no = pd.DataFrame({\n    \"country\": [\"UK\", \"UK\", \"UK\", \"US\", \"US\"],\n    \"status\": [\"shipped\", \"shipped\", \"returned\", \"shipped\", \"returned\"],\n})\nprint(pd.crosstab(o[\"country\"], o[\"status\"]).to_string())\nprint(pd.crosstab(o[\"country\"], o[\"status\"], normalize=\"index\").round(2).to_string())", caption: "Example 3", annotations: [
          { line: 6, note: "counts" },
          { line: 7, note: "shares per country" },
        ] },
        { type: "code", lang: "text", code: "status   returned  shipped\ncountry                   \nUK              1        2\nUS              1        1\nstatus   returned  shipped\ncountry                   \nUK           0.33     0.67\nUS           0.50     0.50", caption: "Output shown in the lesson (re-run here: identical). Two thirds of UK orders shipped, half of US orders." },
        { type: "code", lang: "python", code: "import pandas as pd\nwide = pd.DataFrame({\"product\": [\"pen\", \"ink\", \"pad\"], \"jan\": [10, 20, 5], \"feb\": [12, 18, 9], \"mar\": [11, 25, 7]})\nlong = pd.melt(wide, id_vars=\"product\", var_name=\"month\", value_name=\"sales\")\nprint(long.shape)\nprint(long.head(4).to_string(index=False))\nprint(long.groupby(\"month\")[\"sales\"].sum().to_string())", caption: "Example 4", annotations: [
          { line: 3, note: "wide to long" },
          { line: 4, note: "check the shape: 3 x 3 = 9 rows" },
          { line: 6, note: "month totals: an ordinary groupby" },
        ] },
        { type: "code", lang: "text", code: "(9, 3)\nproduct month  sales\n    pen   jan     10\n    ink   jan     20\n    pad   jan      5\n    pen   feb     12\nmonth\nfeb    39\njan    35\nmar    43", caption: "Output shown in the lesson (re-run here: identical)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "11",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Reshaping at work", columns: [{ title: "Tool" }, { title: "Why" }], rows: [
          { label: "Periodic extracts", cells: ["`concat(..., ignore_index=True)`", "twelve monthly CSVs; compare rows with the files' row counts"] },
          { label: "Management reports", cells: ["`pivot_table(..., margins=True)`", "region by product grid with totals"] },
          { label: "Checking categories", cells: ["`crosstab` after cleaning", "no stray spellings remain"] },
          { label: "Data for charts", cells: ["`melt` survey columns", "one `question` column a plot can colour by"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "12",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: [
            "pivot of amounts showing averages",
            "duplicated labels after `concat`: `df.loc[0]` returns several rows",
            "`concat(axis=1)` giving `NaN` rows: indexes differ",
            "reading `NaN` in a pivot as zero sales",
          ] }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "bullets", style: "check", items: [
            "`aggfunc=\"sum\"`",
            "`ignore_index=True`",
            "`merge` on the key column",
            "the pair does not occur; `fill_value=0` only when zero is correct",
          ] }] },
        },
        { type: "glossary", items: [
          { term: "Tools", md: "stack: `concat`; grid: `pivot_table`; counts: `crosstab`; wide to long: `melt`" },
          { term: "Default", md: "pivot aggregation is `mean`" },
          { term: "Row count", md: "3 products x 3 months = 9 rows after melt" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 83 preview",
      kicker: "13",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "A wide table: 4 products x 3 months." },
          { title: "Round trip", md: "`melt` it, then `pivot_table(..., aggfunc=\"sum\")` the long table back." },
          { title: "Check", md: "`equals` the original values after sorting and resetting the index." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 83 (rolling, expanding, shift)", md: "From Example 4, take one product's monthly sales and work out by hand the change from each month to the next." },
      ],
    },
  ],
  takeaways: [
    "`concat` stacks tables by column name; use `ignore_index=True` and check for duplicates.",
    "`pivot_table` is a two-key groupby shown as a grid; set `aggfunc` explicitly (the default is `mean`).",
    "`crosstab` counts pairs; `normalize` turns counts into shares.",
    "`melt` turns columns into rows; long tables suit grouping, wide tables suit reading.",
  ],
});
