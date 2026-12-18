import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a108.md (Daily analyst day 108). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a108",
  sourceHash: "3d4a3a4c3580",
  title: "Day 108: Bivariate analysis: correlation, binned means, group summaries, cross-tabs and confounders",
  summary: "The types of two variables pick the tool: Pearson and Spearman correlation plus binned means for two numbers, group size, mean and median for a category against a number, row-percentage cross-tabs with a chi-square check for two categories, a correlation matrix as a screen, and a split on a suspected third variable before any causal reading.",
  author: "F9",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HRA", notes: ["sourceHash matches; read side by side with daily/days/a108.md in full. Every printed python block re-run with ./.venv-daily/bin/python -I (pandas 2.3.3, numpy 2.5.5, scipy 1.18.1, matplotlib 3.11.2): all outputs identical; every copied code block verbatim; every added example re-run: output identical; annotation line numbers checked. No SQL in this note (PGlite not needed).", "Checked: Pearson/Spearman definitions, 45 pairs, U-shape example (r=0, binned means 13.5/1.5/16.7), confounder diagram, 417-row pair count, Ex 6 dips (electronics 0->5, sports 5->10).", "Visual: HRA Playwright scan (e2e/dual-qa-hra.spec.ts) at 390 and 1280 px, light and dark: HTTP 200, no overflow, no empty/clipped SVG, no overlaps, no low contrast, no console errors; screenshots sampled. PDF (src/test/dualQaPdfHRA.test.ts): renders, every heading present, no text off page, no overlaps, no blank pages; every code block's first and last line found in the PDF text."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Choose the right bivariate summary: two numbers, a category and a number, or two categories.",
          "Measure strength and direction with **Pearson** and **Spearman** correlation; check it with group averages.",
          "Compare a number across groups with `groupby`, reporting **size, mean and median** together.",
          "Read cross-tabs as **row percentages**; run the Day 104 chi-square test to ask whether a difference could be chance.",
          "Build a correlation matrix, pull out its strongest pairs, and explain why a pattern may be **confounded**.",
        ] },
      ],
    },
    {
      id: "one-to-two",
      heading: "From one variable to two",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "From one variable to two"],
      blocks: [
        { type: "callout", tone: "definition", title: "Bivariate analysis", md: "Examines the relationship between **two** variables. Day 107 asked \"what is typical?\" of each column alone; now the question is \"do these two move together, and how?\" The Day 106 questions (does late delivery lower the rating? does a deeper discount raise quantity? is one category returned more?) almost always live here." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The pair of variable types picks the tool",
            desc: "Start from the pair of variables. If both are numbers, use correlation and binned means. If one is a category and the other a number, use a groupby with size, mean and median. If both are categories, use a cross-tab read as row percentages, then the chi-square test.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "pair", label: "two variables", sub: "what types?", shape: "pill" },
              { id: "nn", label: "number × number", sub: "corr + binned means", tone: "definition" },
              { id: "cn", label: "category × number", sub: "groupby: n, mean, median", tone: "definition" },
              { id: "cc", label: "category × category", sub: "crosstab row % + χ²", tone: "definition" },
            ],
            edges: [
              { from: "pair", to: "nn", label: "both numeric" },
              { from: "pair", to: "cn", label: "one of each" },
              { from: "pair", to: "cc", label: "both categorical" },
            ],
          },
        },
      ],
    },
    {
      id: "numeric-numeric",
      heading: "Numeric against numeric",
      kicker: "3",
      layout: "wide",
      covers: ["Numeric against numeric"],
      blocks: [
        { type: "prose", md: "First look: a scatter plot, one dot per row (plotting comes on Day 115, so today the relationship is read from numbers). The **correlation coefficient** summarises the pattern in one value from **-1 to +1** (Day 101)." },
        { type: "comparison", title: "Two correlation coefficients", columns: [{ title: "Pearson" }, { title: "Spearman" }], rows: [
          { label: "Measures", cells: ["how well the points follow a **straight line**", "Pearson applied to the **ranks**: does one consistently rise (or fall) with the other?"] },
          { label: "Curved but steady", cells: ["understates it", "still catches it"] },
          { label: "Extreme values", cells: ["pulled by them", "affected less"] },
        ], note: "Sign = direction (+ rise together, − one falls as the other rises). Near 0 = no linear pattern. Rough guide: ~0.1 weak, ~0.3 moderate, ≥ 0.5 strong; the words depend on the field." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["shipping_days", "rating"], rows: [["1 to 2", "…"], ["3 to 4", "…"], ["5 to 6", "…"], ["7 to 12", "…"]], caption: "one row per order" }],
          op: "orders.groupby(pd.cut(orders[\"shipping_days\"], [0, 2, 4, 6, 12]), observed=True)",
          opLang: "python",
          output: { type: "table", columns: ["band", "orders", "mean_rating"], rows: [["(0, 2]", 61, 4.0], ["(2, 4]", 242, 3.68], ["(4, 6]", 197, 3.203], ["(6, 12]", 75, 2.685]], highlightCols: [2] },
          caption: "**Binned mean**: cut one variable into bands, average the other in each band. Steady steps down = real, roughly monotonic. Always show the **row count** per band; a band of three rows says little. Values from the lesson's Example 2 output.",
        },
        { type: "margin", md: "A single coefficient can hide the shape: a U-shaped relationship can have correlation 0 (see Common misconception)." },
      ],
    },
    {
      id: "categorical-numeric",
      heading: "Categorical against numeric",
      kicker: "4",
      layout: "two-col",
      covers: ["Categorical against numeric"],
      blocks: [
        { type: "steps", items: [
          { title: "groupby the category", md: "order value by category, rating by device (Days 79, 80)." },
          { title: "Report n, mean, median together", md: "the median guards against a skewed group; the size says how far to trust its mean." },
          { title: "Compare the gap with the spread inside groups", md: "heavily overlapping groups: the difference is small next to the noise. A table of quartiles per group (or a grouped boxplot, later) shows the overlap." },
          { title: "Two groups, formal check", md: "the t-test from Day 103.", tone: "result" },
        ] },
      ],
    },
    {
      id: "categorical-categorical",
      heading: "Categorical against categorical",
      kicker: "5",
      layout: "two-col",
      covers: ["Categorical against categorical"],
      blocks: [
        {
          type: "compare",
          left: { title: "Counts", tone: "warning", blocks: [{ type: "prose", md: "`pd.crosstab(a, b)`: a bigger group always has bigger counts. Misleading when groups differ in size." }] },
          right: { title: "Row percentages", tone: "result", blocks: [{ type: "prose", md: "`pd.crosstab(a, b, normalize=\"index\")`: within each row, the share in each column. Similar rows = unrelated; different rows = maybe associated." }] },
          verdict: "Then the Day 104 chi-square test (p-value: could it be chance?) and Cramér's V (strength). Many categories mean small cells: check the **expected** counts before trusting p.",
        },
      ],
    },
    {
      id: "correlation-matrix",
      heading: "The correlation matrix",
      kicker: "6",
      layout: "wide",
      covers: ["The correlation matrix"],
      blocks: [
        { type: "callout", tone: "definition", title: "Correlation matrix", md: "Square table, every numeric variable on **both** axes, each cell the correlation of that pair. **Symmetric**, with **1.0 on the diagonal**. A quick screen: scan for pairs far from zero." },
        { type: "bullets", style: "arrow", items: [
          "10 variables = **45** distinct pairs: with that many comparisons a few moderate values appear by chance. A place to find questions, not proof.",
          "Some pairs are related **by construction**: `order_total` is computed from `quantity`, `unit_price` and `discount_pct`, so their correlation is arithmetic, not a discovery.",
        ] },
      ],
    },
    {
      id: "causation",
      heading: "Correlation is not causation",
      kicker: "7",
      layout: "two-col",
      covers: ["Correlation is not causation, and a third variable may be hiding"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A confounder drives both variables",
            desc: "Category is the suspected third variable. Electronics have higher prices and also higher return rates, so category drives both. Price and returns then correlate even if price does not cause returns. Check by splitting the data on category.",
            provenance: "conceptual",
            direction: "down",
            nodes: [
              { id: "cat", label: "category", sub: "confounder (electronics)", tone: "warning", shape: "pill" },
              { id: "price", label: "unit price", sub: "higher" },
              { id: "ret", label: "return rate", sub: "higher" },
            ],
            edges: [
              { from: "cat", to: "price", label: "drives" },
              { from: "cat", to: "ret", label: "drives" },
              { from: "price", to: "ret", label: "correlates only", style: "dashed", kind: "relates" },
            ],
          },
        },
        { type: "bullets", style: "check", items: [
          "Ask what else could produce the pattern; **split the data** on the suspected third variable (Example 6).",
          "**Reverse direction**: slow shipping may lower ratings, but low ratings do not make shipping slow.",
        ] },
      ],
    },
    {
      id: "missing-pairs",
      heading: "Missing values in pairs",
      kicker: "8",
      layout: "two-col",
      covers: ["Missing values in pairs"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A pairwise result uses only complete pairs",
            desc: "Start with all 600 orders. Keep rows where both shipping_days and rating are present. The shipping and rating correlation in Example 1 uses 417 rows. Raters may be happier or angrier than non-raters, so state the row count.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "all", label: "600 orders" },
              { id: "both", label: "both values present", sub: "rating ~25% missing", tone: "definition" },
              { id: "used", label: "417 rows used", sub: "Example 1 output", tone: "result" },
            ],
            edges: [
              { from: "all", to: "both", label: "drop missing pairs" },
              { from: "both", to: "used" },
            ],
            notes: [{ target: "used", md: "Customers who rate may not represent everyone: print the count behind every result.", side: "bottom" }],
          },
        },
      ],
    },
    {
      id: "misconception",
      heading: "Common misconception",
      kicker: "9",
      layout: "wide",
      covers: ["Common misconception"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["Correlation near zero = unrelated.", "Significant = large."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["No **linear** (Pearson) or **steady rise/fall** (Spearman) pattern; a curve can hide behind it.", "In a large dataset a tiny correlation is significant: report the size too."] }] },
        },
        { type: "example", example: {
          title: "A perfect U-shape with correlation 0, revealed by binned means",
          lang: "python",
          code: "import pandas as pd\n\nx = pd.Series(range(-5, 6), dtype=float)\ny = x ** 2\nprint(\"pearson :\", round(x.corr(y), 3))\nprint(\"spearman:\", round(x.corr(y, method=\"spearman\"), 3))\nband = pd.cut(x, [-6, -2, 2, 6])\nprint(y.groupby(band, observed=True).agg([\"size\", \"mean\"]).round(1).to_string())",
          run: "cpython",
          output: { kind: "text", text: "pearson : 0.0\nspearman: 0.0\n          size  mean\n(-6, -2]     4  13.5\n(-2, 2]      4   1.5\n(2, 6]       3  16.7" },
          walkthrough: [
            { lines: [3, 4], md: "`y` is completely determined by `x`: the strongest possible relationship, but curved." },
            { lines: [5, 6], md: "Both coefficients are 0: no straight line, no steady rise or fall." },
            { lines: [7, 8], md: "Binned means go high, low, high: the U-shape the coefficient hid." },
          ],
        } },
      ],
    },
    {
      id: "why-it-matters",
      heading: "Why it matters",
      kicker: "10",
      covers: ["Why it matters"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Most EDA findings are bivariate: a driver of ratings, a category with a return problem, a discount that shifts basket size.",
          "Sizes, medians and a confounding check separate defensible findings from patterns that vanish next month.",
        ] },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "11",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "df[[\"a\", \"b\"]].corr()\ndf[\"a\"].corr(df[\"b\"], method=\"spearman\")\ndf.groupby(pd.cut(df[\"a\"], bins), observed=True)[\"b\"].mean()", caption: "Correlation and binned means.", annotations: [
          { line: 1, note: "Pearson matrix; ignores rows where either value is missing." },
          { line: 2, note: "Rank correlation of two Series." },
          { line: 3, note: "`pd.cut` turns numbers into labelled intervals; mean of `b` per band." },
        ] },
        { type: "code", lang: "python", code: "df.groupby(\"cat\").agg(n=(\"x\", \"size\"), mean=(\"x\", \"mean\"), median=(\"x\", \"median\"))\npd.crosstab(df[\"cat\"], df[\"flag\"], normalize=\"index\")", caption: "Group comparison and cross-tab.", annotations: [
          { line: 1, note: "Named summaries: size, mean, median in one row per group." },
          { line: 2, note: "Row percentages." },
        ] },
        { type: "table", columns: ["Function", "Returns"], rows: [
          ["`df.corr(numeric_only=True)`", "Matrix of Pearson correlations."],
          ["`s1.corr(s2, method=\"spearman\")`", "Rank correlation of two Series."],
          ["`pd.cut(s, bins)`", "Interval label for each value."],
          ["`groupby(...).agg(name=(col, func))`", "One row per group with named summaries."],
          ["`pd.crosstab(a, b, normalize=\"index\")`", "Row percentages of a two-way table."],
          ["`stats.chi2_contingency(table)`", "Statistic, p-value, df, expected counts."],
          ["`df.corr().abs().unstack()`", "All pairs as a long Series, for ranking."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: numeric against numeric",
      kicker: "12",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Numeric against numeric"],
      blocks: [
        { type: "code", lang: "python", code: "import numpy as np\nimport pandas as pd\nfrom scipy import stats\n\npd.set_option(\"display.width\", 200)\npd.set_option(\"display.max_columns\", 20)\n\n\ndef make_orders(messy=False):\n    rng = np.random.default_rng(7)\n    n = 600\n    category = rng.choice([\"home\", \"beauty\", \"sports\", \"electronics\", \"toys\"], size=n, p=[0.30, 0.25, 0.20, 0.15, 0.10])\n    base = pd.Series({\"home\": 40, \"beauty\": 25, \"sports\": 55, \"electronics\": 180, \"toys\": 20})\n    discount = rng.choice([0, 5, 10, 20], size=n, p=[0.6, 0.15, 0.15, 0.1])\n    ship = np.clip(rng.poisson(3.5, n) + 1, 1, 12).astype(float)\n    df = pd.DataFrame({\n        \"order_id\": np.arange(1001, 1001 + n),\n        \"order_date\": pd.Timestamp(\"2025-01-01\") + pd.to_timedelta(rng.integers(0, 180, n), unit=\"D\"),\n        \"customer_id\": rng.integers(1, 260, n),\n        \"channel\": rng.choice([\"organic\", \"paid\", \"email\", \"referral\"], size=n, p=[0.4, 0.3, 0.2, 0.1]),\n        \"device\": rng.choice([\"mobile\", \"desktop\", \"tablet\"], size=n, p=[0.55, 0.35, 0.10]),\n        \"category\": category,\n        \"quantity\": np.clip(rng.poisson(0.8 + discount / 20, n) + 1, 1, 6),\n        \"unit_price\": (base[category].to_numpy() * rng.lognormal(0, 0.25, n)).round(2),\n        \"discount_pct\": discount,\n        \"shipping_days\": ship,\n    })\n    df.loc[rng.choice(n, 4, replace=False), \"unit_price\"] *= 8\n    df[\"order_total\"] = (df[\"quantity\"] * df[\"unit_price\"] * (1 - df[\"discount_pct\"] / 100)).round(2)\n    df[\"rating\"] = np.clip(np.round(4.3 - 0.2 * ship + rng.normal(0, 0.8, n)), 1, 5)\n    df[\"returned\"] = rng.random(n) < 0.06 + 0.06 * (category == \"electronics\") + 0.03 * (ship > 6)\n    df.loc[rng.random(n) < 0.05, \"shipping_days\"] = np.nan\n    df.loc[rng.random(n) < 0.25, \"rating\"] = np.nan\n    if messy:\n        df.loc[rng.choice(n, 25, replace=False), \"channel\"] = \"Paid \"\n        df.loc[rng.choice(n, 3, replace=False), \"quantity\"] = -1\n        df = pd.concat([df, df.sample(6, random_state=1)], ignore_index=True)\n    return df\norders = make_orders()\npair = orders[[\"shipping_days\", \"rating\"]].dropna()\nprint(\"rows used:\", len(pair))\nprint(\"pearson :\", round(pair[\"shipping_days\"].corr(pair[\"rating\"]), 3))\nprint(\"spearman:\", round(pair[\"shipping_days\"].corr(pair[\"rating\"], method=\"spearman\"), 3))\nprint()\nprint(\"unit_price vs order_total\")\nprint(\"pearson :\", round(orders[\"unit_price\"].corr(orders[\"order_total\"]), 3))\nprint(\"spearman:\", round(orders[\"unit_price\"].corr(orders[\"order_total\"], method=\"spearman\"), 3))", caption: "The `make_orders` generator (lines 9 to 38) builds the same 600-row orders table in every example of this lesson.", annotations: [
          { line: 9, note: "Seeded generator: every run gives the same table." },
          { line: 29, note: "`order_total` is computed from quantity, price and discount: linked by construction." },
          { line: 30, note: "Rating falls 0.2 per shipping day, plus noise." },
          { line: 33, note: "About a quarter of ratings set missing." },
          { line: 40, note: "Keep only rows where **both** values are present." },
          { line: 41, note: "Print how many rows the result uses." },
          { line: 46, note: "Price against total: Pearson vs Spearman on a long-tailed total." },
        ] },
        { type: "code", lang: "text", code: "rows used: 417\npearson : -0.439\nspearman: -0.428\n\nunit_price vs order_total\npearson : 0.844\nspearman: 0.8", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "comparison", title: "Reading the two pairs", columns: [{ title: "Pearson" }, { title: "Spearman" }], rows: [
          { label: "shipping_days vs rating (417 rows)", cells: ["-0.439", "-0.428"], verdict: "good" },
          { label: "unit_price vs order_total", cells: ["0.844", "0.8"], verdict: "neutral" },
        ], note: "Shipping: the two agree closely, so the decline is close to steady. Price vs total: they differ because of the long tail in the total." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: binned means",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 2: Binned means"],
      blocks: [
        { type: "code", lang: "python", code: "orders = make_orders()\nband = pd.cut(orders[\"shipping_days\"], [0, 2, 4, 6, 12])\ntable = orders.groupby(band, observed=True).agg(\n    orders=(\"order_id\", \"size\"), rated=(\"rating\", \"count\"),\n    mean_rating=(\"rating\", \"mean\"), return_rate=(\"returned\", \"mean\"))\nprint(table.round(3).to_string())", caption: "After the same imports and `make_orders` generator as Example 1.", annotations: [
          { line: 2, note: "Bands of shipping days: (0, 2], (2, 4], (4, 6], (6, 12]." },
          { line: 4, note: "`size` counts every order; `count` counts only non-missing ratings." },
          { line: 5, note: "Mean of the boolean `returned` = return rate." },
        ] },
        { type: "code", lang: "text", code: "               orders  rated  mean_rating  return_rate\nshipping_days                                         \n(0, 2]             61     42        4.000        0.049\n(2, 4]            242    178        3.680        0.066\n(4, 6]            197    143        3.203        0.081\n(6, 12]            75     54        2.685        0.107", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "by shipping band", columns: ["orders", "rated", "mean_rating", "return_rate"], index: ["(0, 2]", "(2, 4]", "(4, 6]", "(6, 12]"], rows: [[61, 42, 4.0, 0.049], [242, 178, 3.68, 0.066], [197, 143, 3.203, 0.081], [75, 54, 2.685, 0.107]], highlight: { cols: [2, 3], tone: "result" }, caption: "Ratings step **down** and returns step **up** as shipping slows; every band has enough rows to trust (lesson output)." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: categorical against numeric",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 3: Categorical against numeric"],
      blocks: [
        { type: "code", lang: "python", code: "orders = make_orders()\nby_cat = orders.groupby(\"category\").agg(\n    orders=(\"order_total\", \"size\"), mean=(\"order_total\", \"mean\"),\n    median=(\"order_total\", \"median\"), q75=(\"order_total\", lambda s: s.quantile(0.75)))\nprint(by_cat.round(1).sort_values(\"median\", ascending=False).to_string())", caption: "After the same imports and `make_orders` generator as Example 1.", annotations: [
          { line: 3, note: "Group size beside the mean." },
          { line: 4, note: "Median and 75th percentile: robust to a skewed group." },
          { line: 5, note: "Sorted by median, largest first." },
        ] },
        { type: "code", lang: "text", code: "             orders   mean  median    q75\ncategory                                 \nelectronics     103  383.4   357.6  473.4\nsports          124  125.7   109.1  141.3\nhome            168   75.0    61.6   97.5\nbeauty          151   49.8    44.7   64.8\ntoys             54   43.8    26.8   45.8", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "order_total by category", columns: ["orders", "mean", "median", "q75"], index: ["electronics", "sports", "home", "beauty", "toys"], rows: [[103, 383.4, 357.6, 473.4], [124, 125.7, 109.1, 141.3], [168, 75.0, 61.6, 97.5], [151, 49.8, 44.7, 64.8], [54, 43.8, 26.8, 45.8]], highlight: { cols: [1, 2], tone: "result" }, caption: "Electronics orders are several times larger than toys orders. **Mean > median in every group**: each group is itself right-skewed (lesson output)." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: categorical against categorical",
      kicker: "15",
      layout: "two-col",
      covers: ["Example 4: Categorical against categorical"],
      blocks: [
        { type: "code", lang: "python", code: "orders = make_orders()\ncounts = pd.crosstab(orders[\"category\"], orders[\"returned\"])\nrates = pd.crosstab(orders[\"category\"], orders[\"returned\"], normalize=\"index\")\nprint((rates[True] * 100).round(1).sort_values(ascending=False).to_string())\nchi2, p, dof, expected = stats.chi2_contingency(counts)\nprint()\nprint(\"chi2 =\", round(chi2, 2), \"df =\", dof, \"p =\", round(p, 4))\nprint(\"smallest expected count:\", round(expected.min(), 1))", caption: "After the same imports and `make_orders` generator as Example 1.", annotations: [
          { line: 2, note: "Counts: what the chi-square test needs." },
          { line: 3, note: "Row percentages: what a reader compares." },
          { line: 5, note: "Day 104 test of independence on the **counts**." },
          { line: 8, note: "Assumption check before trusting p." },
        ] },
        { type: "code", lang: "text", code: "category\nelectronics    12.6\nbeauty          7.9\nhome            7.7\nsports          5.6\ntoys            1.9\n\nchi2 = 6.89 df = 4 p = 0.1421\nsmallest expected count: 4.1", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "steps", items: [
          { title: "Return rate 12.6% (electronics) down to 1.9% (toys)" },
          { title: "χ² = 6.89, df = 4, p = 0.1421", md: "above 0.05: compatible with chance here" },
          { title: "Smallest expected count 4.1", md: "just under 5: a **caution, not a finding**", tone: "warning" },
        ] },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: the correlation matrix and its strongest pairs",
      kicker: "16",
      layout: "wide",
      covers: ["Example 5: The correlation matrix and its strongest pairs"],
      blocks: [
        { type: "code", lang: "python", code: "orders = make_orders()\ncols = [\"quantity\", \"unit_price\", \"discount_pct\", \"shipping_days\", \"order_total\", \"rating\"]\ncorr = orders[cols].corr()\nprint(corr.round(2).to_string())\n\npairs = corr.where(np.triu(np.ones(corr.shape, dtype=bool), k=1)).stack()\ntop = pairs.reindex(pairs.abs().sort_values(ascending=False).index).head(4)\nprint()\nprint(top.round(2).to_string())", caption: "After the same imports and `make_orders` generator as Example 1.", annotations: [
          { line: 3, note: "Pearson matrix of six numeric columns." },
          { line: 6, note: "Mask to the upper triangle (k=1 drops the diagonal), then `stack` to a long list: each pair once." },
          { line: 7, note: "Order by absolute value, keep the top 4." },
        ] },
        { type: "code", lang: "text", code: "               quantity  unit_price  discount_pct  shipping_days  order_total  rating\nquantity           1.00        0.04          0.25           0.07         0.40   -0.12\nunit_price         0.04        1.00          0.01          -0.10         0.84    0.05\ndiscount_pct       0.25        0.01          1.00          -0.00         0.02   -0.04\nshipping_days      0.07       -0.10         -0.00           1.00        -0.06   -0.44\norder_total        0.40        0.84          0.02          -0.06         1.00   -0.01\nrating            -0.12        0.05         -0.04          -0.44        -0.01    1.00\n\nunit_price     order_total     0.84\nshipping_days  rating         -0.44\nquantity       order_total     0.40\n               discount_pct    0.25", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "corr (rounded)", columns: ["quantity", "unit_price", "discount_pct", "shipping_days", "order_total", "rating"], index: ["quantity", "unit_price", "discount_pct", "shipping_days", "order_total", "rating"], rows: [[1.0, 0.04, 0.25, 0.07, 0.4, -0.12], [0.04, 1.0, 0.01, -0.1, 0.84, 0.05], [0.25, 0.01, 1.0, "-0.00", 0.02, -0.04], [0.07, -0.1, "-0.00", 1.0, -0.06, -0.44], [0.4, 0.84, 0.02, -0.06, 1.0, -0.01], [-0.12, 0.05, -0.04, -0.44, -0.01, 1.0]], highlight: { cells: [[1, 4], [3, 5]], tone: "result" }, caption: "Symmetric, 1.00 on the diagonal. Strongest pair **unit_price / order_total 0.84** is by construction (the total is computed from the price); **shipping_days / rating -0.44** is the real lead (lesson output)." },
      ],
    },
    {
      id: "example-6",
      heading: "Example 6: a confounding check",
      kicker: "17",
      layout: "two-col",
      covers: ["Example 6: A confounding check"],
      blocks: [
        { type: "code", lang: "python", code: "orders = make_orders()\noverall = orders.groupby(\"discount_pct\")[\"quantity\"].mean()\nprint(\"overall\")\nprint(overall.round(2).to_string())\nprint()\nby_cat = orders.pivot_table(index=\"category\", columns=\"discount_pct\", values=\"quantity\", aggfunc=\"mean\")\nprint(\"within category\")\nprint(by_cat.round(2).to_string())", caption: "After the same imports and `make_orders` generator as Example 1.", annotations: [
          { line: 2, note: "Overall: mean quantity per discount level." },
          { line: 6, note: "The same comparison **within** each category: rows = category, columns = discount." },
        ] },
        { type: "code", lang: "text", code: "overall\ndiscount_pct\n0     1.89\n5     2.10\n10    2.30\n20    2.67\n\nwithin category\ndiscount_pct    0     5     10    20\ncategory                            \nbeauty        1.89  2.32  2.40  2.93\nelectronics   2.06  2.00  2.23  2.92\nhome          1.83  1.95  2.22  2.24\nsports        1.91  2.38  2.23  2.64\ntoys          1.69  1.70  2.60  3.00", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "mean quantity within category", columns: ["0", "5", "10", "20"], index: ["beauty", "electronics", "home", "sports", "toys"], rows: [[1.89, 2.32, 2.4, 2.93], [2.06, 2.0, 2.23, 2.92], [1.83, 1.95, 2.22, 2.24], [1.91, 2.38, 2.23, 2.64], [1.69, 1.7, 2.6, 3.0]], highlight: { cols: [3], tone: "result" }, caption: "Overall 1.89 → 2.67. Quantity rises with discount **within every category** (small dips: electronics 0 → 5, sports 5 → 10), so category does not explain it. Stronger case, still not proof of cause (lesson output)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "18",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Bivariate work on the job", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "Driver analysis", cells: ["correlation + banded means with counts (Ex. 1, 2)", "\"what lowers ratings?\": ratings step down as delivery slows"] },
          { label: "Segment comparison", cells: ["median + group size (Ex. 3)", "order value or margin by category; one big order in a small group does not mislead"] },
          { label: "Quality and returns", cells: ["cross-tab + chi-square (Ex. 4)", "which categories are returned more than chance explains"] },
          { label: "Feature screening", cells: ["correlation matrix (Ex. 5)", "drop duplicate columns, spot candidate drivers: a lead, not proof"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "19",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "bullets", style: "cross", items: [
          "Correlation without a row count. Fix: drop missing values explicitly and print `len`.",
          "Correlation 0 read as \"no relationship\". Fix: check binned means.",
          "Group averages without group sizes (4 orders look as reliable as 400). Fix: include `size`.",
          "Comparing cross-tab counts, not row percentages. Fix: `normalize=\"index\"`.",
          "Top matrix entries treated as discoveries when columns are linked by a formula. Fix: know how each column is made.",
          "Reading a pattern as causal. Fix: ask what third variable could drive both; split on it.",
        ] },
        { type: "glossary", items: [
          { term: "numeric pair", md: "`a.corr(b)`, `method=\"spearman\"`, `pd.cut` + `groupby(...).mean()`" },
          { term: "category × number", md: "`groupby(...).agg(n, mean, median)`" },
          { term: "two categories", md: "`pd.crosstab(a, b, normalize=\"index\")` and `chi2_contingency`" },
          { term: "matrix", md: "`df[cols].corr()`; rank pairs with `stack()` on the upper triangle" },
          { term: "confounder check", md: "repeat the comparison within levels of the third variable" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 109 preview",
      kicker: "20",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Question", md: "Does device (mobile, desktop, tablet) relate to average order value and to the return rate?" },
          { title: "One table", md: "group size, median `order_total`, return rate per device." },
          { title: "Test", md: "chi-square p-value for device against `returned`." },
          { title: "Check yourself", md: "sizes add up to 600; return rates are shares between 0 and 1." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 109 (outliers and missing data)", md: "Look at the largest `order_total` values: errors or real big orders? Write down what evidence would decide it." },
      ],
    },
  ],
  takeaways: [
    "The pair of types picks the tool: correlation + binned means, group summaries, or row-percentage cross-tabs.",
    "Pearson = straight-line association, Spearman = steady rise or fall; compare them.",
    "Always show group size; put the median beside the mean for skewed groups.",
    "A correlation matrix is a screen: some pairs are linked by construction, some by chance.",
    "Look for a confounder before reading a cause, and state how many rows each result uses.",
  ],
  omittedCode: [
    { index: 4, reason: "Repeats the full imports and make_orders generator of Example 1 (block 2) unchanged; the binned-means lines after it are shown verbatim as an excerpt." },
    { index: 6, reason: "Repeats the full imports and make_orders generator of Example 1 (block 2) unchanged; the group-summary lines after it are shown verbatim as an excerpt." },
    { index: 8, reason: "Repeats the full imports and make_orders generator of Example 1 (block 2) unchanged; the cross-tab and chi-square lines after it are shown verbatim as an excerpt." },
    { index: 10, reason: "Repeats the full imports and make_orders generator of Example 1 (block 2) unchanged; the matrix and pair-ranking lines after it are shown verbatim as an excerpt." },
    { index: 12, reason: "Repeats the full imports and make_orders generator of Example 1 (block 2) unchanged; the within-category lines after it are shown verbatim as an excerpt." },
  ],
});
