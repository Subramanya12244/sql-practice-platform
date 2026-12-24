import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Source fenced code blocks of content/daily/days/a168.md, verbatim and in file order (index = position in the lesson). */
const SRC: string[] = [
  /* 0 */ "=VLOOKUP(E2, $A$2:$C$13, 3, FALSE)\n=XLOOKUP(E2, $A$2:$A$13, $C$2:$C$13, \"Not found\")\n=INDEX($C$2:$C$13, MATCH(E2, $A$2:$A$13, 0))\n=SUMIFS(D:D, B:B, \"UK\", C:C, \"Furniture\")\n=COUNTIFS(B:B, \"UK\", D:D, \">500\")",
  /* 1 */ "Total Revenue = SUMX ( Sales, Sales[quantity] * Sales[unit_price] )\nRevenue UK = CALCULATE ( [Total Revenue], Customers[country] = \"UK\" )\nRevenue % of All = DIVIDE ( [Total Revenue], CALCULATE ( [Total Revenue], ALL ( Customers ) ) )\nAverage Order Value = DIVIDE ( [Total Revenue], DISTINCTCOUNT ( Sales[order_id] ) )\nRevenue YTD = TOTALYTD ( [Total Revenue], 'Calendar'[date] )",
  /* 2 */ "import pandas as pd\n\nreps = pd.DataFrame({\"rep\": [\"Ana\", \"Ben\", \"Cho\", \"Dev\", \"Eli\"], \"sales\": [9800, 10000, 24999, 51000, 30250]})\ntiers = pd.DataFrame({\"min_sales\": [0, 10000, 25000, 50000], \"rate\": [0.00, 0.02, 0.04, 0.06]})\nout = pd.merge_asof(reps.sort_values(\"sales\"), tiers, left_on=\"sales\", right_on=\"min_sales\").sort_values(\"rep\")\nout[\"commission\"] = (out[\"sales\"] * out[\"rate\"]).round(2)\nprint(out[[\"rep\", \"sales\", \"rate\", \"commission\"]].to_string(index=False))\n\nlookup = pd.DataFrame({\"rep\": [\"Ana\", \"Zoe\"]}).merge(reps, on=\"rep\", how=\"left\")\nprint(\"exact lookup misses:\", int(lookup[\"sales\"].isna().sum()), \"of\", len(lookup))",
  /* 3 */ "rep  sales  rate  commission\nAna   9800  0.00        0.00\nBen  10000  0.02      200.00\nCho  24999  0.02      499.98\nDev  51000  0.06     3060.00\nEli  30250  0.04     1210.00\nexact lookup misses: 1 of 2",
  /* 4 */ "import numpy as np\nimport pandas as pd\n\n\ndef make_model():\n    rng = np.random.default_rng(7)\n    customers = pd.DataFrame({\n        \"customer_id\": np.arange(1, 41),\n        \"customer_name\": [f\"Customer {i:02d}\" for i in range(1, 41)],\n        \"country\": rng.choice([\"UK\", \"Germany\", \"France\", \"Spain\"], size=40),\n        \"segment\": rng.choice([\"Consumer\", \"Corporate\", \"Small Business\"], size=40, p=[0.5, 0.3, 0.2]),\n    })\n    names = [\"Desk\", \"Chair\", \"Bookcase\", \"Laptop\", \"Monitor\", \"Phone\", \"Notebook\", \"Pen Set\", \"Stapler\", \"Printer\", \"Lamp\", \"Cabinet\"]\n    categories = [\"Furniture\", \"Furniture\", \"Furniture\", \"Technology\", \"Technology\", \"Technology\",\n                  \"Office Supplies\", \"Office Supplies\", \"Office Supplies\", \"Technology\", \"Furniture\", \"Furniture\"]\n    products = pd.DataFrame({\n        \"product_id\": np.arange(1, 13),\n        \"product_name\": names,\n        \"category\": categories,\n        \"unit_cost\": rng.integers(5, 120, size=12),\n    })\n    sales = pd.DataFrame({\n        \"order_id\": np.arange(1001, 1401),\n        \"order_date\": pd.Timestamp(\"2025-01-01\") + pd.to_timedelta(rng.integers(0, 365, 400), unit=\"D\"),\n        \"customer_id\": rng.integers(1, 41, 400),\n        \"product_id\": rng.integers(1, 13, 400),\n        \"quantity\": rng.integers(1, 8, 400),\n    })\n    cost = products.set_index(\"product_id\")[\"unit_cost\"]\n    sales[\"unit_price\"] = (cost[sales[\"product_id\"]].to_numpy() * (1.3 + 0.5 * rng.random(400))).round(2)\n    sales = sales.sort_values([\"order_date\", \"order_id\"]).reset_index(drop=True)\n    dates = pd.date_range(\"2025-01-01\", \"2025-12-31\", freq=\"D\")\n    calendar = pd.DataFrame({\n        \"date\": dates,\n        \"year\": dates.year,\n        \"quarter\": dates.quarter,\n        \"month_number\": dates.month,\n        \"month_name\": dates.strftime(\"%B\"),\n    })\n    return sales, customers, products, calendar\n\n\ndef revenue_table():\n    sales, customers, products, calendar = make_model()\n    sales = sales.assign(revenue=sales[\"quantity\"] * sales[\"unit_price\"])\n    return sales.merge(customers, on=\"customer_id\").merge(products, on=\"product_id\").merge(calendar, left_on=\"order_date\", right_on=\"date\")\n\n\nt = revenue_table()\nmask = (t[\"country\"] == \"UK\") & (t[\"category\"] == \"Furniture\")\nprint(\"SUMIFS:\", round(float(t.loc[mask, \"revenue\"].sum()), 2))\nbig = mask & (t[\"revenue\"] > 500)\nprint(\"COUNTIFS:\", int(big.sum()), \"| AVERAGEIFS:\", round(float(t.loc[big, \"revenue\"].mean()), 2))\npivot = t.pivot_table(index=\"country\", columns=\"category\", values=\"revenue\", aggfunc=\"sum\", margins=True, margins_name=\"Total\")\nprint(\"pivot grand total equals SUM:\", round(float(pivot.loc[\"Total\", \"Total\"]), 2) == round(float(t[\"revenue\"].sum()), 2))\nprint(\"UK Furniture cell equals SUMIFS:\", round(float(pivot.loc[\"UK\", \"Furniture\"]), 2) == round(float(t.loc[mask, \"revenue\"].sum()), 2))",
  /* 5 */ "SUMIFS: 6326.99\nCOUNTIFS: 1 | AVERAGEIFS: 790.5\npivot grand total equals SUM: True\nUK Furniture cell equals SUMIFS: True",
  /* 6 */ "import numpy as np\nimport pandas as pd\n\n\ndef make_model():\n    rng = np.random.default_rng(7)\n    customers = pd.DataFrame({\n        \"customer_id\": np.arange(1, 41),\n        \"customer_name\": [f\"Customer {i:02d}\" for i in range(1, 41)],\n        \"country\": rng.choice([\"UK\", \"Germany\", \"France\", \"Spain\"], size=40),\n        \"segment\": rng.choice([\"Consumer\", \"Corporate\", \"Small Business\"], size=40, p=[0.5, 0.3, 0.2]),\n    })\n    names = [\"Desk\", \"Chair\", \"Bookcase\", \"Laptop\", \"Monitor\", \"Phone\", \"Notebook\", \"Pen Set\", \"Stapler\", \"Printer\", \"Lamp\", \"Cabinet\"]\n    categories = [\"Furniture\", \"Furniture\", \"Furniture\", \"Technology\", \"Technology\", \"Technology\",\n                  \"Office Supplies\", \"Office Supplies\", \"Office Supplies\", \"Technology\", \"Furniture\", \"Furniture\"]\n    products = pd.DataFrame({\n        \"product_id\": np.arange(1, 13),\n        \"product_name\": names,\n        \"category\": categories,\n        \"unit_cost\": rng.integers(5, 120, size=12),\n    })\n    sales = pd.DataFrame({\n        \"order_id\": np.arange(1001, 1401),\n        \"order_date\": pd.Timestamp(\"2025-01-01\") + pd.to_timedelta(rng.integers(0, 365, 400), unit=\"D\"),\n        \"customer_id\": rng.integers(1, 41, 400),\n        \"product_id\": rng.integers(1, 13, 400),\n        \"quantity\": rng.integers(1, 8, 400),\n    })\n    cost = products.set_index(\"product_id\")[\"unit_cost\"]\n    sales[\"unit_price\"] = (cost[sales[\"product_id\"]].to_numpy() * (1.3 + 0.5 * rng.random(400))).round(2)\n    sales = sales.sort_values([\"order_date\", \"order_id\"]).reset_index(drop=True)\n    dates = pd.date_range(\"2025-01-01\", \"2025-12-31\", freq=\"D\")\n    calendar = pd.DataFrame({\n        \"date\": dates,\n        \"year\": dates.year,\n        \"quarter\": dates.quarter,\n        \"month_number\": dates.month,\n        \"month_name\": dates.strftime(\"%B\"),\n    })\n    return sales, customers, products, calendar\n\n\ndef revenue_table():\n    sales, customers, products, calendar = make_model()\n    sales = sales.assign(revenue=sales[\"quantity\"] * sales[\"unit_price\"])\n    return sales.merge(customers, on=\"customer_id\").merge(products, on=\"product_id\").merge(calendar, left_on=\"order_date\", right_on=\"date\")\n\n\nt = revenue_table()\nby_cat = t.groupby(\"category\")[\"revenue\"].sum().sort_values(ascending=False)\nshare = (by_cat / by_cat.sum() * 100).round(1)\nprint(pd.DataFrame({\"revenue\": by_cat.round(0), \"share %\": share}).to_string())\nprint(\"top two:\", list(by_cat.index[:2]), \"| together\", round(float(share.iloc[:2].sum()), 1), \"%\")\nprint(\"shares add to 100:\", round(float(share.sum()), 1))",
  /* 7 */ "                 revenue  share %\ncategory                         \nTechnology       70536.0     44.4\nFurniture        51618.0     32.5\nOffice Supplies  36669.0     23.1\ntop two: ['Technology', 'Furniture'] | together 76.9 %\nshares add to 100: 100.0",
  /* 8 */ "import numpy as np\nimport pandas as pd\n\n\ndef make_model():\n    rng = np.random.default_rng(7)\n    customers = pd.DataFrame({\n        \"customer_id\": np.arange(1, 41),\n        \"customer_name\": [f\"Customer {i:02d}\" for i in range(1, 41)],\n        \"country\": rng.choice([\"UK\", \"Germany\", \"France\", \"Spain\"], size=40),\n        \"segment\": rng.choice([\"Consumer\", \"Corporate\", \"Small Business\"], size=40, p=[0.5, 0.3, 0.2]),\n    })\n    names = [\"Desk\", \"Chair\", \"Bookcase\", \"Laptop\", \"Monitor\", \"Phone\", \"Notebook\", \"Pen Set\", \"Stapler\", \"Printer\", \"Lamp\", \"Cabinet\"]\n    categories = [\"Furniture\", \"Furniture\", \"Furniture\", \"Technology\", \"Technology\", \"Technology\",\n                  \"Office Supplies\", \"Office Supplies\", \"Office Supplies\", \"Technology\", \"Furniture\", \"Furniture\"]\n    products = pd.DataFrame({\n        \"product_id\": np.arange(1, 13),\n        \"product_name\": names,\n        \"category\": categories,\n        \"unit_cost\": rng.integers(5, 120, size=12),\n    })\n    sales = pd.DataFrame({\n        \"order_id\": np.arange(1001, 1401),\n        \"order_date\": pd.Timestamp(\"2025-01-01\") + pd.to_timedelta(rng.integers(0, 365, 400), unit=\"D\"),\n        \"customer_id\": rng.integers(1, 41, 400),\n        \"product_id\": rng.integers(1, 13, 400),\n        \"quantity\": rng.integers(1, 8, 400),\n    })\n    cost = products.set_index(\"product_id\")[\"unit_cost\"]\n    sales[\"unit_price\"] = (cost[sales[\"product_id\"]].to_numpy() * (1.3 + 0.5 * rng.random(400))).round(2)\n    sales = sales.sort_values([\"order_date\", \"order_id\"]).reset_index(drop=True)\n    dates = pd.date_range(\"2025-01-01\", \"2025-12-31\", freq=\"D\")\n    calendar = pd.DataFrame({\n        \"date\": dates,\n        \"year\": dates.year,\n        \"quarter\": dates.quarter,\n        \"month_number\": dates.month,\n        \"month_name\": dates.strftime(\"%B\"),\n    })\n    return sales, customers, products, calendar\n\n\ndef revenue_table():\n    sales, customers, products, calendar = make_model()\n    sales = sales.assign(revenue=sales[\"quantity\"] * sales[\"unit_price\"])\n    return sales.merge(customers, on=\"customer_id\").merge(products, on=\"product_id\").merge(calendar, left_on=\"order_date\", right_on=\"date\")\n\n\nt = revenue_table()\ntotal = float(t[\"revenue\"].sum())\nuk = float(t.loc[t[\"country\"] == \"UK\", \"revenue\"].sum())\nprint(\"Total Revenue:\", round(total, 2))\nprint(\"Revenue UK:\", round(uk, 2))\nprint(\"Revenue % of All (UK):\", round(uk / total * 100, 1))\nprint(\"Average Order Value:\", round(total / t[\"order_id\"].nunique(), 2))\nby_country = (t.groupby(\"country\")[\"revenue\"].sum() / total * 100).round(1)\nprint(\"% of All by country:\", by_country.to_dict())",
  /* 9 */ "Total Revenue: 158823.32\nRevenue UK: 20141.37\nRevenue % of All (UK): 12.7\nAverage Order Value: 397.06\n% of All by country: {'France': 29.4, 'Germany': 25.1, 'Spain': 32.9, 'UK': 12.7}",
  /* 10 */ "import numpy as np\nimport pandas as pd\n\n\ndef make_model():\n    rng = np.random.default_rng(7)\n    customers = pd.DataFrame({\n        \"customer_id\": np.arange(1, 41),\n        \"customer_name\": [f\"Customer {i:02d}\" for i in range(1, 41)],\n        \"country\": rng.choice([\"UK\", \"Germany\", \"France\", \"Spain\"], size=40),\n        \"segment\": rng.choice([\"Consumer\", \"Corporate\", \"Small Business\"], size=40, p=[0.5, 0.3, 0.2]),\n    })\n    names = [\"Desk\", \"Chair\", \"Bookcase\", \"Laptop\", \"Monitor\", \"Phone\", \"Notebook\", \"Pen Set\", \"Stapler\", \"Printer\", \"Lamp\", \"Cabinet\"]\n    categories = [\"Furniture\", \"Furniture\", \"Furniture\", \"Technology\", \"Technology\", \"Technology\",\n                  \"Office Supplies\", \"Office Supplies\", \"Office Supplies\", \"Technology\", \"Furniture\", \"Furniture\"]\n    products = pd.DataFrame({\n        \"product_id\": np.arange(1, 13),\n        \"product_name\": names,\n        \"category\": categories,\n        \"unit_cost\": rng.integers(5, 120, size=12),\n    })\n    sales = pd.DataFrame({\n        \"order_id\": np.arange(1001, 1401),\n        \"order_date\": pd.Timestamp(\"2025-01-01\") + pd.to_timedelta(rng.integers(0, 365, 400), unit=\"D\"),\n        \"customer_id\": rng.integers(1, 41, 400),\n        \"product_id\": rng.integers(1, 13, 400),\n        \"quantity\": rng.integers(1, 8, 400),\n    })\n    cost = products.set_index(\"product_id\")[\"unit_cost\"]\n    sales[\"unit_price\"] = (cost[sales[\"product_id\"]].to_numpy() * (1.3 + 0.5 * rng.random(400))).round(2)\n    sales = sales.sort_values([\"order_date\", \"order_id\"]).reset_index(drop=True)\n    dates = pd.date_range(\"2025-01-01\", \"2025-12-31\", freq=\"D\")\n    calendar = pd.DataFrame({\n        \"date\": dates,\n        \"year\": dates.year,\n        \"quarter\": dates.quarter,\n        \"month_number\": dates.month,\n        \"month_name\": dates.strftime(\"%B\"),\n    })\n    return sales, customers, products, calendar\n\n\ndef revenue_table():\n    sales, customers, products, calendar = make_model()\n    sales = sales.assign(revenue=sales[\"quantity\"] * sales[\"unit_price\"])\n    return sales.merge(customers, on=\"customer_id\").merge(products, on=\"product_id\").merge(calendar, left_on=\"order_date\", right_on=\"date\")\n\n\nt = revenue_table()\nmonthly = t.groupby([\"year\", \"month_number\"])[\"revenue\"].sum().round(2)\nytd = monthly.groupby(level=\"year\").cumsum().round(2)\nprint(pd.DataFrame({\"revenue\": monthly, \"ytd\": ytd}).head(4).to_string())\nprint(\"December YTD equals the year:\", float(ytd.iloc[-1]) == round(float(t[\"revenue\"].sum()), 2))",
  /* 11 */ "                    revenue       ytd\nyear month_number                    \n2025 1             11538.37  11538.37\n     2             16013.99  27552.36\n     3             14954.58  42506.94\n     4             11121.99  53628.93\nDecember YTD equals the year: True",
  /* 12 */ "import numpy as np\nimport pandas as pd\n\n\ndef make_model():\n    rng = np.random.default_rng(7)\n    customers = pd.DataFrame({\n        \"customer_id\": np.arange(1, 41),\n        \"customer_name\": [f\"Customer {i:02d}\" for i in range(1, 41)],\n        \"country\": rng.choice([\"UK\", \"Germany\", \"France\", \"Spain\"], size=40),\n        \"segment\": rng.choice([\"Consumer\", \"Corporate\", \"Small Business\"], size=40, p=[0.5, 0.3, 0.2]),\n    })\n    names = [\"Desk\", \"Chair\", \"Bookcase\", \"Laptop\", \"Monitor\", \"Phone\", \"Notebook\", \"Pen Set\", \"Stapler\", \"Printer\", \"Lamp\", \"Cabinet\"]\n    categories = [\"Furniture\", \"Furniture\", \"Furniture\", \"Technology\", \"Technology\", \"Technology\",\n                  \"Office Supplies\", \"Office Supplies\", \"Office Supplies\", \"Technology\", \"Furniture\", \"Furniture\"]\n    products = pd.DataFrame({\n        \"product_id\": np.arange(1, 13),\n        \"product_name\": names,\n        \"category\": categories,\n        \"unit_cost\": rng.integers(5, 120, size=12),\n    })\n    sales = pd.DataFrame({\n        \"order_id\": np.arange(1001, 1401),\n        \"order_date\": pd.Timestamp(\"2025-01-01\") + pd.to_timedelta(rng.integers(0, 365, 400), unit=\"D\"),\n        \"customer_id\": rng.integers(1, 41, 400),\n        \"product_id\": rng.integers(1, 13, 400),\n        \"quantity\": rng.integers(1, 8, 400),\n    })\n    cost = products.set_index(\"product_id\")[\"unit_cost\"]\n    sales[\"unit_price\"] = (cost[sales[\"product_id\"]].to_numpy() * (1.3 + 0.5 * rng.random(400))).round(2)\n    sales = sales.sort_values([\"order_date\", \"order_id\"]).reset_index(drop=True)\n    dates = pd.date_range(\"2025-01-01\", \"2025-12-31\", freq=\"D\")\n    calendar = pd.DataFrame({\n        \"date\": dates,\n        \"year\": dates.year,\n        \"quarter\": dates.quarter,\n        \"month_number\": dates.month,\n        \"month_name\": dates.strftime(\"%B\"),\n    })\n    return sales, customers, products, calendar\n\n\ndef revenue_table():\n    sales, customers, products, calendar = make_model()\n    sales = sales.assign(revenue=sales[\"quantity\"] * sales[\"unit_price\"])\n    return sales.merge(customers, on=\"customer_id\").merge(products, on=\"product_id\").merge(calendar, left_on=\"order_date\", right_on=\"date\")\n\n\nsales, customers, products, calendar = make_model()\nsales = sales.assign(revenue=sales[\"quantity\"] * sales[\"unit_price\"])\nbroken = sales.copy()\nbroken.loc[[0, 1, 2], \"customer_id\"] = 999\nknown = broken.merge(customers, on=\"customer_id\")\ngap = float(broken[\"revenue\"].sum()) - float(known[\"revenue\"].sum())\norphans = broken.loc[~broken[\"customer_id\"].isin(customers[\"customer_id\"])]\nprint(\"card total:\", round(float(broken[\"revenue\"].sum()), 2), \"| sum of countries:\", round(float(known[\"revenue\"].sum()), 2))\nprint(\"orphan rows:\", len(orphans), \"| their revenue:\", round(float(orphans[\"revenue\"].sum()), 2), \"| gap:\", round(gap, 2))\nprint(\"gap fully explained:\", round(gap, 2) == round(float(orphans[\"revenue\"].sum()), 2))",
  /* 13 */ "card total: 158823.32 | sum of countries: 157798.71\norphan rows: 3 | their revenue: 1024.61 | gap: 1024.61\ngap fully explained: True",
];

