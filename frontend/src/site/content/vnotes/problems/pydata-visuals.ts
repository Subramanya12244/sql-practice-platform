/**
 * Pandas / NumPy visual specs for the 16 data exercises (Agent C, Visual Notes).
 * Each spec names the INPUT (taken from the exercise's own visible test data) and the CALL; the OUTPUT is never typed by
 * hand: scripts/vnotes_pydata_verify.py runs the exercise's reference solution on that input in CPython with
 * pandas + numpy and writes pydata-verified.json, which the note reads. src/test/vnotesProblemsPydata.test.ts re-runs it
 * when a Python with pandas is available and checks that the stored JSON matches this spec.
 * These visuals show data, not code, so they are safe in the prerendered note (PY-015).
 */

export type PyInput =
  /** `dtypes`: casts applied after construction, for float columns whose values JSON writes without ".0". */
  | { name: string; kind: "dataframe"; columns: string[]; rows: (string | number | boolean | null)[][]; dtypes?: Record<string, string> }
  | { name: string; kind: "list"; values: (number | null)[] };

export interface PyVisual {
  /** Python expression evaluated after the solution is loaded and the inputs are bound. */
  call: string;
  /** Short label shown on the arrow. */
  op: string;
  /** What the operation does, from the problem statement. */
  caption: string;
}

export interface PyDataSpec { inputs: PyInput[]; visuals: PyVisual[] }

const df = (name: string, columns: string[], rows: (string | number | boolean | null)[][], dtypes?: Record<string, string>): PyInput => ({ name, kind: "dataframe", columns, rows, ...(dtypes ? { dtypes } : {}) });
const list = (name: string, values: (number | null)[]): PyInput => ({ name, kind: "list", values });

