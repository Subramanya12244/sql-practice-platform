import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/daily/days/a155.md (Daily analyst day 155). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a155",
  sourceHash: "ea020f3d4dc5",
  title: "Day 155: Scenario 3: campaign ROI with a holdout and difference in differences",
  summary: "A campaign is judged by the extra sales it caused against what would have happened without it: before-and-after credits the general trend, treated-versus-untreated measures selection, a random holdout with difference in differences gives a fair uplift with an approximate 95% interval, and the incremental ROI is reported in central, pessimistic and optimistic cases that decide whether to scale, repeat or stop.",
  author: "TA08",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTA08", notes: ["Content: read side by side with daily/days/a155.md in full; every ##/### heading taught. Gate (handwrittenNotes, incl. sourceHash and verbatim code) passed. The 4 printed python run blocks re-run: identical. New 2 x 2 DiD example re-run by the gate (holdout 19.4/21.2/1.8, sent 20.6/27.2/6.5, did 4.7, consistent with Example 3); walkthrough [4,10], [11,12], [13,13], [14,16] with no overlap. 'Three answers' diagram (provenance real): 6.5, 17.9, 6.0 and 4.7 match the outputs; the built-in effect of 4 points matches 0.04 * sent. The three-cases dataframe orders rows pessimistic, central, optimistic; its values equal the printed lines and it is labelled lesson output. The '6.5, not 6.6' caption is right (difference taken before rounding). The decision rule is the section's three-case rule; the Revision-notes 'stop otherwise' inconsistency is not repeated.", "Visual (text evidence only): static check (TN_LABEL=daily-analyst-08) 4 drawn diagrams, broken/longLines/crowded all empty. PDF 12 pages: every heading and every code first/last line present, no out-of-page text, no overlaps, no blank pages. Diagram specs read: edges follow the real flow, tones match the content.", "DOM (lead's scan qa/tn/daily-analyst-08-visual-{desktop,mobile}.json, 390 and 1280 px, light and dark): status 200, overflow 0, switcher present, one h1, no heading skips, 5 SVGs none empty, clipped or overlapping, no contrast findings, no console errors. No screenshots taken."] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "State what a campaign measurement must answer: the **extra sales caused** by the campaign, net of its cost.",
          "Show why **before-and-after** and **targeted vs not targeted** both mislead, and how big the bias is.",
          "Estimate uplift with a **random holdout** and **difference in differences**, with an approximate interval.",
          "Compute **incremental ROI**, including a pessimistic case from the low end of the interval.",
          "Write a recommendation: result, uncertainty and the decision that follows.",
        ] },
      ],
    },
    {
      id: "the-question",
      heading: "The question",
      kicker: "2",
      layout: "two-col",
      covers: ["Understand", "The question"],
      blocks: [
        { type: "callout", tone: "definition", title: "The scenario", md: "A discount email went to loyal customers last month and cost **4,000**. \"They bought more afterwards. Did it pay off?\" The measurable question: **how many extra orders did the email cause, compared with what would have happened without it, and is the margin on them larger than the cost?** (incrementality, Day 148)" },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "The effect is a gap to a world we cannot see",
            desc: "The treated customers' actual result with the email is observed. What they would have done without the email is not observed; a comparison group stands in for it. The incremental effect is the gap between the actual result and that counterfactual.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "act", label: "treated: with email", sub: "observed", tone: "definition" },
              { id: "cf", label: "same customers, no email", sub: "never observed", tone: "warning", shape: "note" },
              { id: "cg", label: "comparison group", sub: "stands in for it", shape: "db" },
              { id: "eff", label: "incremental effect", sub: "actual - counterfactual", tone: "result", shape: "pill" },
            ],
            edges: [
              { from: "cg", to: "cf", label: "estimates", style: "dashed" },
              { from: "act", to: "eff" },
              { from: "cf", to: "eff" },
            ],
          },
        },
      ],
    },
    {
      id: "weak-comparisons",
      heading: "Weak comparisons",
      kicker: "3",
      layout: "wide",
      covers: ["Weak comparisons"],
      blocks: [
        { type: "comparison", title: "Three comparisons, two biased", rowHeader: "Comparison", columns: [{ title: "The difference also contains" }, { title: "Verdict" }], rows: [
          { label: "Before vs after (treated only)", cells: ["everything else that changed: season, other marketing, prices, a holiday. A general rise is credited to the campaign.", "biased: **trend**"], verdict: "bad" },
          { label: "Treated vs untreated, when treated were chosen", cells: ["who was selected: the most loyal would buy more anyway. Usually the **largest** error, because marketers target likely responders.", "biased: **selection**"], verdict: "bad" },
          { label: "Treated vs random holdout", cells: ["only random noise: both groups have the same mix of customers", "reliable"], verdict: "good" },
        ], note: "No holdout planned? Second best: a comparison group that behaved like the treated group **before** the campaign." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Same campaign, three answers (lesson data)",
            desc: "On the lesson's simulated data the true effect built into the data is 4 points. Before and after on the treated customers shows 6.5 points. Treated against all untreated shows 17.9 points. The random holdout shows 6.0 points after, and the difference in differences 4.7 points.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "camp", label: "email to loyal", sub: "6,391 sent", shape: "pill" },
              { id: "ba", label: "before vs after", sub: "+6.5 pts", tone: "warning" },
              { id: "tu", label: "treated vs untreated", sub: "+17.9 pts", tone: "warning" },
              { id: "ho", label: "holdout + DiD", sub: "+4.7 pts", tone: "result" },
            ],
            edges: [
              { from: "camp", to: "ba", label: "Example 1" },
              { from: "camp", to: "tu", label: "Example 2" },
              { from: "camp", to: "ho", label: "Example 3" },
            ],
            caption: "Values from the lesson's printed outputs (re-run here: identical). The simulation adds 4 points for the email (`0.04 * d[\"sent\"]`) on top of a 2-point trend for everyone.",
          },
        },
      ],
    },
    {
      id: "did",
      heading: "Difference in differences",
      kicker: "4",
      layout: "two-col",
      covers: ["Difference in differences"],
      blocks: [
        { type: "callout", tone: "definition", title: "Difference in differences (DiD)", md: "`effect = (treated after - treated before) - (comparison after - comparison before)`. The comparison group's change estimates the **trend** the treated group would have had; subtracting it removes trend **and** chance differences before the campaign." },
        { type: "example", example: {
          title: "The 2 x 2 table behind DiD (lesson data, loyal customers)",
          lang: "python",
          code: `import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
n = 20000
d = pd.DataFrame({"loyal": rng.random(n) < 0.40})
d["sent"] = d["loyal"] & (rng.random(n) < 0.80)
base = np.where(d["loyal"], 0.20, 0.06)
d["before"] = rng.random(n) < base
d["after"] = rng.random(n) < base + 0.02 + 0.04 * d["sent"]
L = d[d["loyal"]]
rates = L.groupby("sent")[["before", "after"]].mean() * 100
rates["change"] = rates["after"] - rates["before"]
rates.index = ["holdout", "sent"]
print(rates.round(1).to_string())
print("did (points):", round(float(rates.loc["sent", "change"] - rates.loc["holdout", "change"]), 1))`,
          run: "cpython",
          output: { kind: "text", text: "         before  after  change\nholdout    19.4   21.2     1.8\nsent       20.6   27.2     6.5\ndid (points): 4.7" },
          walkthrough: [
            { lines: [4, 10], md: "The lesson's seeded simulation, unchanged." },
            { lines: [11, 12], md: "Loyal customers only; purchase rate in % per group and period." },
            { lines: [13, 13], md: "Each group's before-to-after change." },
            { lines: [14, 16], md: "Label the groups, print the table; DiD: the sent group's change minus the holdout's change (the trend)." },
          ],
        } },
        { type: "margin", md: "Assumption: without the campaign both groups would have changed by the same amount. Plausible when they were alike before; check their earlier history." },
      ],
    },
    {
      id: "uncertainty",
      heading: "Uncertainty",
      kicker: "5",
      layout: "two-col",
      covers: ["Uncertainty"],
      blocks: [
        { type: "steps", items: [
          { title: "Standard error of the difference", md: "`sqrt(p1(1-p1)/n1 + p0(1-p0)/n0)` for rates `p1`, `p0` on groups of size `n1`, `n0`." },
          { title: "Approximate 95% interval", md: "difference ± **1.96** standard errors (Day 148)." },
          { title: "Small holdout = wide interval", md: "often chosen to protect revenue.", tone: "warning" },
          { title: "Interval includes 0 or a losing value?", md: "the evidence is not enough: **extend or repeat** the test; claim neither success nor failure.", tone: "result" },
        ] },
      ],
    },
    {
      id: "roi",
      heading: "The return on investment",
      kicker: "6",
      layout: "two-col",
      covers: ["The return on investment"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "From uplift to incremental ROI",
            desc: "Uplift times the number of treated customers gives incremental orders. Incremental orders times order value times margin gives incremental gross profit. Incremental ROI is gross profit minus cost, divided by cost. Repeat with the low end of the interval for the pessimistic case.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "u", label: "uplift", sub: "central / low / high", tone: "definition" },
              { id: "o", label: "incremental orders", sub: "x treated customers" },
              { id: "p", label: "gross profit", sub: "x value x margin" },
              { id: "r", label: "incremental ROI", sub: "(profit - cost) / cost", tone: "result" },
            ],
            edges: [
              { from: "u", to: "o" },
              { from: "o", to: "p" },
              { from: "p", to: "r" },
            ],
          },
        },
        { type: "comparison", title: "A decision rule (from the lesson)", rowHeader: "If", columns: [{ title: "Then" }], rows: [
          { label: "the pessimistic case still covers the cost", cells: ["continue (scale)"], verdict: "good" },
          { label: "only the central estimate covers it", cells: ["repeat the test"], verdict: "neutral" },
          { label: "even the optimistic case does not", cells: ["stop"], verdict: "bad" },
        ], note: "The ROI leaves out staff time, sales **pulled forward** from next month, and unsubscribes: say so." },
      ],
    },
    {
      id: "recommendation",
      heading: "The recommendation",
      kicker: "7",
      covers: ["The recommendation"],
      blocks: [
        { type: "steps", items: [
          { title: "Finding", md: "\"The email caused about N extra orders per 100 customers (interval A to B).\"" },
          { title: "Evidence and confidence", md: "\"At the stated margin it returned X per 1 spent in the central case and Y in the pessimistic case.\"" },
          { title: "Recommendation and next step", md: "plus what the decision depends on: the margin per order, the size of the future holdout.", tone: "result" },
        ] },
        { type: "margin", md: "Same five parts as Day 153: finding, evidence, confidence, recommendation, next step." },
      ],
    },
    {
      id: "misconception",
      heading: "Why it matters, and the misconception",
      kicker: "8",
      covers: ["Why it matters, and the misconception"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["More data (a bigger \"after\" sample) fixes a biased comparison."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["A million customers in the wrong comparison give a **very precise wrong answer**.", "The comparison group matters more than the sample size; the cheapest good one is a holdout **planned before** the campaign."] }] },
          verdict: "Budgets are large, and campaigns that look successful in a naive comparison often are not.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "two-col",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "python", code: `did = (t_after - t_before) - (c_after - c_before)
