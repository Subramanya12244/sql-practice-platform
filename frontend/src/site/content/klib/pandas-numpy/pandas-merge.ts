import { defineConceptNote } from "../../../lib/klib/types";

/** C3 (klib stage 2): visual entry note. Long-form theory: Daily d081 (merge and join types) and d082 (concat, reshaping). */
export default defineConceptNote({
  version: 1,
  id: "pandas-merge",
  subject: "pandas-numpy",
  category: "Combining data",
  title: "pandas merge: join types, keys, validate= and indicator=",
  difficulty: "Intermediate",
  summary: "DataFrame.merge combines two tables on key columns like a SQL join; how= picks inner, left, right, outer or cross, validate= checks the key relationship, and indicator= shows where each row came from.",
  keywords: ["merge", "join", "inner join", "left join", "outer join", "anti-join", "validate", "indicator", "many_to_one", "duplicate keys", "pandas"],
  tags: ["pandas", "merge", "joins"],
  estMinutes: 12,
  topics: ["pandas-merge-and-join"],
  prerequisites: ["day:d068", "day:d071"],
  related: ["klib:pandas-groupby", "guide:sql-vs-pandas", "guide:left-join", "guide:inner-join", "vn:subject:pandas"],
  status: "published",
  covers: {
    tags: ["pandas merge", "anti-join", "validate", "joins"],
    learningTopics: ["python-pandas"],
    notes: ["python-pandas"],
  },

  learn: [
    "How `merge` matches rows on keys and what each `how=` value keeps.",
    "Why duplicate keys multiply rows, and how `validate=` catches it.",
    "How `indicator=True` audits a join and builds an anti-join.",
    "When to use `merge`, `join` and `concat`.",
  ],
  definition:
    "`left.merge(right, on=keys, how=...)` returns a new DataFrame with one row for every pair of left and right rows whose key values are equal, plus unmatched rows depending on `how`: `inner` keeps matches only, `left` / `right` keep every row of that side, `outer` keeps all rows of both, `cross` pairs every row with every row. Unmatched columns are filled with missing values.",
  why:
    "Analysis data is spread over several tables: orders, customers, products. Combining them is daily work, and it is also where silent errors happen: a duplicated key in a lookup table multiplies rows and inflates totals, and an inner join drops rows nobody notices are missing. `merge` has two arguments, `validate` and `indicator`, that turn those silent errors into visible ones.",
  analogy:
    "Matching guests to a seating list by name: inner keeps guests who are on the list, left keeps every guest and leaves the seat blank if unlisted, and if the list has the same name twice, that guest gets two seats.",
  howItWorks: [
    {
      heading: "Join types",
      blocks: [
        {
          type: "comparison",
          columns: [{ title: "Keeps" }, { title: "SQL" }],
          rows: [
            { label: "`how=\"inner\"` (default)", cells: ["Only keys present on both sides.", "`INNER JOIN`"] },
            { label: "`how=\"left\"`", cells: ["Every left row; right columns missing when no match.", "`LEFT JOIN`"] },
            { label: "`how=\"right\"`", cells: ["Every right row.", "`RIGHT JOIN`"] },
            { label: "`how=\"outer\"`", cells: ["Every row of both sides; result sorted by key.", "`FULL OUTER JOIN`"] },
            { label: "`how=\"cross\"`", cells: ["Every combination (no keys).", "`CROSS JOIN`"] },
          ],
          note: "Missing values introduced by a left/right/outer merge turn integer columns into floats (`NaN` is a float), unless you use nullable dtypes such as `Int64`.",
        },
      ],
    },
    {
      heading: "Keys and cardinality",
      blocks: [
        { type: "bullets", items: [
          "`on=` names key columns present in both frames; `left_on=` / `right_on=` when names differ; `left_index=True` / `right_index=True` to join on the index.",
          "Each left row is paired with **every** matching right row. A key that appears 2 times on the left and 3 times on the right gives 6 rows.",
          "`validate=` asserts the relationship before merging: `\"one_to_one\"` (`\"1:1\"`), `\"one_to_many\"` (`\"1:m\"`), `\"many_to_one\"` (`\"m:1\"`), `\"many_to_many\"` (`\"m:m\"`, no check). A violation raises `MergeError`.",
          "Overlapping non-key column names get `suffixes=(\"_x\", \"_y\")` unless you choose your own.",
        ] },
      ],
    },
    {
      heading: "indicator= and anti-joins",
      blocks: [
        { type: "prose", md: "`indicator=True` adds a categorical column `_merge` with `left_only`, `right_only` or `both`. Counting it is a quick audit of any join, and filtering it gives an **anti-join**: rows of one table with no match in the other." },
        { type: "code", lang: "python", code: "m = orders.merge(customers, on=\"customer_id\", how=\"left\", indicator=True)\norphans = m[m[\"_merge\"] == \"left_only\"]", caption: "Orders whose customer does not exist (SQL: `LEFT JOIN ... WHERE c.id IS NULL`)." },
      ],
    },
    {
      heading: "merge, join, concat",
      blocks: [
        { type: "bullets", items: [
          "`merge`: column- or index-based joins, the general tool.",
          "`DataFrame.join`: convenience method that joins on the other frame's index (default `how=\"left\"`).",
          "`pd.concat`: stacks frames vertically (more rows) or side by side by index; it does not match on key columns.",
        ] },
      ],
    },
  ],
  visual: [
    {
      type: "transform",
      inputs: [
        { type: "dataframe", name: "customers", columns: ["customer_id", "name"], rows: [[1, "Asha"], [2, "Ben"], [3, "Chen"]], highlight: { rows: [1], tone: "warning" } },
        { type: "dataframe", name: "orders", columns: ["order_id", "customer_id", "amount"], rows: [[10, 1, 120], [11, 1, 80], [12, 3, 300], [13, 4, 55]], highlight: { rows: [3], tone: "warning" } },
      ],
      op: "customers.merge(orders, on=\"customer_id\", how=\"left\", indicator=True)",
      opLang: "python",
      output: {
        type: "dataframe", name: "left merge", columns: ["customer_id", "name", "order_id", "amount", "_merge"],
        rows: [[1, "Asha", 10.0, 120.0, "both"], [1, "Asha", 11.0, 80.0, "both"], [2, "Ben", null, null, "left_only"], [3, "Chen", 12.0, 300.0, "both"]],
        dtypes: ["int64", "object", "float64", "float64", "category"],
        highlight: { rows: [2], tone: "warning" },
      },
      caption: "Asha matches two orders, so she appears twice. Ben has no orders: kept with missing values, marked `left_only`. Order 13 (customer 4) is dropped by a left merge.",
    },
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "Choosing how= and validate= for a merge",
        desc: "Start with the question: must every left row survive? If yes use how left, otherwise inner. Then ask whether the right side should have one row per key; if yes add validate many_to_one, which raises MergeError on duplicate keys. Finally add indicator True and count the _merge column.",
        provenance: "conceptual",
        direction: "down",
        nodes: [
          { id: "q1", label: "Must every left row survive?", shape: "diamond" },
          { id: "left", label: "how=\"left\"", tone: "definition" },
          { id: "inner", label: "how=\"inner\"", tone: "definition" },
          { id: "q2", label: "One right row per key?", shape: "diamond" },
          { id: "val", label: "validate=\"many_to_one\"", sub: "MergeError on duplicates", tone: "result" },
          { id: "ind", label: "indicator=True", sub: "count _merge", tone: "result" },
        ],
        edges: [
          { from: "q1", to: "left", label: "yes" },
          { from: "q1", to: "inner", label: "no" },
          { from: "left", to: "q2" },
          { from: "inner", to: "q2" },
          { from: "q2", to: "val", label: "yes" },
          { from: "val", to: "ind" },
          { from: "q2", to: "ind", label: "no (m:m expected)", style: "dashed" },
        ],
      },
    },
  ],
  syntax: {
    lang: "python",
    template: "left.merge({right}, on={keys}, how={how}, validate={validate}, indicator={indicator})",
    parts: [
      { key: "right", label: "right", md: "The other DataFrame (or a named Series)." },
      { key: "keys", label: "on / left_on / right_on", md: "Key column(s); use `left_on`/`right_on` when names differ." },
      { key: "how", label: "how", md: "`\"inner\"` (default), `\"left\"`, `\"right\"`, `\"outer\"`, `\"cross\"`.", tone: "definition" },
      { key: "validate", label: "validate", md: "Expected relationship: `\"1:1\"`, `\"1:m\"`, `\"m:1\"`, `\"m:m\"`.", optional: true, tone: "result" },
      { key: "indicator", label: "indicator", md: "`True` adds `_merge` (left_only / right_only / both).", optional: true, tone: "result" },
    ],
  },
  examples: [
    {
      title: "inner vs left vs outer, audited with indicator=",
      lang: "python",
      code: `import pandas as pd

customers = pd.DataFrame({"customer_id": [1, 2, 3], "name": ["Asha", "Ben", "Chen"]})
orders = pd.DataFrame({"order_id": [10, 11, 12, 13], "customer_id": [1, 1, 3, 4], "amount": [120, 80, 300, 55]})

inner = customers.merge(orders, on="customer_id", how="inner")
print(inner.to_string(index=False))
print()

left = customers.merge(orders, on="customer_id", how="left", indicator=True)
print(left.to_string(index=False))
print()

outer = customers.merge(orders, on="customer_id", how="outer", indicator=True)
print(outer["_merge"].value_counts().sort_index().to_string())`,
      run: "cpython",
      output: {
        kind: "text",
        text: ` customer_id name  order_id  amount
           1 Asha        10     120
           1 Asha        11      80
           3 Chen        12     300

 customer_id name  order_id  amount    _merge
           1 Asha      10.0   120.0      both
           1 Asha      11.0    80.0      both
           2  Ben       NaN     NaN left_only
           3 Chen      12.0   300.0      both

_merge
left_only     1
right_only    1
both          3`,
      },
      walkthrough: [
        { lines: [3, 4], md: "Three customers and four orders. Customer 2 has no orders; order 13 belongs to customer 4, who does not exist." },
        { lines: [6, 8], md: "`inner` keeps the three matching order rows. Ben and order 13 disappear without any warning." },
        { lines: [10, 12], md: "`left` keeps Ben with missing order columns and marks him `left_only`. The missing values turn `order_id` and `amount` into floats (10.0, 120.0)." },
        { lines: [14, 15], md: "`outer` keeps everything; counting `_merge` audits the join in one line: 1 customer without orders, 1 orphan order, 3 matched rows." },
      ],
    },
    {
      title: "validate= catches a duplicated lookup key",
      lang: "python",
      code: `import pandas as pd

orders = pd.DataFrame({"order_id": [10, 11, 12], "product_id": ["p1", "p2", "p1"]})
products = pd.DataFrame({
    "product_id": ["p1", "p2", "p1"],
    "price": [9.5, 4.0, 9.9],
})

try:
    orders.merge(products, on="product_id", how="left", validate="many_to_one")
except pd.errors.MergeError as err:
    print("MergeError:", err)

blind = orders.merge(products, on="product_id", how="left")
print(len(orders), "orders became", len(blind), "rows")

dupes = products[products.duplicated("product_id", keep=False)]
print(dupes.to_string(index=False))

clean = products.drop_duplicates("product_id", keep="last")
fixed = orders.merge(clean, on="product_id", how="left", validate="many_to_one")
print(fixed.to_string(index=False))`,
      run: "cpython",
      output: {
        kind: "text",
        text: `MergeError: Merge keys are not unique in right dataset; not a many-to-one merge
3 orders became 5 rows
product_id  price
        p1    9.5
        p1    9.9
 order_id product_id  price
       10         p1    9.9
       11         p2    4.0
       12         p1    9.9`,
      },
      walkthrough: [
        { lines: [3, 7], md: "The product lookup accidentally lists `p1` twice with two prices." },
        { lines: [9, 12], md: "`validate=\"many_to_one\"` says many orders may share a product but each product appears once on the right. pandas checks this first and raises `MergeError`." },
        { lines: [14, 15], md: "Without the check, each `p1` order matches both price rows: 3 orders become 5 rows, and any revenue sum is inflated." },
        { lines: [17, 18], md: "`duplicated(keep=False)` lists every row of the offending key, so you can see the conflict." },
        { lines: [20, 22], md: "After deciding which row wins (here the last), the validated merge passes and keeps exactly one row per order." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Merging without checking key uniqueness",
      wrong: { lang: "python", code: "df = orders.merge(products, on=\"product_id\", how=\"left\")" },
      right: { lang: "python", code: "df = orders.merge(products, on=\"product_id\", how=\"left\", validate=\"many_to_one\")\nassert len(df) == len(orders)" },
      why: "Duplicate keys on the lookup side multiply rows silently; `validate` raises before the damage and the length check documents the expectation.",
    },
    {
      title: "Using inner by default and losing rows",
      wrong: { md: "`orders.merge(customers, on=\"customer_id\")` and reporting total revenue from the result." },
      right: { md: "Use `how=\"left\"` with `indicator=True`, and investigate `left_only` rows before dropping them." },
      why: "The default `how=\"inner\"` drops orders whose customer is missing, so totals shrink without any message.",
    },
    {
      title: "Keys with different dtypes",
      wrong: { md: "Merging `customer_id` stored as `int64` on one side and as strings on the other." },
      right: { md: "Cast both keys to the same dtype first (`astype`, `pd.to_numeric`)." },
      why: "Recent pandas versions raise a `ValueError` for int vs object keys; other mismatches (`\"1\"` vs `\"01\"`, trailing spaces) simply never match.",
    },
  ],
  whenToUse: [
    "Enriching a fact-like table with lookup attributes (`how=\"left\"`, `validate=\"many_to_one\"`).",
    "Reconciling two sources: `how=\"outer\", indicator=True` and count `_merge`.",
    "Finding orphans or missing records: anti-join by filtering `_merge`.",
  ],
  whenNotToUse: [
    "Appending batches with the same columns: use `pd.concat`.",
    "Large tables that already live in the database: join in SQL and fetch the result.",
  ],
  interview: [
    { q: "What are the join types in pandas merge?", a: "`inner` (default), `left`, `right`, `outer` and `cross`, chosen with `how=`; they mirror SQL INNER, LEFT, RIGHT, FULL OUTER and CROSS JOIN.", level: "Beginner" },
    { q: "Why did my merge return more rows than the left table?", a: "A key appears more than once on the right side, so each left row is paired with every match. Check with `validate=\"many_to_one\"` or `right[key].duplicated().any()`.", level: "Intermediate" },
    { q: "How do you do an anti-join in pandas?", a: "Merge with `how=\"left\", indicator=True` and keep rows where `_merge == \"left_only\"`; alternatively filter with `~left[key].isin(right[key])`.", level: "Intermediate" },
    { q: "merge vs join vs concat?", a: "`merge` joins on columns or index; `join` is a shortcut that joins on the other frame's index; `concat` stacks frames along an axis without matching keys.", level: "Beginner" },
  ],
  deeperReading: [
    { entryId: "day:d081", label: "Daily d081: merge and join types (validate, indicator)", href: "/daily/day/81" },
    { entryId: "day:d082", label: "Daily d082: concat, pivot and reshaping", href: "/daily/day/82" },
    { entryId: "guide:sql-vs-pandas", label: "Concept guide: SQL vs pandas", href: "/concepts/sql-vs-pandas" },
    { entryId: "guide:left-join", label: "Concept guide: LEFT JOIN", href: "/concepts/left-join" },
    { entryId: "vn:subject:pandas", label: "Visual Notes: pandas subject map", href: "/visual-notes/subject/pandas" },
    { entryId: "tool:data", label: "Pandas and NumPy Visual Studio", href: "/visual/data" },
  ],
  practice: [
    { kind: "python-exercise", ref: "pandas-merge-validate", href: "/practice/python/pandas-merge-validate", label: "Merge with key validation" },
    { kind: "python-exercise", ref: "pandas-merge-anti-join", href: "/practice/python/pandas-merge-anti-join", label: "pandas merge and anti-join" },
    { kind: "python-exercise", ref: "reconcile-sources", href: "/practice/python/reconcile-sources", label: "Reconcile two data sources" },
    { kind: "daily", ref: "d081", href: "/daily/day/81", label: "Day 81: merge and join types" },
    { kind: "visual-tool", ref: "data", href: "/visual/data", label: "Pandas and NumPy Visual Studio" },
  ],
  revision: [
    "`how=`: inner (default) / left / right / outer / cross = SQL joins.",
    "Every left row pairs with every matching right row: duplicate keys multiply rows.",
    "`validate=\"m:1\"` (and friends) raises MergeError when keys are not unique as expected.",
    "`indicator=True` → `_merge`: audit with value_counts, anti-join with `left_only`.",
    "Missing matches make int columns float; align key dtypes before merging.",
  ],
  keyTerms: [
    { term: "Anti-join", md: "Rows of one table with no matching key in another." },
    { term: "Cardinality", md: "How many rows per key each side may have: one-to-one, one-to-many, many-to-many." },
  ],
  references: ["pandas user guide: Merge, join, concatenate and compare", "pandas API reference: DataFrame.merge (validate, indicator)"],
});