export const PYDATA_VISUALS: Record<string, PyDataSpec> = {
  "pandas-clean-dataframe": {
    inputs: [df("raw", ["id", "name", "amount", "signup"], [[1, " Ann ", "10", "2024-01-02"], [1, "Ann", "5", "2024-01-03"], [2, null, "x", "bad"], [null, "Zed", "1", null]])],
    visuals: [{ call: "clean(raw)", op: "clean(raw)", caption: "Names stripped (missing → `unknown`), `amount` parsed to float (invalid → 0.0), `signup` parsed (invalid → NaT), the row without an id dropped, duplicate id 1 kept once, fresh index." }],
  },
  "pandas-daily-resample": {
    inputs: [df("df", ["ts", "amount"], [["2024-03-03 08:00", 4], ["2024-03-01 09:00", 10], ["2024-03-01 17:30", 5]])],
    visuals: [{ call: "daily_revenue(df).to_frame()", op: "daily_revenue(df)", caption: "Unsorted timestamps become one total per calendar day; 2 March has no sales and still appears as 0.0. (Series shown as a one-column frame.)" }],
  },
  "pandas-dedupe-latest": {
    inputs: [df("df", ["id", "updated_at", "value"], [[2, "2024-01-02", "b"], [1, "2024-01-01", "a"], [1, "2024-01-03", "c"]])],
    visuals: [{ call: "latest_per_id(df)", op: "latest_per_id(df)", caption: "One row per id: the one with the latest `updated_at`, sorted by id with a fresh index." }],
  },
  "pandas-fix-dtypes": {
    inputs: [df("df", ["order_id", "order_date", "qty", "status"], [["1", "2024-01-05", "2", " Shipped"], ["2", "bad", "", "NEW "], ["3", "2024-02-01", "5", "shipped"]])],
    visuals: [{ call: "fix_dtypes(df)", op: "fix_dtypes(df)", caption: "Text columns get real types: `int64`, datetime (invalid → NaT), nullable `Int64` (blank → <NA>) and `category` (stripped, lower case)." }],
  },
  "pandas-group-share-transform": {
    inputs: [df("df", ["employee", "dept", "salary"], [["ann", "A", 300], ["bob", "B", 100], ["cy", "A", 100], ["di", "B", 100]])],
    visuals: [{ call: "add_dept_stats(df)", op: "add_dept_stats(df)", caption: "Group statistics written back onto every row (same order, same index): department total, share of it, and rank within the department (ties share the lowest rank)." }],
  },
  "pandas-groupby-agg": {
    inputs: [df("df", ["category", "order_id", "qty", "price"], [["A", 1, 2, 5.0], ["A", 1, 1, 5.0], ["B", 2, 4, 5.0], ["C", 3, 3, 5.0]], { price: "float64" })],
    visuals: [{ call: "category_summary(df)", op: "category_summary(df)", caption: "One row per category: distinct orders, revenue = Σ qty × price, and its share of all revenue; sorted by revenue, then category." }],
  },
  "pandas-idempotent-upsert": {
    inputs: [
      df("existing", ["id", "name", "score"], [[1, "a", 1.0], [2, "b", 2.0]], { score: "float64" }),
      df("incoming", ["id", "name", "score"], [[2, "B", 20.0], [3, "C", 30.0], [3, "D", 31.0]], { score: "float64" }),
    ],
    visuals: [{ call: "upsert(existing, incoming)", op: "upsert(existing, incoming)", caption: "Incoming rows replace existing rows with the same id; the last incoming id 3 wins; sorted by id with a fresh index." }],
  },
  "pandas-merge-anti-join": {
    inputs: [
      df("orders", ["order_id", "customer_id", "amount"], [[1, 10, 5.0], [2, 99, 7.0], [3, 10, 1.0], [4, null, 2.0]], { amount: "float64" }),
      df("customers", ["customer_id", "name"], [[10, "Ann"], [10, "Dup"], [20, "Bob"]]),
    ],
    visuals: [
      { call: "enrich(orders, customers)", op: "enrich(orders, customers)", caption: "Left join keeps all 4 orders in order; the duplicate customer 10 is reduced to its first row, unmatched names become `UNKNOWN`." },
      { call: "orphan_orders(orders, customers)", op: "orphan_orders(orders, customers)", caption: "Anti-join: orders whose customer_id is not in customers (a missing customer_id counts as orphan)." },
    ],
  },
  "pandas-merge-validate": {
    inputs: [
      df("orders", ["order_id", "customer_id", "amount"], [[1, "c1", 10.0], [2, "c9", 5.0], [3, "c2", 7.5]]),
      df("customers", ["customer_id", "region"], [["c2", "US"], ["c1", "EU"]]),
    ],
    visuals: [{ call: "attach_customers(orders, customers)", op: "attach_customers(orders, customers)", caption: "Left join on customer_id keeps the orders' row order and count; the missing customer c9 gets `UNKNOWN`." }],
  },
  "pandas-monthly-pivot": {
    inputs: [df("df", ["category", "date", "revenue"], [["toys", "2024-02-03", 7], ["books", "2024-01-05", 10], ["books", "2024-02-01", 5], ["books", "2024-01-20", 2]])],
    visuals: [{ call: "monthly_pivot(df)", op: "monthly_pivot(df)", caption: "Long rows become a wide table: one column per month (YYYY-MM), summed revenue, 0 where a category sold nothing." }],
  },
  "pandas-null-report": {
    inputs: [df("df", ["a", "b", "c"], [[1, null, 1], [null, null, 2], [3, 1, 3]])],
    visuals: [{ call: "null_report(df)", op: "null_report(df)", caption: "One row per column that has missing values: count and percentage of rows; column `c` has none and is left out." }],
  },
  "pandas-rolling-store-average": {
    inputs: [df("df", ["store", "date", "sales"], [["B", "2024-01-02", 100], ["A", "2024-01-03", 60], ["A", "2024-01-01", 10], ["A", "2024-01-02", 20], ["B", "2024-01-01", 50]])],
    visuals: [{ call: "rolling_store_avg(df, window=2)", op: "rolling_store_avg(df, window=2)", caption: "Sorted by store and date; `avg` is the mean of the current and previous sale of the same store (the first row of a store uses itself only)." }],
  },
  "numpy-group-sum-bincount": {
    inputs: [list("group_ids", [0, 2, 0]), list("values", [1.5, 4, 2.5])],
    visuals: [{ call: "sum_by_group(group_ids, values, 4)", op: "sum_by_group(group_ids, values, 4)", caption: "`np.bincount` with weights: position g holds the sum of the values whose group id is g; groups 1 and 3 have no rows → 0.0." }],
  },
  "numpy-minmax-scale": {
    inputs: [list("values", [2, 4, 6])],
    visuals: [{ call: "minmax_scale(values)", op: "minmax_scale(values)", caption: "Element-wise (x − min) / (max − min): the scalars min and max broadcast over the whole array." }],
  },
  "numpy-moving-sum": {
    inputs: [list("values", [1, 2, 3, 4])],
    visuals: [{ call: "moving_sum(values, 2)", op: "moving_sum(values, 2)", caption: "Windows of 2 consecutive values: 4 inputs give 4 − 2 + 1 = 3 sums, from prefix sums and slicing." }],
  },
  "numpy-vectorised-zscore": {
    inputs: [list("values", [10, 10, 10, 10, 10, 10, 10, 10, 10, 100])],
    visuals: [{ call: "flag_outliers(values, threshold=2)", op: "flag_outliers(values, threshold=2)", caption: "Boolean mask, shown as 1 (True) / 0 (False): only 100 is more than 2 population standard deviations from the mean." }],
  },
};