se = (pt * (1 - pt) / nt + pc * (1 - pc) / nc) ** 0.5
low, high = uplift - 1.96 * se, uplift + 1.96 * se
roi = (extra_orders * value * margin - cost) / cost`, caption: "From the lesson.", annotations: [
          { line: 1, note: "Treated change minus comparison change." },
          { line: 2, note: "Standard error of a difference of two rates." },
          { line: 3, note: "Approximate 95% interval." },
          { line: 4, note: "Incremental ROI." },
        ] },
        { type: "table", columns: ["Function or formula", "Returns"], rows: [
          ["`df.groupby(\"sent\")[\"after\"].mean()`", "After-period purchase rate by group."],
          ["`(t_after - t_before)`", "Change in the treated group."],
          ["`did`", "Difference-in-differences effect."],
          ["`1.96 * se`", "Half-width of an approximate 95% interval."],
          ["`uplift * n_treated`", "Incremental orders."],
          ["`(profit - cost) / cost`", "Incremental ROI."],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: before and after",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Before and after"],
      blocks: [
        { type: "prose", md: "20,000 seeded customers. The email went to a random 80% of loyal customers; the other 20% of loyal customers were held out. First, the head of marketing's comparison." },
        { type: "code", lang: "python", code: `import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
n = 20000
d = pd.DataFrame({"loyal": rng.random(n) < 0.40})
d["sent"] = d["loyal"] & (rng.random(n) < 0.80)
base = np.where(d["loyal"], 0.20, 0.06)
d["before"] = rng.random(n) < base
d["after"] = rng.random(n) < base + 0.02 + 0.04 * d["sent"]
t = d[d["sent"]]
print("customers sent the email:", len(t))
print("purchase rate before:", round(float(t["before"].mean()) * 100, 1), "%  after:", round(float(t["after"].mean()) * 100, 1), "%")
print("apparent uplift (points):", round(float(t["after"].mean() - t["before"].mean()) * 100, 1))`, caption: "From the lesson.", annotations: [
          { line: 6, note: "40% of customers are loyal." },
          { line: 7, note: "Sent = loyal and a random 80%: the rest of the loyal are the holdout." },
          { line: 8, note: "Loyal buy at 20%, others at 6%." },
          { line: 10, note: "After: +2 points for **everyone** (trend), +4 more if sent (the true effect)." },
          { line: 14, note: "After minus before, treated only." },
        ] },
        { type: "code", lang: "text", code: "customers sent the email: 6391\npurchase rate before: 20.6 %  after: 27.2 %\napparent uplift (points): 6.5", caption: "Output shown in the lesson (re-run here: identical). 6.5, not 6.6: the difference is taken before rounding." },
        { type: "callout", tone: "warning", title: "Credit for the trend", md: "Rates were rising for everyone in this period; Example 3's holdout shows by how much. This number gives the campaign that general trend." },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: selection bias",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 2: Selection bias"],
      blocks: [
        { type: "code", lang: "python", code: `import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
n = 20000
d = pd.DataFrame({"loyal": rng.random(n) < 0.40})
d["sent"] = d["loyal"] & (rng.random(n) < 0.80)
base = np.where(d["loyal"], 0.20, 0.06)
d["before"] = rng.random(n) < base
d["after"] = rng.random(n) < base + 0.02 + 0.04 * d["sent"]
t = d[d["sent"]]
u = d[~d["sent"]]
print("treated after:", round(float(t["after"].mean()) * 100, 1), "%  | not treated after:", round(float(u["after"].mean()) * 100, 1), "%")
print("apparent uplift (points):", round(float(t["after"].mean() - u["after"].mean()) * 100, 1))
print("share of loyal customers: treated", round(float(t["loyal"].mean()), 2), "not treated", round(float(u["loyal"].mean()), 2))`, caption: "Same data (from the lesson).", annotations: [
          { line: 12, note: "Everyone not sent: the loyal holdout **plus** all non-loyal customers." },
          { line: 15, note: "The diagnostic line: how different are the two groups?" },
        ] },
        { type: "code", lang: "text", code: "treated after: 27.2 %  | not treated after: 9.2 %\napparent uplift (points): 17.9\nshare of loyal customers: treated 1.0 not treated 0.12", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "compare",
          left: { title: "Treated", tone: "definition", blocks: [{ type: "prose", md: "100% loyal; buys at 27.2% after." }] },
          right: { title: "Not treated", tone: "warning", blocks: [{ type: "prose", md: "12% loyal; buys at 9.2% after." }] },
          verdict: "The 17.9 points measure loyal vs other customers, not the email.",
        },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: holdout and difference in differences",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: Holdout and difference in differences"],
      blocks: [
        { type: "code", lang: "python", code: `import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
n = 20000
d = pd.DataFrame({"loyal": rng.random(n) < 0.40})
d["sent"] = d["loyal"] & (rng.random(n) < 0.80)
base = np.where(d["loyal"], 0.20, 0.06)
d["before"] = rng.random(n) < base
d["after"] = rng.random(n) < base + 0.02 + 0.04 * d["sent"]
L = d[d["loyal"]]
t, c = L[L["sent"]], L[~L["sent"]]
pt, pc = float(t["after"].mean()), float(c["after"].mean())
se = (pt * (1 - pt) / len(t) + pc * (1 - pc) / len(c)) ** 0.5
uplift = pt - pc
print("treated:", len(t), "holdout:", len(c))
print("rate before: sent", round(float(t["before"].mean()) * 100, 1), "% | holdout", round(float(c["before"].mean()) * 100, 1), "%")
print("uplift after (points):", round(uplift * 100, 1), "| 95% interval:", round((uplift - 1.96 * se) * 100, 1), "to", round((uplift + 1.96 * se) * 100, 1))
did = (float(t["after"].mean()) - float(t["before"].mean())) - (float(c["after"].mean()) - float(c["before"].mean()))
print("difference in differences (points):", round(did * 100, 1))
print("trend in the holdout (points):", round(float(c["after"].mean() - c["before"].mean()) * 100, 1))`, caption: "Loyal customers only: sent vs the random holdout (from the lesson).", annotations: [
          { line: 11, note: "Restrict to the eligible (loyal) customers." },
          { line: 12, note: "Sent vs randomly held out." },
          { line: 14, note: "Standard error of the difference in after-rates." },
          { line: 18, note: "Simple after-period uplift with its 95% interval." },
          { line: 19, note: "DiD also removes the chance gap before the campaign." },
        ] },
        { type: "code", lang: "text", code: "treated: 6391 holdout: 1638\nrate before: sent 20.6 % | holdout 19.4 %\nuplift after (points): 6.0 | 95% interval: 3.7 to 8.2\ndifference in differences (points): 4.7\ntrend in the holdout (points): 1.8", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "bullets", style: "arrow", items: [
          "Holdout trend **1.8 points**: the general rise Example 1 credited to the email.",
          "Sent group started **1.2 points higher** by chance (20.6 vs 19.4): the simple 6.0 is a little too large; DiD **4.7** corrects it.",
          "Interval **3.7 to 8.2**: nearly five points wide even with 6,391 treated, because the holdout has only 1,638.",
        ] },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: incremental ROI and the recommendation",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 4: Incremental ROI and the recommendation"],
      blocks: [
        { type: "code", lang: "python", code: `import numpy as np
import pandas as pd

rng = np.random.default_rng(7)
n = 20000
d = pd.DataFrame({"loyal": rng.random(n) < 0.40})
d["sent"] = d["loyal"] & (rng.random(n) < 0.80)
base = np.where(d["loyal"], 0.20, 0.06)
d["before"] = rng.random(n) < base
d["after"] = rng.random(n) < base + 0.02 + 0.04 * d["sent"]
L = d[d["loyal"]]
t, c = L[L["sent"]], L[~L["sent"]]
pt, pc = float(t["after"].mean()), float(c["after"].mean())
se = (pt * (1 - pt) / len(t) + pc * (1 - pc) / len(c)) ** 0.5
did = (pt - float(t["before"].mean())) - (pc - float(c["before"].mean()))
cost, value, margin = 4000.0, 60.0, 0.35
for label, u in (("central", did), ("pessimistic", did - 1.96 * se), ("optimistic", did + 1.96 * se)):
    extra = u * len(t)
    roi = (extra * value * margin - cost) / cost
    print(f"{label:12} uplift {u * 100:5.1f} pts  extra orders {extra:6.0f}  incremental ROI {roi:6.2f}")
print()
print("Finding: the email raised the purchase rate by about", round(did * 100, 1), "points among loyal customers.")
print("Confidence: the interval is wide; the pessimistic case loses money.")
print("Recommendation: run it again with a larger holdout before scaling, and compare margin per order.")`, caption: "Cost 4,000, order value 60, margin 35% (from the lesson).", annotations: [
          { line: 15, note: "Central case: the DiD estimate." },
          { line: 17, note: "Pessimistic and optimistic: ± the interval half-width from Example 3." },
          { line: 18, note: "Incremental orders = uplift x treated customers." },
          { line: 19, note: "Incremental ROI." },
          { line: 22, note: "The recommendation, printed from the evidence." },
        ] },
        { type: "code", lang: "text", code: "central      uplift   4.7 pts  extra orders    300  incremental ROI   0.57\npessimistic  uplift   2.4 pts  extra orders    156  incremental ROI  -0.18\noptimistic   uplift   7.0 pts  extra orders    444  incremental ROI   1.33\n\nFinding: the email raised the purchase rate by about 4.7 points among loyal customers.\nConfidence: the interval is wide; the pessimistic case loses money.\nRecommendation: run it again with a larger holdout before scaling, and compare margin per order.", caption: "Output shown in the lesson (re-run here: identical)." },
        { type: "dataframe", name: "three cases", columns: ["uplift_pts", "extra_orders", "roi"], index: ["pessimistic", "central", "optimistic"], rows: [[2.4, 156, -0.18], [4.7, 300, 0.57], [7.0, 444, 1.33]], highlight: { rows: [0], tone: "warning" }, caption: "Central pays for the campaign; optimistic more than doubles the money; pessimistic loses about a fifth of the cost. Rule: only the central case covers the cost, so **repeat with a larger holdout** (it narrows the interval) before scaling. The interval is approximate: the width of the simple after-comparison centred on DiD (lesson output)." },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "14",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Incrementality at work", columns: [{ title: "How" }], rows: [
          { label: "Campaign evaluation", cells: ["report holdout uplift, not raw response; finance accepts it because it is net of what would have happened anyway"] },
          { label: "Test design", cells: ["Example 3's interval for a 1,600-customer holdout tells the team how large the next holdout must be"] },
          { label: "Retail promotions", cells: ["promotion stores vs similar stores without it, before and after: DiD"] },
          { label: "Product changes", cells: ["a new checkout page shown to a random half of visitors"] },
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
          "Targeted offer vs customers who did not get it: the groups differ before the campaign. Use a holdout.",
          "Before vs after gives the campaign the general trend. Subtract a comparison group's change.",
          "A central estimate without an interval: the reader cannot see whether the campaign could be losing money.",
          "A bigger sample does not cure bias: precise but wrong.",
          "ROI without staff costs and pulled-forward sales. State what the ROI excludes.",
        ] },
        { type: "glossary", items: [
          { term: "DiD", md: "`did = (t_after - t_before) - (c_after - c_before)`" },
          { term: "interval", md: "uplift ± 1.96 x standard error of the difference" },
          { term: "incremental ROI", md: "`(uplift x n x value x margin - cost) / cost`" },
          { term: "decision", md: "scale if the pessimistic ROI is above zero; repeat if only the central one is" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 156 preview",
      kicker: "16",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Table with `sent`, `loyal`, before and after purchase flags" },
          { title: "Compute three comparisons", md: "before vs after, treated vs untreated, holdout; then DiD." },
          { title: "Check yourself", md: "before/after and treated/untreated are clearly larger than the holdout uplift; explain why in one sentence each.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 156 (business case write-up)", md: "Re-read your Day 153 and Day 154 recommendations; underline the finding, evidence, confidence, recommendation and next step in each." },
      ],
    },
  ],
  takeaways: [
    "Measure the extra sales caused by the campaign, net of cost, against a comparison group.",
    "Before-and-after includes the trend; treated vs untreated includes selection bias.",
    "A random holdout is fair; difference in differences removes trend and chance gaps.",
    "Report the interval, and the incremental ROI in a pessimistic case too.",
    "Scale, repeat or stop according to the evidence and its uncertainty.",
  ],
});
