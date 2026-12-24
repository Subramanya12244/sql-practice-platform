import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a152.md (Daily analyst day 152). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a152",
  sourceHash: "995b1510579c",
  title: "Day 152: Forecasting basics: naive benchmarks, holdout errors and an honest range",
  summary: "Simple forecasts (naive, moving average, seasonal naive, seasonal naive with drift) are tested on a holdout the method has not seen, compared by MAE, MAPE and the ratio to the naive error, and reported with a range built from past errors whose coverage is checked and whose assumptions are stated.",
  author: "TA08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HX2", notes: ["lead: added line-10 source-slip annotation (range(24, 36) is the third training year only) per HTA08 [minor].", "HX2 re-check: new annotation { line: 10 } equals HTA08's right text and line 10 of the first example-4 code is the \"# errors of ... measured on the second and third training year\" comment; range(24, 36) on months 0-35 measures months 25 to 36, the third year only. Existing annotations kept. Gate day:a152 passed; static/PDF dl-fix-4 clean. DOM dl-fix-4 JSON not available at re-check time (content-only fix).", "Content: read side by side with daily/days/a152.md in full; every ##/### heading taught. Gate (handwrittenNotes, incl. sourceHash and verbatim code) passed. The printed sql run block (Northwind in PGlite) and the 3 python run blocks re-run with ./.venv-daily/bin/python -I: identical to the printed output. New MAE-vs-RMSE example re-run by the gate. Range diagram (provenance real): 7.19, 122.3, 113.1 to 131.5 and 11 of 12 match the output (122.3 ± 1.28 x 7.19 checks). Every annotation and walkthrough line ref lands on the intended line.", "[minor] content | example-4 / first code block, annotations (a152.ts:394-399) | wrong: the printed comment on code line 10, 'measured on the second and third training year', is kept with no label; the line-12 annotation ('third training year') only implies the correction | right: add the annotation { line: 10, note: \"Source slip: this comment is wrong. range(24, 36) measures only the third training year (months 25 to 36), because each drift needs the two years before it.\" } (REVIEW_ROUND_R point 7).", "Visual (text evidence only): static check (TN_LABEL=daily-analyst-08) 7 drawn diagrams, broken/longLines/crowded all empty. PDF 15 pages: every heading and every code first/last line present, no out-of-page text, no overlaps, no blank pages. Diagram specs read: edges follow the real flow, tones match the content.", "DOM (lead's scan qa/tn/daily-analyst-08-visual-{desktop,mobile}.json, 390 and 1280 px, light and dark): status 200, overflow 0, switcher present, one h1, no heading skips, 8 SVGs none empty, clipped or overlapping, no contrast findings, no console errors. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Build **naive**, **moving-average** and **seasonal-naive** forecasts and say what each assumes.",
          "Evaluate forecasts on a **holdout** with **MAE** and **MAPE**; choose a method by comparing it with the naive benchmark.",
          "Add a simple trend (**drift**) to a seasonal forecast and check whether the error improves.",
          "Use past forecast errors to give a **range**, and state how likely the actual is to fall inside it.",
          "Write a forecast statement for a manager: a number, a range and the assumptions.",
        ] },
      ],
    },
    {
      id: "what-a-forecast-is-for",
      heading: "What a forecast is for",
      kicker: "2",
      layout: "two-col",
      covers: ["Understand", "What a forecast is for"],
      blocks: [
        { type: "callout", tone: "definition", title: "Forecast", md: "A statement about the future that a **decision** needs: how much stock to buy, how many staff to schedule, what revenue to budget. It is judged by how well it helps the decision, not by how sophisticated it is." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How far one series' history can see",
            desc: "The methods in this lesson use only the history of one series. They work for the first few months up to about a year ahead. Beyond that horizon the future depends on things the history does not contain: new products, price changes and the economy.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "hist", label: "history of one series", sub: "e.g. monthly revenue", shape: "db" },
              { id: "near", label: "next months to a year", sub: "simple methods work", tone: "result" },
              { id: "far", label: "beyond that horizon", sub: "history is not enough", tone: "warning" },
            ],
            edges: [
              { from: "hist", to: "near", label: "forecast" },
              { from: "near", to: "far", label: "new products, prices", style: "dashed" },
            ],
          },
        },
        { type: "margin", md: "First question in data work: **what is the simplest method that is hard to beat?** A complex model that does not beat a simple one has no reason to exist." },
      ],
    },
    {
      id: "simple-methods",
      heading: "Four simple forecasting methods",
      kicker: "3",
      layout: "wide",
      covers: ["Simple forecasting methods"],
      blocks: [
        { type: "comparison", title: "What each method assumes", rowHeader: "Method", columns: [{ title: "Next value is" }, { title: "Strength" }, { title: "Weakness" }], rows: [
          { label: "Naive", cells: ["the **last** value (every future period gets it)", "the benchmark every other method must beat", "ignores season and trend"] },
          { label: "Moving average (k = 3)", cells: ["the **mean of the last k** values", "smooths out noise", "**lags** a trend: old values pull the average back"] },
          { label: "Seasonal naive", cells: ["the value from the **same period one season ago**", "captures a repeating pattern with no calculation; strong benchmark for seasonal series (Day 144)", "a growing series is forecast at last year's level"] },
          { label: "Seasonal naive + drift", cells: ["seasonal naive **plus the average year-on-year change**", "seasonality and growth", "assumes growth continues at the same pace"] },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The series decides the method",
            desc: "A flat series without a seasonal pattern suits the naive or moving average. A seasonal series needs a seasonal method. A series with trend and seasonality needs both: seasonal naive with drift.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "s", label: "your series", shape: "pill" },
              { id: "flat", label: "naive / moving avg", sub: "flat, no season" },
              { id: "seas", label: "seasonal naive", sub: "seasonal", tone: "definition" },
              { id: "both", label: "seasonal naive + drift", sub: "trend and season", tone: "result" },
            ],
            edges: [
              { from: "s", to: "flat", label: "flat" },
              { from: "s", to: "seas", label: "repeats yearly" },
              { from: "s", to: "both", label: "grows + repeats" },
            ],
          },
        },
      ],
    },
    {
      id: "holdout",
      heading: "Judging a forecast: the holdout",
      kicker: "4",
      layout: "two-col",
      covers: ["Judging a forecast: the holdout"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Train on the past, test on hidden months",
            desc: "Hide the last part of the history, for example the last 12 months, as the test data. Build the forecast from the earlier training data only. Compare the forecast with what really happened in the test months. In the lesson's examples, 48 months are split into 36 training and 12 test months.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "train", label: "training data", sub: "first 36 months", tone: "definition", shape: "db" },
              { id: "fc", label: "forecast", sub: "12 months ahead" },
              { id: "test", label: "test data (hidden)", sub: "last 12 months", tone: "warning", shape: "db" },
              { id: "err", label: "error per month", sub: "e = actual - forecast", tone: "result" },
            ],
            edges: [
              { from: "train", to: "fc", label: "build from" },
              { from: "fc", to: "err", label: "compare" },
              { from: "test", to: "err", label: "actuals" },
            ],
          },
        },
        { type: "bullets", style: "arrow", items: [
          "Error on the **training** data only says how well the method describes the past.",
          "A model that has **seen the test data** is the most common forecasting error: results look optimistic.",
          "One holdout is one sample. Repeating it at several starting points is a **rolling origin**; the single holdout is the first step.",
        ] },
      ],
    },
    {
      id: "error-measures",
      heading: "Error measures",
      kicker: "5",
      layout: "wide",
      covers: ["Error measures"],
      blocks: [
        { type: "comparison", title: "Three ways to average e = actual - forecast", rowHeader: "Measure", columns: [{ title: "Formula" }, { title: "Use it when" }, { title: "Watch out" }], rows: [
          { label: "MAE", cells: ["mean of `|e|`", "all errors cost about the same per unit; easy to explain (\"off by 6 units\")", "in the series' units, so not comparable across series of different size"] },
          { label: "MAPE", cells: ["mean of `|e| / actual`, in %", "comparing series of different size", "**breaks** when the actual is zero or very small; can penalise over- and under-forecasts unequally"] },
          { label: "RMSE", cells: ["root of the mean of `e²`", "large misses are especially harmful", "one big miss dominates it"] },
        ], note: "A method is only useful if it **beats the naive benchmark**: error ratio = method error / naive error. Below 1 = improvement." },
        { type: "example", example: {
          title: "Same MAE, different RMSE: RMSE punishes the large miss",
          lang: "python",
          code: `import numpy as np

actual = np.array([100.0, 100.0, 100.0, 100.0])
steady = np.array([105.0, 95.0, 105.0, 95.0])
one_miss = np.array([100.0, 100.0, 100.0, 80.0])
for name, f in [("steady misses", steady), ("one big miss", one_miss)]:
    e = actual - f
    mae = np.mean(np.abs(e))
    rmse = np.sqrt(np.mean(e ** 2))
    print(f"{name:14} MAE {mae:5.1f}  RMSE {rmse:5.1f}")`,
          run: "cpython",
          output: { kind: "text", text: "steady misses  MAE   5.0  RMSE   5.0\none big miss   MAE   5.0  RMSE  10.0" },
          walkthrough: [
            { lines: [3, 5], md: "Two forecasts for the same four actuals: four misses of 5, or three hits and one miss of 20." },
            { lines: [8, 9], md: "MAE averages the absolute errors; RMSE squares them first, then takes the root." },
            { lines: [10, 10], md: "Both have MAE 5.0, but the single large miss doubles the RMSE." },
          ],
        } },
      ],
    },
    {
      id: "uncertainty",
      heading: "Communicating uncertainty",
      kicker: "6",
      layout: "two-col",
      covers: ["Communicating uncertainty"],
      blocks: [
        { type: "steps", items: [
          { title: "Collect past errors", md: "the holdout (or back-test) errors of the chosen method." },
          { title: "Take their spread", md: "standard deviation `s`." },
          { title: "Build the range", md: "forecast ± **1.28 s** ≈ 80% of actuals; ± **1.96 s** ≈ 95%, if errors are about symmetric and the future is like the past." },
          { title: "Check the coverage", md: "how often did past actuals fall inside such ranges?", tone: "result" },
          { title: "State the assumptions", md: "\"assuming no price change and no new competitor\"." },
        ] },
        { type: "callout", tone: "warning", title: "The range is a minimum", md: "\"The future is like the past\" is the weak condition. A range from past errors does not include the surprise of a change in conditions. A single number conveys a certainty that does not exist." },
      ],
    },
    {
      id: "misconception",
      heading: "Why it matters, and the misconception",
      kicker: "7",
      layout: "wide",
      covers: ["Why it matters, and the misconception"],
      blocks: [
        { type: "prose", md: "Budgets, stock levels and hiring depend on forecasts; decision makers need the **range** to choose between a cautious and an aggressive plan." },
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["A better-fitting model is a better forecast."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["A model that fits the history perfectly can forecast badly: it has **fitted the noise**.", "Evaluate on a holdout, compare with the naive benchmarks, prefer the **simplest** method whose error is close to the best."] }] },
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
        { type: "code", lang: "python", code: `naive = train.iloc[-1]
ma3 = train.iloc[-3:].mean()
seasonal_naive = train.iloc[-12:].to_numpy()
drift = (train.iloc[-12:].mean() - train.iloc[-24:-12].mean())
mae = np.mean(np.abs(actual - forecast))
mape = np.mean(np.abs(actual - forecast) / actual) * 100`, caption: "The four forecasts and two error measures (from the lesson).", annotations: [
          { line: 1, note: "Last value." },
          { line: 2, note: "Mean of the last 3." },
          { line: 3, note: "Last 12 values = one season, reused for the next 12 months." },
          { line: 4, note: "Last year's mean minus the year before: growth per year." },
          { line: 6, note: "Divides by `actual`: fails near zero." },
        ] },
        { type: "table", columns: ["Function or formula", "Returns"], rows: [
          ["`s.iloc[-1]`", "The last value of a series."],
          ["`s.iloc[-k:].mean()`", "Moving average of the last `k` values."],
          ["`s.iloc[-12:]`", "The last 12 values, one season."],
          ["`np.abs(a - f).mean()`", "MAE."],
          ["`(np.abs(a - f) / a).mean() * 100`", "MAPE in percent."],
          ["`s.rolling(3).mean()`", "Rolling mean for each period."],
          ["`AVG(x) OVER (ORDER BY m ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)`", "SQL three-period moving average."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: a moving average in SQL",
      kicker: "9",
      layout: "wide",
      covers: ["Learn by example", "Example 1: A moving average in SQL"],
      blocks: [
        { type: "prose", md: "Quarterly Northwind revenue and its three-quarter moving average. Orders are dated in one month of each quarter, so the series is built **by quarter**, which has no gaps: a window over rows only means \"the previous periods\" when every period has a row." },
        { type: "code", lang: "sql", code: `WITH m AS (
  SELECT date_trunc('quarter', o.order_date)::date AS quarter,
         SUM(od.unit_price * od.quantity * (1 - od.discount)) AS revenue
  FROM orders o JOIN order_details od ON od.order_id = o.order_id
  GROUP BY 1
), w AS (
  SELECT quarter, revenue,
         AVG(revenue) OVER (ORDER BY quarter ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS ma3
  FROM m
)
SELECT quarter, ROUND(revenue::numeric, 0) AS revenue, ROUND(ma3::numeric, 0) AS ma3
FROM w
WHERE quarter >= DATE '1998-01-01'
ORDER BY quarter;`, caption: "Runs on the Northwind dataset (from the lesson).", annotations: [
          { line: 2, note: "One row per quarter." },
          { line: 8, note: "This row and the 2 before it." },
          { line: 13, note: "Filter **after** the window: 1998-Q1's average still uses the 1997 quarters." },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Window first, filter last",
            desc: "Order lines are summed to revenue per quarter in CTE m. CTE w adds the three-quarter moving average over all quarters. Only then does the outer query keep the 1998 quarters, so the first 1998 average still includes two 1997 quarters.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "lines", label: "orders + order_details", shape: "db" },
              { id: "m", label: "m: revenue per quarter", tone: "definition" },
              { id: "w", label: "w: ma3 over all quarters", tone: "definition" },
              { id: "out", label: "WHERE 1998", sub: "4 rows", tone: "result" },
            ],
            edges: [
              { from: "lines", to: "m", label: "GROUP BY 1" },
              { from: "m", to: "w", label: "AVG OVER" },
              { from: "w", to: "out", label: "filter" },
            ],
          },
        },
        { type: "code", lang: "text", code: "quarter | revenue | ma3\n1998-01-01 | 15449 | 14866\n1998-04-01 | 8687 | 11827\n1998-07-01 | 3323 | 9153\n1998-10-01 | 18477 | 10162", caption: "Output shown in the lesson (re-run here on the Northwind data in PGlite: identical)." },
        { type: "dataframe", name: "1998 revenue vs ma3", columns: ["revenue", "ma3"], index: ["1998-01-01", "1998-04-01", "1998-07-01", "1998-10-01"], rows: [[15449, 14866], [8687, 11827], [3323, 9153], [18477, 10162]], highlight: { cells: [[3, 1]], tone: "result" }, caption: "Revenue jumps between about 3,300 and 18,500; the average is far smoother. Its last value, **10162**, is the moving-average forecast for 1999-Q1. In a small, noisy series it says little: the method suits stable series (lesson output)." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: four methods on a holdout",
      kicker: "10",
      layout: "wide",
      covers: ["Example 2: Four methods on a holdout"],
      blocks: [
        { type: "prose", md: "A seeded four-year monthly series with trend, seasonality and noise. The first 36 months train, the last 12 test; every method forecasts the 12 test months from the training data only." },
        { type: "code", lang: "python", code: `import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
season = np.array([0.88, 0.85, 0.95, 1.00, 1.02, 1.00, 0.96, 0.95, 1.00, 1.05, 1.15, 1.20])
t = np.arange(48)
y = pd.Series((100 + 1.0 * t) * np.tile(season, 4) * (1 + rng.normal(0, 0.04, 48)),
              index=pd.period_range("2022-01", periods=48, freq="M")).round(1)
train, test = y.iloc[:36], y.iloc[36:]
f = {}
f["naive"] = np.repeat(train.iloc[-1], 12)
f["moving avg 3"] = np.repeat(train.iloc[-3:].mean(), 12)
f["seasonal naive"] = train.iloc[-12:].to_numpy()
drift = train.iloc[-12:].mean() - train.iloc[-24:-12].mean()
f["seasonal naive + drift"] = train.iloc[-12:].to_numpy() + drift
a = test.to_numpy()
print("series sample:", [float(v) for v in y.iloc[:3]], "... test total:", round(float(a.sum()), 1))
for name, p in f.items():
    e = a - p
    print(f"{name:24} MAE {np.mean(np.abs(e)):6.2f}  MAPE {np.mean(np.abs(e) / a) * 100:5.2f}%")`, caption: "From the lesson.", annotations: [
          { line: 5, note: "Monthly seasonal factors: low in Feb, peak in Dec." },
          { line: 7, note: "Trend (+1 a month) x season x 4% noise." },
          { line: 9, note: "Holdout: 36 training months, 12 test months." },
          { line: 11, note: "Last value, repeated 12 times." },
          { line: 13, note: "Last year's 12 months, reused." },
          { line: 14, note: "Year-on-year change of the mean." },
          { line: 19, note: "`e = actual - forecast`." },
        ] },
        { type: "code", lang: "text", code: "series sample: [88.0, 86.9, 95.8] ... test total: 1702.7\nnaive                    MAE  21.13  MAPE 15.64%\nmoving avg 3             MAE  17.31  MAPE 12.61%\nseasonal naive           MAE  14.75  MAPE 10.43%\nseasonal naive + drift   MAE   3.66  MAPE  2.55%", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "comparison", title: "Holdout errors (lesson output)", rowHeader: "Method", columns: [{ title: "MAE" }, { title: "MAPE" }, { title: "Why" }], rows: [
          { label: "naive", cells: ["21.13", "15.64%", "ignores the season"], verdict: "bad" },
          { label: "moving avg 3", cells: ["17.31", "12.61%", "ignores the season"], verdict: "bad" },
          { label: "seasonal naive", cells: ["14.75", "10.43%", "season right, but last year's level is too low: the series grows about 12 a year"], verdict: "neutral" },
          { label: "seasonal naive + drift", cells: ["3.66", "2.55%", "season and growth"], verdict: "good" },
        ] },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: beat the benchmark?",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 3: Beat the benchmark?"],
      blocks: [
        { type: "code", lang: "python", code: `import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
season = np.array([0.88, 0.85, 0.95, 1.00, 1.02, 1.00, 0.96, 0.95, 1.00, 1.05, 1.15, 1.20])
t = np.arange(48)
y = pd.Series((100 + 1.0 * t) * np.tile(season, 4) * (1 + rng.normal(0, 0.04, 48)),
              index=pd.period_range("2022-01", periods=48, freq="M")).round(1)
train, test = y.iloc[:36], y.iloc[36:]
a = test.to_numpy()
def mae(p):
    return float(np.mean(np.abs(a - p)))
naive = mae(np.repeat(train.iloc[-1], 12))
drift = train.iloc[-12:].mean() - train.iloc[-24:-12].mean()
cands = {
    "moving avg 3": mae(np.repeat(train.iloc[-3:].mean(), 12)),
    "seasonal naive": mae(train.iloc[-12:].to_numpy()),
    "seasonal naive + drift": mae(train.iloc[-12:].to_numpy() + drift),
}
print("naive MAE:", round(naive, 2), "| drift per year:", round(float(drift), 1))
for k, v in cands.items():
    print(f"{k:24} MAE ratio to naive: {v / naive:.2f}")`, caption: "Same series and split as Example 2 (from the lesson).", annotations: [
          { line: 13, note: "The benchmark error." },
          { line: 22, note: "Ratio below 1 = beats naive." },
        ] },
        { type: "code", lang: "text", code: "naive MAE: 21.13 | drift per year: 12.5\nmoving avg 3             MAE ratio to naive: 0.82\nseasonal naive           MAE ratio to naive: 0.70\nseasonal naive + drift   MAE ratio to naive: 0.17", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "transform",
          inputs: [{ type: "table", columns: ["method", "MAE"], rows: [["naive", 21.13], ["moving avg 3", 17.31], ["seasonal naive", 14.75], ["seasonal naive + drift", 3.66]] }],
          op: "MAE / naive MAE",
          opLang: "text",
          output: { type: "table", columns: ["method", "ratio"], rows: [["moving avg 3", "0.82"], ["seasonal naive", "0.70"], ["seasonal naive + drift", "0.17"]], highlightRows: [2] },
          caption: "Moving average: under a fifth better. Seasonal naive: about 30% better. With drift: more than 80% better. The ratio decides whether the extra effort is justified (lesson values).",
        },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: an honest range",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 4: An honest range"],
      blocks: [
        { type: "code", lang: "python", code: `import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
season = np.array([0.88, 0.85, 0.95, 1.00, 1.02, 1.00, 0.96, 0.95, 1.00, 1.05, 1.15, 1.20])
t = np.arange(48)
y = pd.Series((100 + 1.0 * t) * np.tile(season, 4) * (1 + rng.normal(0, 0.04, 48)),
              index=pd.period_range("2022-01", periods=48, freq="M")).round(1)
train, test = y.iloc[:36], y.iloc[36:]
# errors of "same month last year + drift", measured on the second and third training year
errs = []
for i in range(24, 36):
    d = train.iloc[i - 12:i].mean() - train.iloc[i - 24:i - 12].mean()
    errs.append(float(train.iloc[i] - (train.iloc[i - 12] + d)))
s = float(np.std(errs, ddof=1))
drift = train.iloc[-12:].mean() - train.iloc[-24:-12].mean()
fc = train.iloc[-12:].to_numpy() + drift
low, high = fc - 1.28 * s, fc + 1.28 * s
inside = int(((test.to_numpy() >= low) & (test.to_numpy() <= high)).sum())
print("error spread (std):", round(s, 2))
print("next month forecast:", round(float(fc[0]), 1), "range:", round(float(low[0]), 1), "to", round(float(high[0]), 1))
print("actual months inside the 80% range:", inside, "of 12")`, caption: "From the lesson.", annotations: [
          { line: 10, note: "Source slip: this comment is wrong. range(24, 36) measures only the third training year (months 25 to 36), because each drift needs the two years before it." },
          { line: 12, note: "Back-test the method on the third training year: training data only." },
          { line: 15, note: "Spread of those 12 past errors." },
          { line: 18, note: "80% range: ± 1.28 s." },
          { line: 19, note: "Coverage: how many test actuals fell inside." },
        ] },
        { type: "code", lang: "text", code: "error spread (std): 7.19\nnext month forecast: 122.3 range: 113.1 to 131.5\nactual months inside the 80% range: 11 of 12", caption: "Output shown in the lesson (re-run here: identical)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From past errors to a checked range",
            desc: "Twelve back-test errors on the training years give a spread of 7.19. The next month forecast is 122.3, and plus or minus 1.28 times 7.19 gives the 80 percent range 113.1 to 131.5. Checked on the 12 test months, 11 actuals fell inside.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "errs", label: "12 past errors", sub: "std s = 7.19" },
              { id: "fc", label: "forecast 122.3", sub: "next month", tone: "definition" },
              { id: "rng", label: "113.1 to 131.5", sub: "± 1.28 s (80%)", tone: "result" },
              { id: "cov", label: "11 of 12 inside", sub: "coverage check", tone: "result" },
            ],
            edges: [
              { from: "errs", to: "rng", label: "spread" },
              { from: "fc", to: "rng", label: "centre" },
              { from: "rng", to: "cov", label: "test months" },
            ],
          },
        },
        { type: "callout", tone: "result", title: "For the manager", md: "\"January is expected at about the forecast figure, most likely between the low and high values, assuming no change in prices or the market.\" A range from 12 past errors is rough: the coverage is the real check." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "13",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Where simple forecasts are used", columns: [{ title: "What the forecast drives" }], rows: [
          { label: "Budgeting", cells: ["a seasonal forecast with a range gives a base-case budget **and** a downside case"] },
          { label: "Stock planning", cells: ["product-level seasonal forecasts set purchase quantities before a peak; the range sizes the safety stock (Day 150)"] },
          { label: "Staffing", cells: ["orders by month tell operations when to hire temporary staff"] },
          { label: "Target setting", cells: ["the naive benchmark's error shows how much of a target miss is normal variation, so leaders do not react to noise"] },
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
          "Evaluating on the training data: far too optimistic. Keep the last months for testing.",
          "MAPE on a series with zeros divides by zero. Use MAE or a different base.",
          "A moving average on a seasonal series, then surprise at the December miss. Use a seasonal method.",
          "Reporting one number: the reader assumes certainty. Add a range and its assumptions.",
          "Best-fitting model = best forecaster. Check the holdout error and the benchmark ratio.",
        ] },
        { type: "glossary", items: [
          { term: "naive", md: "last value" },
          { term: "seasonal naive", md: "same period last year" },
          { term: "moving average", md: "mean of the last `k`" },
          { term: "drift", md: "average year-on-year change added to the seasonal naive forecast" },
          { term: "MAE / MAPE", md: "mean of `|e|` / mean of `|e| / actual`" },
          { term: "80% range", md: "forecast ± 1.28 x error std, if past errors resemble future ones" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 153 preview",
      kicker: "15",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Take 36 months of any series", md: "hold out the last 6." },
          { title: "Forecast from the first 30", md: "naive, moving average and seasonal naive." },
          { title: "Report", md: "MAE and the ratio to naive for each." },
          { title: "Check yourself", md: "the naive ratio is exactly **1.0**; no forecast uses a held-out month.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 153 (diagnose a revenue drop)", md: "How would you split a drop in revenue into causes? Hint: orders and average order value (Day 144). Which methods of the last ten days would help?" },
      ],
    },
  ],
  takeaways: [
    "Naive and seasonal naive are the benchmarks every method must beat.",
    "Always evaluate on a holdout the method has not seen.",
    "MAE is in units, MAPE is relative and fails near zero; compare methods by their ratio to the naive error.",
    "A seasonal series needs a seasonal method; growth needs a drift or trend.",
    "Give a range from past errors, check its coverage, and state the assumptions.",
  ],
});