/** Examples 3 to 6 repeat lines 1 to 48 of Example 2 (imports, make_model, revenue_table) unchanged; their own code starts at line 49. */
const tail = (i: number) => SRC[i].split("\n").slice(48).join("\n");

/** Handwritten counterpart of content/daily/days/a168.md (Daily analyst day 168). */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "day:a168",
  sourceHash: "7d3c2cacab33",
  title: "Day 168: Excel and Power BI interview practice: lookups, SUMIFS, DAX measures and model questions",
  summary: "Answer Excel and Power BI interview questions with the formula, the reason and the risk: exact versus approximate lookups (VLOOKUP, XLOOKUP, INDEX/MATCH), SUMIFS and PivotTables that reconcile with SUM, measures, CALCULATE and filter context, percent of total with ALL, year to date, and the checklist for two visuals that disagree, with every number reproduced in pandas first.",
  author: "TA09",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HTA09", notes: [
    "Content: a168.md read side by side. The 6 printed `python run` blocks re-run (match); excerpts L49-54/57/53/58 of the repeated make_model blocks checked line by line. Excel formulas and DAX cannot be run: checked against documented semantics (VLOOKUP omitted/TRUE = approximate on sorted first column; XLOOKUP exact by default; MATCH 0 exact; CALCULATE boolean filter replaces the filter on that column; ALL removes filters; DIVIDE returns blank on zero; TOTALYTD needs a date table) and shown as not executed. merge_asof transform order (Ana, Ben, Cho, Eli, Dev) is the pre-sort order, correct; ER dtypes from make_model.",
    "Visual (text evidence only, no screenshots): static check drawn 10, broken/longLines/crowded all empty; PDF 19 pages, no missing headings or code lines, no out-of-page text, overlaps or blank pages; diagram specs read against the code (edge direction, node labels, tones).",
    "DOM: lead scan qa/tn/daily-analyst-09-visual-{desktop,mobile}.json (2026-12-24, 1280 and 390 px, light and dark): status 200, overflow 0, switcher 1, 20 sections, 11 SVGs with none empty, clipped or overlapping, one h1 with no heading skips, no contrast failures, no console errors."
  ] },
  sections: [
    {
      id: "what-you-will-learn",
      heading: "What you will learn",
      kicker: "1",
      covers: ["Objectives"],
      blocks: [
        { type: "bullets", style: "check", items: [
          "Answer the standard **Excel** questions (lookups, conditional sums, PivotTables) with a formula, a one-sentence reason and a check.",
          "Answer the standard **Power BI** questions (measures, `CALCULATE`, filter context, model design) with the DAX text and its logic.",
          "**Reproduce every number** with pandas, so you can say what the result should be before you show it.",
          "Structure a spoken answer in three parts: **what** it does, **why** that choice, what could go **wrong**.",
        ] },
      ],
    },
    {
      id: "what-they-ask",
      heading: "What these interviews ask",
      kicker: "2",
      layout: "wide",
      covers: ["Understand", "What these interviews ask"],
      blocks: [
        { type: "prose", md: "Usually practical: share a screen and build a lookup or a PivotTable in ten minutes, or explain a formula from a take-home task. The questions cluster in four groups." },
        { type: "mindmap", center: "Excel + Power BI interview", branches: [
          { label: "Lookups", tone: "definition", children: ["VLOOKUP, XLOOKUP, INDEX/MATCH", "exact vs approximate", "missing key"] },
          { label: "Conditional summaries", tone: "definition", children: ["SUMIFS, COUNTIFS, AVERAGEIFS", "the same in a PivotTable"] },
          { label: "DAX and measures", tone: "advanced", children: ["measure vs calculated column", "CALCULATE, filter context", "% of total, YTD"] },
          { label: "Model design", tone: "advanced", children: ["star schema", "cardinality, direction", "date table", "two visuals, two totals"] },
        ], caption: "In every group a good answer has the **formula**, the **reason** you chose it over the alternative, and the **failure** you would check for." },
      ],
    },
    {
      id: "lookups",
      heading: "Lookups",
      kicker: "3",
      layout: "wide",
      covers: ["Lookups"],
      blocks: [
        { type: "comparison", title: "Three lookup functions", columns: [{ title: "VLOOKUP" }, { title: "XLOOKUP" }, { title: "INDEX / MATCH" }], rows: [
          { label: "Form", cells: ["`VLOOKUP(value, table, col_number, FALSE)`", "`XLOOKUP(value, lookup_array, return_array, \"Not found\")`", "`INDEX(return_range, MATCH(value, lookup_range, 0))`"] },
          { label: "Default match", cells: ["`TRUE`/omitted = **approximate**", "exact", "`0` = exact"] },
          { label: "Looks left", cells: ["no: first column only", "yes", "yes"] },
          { label: "Inserted column", cells: ["**breaks** the column number", "safe", "safe"] },
          { label: "Missing key", cells: ["`#N/A`", "built-in message", "`#N/A`"] },
          { label: "Where", cells: ["every version", "newer versions", "every version"] },
        ] },
        {
          type: "compare",
          left: { title: "Exact match (FALSE)", tone: "definition", blocks: [{ type: "prose", md: "Find this key or fail. pandas twin: a left `merge`; a missing key gives `NaN` (Excel `#N/A`)." }] },
          right: { title: "Approximate match (TRUE)", tone: "advanced", blocks: [{ type: "prose", md: "The **largest value <= the lookup value**; the first column must be **sorted ascending**. Right for tiers (commission by sales band). pandas twin: `pd.merge_asof` on sorted keys." }] },
        },
      ],
    },
    {
      id: "sumifs-pivots",
      heading: "Conditional sums and PivotTables",
      kicker: "4",
      layout: "two-col",
      covers: ["Conditional sums and PivotTables"],
      blocks: [
        { type: "glossary", items: [
          { term: "SUMIFS(sum_range, criteria_range1, criteria1, ...)", md: "adds the values meeting **all** criteria" },
          { term: "COUNTIFS / AVERAGEIFS", md: "count / average them" },
          { term: "PivotTable", md: "the same question for every combination at once; values can show as % of grand total, row or column" },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "How would you check the PivotTable?",
            desc: "Compare the PivotTable's grand total with a plain SUM of the source column, and one cell with a SUMIFS on the same criteria. Both must agree. If the pivot counts instead of sums, the column contains text or blanks, which default the value field to Count.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "pv", label: "PivotTable", shape: "db" },
              { id: "gt", label: "grand total", sub: "= SUM(source)?", tone: "definition" },
              { id: "cell", label: "one cell", sub: "= SUMIFS(...)?", tone: "definition" },
              { id: "cnt", label: "shows Count?", sub: "text or blanks", tone: "warning" },
            ],
            edges: [
              { from: "pv", to: "gt" },
              { from: "pv", to: "cell" },
              { from: "pv", to: "cnt", style: "dashed" },
            ],
            caption: "The two usual follow-up questions. Example 2 runs both checks.",
          },
        },
      ],
    },
    {
      id: "measures",
      heading: "Measures, CALCULATE and filter context",
      kicker: "5",
      layout: "wide",
      covers: ["Measures, CALCULATE and filter context"],
      blocks: [
        { type: "comparison", title: "Measure or calculated column?", columns: [{ title: "Measure" }, { title: "Calculated column" }], rows: [
          { label: "Computed", cells: ["at **report time**, for whatever is filtered", "**row by row at refresh**, stored in the table"] },
          { label: "Example", cells: ["`Total Revenue = SUMX(Sales, Sales[quantity] * Sales[unit_price])`", "a per-row value kept in `Sales`"] },
        ] },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "CALCULATE modifies the filter context",
            desc: "A matrix cell for France has the filter context country = France plus any slicer. Total Revenue evaluates in that context. Revenue UK uses CALCULATE with Customers[country] = UK, which replaces the France filter on that column, so the cell shows UK revenue. CALCULATE with ALL(Customers) removes the customer filters and gives the grand total, the denominator for percent of all.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ctx", label: "cell: country = France", sub: "+ slicers", shape: "pill" },
              { id: "tot", label: "[Total Revenue]", sub: "France revenue" },
              { id: "uk", label: "CALCULATE(..., UK)", sub: "France replaced", tone: "definition" },
              { id: "all", label: "CALCULATE(..., ALL)", sub: "filters removed", tone: "advanced" },
              { id: "pct", label: "DIVIDE(France, all)", sub: "% of all", tone: "result" },
            ],
            edges: [
              { from: "ctx", to: "tot", label: "as is" },
              { from: "ctx", to: "uk", label: "replace filter" },
              { from: "ctx", to: "all", label: "remove filters" },
              { from: "tot", to: "pct", label: "numerator" },
              { from: "all", to: "pct", label: "denominator" },
            ],
          },
        },
        { type: "bullets", style: "arrow", items: [
          "**Filter context**: the filters in force for one cell of a visual (axis value, slicer, matrix row).",
          "`DIVIDE` returns a **blank** instead of an error when the denominator is zero.",
          "`TOTALYTD([Total Revenue], 'Calendar'[date])` accumulates from the start of the year and needs a proper **date table**.",
          "Explain each in terms of filter context, and say what the visual **should** show before you show it.",
        ] },
      ],
    },
    {
      id: "model",
      heading: "Model questions",
      kicker: "6",
      layout: "wide",
      covers: ["Model questions"],
      blocks: [
        { type: "er", tables: [
          { name: "Sales", note: "fact: one row per order", columns: [{ name: "order_id", type: "int64", pk: true }, { name: "order_date", type: "datetime64", fk: { table: "Calendar", column: "date" } }, { name: "customer_id", type: "int64", fk: { table: "Customers", column: "customer_id" } }, { name: "product_id", type: "int64", fk: { table: "Products", column: "product_id" } }, { name: "quantity", type: "int64" }, { name: "unit_price", type: "float64" }] },
          { name: "Customers", columns: [{ name: "customer_id", type: "int64", pk: true }, { name: "customer_name", type: "object" }, { name: "country", type: "object" }, { name: "segment", type: "object" }] },
          { name: "Products", columns: [{ name: "product_id", type: "int64", pk: true }, { name: "product_name", type: "object" }, { name: "category", type: "object" }, { name: "unit_cost", type: "int64" }] },
          { name: "Calendar", columns: [{ name: "date", type: "datetime64", pk: true }, { name: "year", type: "int32" }, { name: "quarter", type: "int32" }, { name: "month_number", type: "int32" }, { name: "month_name", type: "object" }] },
        ], relations: [
          { from: { table: "Sales", column: "customer_id" }, to: { table: "Customers", column: "customer_id" }, label: "many to one" },
          { from: { table: "Sales", column: "product_id" }, to: { table: "Products", column: "product_id" }, label: "many to one" },
          { from: { table: "Sales", column: "order_date" }, to: { table: "Calendar", column: "date" }, label: "many to one" },
        ], focus: ["Sales"], caption: "The lesson's sample model (`make_model` in Example 2) as a star. Why star over flat: dimensions small and unique, facts narrow, filters flow one way, fixing an attribute is one change." },
        { type: "steps", items: [
          { title: "Duplicate keys in a dimension", md: "a join multiplies rows." },
          { title: "Orphan keys in the fact", md: "rows appear under a blank (Example 6)." },
          { title: "Relationship", md: "wrong direction, or inactive." },
          { title: "A measure ignores a filter" },
          { title: "Date table with gaps" },
          { title: "Partial load", tone: "warning" },
        ] },
        { type: "margin", md: "\"Why do two visuals show different totals?\" Work this checklist aloud." },
      ],
    },
    {
      id: "spoken-answer",
      heading: "How to structure a spoken answer",
      kicker: "7",
      layout: "two-col",
      covers: ["How to structure a spoken answer"],
      blocks: [
        { type: "steps", items: [
          { title: "Answer", md: "\"I'd use `XLOOKUP` ...\"", tone: "definition" },
          { title: "Reason", md: "\"... because it defaults to an exact match and does not break when columns move ...\"" },
          { title: "Risk", md: "\"... the risk is missing keys, so I'd supply a not-found message and count the misses.\"", tone: "warning" },
        ] },
        { type: "callout", tone: "result", title: "Verify claims against data", md: "In a take-home task, add a **check cell** that reconciles a total." },
      ],
    },
    {
      id: "misconceptions",
      heading: "Misconceptions and why it matters",
      kicker: "8",
      layout: "two-col",
      covers: ["Misconceptions and why it matters"],
      blocks: [
        {
          type: "compare",
          left: { title: "Misconception", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["A PivotTable and `SUMIFS` disagree because one is \"wrong\".", "`CALCULATE` adds a filter."] }] },
          right: { title: "Reality", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["They differ because of filters, blanks or numbers stored as text.", "It **modifies** the context: a filter on the same column **replaces** the old one."] }] },
          verdict: "Precise explanations backed by a number you checked separate a confident answer from a memorised one.",
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and key functions",
      kicker: "9",
      layout: "wide",
      covers: ["Syntax and key functions"],
      blocks: [
        { type: "code", lang: "text", code: SRC[0], caption: "Excel formulas (shown as printed; not executed here).", annotations: [
          { line: 1, note: "Exact match; the `3` breaks if a column is inserted." },
          { line: 2, note: "Separate lookup and return ranges, not-found message." },
          { line: 3, note: "`MATCH(..., 0)`: exact position; works in every version." },
          { line: 4, note: "UK and Furniture: all criteria must hold." },
          { line: 5, note: "Criteria can compare: `\">500\"`." },
        ] },
        { type: "code", lang: "text", code: SRC[1], caption: "DAX measures (shown as printed; Power BI is not run here; Example 4 reproduces the numbers).", annotations: [
          { line: 1, note: "`SUMX`: quantity x price per row, then sum." },
          { line: 2, note: "Replace the country filter with UK." },
          { line: 3, note: "`ALL`: unfiltered denominator; `DIVIDE`: blank on zero." },
          { line: 4, note: "Revenue per distinct order." },
          { line: 5, note: "Running total from 1 January; needs a date table." },
        ] },
        { type: "table", columns: ["Question", "Excel or Power BI answer", "pandas check"], rows: [
          ["Exact lookup", "`XLOOKUP` / `VLOOKUP(..., FALSE)`", "`merge(how=\"left\")`"],
          ["Tier lookup", "`VLOOKUP(..., TRUE)` on sorted tiers", "`pd.merge_asof`"],
          ["Conditional sum", "`SUMIFS`", "boolean mask and `sum`"],
          ["Percent of total", "Pivot \"% of Grand Total\" / `ALL`", "`value / total`"],
          ["Year to date", "`TOTALYTD`", "`groupby(...).cumsum()`"],
          ["Different totals", "Check keys, direction, filters", "`is_unique`, `isin`"],
        ] },
      ],
    },
    {
      id: "example-1",
      heading: "Example 1: exact and approximate lookups",
      kicker: "10",
      layout: "two-col",
      covers: ["Learn by example", "Example 1: Exact and approximate lookups"],
      blocks: [
        { type: "code", lang: "python", code: SRC[2], annotations: [
          { line: 3, note: "9,800 and 24,999 test the band boundaries." },
          { line: 4, note: "Tier table, sorted ascending by minimum." },
          { line: 5, note: "`merge_asof` = `VLOOKUP(..., TRUE)`: both need sorted keys." },
          { line: 9, note: "Exact lookup = left merge; Zoe is missing." },
        ] },
        { type: "code", lang: "text", code: SRC[3], caption: "Output shown in the lesson (re-run with `.venv-daily`: matches)." },
        {
          type: "transform",
          inputs: [
            { type: "table", columns: ["rep", "sales"], rows: [["Ana", 9800], ["Ben", 10000], ["Cho", 24999], ["Eli", 30250], ["Dev", 51000]], caption: "reps, sorted by sales" },
            { type: "table", columns: ["min_sales", "rate"], rows: [[0, 0.0], [10000, 0.02], [25000, 0.04], [50000, 0.06]], caption: "tiers" },
          ],
          op: "pd.merge_asof(reps, tiers, left_on=\"sales\", right_on=\"min_sales\")",
          opLang: "python",
          output: { type: "table", columns: ["rep", "sales", "min_sales", "rate"], rows: [["Ana", 9800, 0, 0.0], ["Ben", 10000, 10000, 0.02], ["Cho", 24999, 10000, 0.02], ["Eli", 30250, 25000, 0.04], ["Dev", 51000, 50000, 0.06]], highlightRows: [1, 2] },
          caption: "Each rep gets the **largest tier minimum not above** their sales: Ben at exactly 10,000 gets 2%, Cho at 24,999 still 2%. `exact lookup misses: 1 of 2` (Zoe: `#N/A` in Excel).",
        },
      ],
    },
    {
      id: "example-2",
      heading: "Example 2: SUMIFS, COUNTIFS and AVERAGEIFS",
      kicker: "11",
      layout: "two-col",
      covers: ["Example 2: SUMIFS, COUNTIFS and AVERAGEIFS"],
      blocks: [
        { type: "code", lang: "python", code: SRC[4], caption: "Lines 1 to 48 (`make_model`, `revenue_table`) are repeated unchanged in Examples 3 to 6.", annotations: [
          { line: 5, note: "`make_model`: seeded sample model, 400 sales, 40 customers, 12 products, 2025 calendar." },
          { line: 30, note: "Unit price = cost x a random markup." },
          { line: 33, note: "A full date table: one row per day of 2025." },
          { line: 43, note: "`revenue_table`: revenue per row, joined to every dimension." },
          { line: 50, note: "Both criteria as one boolean mask = `SUMIFS` criteria." },
          { line: 52, note: "Add a third criterion: revenue over 500." },
          { line: 54, note: "Pivot with grand totals (`margins=True`)." },
          { line: 55, note: "Check 1: grand total = plain `SUM`." },
          { line: 56, note: "Check 2: one cell = `SUMIFS`." },
        ] },
        { type: "code", lang: "text", code: SRC[5], caption: "Output shown in the lesson (re-run: matches)." },
        { type: "table", columns: ["Formula", "pandas", "Result"], rows: [
          ["`SUMIFS(revenue, country, \"UK\", category, \"Furniture\")`", "`t.loc[mask, \"revenue\"].sum()`", 6326.99],
          ["`COUNTIFS(..., revenue, \">500\")`", "`big.sum()`", 1],
          ["`AVERAGEIFS(...)`", "`t.loc[big, \"revenue\"].mean()`", 790.5],
        ], caption: "Each Excel criterion is one condition in the mask. Values from the lesson's output." },
      ],
    },
    {
      id: "example-3",
      heading: "Example 3: percent of grand total and top N",
      kicker: "12",
      layout: "two-col",
      covers: ["Example 3: Percent of grand total and top N"],
      blocks: [
        { type: "code", lang: "python", code: tail(6), caption: "Lines 49 to 54 of the lesson's block, after Example 2's lines 1 to 48.", annotations: [
          { line: 2, note: "Category totals, largest first." },
          { line: 3, note: "Share = category / grand total: the pivot's `% of Grand Total`." },
          { line: 5, note: "Top two and their combined share." },
          { line: 6, note: "Check: shares add to 100." },
        ] },
        { type: "code", lang: "text", code: SRC[7], caption: "Output shown in the lesson (re-run: matches)." },
        { type: "dataframe", name: "share of grand total", columns: ["revenue", "share %"], index: ["Technology", "Furniture", "Office Supplies"], rows: [[70536.0, 44.4], [51618.0, 32.5], [36669.0, 23.1]], highlight: { rows: [0, 1], tone: "result" }, caption: "Top two together: 76.9 %. A bar chart of this table is the visual." },
      ],
    },
    {
      id: "example-4",
      heading: "Example 4: the DAX measures, reproduced",
      kicker: "13",
      layout: "two-col",
      covers: ["Example 4: The DAX measures, reproduced"],
      blocks: [
        { type: "code", lang: "python", code: tail(8), caption: "Lines 49 to 57 of the lesson's block, after Example 2's lines 1 to 48.", annotations: [
          { line: 2, note: "`Total Revenue`: the unfiltered sum." },
          { line: 3, note: "`Revenue UK`: a filtered sum." },
          { line: 6, note: "`Revenue % of All`: divide by the unfiltered total (the effect of `ALL`)." },
          { line: 7, note: "`Average Order Value`: revenue / distinct orders." },
          { line: 8, note: "The % of All measure on a visual by country." },
        ] },
        { type: "code", lang: "text", code: SRC[9], caption: "Output shown in the lesson (re-run: matches)." },
        { type: "table", columns: ["Measure", "Value"], rows: [["Total Revenue", 158823.32], ["Revenue UK", 20141.37], ["Revenue % of All (UK)", 12.7], ["Average Order Value", 397.06]], caption: "Say these numbers **before** showing the visual. By country: France 29.4, Germany 25.1, Spain 32.9, UK 12.7." },
      ],
    },
    {
      id: "example-5",
      heading: "Example 5: year to date",
      kicker: "14",
      layout: "two-col",
      covers: ["Example 5: Year to date"],
      blocks: [
        { type: "code", lang: "python", code: tail(10), caption: "Lines 49 to 53 of the lesson's block, after Example 2's lines 1 to 48.", annotations: [
          { line: 2, note: "Monthly totals." },
          { line: 3, note: "Running sum **within each year** = `TOTALYTD`." },
          { line: 5, note: "Check: December YTD = the year's total." },
        ] },
        { type: "code", lang: "text", code: SRC[11], caption: "Output shown in the lesson (re-run: matches)." },
        {
          type: "transform",
          inputs: [{ type: "dataframe", name: "monthly", columns: ["revenue"], index: ["2025-1", "2025-2", "2025-3", "2025-4"], rows: [[11538.37], [16013.99], [14954.58], [11121.99]] }],
          op: "monthly.groupby(level=\"year\").cumsum()",
          opLang: "python",
          output: { type: "dataframe", name: "ytd", columns: ["ytd"], index: ["2025-1", "2025-2", "2025-3", "2025-4"], rows: [[11538.37], [27552.36], [42506.94], [53628.93]] },
          caption: "Each month adds to the previous YTD (first four months, lesson output). The index is the (year, month_number) pair.",
        },
      ],
    },
    {
      id: "example-6",
      heading: "Example 6: why do two visuals disagree?",
      kicker: "15",
      layout: "two-col",
      covers: ["Example 6: Why do two visuals disagree?"],
      blocks: [
        { type: "code", lang: "python", code: tail(12), caption: "Lines 49 to 58 of the lesson's block, after lines 1 to 48 of Example 2.", annotations: [
          { line: 4, note: "Three sales rows get a customer id that does not exist." },
          { line: 5, note: "Inner merge: what a visual by named country sums." },
          { line: 6, note: "The gap between the card and the countries." },
          { line: 7, note: "Orphans: fact keys missing from the dimension." },
          { line: 10, note: "Check: the orphans explain the whole gap." },
        ] },
        { type: "code", lang: "text", code: SRC[13], caption: "Output shown in the lesson (re-run: matches)." },
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Card total = named countries + orphans",
            desc: "The card sums every sales row: 158823.32. The visual by country sums rows whose customer id is in the customer table: 157798.71. The three orphan rows, shown under a blank country, carry 1024.61, exactly the gap.",
            provenance: "real",
            direction: "right",
            nodes: [
              { id: "card", label: "card total", sub: "158823.32", shape: "pill" },
              { id: "named", label: "named countries", sub: "157798.71", tone: "result" },
              { id: "orph", label: "3 orphan rows", sub: "blank country: 1024.61", tone: "warning" },
            ],
            edges: [
              { from: "card", to: "named", label: "key found" },
              { from: "card", to: "orph", label: "key missing" },
            ],
            caption: "157798.71 + 1024.61 = 158823.32: gap fully explained.",
          },
        },
      ],
    },
    {
      id: "real-world",
      heading: "Real-world applications",
      kicker: "16",
      covers: ["Real-world applications"],
      blocks: [
        { type: "comparison", title: "Interview skills at work", columns: [{ title: "Skill" }, { title: "Where" }], rows: [
          { label: "Take-home tasks", cells: ["second-method checks (Ex. 2: pivot vs `SUMIFS`)", "the habit employers look for"] },
          { label: "Commission and pricing tiers", cells: ["approximate-match lookups (Ex. 1)", "rate tables, discount bands, tax brackets"] },
          { label: "Model review", cells: ["disagreement checklist (Ex. 6)", "first step when a user says \"your total is wrong\""] },
          { label: "Executive KPIs", cells: ["% of total and YTD (Ex. 3 to 5)", "the two measures most dashboards are built from"] },
        ] },
      ],
    },
    {
      id: "daily-review",
      heading: "Daily review",
      kicker: "17",
      tone: "result",
      covers: ["Daily review", "Key takeaways", "Common mistakes", "Revision notes"],
      blocks: [
        { type: "bullets", style: "cross", items: [
          "Approximate match on an unsorted table. Symptom: wrong tier for some values. Fix: sort ascending or use exact match.",
          "A hard-coded `VLOOKUP` column number. Symptom: wrong values after a column is inserted. Fix: `XLOOKUP` or `INDEX`/`MATCH`.",
          "Explaining `CALCULATE` as \"adds a filter\". Symptom: confusion when two filters on one column interact. Fix: it replaces filters on the columns it names.",
          "Quoting a number you did not check. Symptom: contradicted by the data. Fix: reproduce it with a second method first.",
        ] },
        { type: "glossary", items: [
          { term: "lookups", md: "exact, approximate (sorted), `XLOOKUP`, `INDEX`/`MATCH`" },
          { term: "conditional sums", md: "`SUMIFS`, `COUNTIFS`, `AVERAGEIFS` = boolean masks" },
          { term: "measures", md: "`SUMX`, `CALCULATE`, `ALL`, `DIVIDE`, `DISTINCTCOUNT`, `TOTALYTD`" },
          { term: "checklist", md: "duplicate keys, orphans, direction, filters, date table" },
        ] },
      ],
    },
    {
      id: "practice-next",
      heading: "Revision task and Day 169 preview",
      kicker: "18",
      covers: ["Revision task", "Next-day preparation"],
      blocks: [
        { type: "steps", items: [
          { title: "Six spoken answers", md: "On a later day, without the lesson: VLOOKUP vs XLOOKUP, approximate match, SUMIFS vs a PivotTable, measure vs calculated column, percent of total with `ALL`, why two totals disagree." },
          { title: "Time", md: "two minutes each." },
          { title: "Check yourself", md: "every numeric claim reproduced with pandas on the sample model.", tone: "result" },
        ] },
        { type: "callout", tone: "tip", title: "Before Day 169 (statistics and case interviews)", md: "One sentence each: what a p-value is, and one reason a correlation might not be causal." },
      ],
    },
  ],
  takeaways: [
    "Answer in three parts: what it does, why that choice, what could go wrong.",
    "Exact lookup: `XLOOKUP` or `VLOOKUP(..., FALSE)`; tiers: approximate match on sorted data.",
    "`SUMIFS` and a PivotTable should reconcile with `SUM` of the source.",
    "`CALCULATE` modifies filter context; `ALL` removes filters for the denominator; `DIVIDE` avoids errors.",
    "When totals disagree: keys, orphans, relationships, filters, the date table.",
  ],
  omittedCode: [
    { index: 6, reason: "Lines 1 to 48 repeat Example 2's imports, make_model and revenue_table (block 4) unchanged; lines 49 to 54 are shown verbatim as an excerpt." },
    { index: 8, reason: "Lines 1 to 48 repeat Example 2's imports, make_model and revenue_table (block 4) unchanged; lines 49 to 57 are shown verbatim as an excerpt." },
    { index: 10, reason: "Lines 1 to 48 repeat Example 2's imports, make_model and revenue_table (block 4) unchanged; lines 49 to 53 are shown verbatim as an excerpt." },
    { index: 12, reason: "Lines 1 to 48 repeat Example 2's imports, make_model and revenue_table (block 4) unchanged; lines 49 to 58 are shown verbatim as an excerpt." },
  ],
});
