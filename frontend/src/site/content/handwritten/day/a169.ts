import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/a169.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "from fractions import Fraction\nfrom scipy import stats\nimport numpy as np\n\np = Fraction(5, 36)                                    # exact probability\nppv = sens * prev / (sens * prev + fpr * (1 - prev))   # Bayes' rule\np_pool = (x_a + x_b) / (n_a + n_b)\nse = np.sqrt(p_pool * (1 - p_pool) * (1 / n_a + 1 / n_b))\nz = (x_b / n_b - x_a / n_a) / se\np_value = 2 * (1 - stats.norm.cdf(abs(z)))             # two-sided\nstats.ttest_ind(a, b, equal_var=False)                 # Welch t-test",
  /* 1 */ "from fractions import Fraction\nfrom itertools import product\nimport numpy as np\n\nrolls = list(product(range(1, 7), repeat=2))\nsum8 = [r for r in rolls if sum(r) == 8]\nprint(\"P(sum is 8):\", Fraction(len(sum8), len(rolls)))\nwith_six = [r for r in sum8 if 6 in r]\nprint(\"P(a six | sum is 8):\", Fraction(len(with_six), len(sum8)))\n\nrng = np.random.default_rng(7)\na = rng.integers(1, 7, 200000)\nb = rng.integers(1, 7, 200000)\nhit = (a + b) == 8\nprint(\"simulated P(sum is 8):\", round(float(hit.mean()), 2), \"| exact:\", round(5 / 36, 2))\nprint(\"simulated P(a six | sum is 8):\", round(float(((a == 6) | (b == 6))[hit].mean()), 2))",
  /* 2 */ "P(sum is 8): 5/36\nP(a six | sum is 8): 2/5\nsimulated P(sum is 8): 0.14 | exact: 0.14\nsimulated P(a six | sum is 8): 0.4",
  /* 3 */ "sens, fpr, prev = 0.90, 0.05, 0.01\npeople = 10000\nill = people * prev\ntrue_pos = ill * sens\nfalse_pos = (people - ill) * fpr\nprint(\"true positives:\", round(true_pos), \"| false positives:\", round(false_pos))\nprint(\"P(ill | positive) by counting:\", round(true_pos / (true_pos + false_pos), 4))\nprint(\"P(ill | positive) by Bayes:\", round(sens * prev / (sens * prev + fpr * (1 - prev)), 4))",
  /* 4 */ "true positives: 90 | false positives: 495\nP(ill | positive) by counting: 0.1538\nP(ill | positive) by Bayes: 0.1538",
  /* 5 */ "import numpy as np\nfrom scipy import stats\n\nn_a, x_a, n_b, x_b = 2400, 120, 2400, 156\np_a, p_b = x_a / n_a, x_b / n_b\npool = (x_a + x_b) / (n_a + n_b)\nse = np.sqrt(pool * (1 - pool) * (1 / n_a + 1 / n_b))\nz = (p_b - p_a) / se\np_value = 2 * (1 - stats.norm.cdf(abs(z)))\nprint(\"rates:\", round(p_a, 4), round(p_b, 4), \"| lift:\", round(p_b - p_a, 4))\nprint(\"z:\", round(float(z), 3), \"| p-value:\", round(float(p_value), 4))\nchi2 = stats.chi2_contingency([[x_a, n_a - x_a], [x_b, n_b - x_b]], correction=False)\nprint(\"chi-square p-value:\", round(float(chi2[1]), 4))\nse_diff = np.sqrt(p_a * (1 - p_a) / n_a + p_b * (1 - p_b) / n_b)\nprint(\"95% interval for the lift:\", round(float(p_b - p_a - 1.96 * se_diff), 4), \"to\", round(float(p_b - p_a + 1.96 * se_diff), 4))",
  /* 6 */ "rates: 0.05 0.065 | lift: 0.015\nz: 2.232 | p-value: 0.0256\nchi-square p-value: 0.0256\n95% interval for the lift: 0.0018 to 0.0282",
  /* 7 */ "import numpy as np\nfrom scipy import stats\n\nrng = np.random.default_rng(7)\na = rng.normal(50, 12, 300)\nb = rng.normal(52, 12, 300)\nt, p = stats.ttest_ind(b, a, equal_var=False)\nprint(\"mean A:\", round(float(a.mean()), 2), \"| mean B:\", round(float(b.mean()), 2), \"| difference:\", round(float(b.mean() - a.mean()), 2))\nprint(\"t:\", round(float(t), 3), \"| p-value:\", round(float(p), 4))\nprint(\"chance of at least one false positive in 20 tests:\", round(1 - 0.95 ** 20, 3))\nprint(\"Bonferroni threshold for 20 tests:\", 0.05 / 20)",
  /* 8 */ "mean A: 48.42 | mean B: 50.37 | difference: 1.96\nt: 2.163 | p-value: 0.031\nchance of at least one false positive in 20 tests: 0.642\nBonferroni threshold for 20 tests: 0.0025",
  /* 9 */ "last = {\"visitors\": 50000, \"conversion\": 0.030, \"aov\": 62.0}\nthis = {\"visitors\": 49000, \"conversion\": 0.026, \"aov\": 63.0}\nrevenue = lambda d: d[\"visitors\"] * d[\"conversion\"] * d[\"aov\"]\nprint(\"revenue last:\", round(revenue(last)), \"| this:\", round(revenue(this)), \"| change:\", round(revenue(this) - revenue(last)))\nstep = dict(last)\neffects = {}\nfor factor in [\"visitors\", \"conversion\", \"aov\"]:\n    before = revenue(step)\n    step[factor] = this[factor]\n    effects[factor] = round(revenue(step) - before)\nprint(\"effects:\", effects, \"| sum:\", sum(effects.values()))\nprint(\"largest driver:\", min(effects, key=effects.get))",
  /* 10 */ "revenue last: 93000 | this: 80262 | change: -12738\neffects: {'visitors': -1860, 'conversion': -12152, 'aov': 1274} | sum: -12738\nlargest driver: conversion",
];

