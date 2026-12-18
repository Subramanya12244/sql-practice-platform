import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a104.md (Daily analyst day 104). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a104",
  sourceHash: "9aa03205432d",
  title: "Day 104: Chi-square tests for categorical data: contingency tables, expected counts, Cramér's V, goodness of fit",
  summary: "Categorical questions are answered with counts: a contingency table crosses two columns, independence predicts expected counts (row total x column total / grand total), χ² sums (O - E)² / E with (r - 1)(c - 1) degrees of freedom, and Cramér's V, standardised residuals, the expected-count rule and the goodness-of-fit test complete an honest readout.",
  author: "F6",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HP2b", notes: ["Content: passed. sourceHash matches; read side by side with daily/days/a104.md in full. Crosstab, expected counts, chi2 10.938 / df 2 / p 0.0042, Cramér's V 0.165, residuals, goodness of fit 5.74 / 0.2194 and the Yates 2 x 2 figures match the lesson; every annotation and walkthrough line ref checked against its code line. 'some below 5' for the expected counts [[6, 4], [6, 4]] correctly fixes the lesson's 'one expected count is below 5'.", "Visual: passed. 1280 and 390 px, light and dark: HTTP 200, 0 console errors, 0 horizontal overflow, 0 clipped SVG text, 0 contrast failures (qa/p2b-visual-desktop.json, qa/p2b-visual-mobile.json); every drawn figure screenshotted (qa/screens/P2b) and read. PDF 17 pages: all 22 section headings present, no out-of-page text, no blank pages (qa/p2b-pdf.json). Engine-wide only (not failed): raw markdown in SVG table cells and node subs, mid-token wraps at 390 px (B2s 7)."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Build a contingency table from raw rows with `pd.crosstab`; read counts, row totals and column totals.",
          "Compute expected counts by hand; explain what they represent under the null hypothesis of independence.",
          "Run `scipy.stats.chi2_contingency`; report the statistic, degrees of freedom and p-value.",
          "Check the expected-count assumption, measure strength with **Cramér's V**, find the cells that drive the result.",
          "Run a chi-square **goodness-of-fit** test against stated proportions; interpret it in plain language.",
        ] },
      ],
    },
    {
      id: "why-own-test",
      heading: "Why categorical data needs its own test",
      kicker: "2",
      covers: ["Understand", "Why categorical data needs its own test"],
      blocks: [
        { type: "comparison", title: "Numbers vs categories", columns: [{ title: "t-test (Day 103)" }, { title: "chi-square (χ², \"kai-square\")" }], rows: [
          { label: "Data", cells: ["numbers: order value, delivery time", "categories: bought or not, device, plan, region"] },
          { label: "Summarised as", cells: ["a **mean**", "a **count** per category"] },
          { label: "Question", cells: ["do the means differ?", "are two categorical columns **related**? (does buying depend on device?)"] },
        ] },
      ],
    },
    {
      id: "contingency-tables",
      heading: "Contingency tables",
      kicker: "3",
      layout: "wide",
      covers: ["Contingency tables"],
      blocks: [
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["device", "bought"], rows: [["mobile", "no"], ["desktop", "yes"], ["tablet", "no"], ["mobile", "yes"], ["…", "…"]], caption: "one row per visitor (400 rows)" }],
          op: "pd.crosstab(df[\"device\"], df[\"bought\"], margins=True)",
          opLang: "python",
          output: { type: "table", columns: ["device", "no", "yes", "All"], rows: [["desktop", 84, 36, 120], ["mobile", 170, 30, 200], ["tablet", 66, 14, 80], ["All", 320, 80, 400]], highlightRows: [3], highlightCols: [3] },
          caption: "Each visitor drops into exactly **one** cell. Row and column totals are the **margins**; 400 is the **grand total**. Table from the lesson's Example 1 output; the raw rows shown are four sample rows (Day 82: `pd.crosstab`).",
        },
        {
          type: "compare",
          left: { title: "Counts", tone: "warning", blocks: [{ type: "table", columns: ["device", "visitors", "buyers"], rows: [["desktop", 120, 30], ["mobile", 200, 30]] }, { type: "prose", md: "Same 30 buyers: \"no difference\"?" }] },
          right: { title: "Rates within group", tone: "result", blocks: [{ type: "table", columns: ["device", "buy rate"], rows: [["desktop", "25%"], ["mobile", "15%"]] }, { type: "prose", md: "`pd.crosstab(..., normalize=\"index\")`" }] },
          verdict: "Read a contingency table as proportions within a group **before** any test.",
        },
      ],
    },
    {
      id: "test-idea",
      heading: "The idea of the chi-square test of independence",
      kicker: "4",
      layout: "wide",
      covers: ["The idea of the chi-square test of independence"],
      blocks: [
        { type: "callout", tone: "definition", title: "Independent", md: "Knowing one variable tells you nothing about the other. **H0**: the two columns are independent, so the overall buying rate is the same for every device." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From H0 to the chi-square statistic: expected counts, then the distance from observed",
            desc: "Assume independence. Each cell's expected count is row total times column total over grand total. Compare each observed count O with its expected count E by (O - E) squared over E, and sum over all cells to get chi-square. 0 means observed equals expected; larger means further from independence.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "h0", label: "H0: independent", shape: "pill" },
              { id: "e", label: "E = row × col / grand", sub: "expected count per cell", tone: "definition" },
              { id: "c", label: "(O − E)² / E", sub: "per cell, never negative", tone: "definition" },
              { id: "x", label: "χ² = sum over cells", sub: "0 = perfect match", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "h0", to: "e" },
              { from: "e", to: "c", label: "compare with O" },
              { from: "c", to: "x", label: "add up" },
            ],
          },
        },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Trace one cell: expected mobile buyers among 1,000 visitors",
            desc: "36% of 1,000 visitors are on mobile, so 360 mobile visitors. 12% of all visitors bought. Independence predicts 12% of mobile visitors bought too: 360 times 0.12 = 43.2 expected mobile buyers. That is row total times column total over grand total written with counts.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "m", label: "360 mobile", sub: "36% of 1,000" },
              { id: "b", label: "× 0.12", sub: "overall buy rate (120 / 1,000)", tone: "definition" },
              { id: "e", label: "43.2", sub: "expected mobile buyers", tone: "result" },
            ],
            edges: [
              { from: "m", to: "b" },
              { from: "b", to: "e" },
            ],
            notes: [{ target: "e", md: "Not a whole number, and that is fine: an average over many imaginary repeats.", side: "bottom" }],
          },
        },
        { type: "bullets", style: "arrow", items: [
          "**Squaring**: positive and negative gaps cannot cancel.",
          "**Dividing by E**: a gap of 10 matters more in a cell expecting 20 than in one expecting 2,000.",
        ] },
      ],
    },
    {
      id: "df-p-value",
      heading: "Degrees of freedom and the p-value",
      kicker: "5",
      layout: "two-col",
      covers: ["Degrees of freedom and the p-value"],
      blocks: [
        {
          type: "dataframe",
          name: "3 x 2 table with the margins fixed",
          columns: ["no", "yes", "row total"],
          index: ["desktop", "mobile", "tablet", "col total"],
          rows: [["forced", "free", 120], ["forced", "free", 200], ["forced", "forced", 80], [320, 80, 400]],
          highlight: { cells: [[0, 1], [1, 1]], tone: "result" },
          caption: "Fill 2 cells freely; the margins force the other 4. **df = (r − 1)(c − 1) = (3 − 1)(2 − 1) = 2.**",
        },
        { type: "bullets", style: "check", items: [
          "If H0 is true, χ² follows the **chi-square distribution**, shaped by df.",
          "**p-value**: probability, under H0, of a χ² at least this large.",
          "Small p (below alpha, often 0.05; Day 90) = evidence against independence. Never proof, and says nothing about **size**.",
        ] },
      ],
    },
    {
      id: "assumptions",
      heading: "Assumptions to check",
      kicker: "6",
      covers: ["Assumptions to check"],
      blocks: [
        { type: "comparison", title: "Before trusting the p-value", columns: [{ title: "Rule" }, { title: "If broken" }], rows: [
          { label: "Expected counts", cells: ["every **expected** count ≥ 5 (some texts allow a few between 1 and 5)", "the chi-square curve is a poor approximation"] },
          { label: "Independent rows", cells: ["one row per observation", "same customer ten times → overstated confidence"] },
          { label: "Counts", cells: ["counts of rows", "percentages or averages give a wrong χ²"] },
          { label: "2 x 2 tables", cells: ["Yates' continuity correction applied by default", "more cautious p-value with small counts"] },
        ] },
      ],
    },
    {
      id: "effect-size",
      heading: "Effect size and finding the cells that matter",
      kicker: "7",
      layout: "wide",
      covers: ["Effect size and finding the cells that matter"],
      blocks: [
        { type: "callout", tone: "definition", title: "Cramér's V", md: "`sqrt(χ² / (n × min(r − 1, c − 1)))`, `n` = grand total. 0 = no association, 1 = perfect. A huge sample can make a trivial difference \"significant\"; V does not grow with `n`." },
        {
          type: "diagram",
          spec: {
            kind: "timeline",
            title: "Cramér's V rough conventions, with the device example placed on the scale",
            desc: "About 0.1 small, 0.3 medium, 0.5 large: a rough convention, not a law. The device and buying table gives V = 0.165, between small and medium.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "z", label: "0", sub: "no association" },
              { id: "s", label: "0.1", sub: "small" },
              { id: "ex", label: "0.165", sub: "device × bought (Ex. 4)", tone: "result" },
              { id: "m", label: "0.3", sub: "medium" },
              { id: "l", label: "0.5", sub: "large" },
              { id: "one", label: "1", sub: "perfect" },
            ],
            edges: [
              { from: "z", to: "s" },
              { from: "s", to: "ex" },
              { from: "ex", to: "m" },
              { from: "m", to: "l" },
              { from: "l", to: "one" },
            ],
          },
        },
        { type: "callout", tone: "definition", title: "Standardised residual", md: "`(O − E) / sqrt(E)` per cell: **positive** = more rows than independence predicts, **negative** = fewer; beyond about **±2** stands out. The overall test only says *something* differs; residuals say **where**." },
      ],
    },
    {
      id: "goodness-of-fit",
      heading: "Goodness of fit",
      kicker: "8",
      layout: "two-col",
      covers: ["Goodness of fit"],
      blocks: [
        { type: "prose", md: "One categorical column against proportions **stated in advance** (\"orders spread evenly over the five weekdays\"). Expected = stated proportion × rows; same χ² sum; **df = categories − 1**." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["day", "observed"], rows: [["day 1", 112], ["day 2", 98], ["day 3", 83], ["day 4", 96], ["day 5", 111]] }],
          op: "expected = 500 × 1/5 per day",
          opLang: "text",
          output: { type: "table", columns: ["day", "expected"], rows: [["day 1", 100.0], ["day 2", 100.0], ["day 3", 100.0], ["day 4", 100.0], ["day 5", 100.0]] },
          caption: "Lesson Example 5 counts (500 orders over five weekdays). χ² = 5.74, df = 4, p = 0.2194.",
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
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["A significant χ² means one variable **causes** the other.", "Percentages work as well as counts."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["It says the counts are **unlikely under independence**.", "The formula needs real counts to know how much evidence there is."] }] },
        },
        { type: "example", example: {
          title: "Same data as counts and as row percentages: different χ²",
          lang: "python",
          code: "import pandas as pd\nfrom scipy import stats\n\ncounts = pd.DataFrame({\"no\": [84, 170, 66], \"yes\": [36, 30, 14]},\n                      index=[\"desktop\", \"mobile\", \"tablet\"])\npercent = counts.div(counts.sum(axis=1), axis=0) * 100\nprint(percent.round(1).to_string())\nfor name, t in [(\"counts\", counts), (\"percentages\", percent)]:\n    chi2, p, dof, expected = stats.chi2_contingency(t)\n    print(name, \"chi2\", round(chi2, 3), \"p\", round(p, 4))",
          run: "cpython",
          output: { kind: "text", text: "           no   yes\ndesktop  70.0  30.0\nmobile   85.0  15.0\ntablet   82.5  17.5\ncounts chi2 10.938 p 0.0042\npercentages chi2 7.832 p 0.0199" },
          walkthrough: [
            { lines: [4, 6], md: "The lesson's device table, then each row turned into percentages." },
            { lines: [8, 10], md: "The test on counts reproduces the lesson's 10.938; on percentages it gives another statistic and p-value, both meaningless." },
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
          "Does a conversion rate differ by channel?",
          "Does a survey answer depend on customer segment?",
          "Do categories in a sample match the population?",
        ] },
        { type: "margin", md: "Day 105 (A/B testing) applies the same logic to a two-group experiment." },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "11",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: "table = pd.crosstab(df[\"row_col\"], df[\"col_col\"])\nrates = pd.crosstab(df[\"row_col\"], df[\"col_col\"], normalize=\"index\")", caption: "Contingency table from raw rows.", annotations: [
          { line: 2, note: "`normalize=\"index\"`: each row divided by its total, sums to 1." },
        ] },
        { type: "code", lang: "python", code: "chi2, p, dof, expected = stats.chi2_contingency(table)\nchi2, p, dof, expected = stats.chi2_contingency(table, correction=False)", caption: "Test of independence.", annotations: [
          { line: 1, note: "Four values, in this order: statistic, p, df, expected array." },
          { line: 2, note: "`correction=False`: no Yates' correction on 2 x 2." },
        ] },
        { type: "code", lang: "python", code: "chi2, p = stats.chisquare(observed, f_exp=expected)", caption: "Goodness of fit: `observed` and `f_exp` in the same category order, with the **same total**." },
        { type: "table", columns: ["Function or quantity", "Returns"], rows: [
          ["`pd.crosstab(a, b)`", "Table of counts for each pair of categories."],
          ["`pd.crosstab(a, b, normalize=\"index\")`", "Proportions within each row."],
          ["`stats.chi2_contingency(table)`", "Statistic, p-value, df, expected counts."],
          ["`stats.chisquare(obs, f_exp=exp)`", "Goodness-of-fit statistic and p-value."],
          ["`(O - E) / np.sqrt(E)`", "Standardised residual per cell."],
          ["`np.sqrt(chi2 / (n * min(r - 1, c - 1)))`", "Cramér's V."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: from raw rows to a contingency table",
      kicker: "12",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: From raw rows to a contingency table"],
      blocks: [
        { type: "code", lang: "python", code: "import numpy as np\nimport pandas as pd\n\ncounts = {(\"desktop\", \"yes\"): 36, (\"desktop\", \"no\"): 84,\n          (\"mobile\", \"yes\"): 30, (\"mobile\", \"no\"): 170,\n          (\"tablet\", \"yes\"): 14, (\"tablet\", \"no\"): 66}\nrows = [(device, bought) for (device, bought), n in counts.items() for _ in range(n)]\ndf = pd.DataFrame(rows, columns=[\"device\", \"bought\"])\n\ntable = pd.crosstab(df[\"device\"], df[\"bought\"])\nprint(pd.crosstab(df[\"device\"], df[\"bought\"], margins=True).to_string())\nprint()\nprint(pd.crosstab(df[\"device\"], df[\"bought\"], normalize=\"index\").round(3).to_string())", annotations: [
          { line: 4, note: "Built from counts so every run gives the same numbers." },
          { line: 7, note: "Expand into one row per visitor." },
          { line: 11, note: "`margins=True` adds the `All` totals." },
          { line: 13, note: "Buying rate within each device: the comparison that matters." },
        ] },
        { type: "code", lang: "text", code: "bought    no  yes  All\ndevice                \ndesktop   84   36  120\nmobile   170   30  200\ntablet    66   14   80\nAll      320   80  400\n\nbought      no    yes\ndevice               \ndesktop  0.700  0.300\nmobile   0.850  0.150\ntablet   0.825  0.175", caption: "Output shown in the lesson." },
        { type: "dataframe", name: "rates within device", columns: ["no", "yes"], index: ["desktop", "mobile", "tablet"], rows: [[0.7, 0.3], [0.85, 0.15], [0.825, 0.175]], highlight: { cols: [1], tone: "result" }, caption: "Desktop buys at **30%**, mobile at 15%, tablet at 17.5% (lesson output)." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: expected counts by hand",
      kicker: "13",
      layout: "wide",
      covers: ["Example 2: Expected counts by hand"],
      blocks: [
        {
          type: "transform",
          inputs: [
            { type: "array", name: "row totals", values: [120, 200, 80] },
            { type: "array", name: "col totals", values: [320, 80] },
          ],
          op: "np.outer(row_totals, col_totals) / 400",
          opLang: "python",
          output: { type: "dataframe", name: "expected", columns: ["no", "yes"], index: ["desktop", "mobile", "tablet"], rows: [[96.0, 24.0], [160.0, 40.0], [64.0, 16.0]] },
          caption: "One line fills the whole grid: every row total times every column total, over the grand total. Values from the lesson's output.",
        },
        { type: "code", lang: "python", code: "import numpy as np\nimport pandas as pd\n\ntable = pd.DataFrame({\"no\": [84, 170, 66], \"yes\": [36, 30, 14]},\n                     index=[\"desktop\", \"mobile\", \"tablet\"])\nrow_totals = table.sum(axis=1).to_numpy()\ncol_totals = table.sum(axis=0).to_numpy()\ngrand = table.to_numpy().sum()\n\nexpected = pd.DataFrame(np.outer(row_totals, col_totals) / grand,\n                        index=table.index, columns=table.columns)\nprint(expected.round(2).to_string())\nprint()\nprint((table - expected).round(2).to_string())\nchi2 = ((table - expected) ** 2 / expected).to_numpy().sum()\nprint()\nprint(\"chi-square by hand:\", round(chi2, 3))", annotations: [
          { line: 10, note: "Expected grid." },
          { line: 14, note: "Observed − expected." },
          { line: 15, note: "χ² = sum of (O − E)² / E." },
        ] },
        { type: "code", lang: "text", code: "            no   yes\ndesktop   96.0  24.0\nmobile   160.0  40.0\ntablet    64.0  16.0\n\n           no   yes\ndesktop -12.0  12.0\nmobile   10.0 -10.0\ntablet    2.0  -2.0\n\nchi-square by hand: 10.938", caption: "Output shown in the lesson." },
        { type: "dataframe", name: "observed − expected", columns: ["no", "yes"], index: ["desktop", "mobile", "tablet"], rows: [[-12.0, 12.0], [10.0, -10.0], [2.0, -2.0]], highlight: { cells: [[0, 1]], tone: "result" }, caption: "Desktop has 12 more buyers than independence predicts; mobile 10 fewer. χ² by hand = **10.938**." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: the test with scipy",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 3: The test with scipy"],
      blocks: [
        { type: "code", lang: "python", code: "import pandas as pd\nfrom scipy import stats\n\ntable = pd.DataFrame({\"no\": [84, 170, 66], \"yes\": [36, 30, 14]},\n                     index=[\"desktop\", \"mobile\", \"tablet\"])\nchi2, p, dof, expected = stats.chi2_contingency(table)\nprint(\"chi2 =\", round(chi2, 3))\nprint(\"df =\", dof)\nprint(\"p =\", round(p, 4))\nprint(\"smallest expected count:\", round(expected.min(), 2))\nalpha = 0.05\nprint(\"reject independence\" if p < alpha else \"no evidence against independence\")", annotations: [
          { line: 6, note: "Repeats Example 2 internally and adds p." },
          { line: 10, note: "Assumption check: smallest expected count." },
          { line: 11, note: "Alpha chosen **before** looking at the data." },
        ] },
        { type: "code", lang: "text", code: "chi2 = 10.938\ndf = 2\np = 0.0042\nsmallest expected count: 16.0\nreject independence", caption: "Output shown in the lesson." },
        { type: "steps", items: [
          { title: "χ² = 10.938", md: "matches the hand calculation: a useful check" },
          { title: "df = (3 − 1)(2 − 1) = 2" },
          { title: "p = 0.0042 < 0.05", md: "reject independence", tone: "result" },
          { title: "smallest expected = 16.0 ≥ 5", md: "assumption met" },
        ] },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: effect size and the cells that drive the result",
      kicker: "15",
      layout: "two-col",
      covers: ["Example 4: Effect size and the cells that drive the result"],
      blocks: [
        { type: "code", lang: "python", code: "import numpy as np\nimport pandas as pd\nfrom scipy import stats\n\ntable = pd.DataFrame({\"no\": [84, 170, 66], \"yes\": [36, 30, 14]},\n                     index=[\"desktop\", \"mobile\", \"tablet\"])\nchi2, p, dof, expected = stats.chi2_contingency(table, correction=False)\nn = table.to_numpy().sum()\nr, c = table.shape\nv = np.sqrt(chi2 / (n * min(r - 1, c - 1)))\nprint(\"Cramer's V =\", round(v, 3))\n\nresid = (table.to_numpy() - expected) / np.sqrt(expected)\nprint(pd.DataFrame(resid, index=table.index, columns=table.columns).round(2).to_string())", annotations: [
          { line: 7, note: "V from the **uncorrected** statistic." },
          { line: 10, note: "Cramér's V." },
          { line: 13, note: "Standardised residuals." },
        ] },
        { type: "code", lang: "text", code: "Cramer's V = 0.165\n           no   yes\ndesktop -1.22  2.45\nmobile   0.79 -1.58\ntablet   0.25 -0.50", caption: "Output shown in the lesson." },
        { type: "dataframe", name: "standardised residuals", columns: ["no", "yes"], index: ["desktop", "mobile", "tablet"], rows: [[-1.22, 2.45], [0.79, -1.58], [0.25, -0.5]], highlight: { cells: [[0, 1]], tone: "result" }, caption: "Only **desktop / yes** (+2.45) passes ±2: desktop buyers drive the result. V = 0.165: related, but not strongly." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: goodness of fit",
      kicker: "16",
      layout: "two-col",
      covers: ["Example 5: Goodness of fit"],
      blocks: [
        { type: "code", lang: "python", code: "from scipy import stats\n\nobserved = [112, 98, 83, 96, 111]\nexpected = [sum(observed) / 5] * 5\nchi2, p = stats.chisquare(observed, f_exp=expected)\nprint(\"expected per day:\", expected)\nprint(\"chi2 =\", round(chi2, 3), \"p =\", round(p, 4))\nprint(\"uneven\" if p < 0.05 else \"consistent with an even spread\")", annotations: [
          { line: 4, note: "Even spread: 500 / 5 = 100 per day." },
        ] },
        { type: "code", lang: "text", code: "expected per day: [100.0, 100.0, 100.0, 100.0, 100.0]\nchi2 = 5.74 p = 0.2194\nconsistent with an even spread", caption: "Output shown in the lesson." },
        { type: "callout", tone: "result", title: "Reading", md: "χ² = 5.74 with df = 5 − 1 = 4, p = 0.2194: the counts are **consistent with an even spread**. Not proof that they are even." },
      ],
    },
    {
      id: "example-6",
      heading: "Example 6: a small 2 x 2 table and Yates' correction",
      kicker: "17",
      layout: "two-col",
      covers: ["Example 6: A small 2 x 2 table and Yates' correction"],
      blocks: [
        { type: "code", lang: "python", code: "import numpy as np\nfrom scipy import stats\n\ntable = np.array([[8, 2],\n                  [4, 6]])\nfor correction in (True, False):\n    chi2, p, dof, expected = stats.chi2_contingency(table, correction=correction)\n    print(\"correction\", correction, \"chi2\", round(chi2, 3), \"p\", round(p, 4))\nprint(expected.round(2))\nprint(\"any expected count below 5:\", bool((expected < 5).any()))", annotations: [
          { line: 6, note: "Run with and without Yates' correction." },
          { line: 10, note: "The expected-count check." },
        ] },
        { type: "code", lang: "text", code: "correction True chi2 1.875 p 0.1709\ncorrection False chi2 3.333 p 0.0679\n[[6. 4.]\n [6. 4.]]\nany expected count below 5: True", caption: "Output shown in the lesson." },
        { type: "comparison", title: "Same 2 x 2 table", columns: [{ title: "χ²" }, { title: "p" }], rows: [
          { label: "Yates (default)", cells: ["1.875", "0.1709"] },
          { label: "no correction", cells: ["3.333", "0.0679"] },
        ], note: "Expected counts 6, 4, 6, 4: some **below 5**. Treat with caution; Fisher's exact test (not covered here) is usually preferred." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "18",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Chi-square at work", columns: [{ title: "Tool" }, { title: "Job" }], rows: [
          { label: "Channel and conversion", cells: ["independence test + Cramér's V", "does channel mix matter, and how much (Ex. 3, 4)"] },
          { label: "Survey analysis", cells: ["standardised residuals", "satisfaction by segment: which segment is unusually unhappy"] },
          { label: "Data quality and sampling", cells: ["goodness of fit", "sample region mix vs customer base; orders bunched on a weekday by a logging fault (Ex. 5)"] },
          { label: "Experiment readouts", cells: ["2 x 2 group × outcome", "core of an A/B test on conversion (Day 105)"] },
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
        {
          type: "compare",
          left: { title: "Wrong", tone: "warning", blocks: [{ type: "code", lang: "python", code: "stats.chi2_contingency(df)" }, { type: "prose", md: "Raw DataFrame of labels (or percentages): error or nonsense." }] },
          right: { title: "Right", tone: "result", blocks: [{ type: "code", lang: "python", code: "stats.chi2_contingency(pd.crosstab(a, b))" }, { type: "prose", md: "A table of **counts**." }] },
        },
        { type: "bullets", style: "cross", items: [
          "Ignoring small expected counts: merge sparse categories or use an exact test.",
          "Reading `p < 0.05` as a strong effect: with 100,000 rows a trivial gap is \"significant\"; report V.",
          "Mixing up the four return values (statistic, p, dof, expected).",
          "Testing repeated measures (same customer in many rows): breaks independence.",
        ] },
        { type: "glossary", items: [
          { term: "test", md: "`table = pd.crosstab(a, b)`; `chi2, p, dof, exp = stats.chi2_contingency(table)`" },
          { term: "expected", md: "`np.outer(row_totals, col_totals) / grand`" },
          { term: "df", md: "`(r - 1)(c - 1)`; goodness of fit: categories − 1" },
          { term: "Cramér's V", md: "`sqrt(chi2 / (n x min(r - 1, c - 1)))` from the uncorrected statistic" },
          { term: "rule", md: "all expected counts at least 5" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 105 preview",
      kicker: "20",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "Plan (`basic`, `pro`) × churned (`yes`, `no`) from invented counts, at least 30 rows in every cell group." },
          { title: "By hand", md: "Expected counts with `np.outer`." },
          { title: "Confirm", md: "`chi2_contingency(table, correction=False)` returns the same expected array and the same χ² as the sum of (O − E)² / E." },
          { title: "Report", md: "Cramér's V and one plain sentence interpreting p." },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 105 (A/B testing in practice)", md: "Pick a website change to test, name the **one** metric that would show it worked, and write down how large a difference would be worth acting on." },
      ],
    },
  ],
  takeaways: [
    "A contingency table counts rows per pair of categories; read it as rates within a group before testing.",
    "Expected count = row total × column total / grand total; χ² sums (O − E)² / E over all cells.",
    "df = (rows − 1)(columns − 1); a small p-value is evidence against independence, not proof of cause.",
    "Check expected counts ≥ about 5, use raw counts, report Cramér's V.",
    "Standardised residuals locate the cells behind a result; goodness of fit tests one column against stated proportions.",
  ],
});