const EX_A = "last = {\"visitors\": 50000, \"conversion\": 0.030, \"aov\": 62.0}\nthis = {\"visitors\": 49000, \"conversion\": 0.026, \"aov\": 63.0}\nrevenue = lambda d: d[\"visitors\"] * d[\"conversion\"] * d[\"aov\"]\n\ndef effects(order):\n    step, out = dict(last), {}\n    for factor in order:\n        before = revenue(step)\n        step[factor] = this[factor]\n        out[factor] = round(revenue(step) - before)\n    return out\n\nfor order in ([\"visitors\", \"conversion\", \"aov\"], [\"aov\", \"conversion\", \"visitors\"]):\n    e = effects(order)\n    print(order[0], \"first:\", e, \"| sum:\", sum(e.values()))";
const EX_A_OUT = "visitors first: {'visitors': -1860, 'conversion': -12152, 'aov': 1274} | sum: -12738\naov first: {'aov': 1500, 'conversion': -12600, 'visitors': -1638} | sum: -12738";

/** Handwritten counterpart of content/daily/days/a169.md (Daily analyst day 169). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a169",
  sourceHash: "e9bdc9c3af04",
  title: "Day 169: Statistics and case interviews: probability, A/B tests, p-values and metric cases",
  summary: "Solve probability questions by counting equally likely outcomes and Bayes' rule (with rare conditions most positives are false), run and read an A/B test with a two-proportion z-test, an interval and a Welch t-test while knowing what a p-value is not and how multiple comparisons inflate false positives, and structure a metric case: define, decompose, segment, hypothesise, recommend.",
  author: "TA09",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX4", notes: [
    "lead: fixed Example 5 table header (value) and revenue row labels per HTA09 [minor].",
    "Content: a169.md read side by side. Source blocks verbatim (gate); the 5 printed `python run` blocks re-run (match). Dice array highlights are exactly the 5 sum-8 cells; Bayes tree numbers match Example 2. TA09 source issue confirmed (any sequential order telescopes to -12738; aov-first gives conversion -12600) and taught by the added two-order example (gate-verified).",
    "[minor] content: section `example-5` / table after the output (a169.ts:305) | columns: [\"step\", \"factor swapped\", \"effect\"] and rows [\"start\", \"last week\", 93000] ... [\"end\", \"this week\", 80262] | columns: [\"step\", \"factor swapped\", \"value\"] and rows [\"start\", \"revenue last week\", 93000] ... [\"end\", \"revenue this week\", 80262] (93000 and 80262 are revenues, not effects; the header contradicts those two rows).",
    "Visual (text evidence only, no screenshots): static check drawn 4, broken/longLines/crowded all empty; PDF 15 pages, no missing headings or code lines, no out-of-page text, overlaps or blank pages; diagram specs read against the code (edge direction, node labels, tones).",
    "DOM: lead scan qa/tn/daily-analyst-09-visual-{desktop,mobile}.json (2026-12-24, 1280 and 390 px, light and dark): status 200, overflow 0, switcher 1, 18 sections, 7 SVGs with none empty, clipped or overlapping, one h1 with no heading skips, no contrast failures, no console errors.",
    "HX4 re-check: passed. Diff vs pre-fix copy: only the Example 5 table header (effect -> value) and the start/end row labels (revenue last week / revenue this week) plus review; the rows still sum (93000 - 1860 - 12152 + 1274 = 80262). Gates: handwrittenNotes day:a169 pass; dl-fix-6 static (0 broken/long/crowded) and PDF (0 missing/out-of-page/overlap/blank) clean; DOM dl-fix-6 desktop and mobile bad=[] (overflow 0, light and dark)."
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Answer **probability** questions by enumerating outcomes, conditional probability and **Bayes' rule**, checked by simulation.",
          "Run and read an **A/B test** on two conversion rates and a two-sample **t-test**; say what a p-value does and does not mean.",
          "**Decompose** a change in a business metric into its factors and name the factor that explains most of it.",
          "Structure an open **metric case** (a number moved: why?) in a repeatable order, with assumptions and next steps.",
        ] },
      ],
    },
    {
      id: "three-kinds",
      heading: "The three kinds of question",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "The three kinds of question"],
      blocks: [
        { type: "mindmap", center: "Stats and case interviews", branches: [
          { label: "Probability puzzles", tone: "definition", children: ["two dice: P(sum 8)?", "90% accurate test, positive: ill?", "checks: first principles"] },
          { label: "Statistics questions", tone: "advanced", children: ["is the new checkout better?", "what is a p-value?", "checks: tools and limits"] },
          { label: "Case questions", tone: "result", children: ["DAU fell 8% last week", "checks: structure, a decision"] },
        ], caption: "Same preparation for all three: work a few problems carefully, **verify by computing**, say the reasoning aloud in a fixed order." },
      ],
    },
    {
      id: "probability",
      heading: "Probability by counting",
      kicker: "3",
      layout: "wide",
      covers: ["Probability by counting"],
      blocks: [
        { type: "array", name: "sum of two dice (row = die 1, col = die 2)", values: [[2, 3, 4, 5, 6, 7], [3, 4, 5, 6, 7, 8], [4, 5, 6, 7, 8, 9], [5, 6, 7, 8, 9, 10], [6, 7, 8, 9, 10, 11], [7, 8, 9, 10, 11, 12]], highlight: { cells: [[1, 5], [2, 4], [3, 3], [4, 2], [5, 1]], tone: "result" }, caption: "36 equally likely pairs; **5** sum to 8, so P = 5/36. Conditional P(a six | sum 8): restrict to those 5 cells; 2 contain a six (2,6 and 6,2): **2/5**." },
        { type: "glossary", items: [
          { term: "P(A | B)", md: "restrict to the outcomes where B happens, then count A among them", tone: "definition" },
          { term: "independent", md: "P(A and B) = P(A) × P(B); never assume it without a reason" },
          { term: "expected value", md: "sum of value × probability: the long-run average per play" },
          { term: "Bayes' rule", md: "P(ill | positive) = P(positive | ill) × P(ill) / P(positive); P(positive) adds true **and** false positives", tone: "advanced" },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "10,000 people, a rare condition",
            desc: "Prevalence 1 percent: 100 of 10,000 are ill and 9,900 are healthy. Sensitivity 90 percent: 90 ill people test positive. False positive rate 5 percent: 495 healthy people test positive. Of 585 positives, 90 are ill: about 15 percent.",
            provenance: "real",
            direction: "down",
            nodes: [
              { id: "all", label: "10,000 people", shape: "pill" },
              { id: "ill", label: "100 ill", sub: "prevalence 1%" },
              { id: "ok", label: "9,900 healthy" },
              { id: "tp", label: "90 true positives", sub: "sensitivity 90%", tone: "result" },
              { id: "fp", label: "495 false positives", sub: "FPR 5%", tone: "warning" },
              { id: "ppv", label: "90 / 585 = 0.1538", sub: "P(ill | positive)", tone: "definition" },
            ],
            edges: [
              { from: "all", to: "ill" },
              { from: "all", to: "ok" },
              { from: "ill", to: "tp", label: "test +" },
              { from: "ok", to: "fp", label: "test +" },
              { from: "tp", to: "ppv" },
              { from: "fp", to: "ppv" },
            ],
            caption: "Most positives are false when the condition is rare (Example 2 output). Check answers by simulation or enumeration when you can.",
          },
        },
      ],
    },
    {
      id: "ab-tests",
      heading: "A/B tests and p-values",
      kicker: "4",
      layout: "wide",
      covers: ["A/B tests and p-values"],
      blocks: [
        { type: "callout", tone: "definition", title: "p-value", md: "The probability, **if the null hypothesis (no real difference) were true**, of a difference at least as large as the one observed. Small (conventionally < 0.05) = the data would be surprising under no effect. It is **not** the probability the null is true, and it says nothing about business importance." },
        { type: "comparison", title: "Which test", columns: [{ title: "Outcome" }, { title: "Test" }, { title: "Note" }], rows: [
          { label: "Conversion rates", cells: ["two proportions", "**two-proportion z-test**", "difference / standard error under the **pooled** rate"] },
          { label: "Effect range", cells: ["difference in rates", "**confidence interval**", "plausible effect sizes: more useful than p alone"] },
          { label: "Order value", cells: ["numeric means", "two-sample **t-test**, Welch version", "does not assume equal variances"] },
        ] },
        { type: "steps", items: [
          { title: "Random assignment", md: "users to A (current) or B (new)." },
          { title: "Sample size decided in advance" },
          { title: "One planned primary metric" },
          { title: "Fixed duration", md: "never stop when the p-value first dips below 0.05.", tone: "warning" },
        ] },
      ],
    },
    {
      id: "multiple-comparisons",
      heading: "Multiple comparisons",
      kicker: "5",
      layout: "two-col",
      covers: ["Multiple comparisons"],
      blocks: [
        { type: "table", columns: ["independent tests at 0.05, no real effect", "P(at least one significant)"], rows: [[1, "0.05"], [20, "1 − 0.95^20 = 0.642"]], caption: "20 row: Example 4 output. Slicing an A/B result into many segments and reporting the one that \"worked\" is a classic error." },
        { type: "compare",
          left: { title: "Correct the threshold", tone: "definition", blocks: [{ type: "prose", md: "**Bonferroni**: divide 0.05 by the number of tests: 0.05 / 20 = 0.0025." }] },
          right: { title: "Better habit", tone: "result", blocks: [{ type: "prose", md: "State the hypotheses **before** looking." }] },
        },
      ],
    },
    {
      id: "metric-cases",
      heading: "Metric cases",
      kicker: "6",
      layout: "wide",
      covers: ["Metric cases"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "A number moved: why?",
            desc: "Define and check the metric: what is measured, over what period, did tracking change, is the move bigger than noise. Decompose it into factors such as visitors times conversion times average order value. Segment by device, country, channel, new versus returning. Generate hypotheses and the evidence that would confirm each. Recommend an action and the metric that shows whether it worked.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "d", label: "define + check", sub: "tracking? noise?", tone: "definition" },
              { id: "x", label: "decompose", sub: "visitors × conv × AOV" },
              { id: "s", label: "segment", sub: "device, country, ..." },
              { id: "h", label: "hypothesise", sub: "+ evidence for each" },
              { id: "r", label: "recommend", sub: "+ success metric", tone: "result" },
            ],
            edges: [
              { from: "d", to: "x" },
              { from: "x", to: "s" },
              { from: "s", to: "h" },
              { from: "h", to: "r" },
            ],
            caption: "Hypotheses: an outage, a price change, a campaign ending, seasonality, a data problem. Say assumptions aloud; ask for numbers instead of guessing.",
          },
        },
      ],
    },
    {
      id: "misconceptions",
      heading: "Misconceptions and why it matters",
      kicker: "7",
      layout: "two-col",
      covers: ["Misconceptions and why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["p = 0.03 means a 97% chance the effect is real.", "Not significant proves no effect.", "Significant means important."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["It is the surprise under **no effect**.", "The sample may only have been small.", "A tiny effect is significant in a huge sample: report the size."] }] },
          verdict: "The same ideas decide whether a launch is called a success: being exact is part of the job.",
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
        { type: "code", lang: "python", code: SRC[0], caption: "Formulas as printed (a reference sheet: the names are defined in the examples, so it does not run on its own).", annotations: [
          { line: 5, note: "Exact rational probability." },
          { line: 6, note: "Bayes: true positives over all positives." },
          { line: 7, note: "Pooled rate under the null." },
          { line: 9, note: "z = difference / pooled standard error." },
          { line: 10, note: "Two-sided p-value from the normal." },
          { line: 11, note: "Welch t-test." },
        ] },
        { type: "table", columns: ["Tool", "Returns or answers"], rows: [
          ["Enumeration with `itertools.product`", "Exact probability by counting outcomes"],
          ["`Fraction`", "Exact rational probability"],
          ["Bayes' rule", "P(condition given positive)"],
          ["`stats.norm.cdf`", "Normal cumulative probability (for z-test p-values)"],
          ["`stats.chi2_contingency(table, correction=False)`", "Chi-square test; equals the z-test for two proportions"],
          ["`stats.ttest_ind(a, b, equal_var=False)`", "Welch t statistic and p-value"],
          ["Decomposition", "Revenue = visitors × conversion × order value"],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: counting and conditional probability",
      kicker: "9",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Counting outcomes and conditional probability"],
      blocks: [
        { type: "code", lang: "python", code: SRC[1], annotations: [
          { line: 5, note: "All 36 ordered pairs." },
          { line: 6, note: "The 5 pairs that sum to 8." },
          { line: 8, note: "Restrict to those, keep pairs with a six." },
          { line: 11, note: "Seeded simulation: same numbers every run." },
          { line: 15, note: "Simulated vs exact, to two decimals." },
          { line: 16, note: "Conditional: mean over the rows where the sum is 8." },
        ] },
        { type: "code", lang: "text", code: SRC[2], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
        { type: "margin", md: "The simulation is the check you can propose in an interview." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: Bayes' rule with a rare condition",
      kicker: "10",
      layout: "two-col",
      covers: ["Example 2: Bayes' rule with a rare condition"],
      blocks: [
        { type: "code", lang: "python", code: SRC[3], annotations: [
          { line: 1, note: "Sensitivity, false positive rate, prevalence." },
          { line: 4, note: "Ill and positive: 90." },
          { line: 5, note: "Healthy but positive: 495." },
          { line: 7, note: "By counting ..." },
          { line: 8, note: "... and by the formula: the same." },
        ] },
        { type: "code", lang: "text", code: SRC[4], caption: "Output shown in the lesson (re-run: matches). Drawn as the tree in section 3." },
        { type: "margin", md: "Counting is easier to explain aloud than the formula." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: an A/B test on conversion",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: An A/B test on conversion"],
      blocks: [
        { type: "code", lang: "python", code: SRC[5], annotations: [
          { line: 4, note: "A: 120 of 2,400; B: 156 of 2,400." },
          { line: 6, note: "Pooled rate under the null." },
          { line: 7, note: "Pooled standard error." },
          { line: 9, note: "Two-sided p-value." },
          { line: 12, note: "Cross-check: chi-square on the 2 x 2 table, no continuity correction." },
          { line: 14, note: "Interval uses the **unpooled** standard error." },
        ] },
        { type: "code", lang: "text", code: SRC[6], caption: "Output shown in the lesson (re-run: matches)." },
        { type: "comparison", title: "Reading the result", columns: [{ title: "Value" }, { title: "Says" }], rows: [
          { label: "rates", cells: ["5.0% vs 6.5%", "lift 1.5 points"] },
          { label: "z / p-value", cells: ["2.232 / 0.0256", "surprising under no effect (< 0.05)"] },
          { label: "chi-square p", cells: ["0.0256", "same as the z-test: cross-check passed"], verdict: "good" },
          { label: "95% interval", cells: ["0.0018 to 0.0282", "the lift could be tiny or large: report the range"] },
        ] },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: a t-test and the multiple-testing risk",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: A t-test and the multiple-testing risk"],
      blocks: [
        { type: "code", lang: "python", code: SRC[7], annotations: [
          { line: 4, note: "Seeded normal order values." },
          { line: 7, note: "Welch t-test: B against A." },
          { line: 8, note: "Effect stated in money, so a reader can judge it." },
          { line: 10, note: "At least one false positive in 20 tests." },
          { line: 11, note: "Bonferroni threshold." },
        ] },
        { type: "code", lang: "text", code: SRC[8], caption: "Output shown in the lesson (re-run: matches). The difference 1.96 is computed before rounding the means, so it is not 50.37 − 48.42." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: decompose a revenue drop",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 5: Decompose a revenue drop"],
      blocks: [
        { type: "code", lang: "python", code: SRC[9], annotations: [
          { line: 3, note: "Revenue = visitors × conversion × AOV." },
          { line: 5, note: "Start from last week's values." },
          { line: 9, note: "Swap one factor to this week's value ..." },
          { line: 10, note: "... and record the revenue change it causes." },
          { line: 12, note: "Most negative effect = largest driver." },
        ] },
        { type: "code", lang: "text", code: SRC[10], caption: "Output shown in the lesson (re-run: matches)." },
        { type: "table", columns: ["step", "factor swapped", "value"], rows: [["start", "revenue last week", 93000], [1, "visitors 50,000 → 49,000", -1860], [2, "conversion 3.0% → 2.6%", -12152], [3, "AOV 62 → 63", 1274], ["end", "revenue this week", 80262]], highlightRows: [2], caption: "Conversion explains most of the −12,738. Next step of the case: segment the conversion drop." },
        { type: "example", example: {
          title: "The same decomposition in two orders",
          lang: "python",
          code: EX_A,
          run: "cpython",
          output: { kind: "text", text: EX_A_OUT },
          walkthrough: [
            { lines: [1, 3], md: "Example 5's numbers and revenue formula." },
            { lines: [5, 11], md: "Example 5's loop as a function of the swap order." },
            { lines: [13, 15], md: "Either order sums to −12,738 (each step starts where the last ended), but the split changes: conversion −12,152 or −12,600. So say which order you used; conversion is the largest driver in both." },
          ],
        } },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Interview tools at work", columns: [{ title: "Tool" }, { title: "Use" }], rows: [
          { label: "Experiment readouts", cells: ["z-test, interval, chi-square check (Ex. 3)", "what a product team needs to decide whether to ship"] },
          { label: "Alert triage", cells: ["decomposition (Ex. 5)", "traffic, conversion or basket size, before segments"] },
          { label: "Screening and fraud models", cells: ["Bayes' rule (Ex. 2)", "a rare event + imperfect detector = mostly false alarms"] },
          { label: "Interview preparation", cells: ["count, condition, test, decompose, recommend", "the structure of strong answers"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "15",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "bullets", style: "cross", items: [
          "Treating independent events as dependent or the reverse. Symptom: a probability too large or too small. Fix: state the assumption; test it with a small enumeration.",
          "Reading p = 0.03 as a 97% chance the effect is real. Symptom: overconfident claims. Fix: describe it as the surprise under no effect.",
          "Stopping an A/B test when it first looks significant. Symptom: far more than 5% false positives. Fix: fix duration and sample size in advance.",
          "Jumping to causes in a case. Symptom: a story with no check of the metric. Fix: define the metric and rule out a data problem first.",
        ] },
        { type: "glossary", items: [
          { term: "counting", md: "favourable over total outcomes; conditional restricts the sample space" },
          { term: "Bayes", md: "true positives over all positives" },
          { term: "z-test", md: "pooled standard error; p from the normal; interval from the unpooled standard error" },
          { term: "decomposition", md: "revenue = visitors × conversion × order value; state the order" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 170 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Three questions aloud, each checked with code", md: "On a later day, without the lesson: P(exactly one six) with two dice; P(ill | positive) with sensitivity 95%, FPR 2%, prevalence 0.5%; does 90 of 1,500 differ from 117 of 1,500?" },
          { title: "Then a 2-minute metric case", md: "on a fall in daily orders.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 170 (Python and pandas interviews)", md: "Write the pandas line for: duplicate rows, the top two rows per group, rows in one table with no match in another." },
      ],
    },
  ],
  takeaways: [
    "Probability: count equally likely outcomes, then check by simulation.",
    "Bayes' rule needs the false positives: with rare conditions most positives can be false.",
    "A p-value is the chance of data this extreme if the null were true: not the chance the null is true, and not importance.",
    "Report the effect size and an interval, and fix the plan before looking.",
    "Metric cases: define, decompose, segment, hypothesise, recommend.",
  ],
});
