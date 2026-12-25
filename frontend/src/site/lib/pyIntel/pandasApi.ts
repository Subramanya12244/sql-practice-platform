/**
 * Curated pandas, NumPy and built-in API facts for completion, signature help and hover: the common members a learner reaches
 * for, each with a short signature (the usual parameters, not every one) and one plain line of what it does. It is a hand-kept
 * table, not introspection of the installed library, so it says nothing about versions and never lists every parameter.
 * Line format: `name(params) -> ReturnType | doc` for callables, `name: Type | doc` for attributes.
 */

export interface ApiEntry {
  name: string;
  kind: "function" | "property";
  /** Callables: the parameter list as written (no parentheses). */
  sig?: string;
  /** Callables: parameters split at top-level commas. */
  params: string[];
  /** What calling it (function) or reading it (property) gives, as an owner name of this table when known. */
  returns?: string;
  doc: string;
  /** Table it belongs to: `pandas`, `numpy`, `DataFrame`, `builtins`, ... */
  owner: string;
}

/** Splits a parameter list at top-level commas (brackets and quotes respected). */
export function splitParams(sig: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = "";
  let cur = "";
  for (const ch of sig) {
    if (quote) { cur += ch; if (ch === quote) quote = ""; continue; }
    if (ch === "'" || ch === '"') { quote = ch; cur += ch; continue; }
    if ("([{".includes(ch)) depth++;
    if (")]}".includes(ch)) depth--;
    if (ch === "," && depth === 0) { if (cur.trim()) out.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function parse(owner: string, lines: string[]): Map<string, ApiEntry> {
  const m = new Map<string, ApiEntry>();
  for (const line of lines) {
    const bar = line.indexOf(" | ");
    const head = (bar >= 0 ? line.slice(0, bar) : line).trim();
    const doc = bar >= 0 ? line.slice(bar + 3).trim() : "";
    const call = head.match(/^(\w+)\((.*)\)(?:\s*->\s*([\w.]+))?$/);
    if (call) { m.set(call[1], { name: call[1], kind: "function", sig: call[2], params: splitParams(call[2]), returns: call[3], doc, owner }); continue; }
    const prop = head.match(/^(\w+)(?::\s*([\w.]+))?$/);
    if (prop) m.set(prop[1], { name: prop[1], kind: "property", params: [], returns: prop[2], doc, owner });
  }
  return m;
}

const FRAME_SHARED = [
  "head(n=5) -> SELF | First n rows.",
  "tail(n=5) -> SELF | Last n rows.",
  "copy(deep=True) -> SELF | A copy of the data.",
  "dropna(axis=0, how='any', subset=None, inplace=False) -> SELF | Drop rows (or columns) that have missing values.",
  "fillna(value=None, method=None, axis=None, inplace=False) -> SELF | Replace missing values with a value.",
  "isna() -> SELF | True where a value is missing.",
  "notna() -> SELF | True where a value is present.",
  "isnull() -> SELF | Same as isna().",
  "sort_values(by, ascending=True, inplace=False, na_position='last') -> SELF | Sort by the values of one or more columns.",
  "sort_index(axis=0, ascending=True, inplace=False) -> SELF | Sort by the index labels.",
  "astype(dtype, copy=True, errors='raise') -> SELF | Convert to another dtype.",
  "rename(mapper=None, index=None, columns=None, inplace=False) -> SELF | Rename index labels or columns.",
  "reset_index(level=None, drop=False, inplace=False) -> DataFrame | Move the index back into a column (or drop it).",
  "drop_duplicates(subset=None, keep='first', inplace=False) -> SELF | Remove duplicate rows.",
  "duplicated(subset=None, keep='first') -> Series | True for rows that repeat an earlier row.",
  "value_counts(normalize=False, sort=True, ascending=False, dropna=True) -> Series | Count each distinct value (or row).",
  "nunique(dropna=True) -> Series | Number of distinct values.",
  "count() -> Series | Number of non-missing values.",
  "sum(axis=0, skipna=True, numeric_only=False) -> Series | Sum of the values.",
  "mean(axis=0, skipna=True, numeric_only=False) -> Series | Mean of the values.",
  "median(axis=0, skipna=True, numeric_only=False) -> Series | Median of the values.",
  "min(axis=0, skipna=True) -> Series | Smallest value.",
  "max(axis=0, skipna=True) -> Series | Largest value.",
  "std(axis=0, ddof=1, skipna=True) -> Series | Standard deviation (sample, ddof=1).",
  "var(axis=0, ddof=1, skipna=True) -> Series | Variance (sample, ddof=1).",
  "quantile(q=0.5, axis=0) -> Series | Value at the given quantile.",
  "cumsum(axis=0, skipna=True) -> SELF | Running total.",
  "round(decimals=0) -> SELF | Round to a number of decimals.",
  "abs() -> SELF | Absolute values.",
  "clip(lower=None, upper=None) -> SELF | Limit values to a range.",
  "where(cond, other=nan) -> SELF | Keep values where cond is True, replace the rest.",
  "mask(cond, other=nan) -> SELF | Replace values where cond is True.",
  "isin(values) -> SELF | True where the value is in values.",
  "replace(to_replace=None, value=None, regex=False) -> SELF | Replace values.",
  "apply(func, axis=0) -> SELF | Call func on each column (axis=0) or row (axis=1).",
  "agg(func=None, axis=0) -> SELF | Aggregate with one or more functions.",
  "aggregate(func=None, axis=0) -> SELF | Same as agg().",
  "transform(func, axis=0) -> SELF | Call func and keep the original shape.",
  "shift(periods=1, fill_value=None) -> SELF | Move values down (or up) by periods.",
  "diff(periods=1) -> SELF | Difference from the previous row.",
  "pct_change(periods=1) -> SELF | Percentage change from the previous row.",
  "rank(method='average', ascending=True) -> SELF | Rank of each value.",
  "rolling(window, min_periods=None) -> Rolling | Moving-window calculations.",
  "sample(n=None, frac=None, random_state=None) -> SELF | Random rows.",
  "nlargest(n, columns=None) -> SELF | The n largest rows by a column.",
  "nsmallest(n, columns=None) -> SELF | The n smallest rows by a column.",
  "any(axis=0) -> Series | True if any value is True.",
  "all(axis=0) -> Series | True if all values are True.",
  "idxmax(axis=0) -> Series | Index label of the largest value.",
  "idxmin(axis=0) -> Series | Index label of the smallest value.",
  "pipe(func, *args, **kwargs) -> SELF | Call func(self, ...) in a method chain.",
  "to_numpy(dtype=None) -> ndarray | The values as a NumPy array.",
  "to_dict(orient='dict') -> dict | Convert to a dictionary.",
  "to_csv(path=None, index=True) -> str | Write CSV (returns text when path is None).",
  "explode(column, ignore_index=False) -> SELF | One row per list element.",
  "equals(other) -> bool | True if both have the same shape and values.",
  "loc: Indexer | Select by labels: obj.loc[rows, cols].",
  "iloc: Indexer | Select by position: obj.iloc[rows, cols].",
  "at: Indexer | One value by labels.",
  "iat: Indexer | One value by position.",
  "index: Index | The row labels.",
  "shape: tuple | (rows, columns).",
  "size: int | Number of values.",
  "ndim: int | Number of dimensions.",
  "empty: bool | True when there are no values.",
  "values: ndarray | The values as a NumPy array.",
];

const DATAFRAME = [
  ...FRAME_SHARED,
  "info(verbose=None) -> None | Print columns, dtypes and non-null counts.",
  "describe(percentiles=None, include=None) -> DataFrame | Summary statistics per column.",
  "columns: Index | The column labels.",
  "dtypes: Series | The dtype of each column.",
  "T: DataFrame | Transposed: rows become columns.",
  "drop(labels=None, axis=0, columns=None, index=None, inplace=False) -> DataFrame | Remove rows or columns.",
  "set_index(keys, drop=True, inplace=False) -> DataFrame | Use one or more columns as the index.",
  "groupby(by=None, axis=0, as_index=True, sort=True, dropna=True) -> DataFrameGroupBy | Split rows into groups for aggregation.",
  "assign(**kwargs) -> DataFrame | Add or replace columns; returns a new DataFrame.",
  "query(expr, inplace=False) -> DataFrame | Filter rows with a boolean expression string.",
  "merge(right, how='inner', on=None, left_on=None, right_on=None, suffixes=('_x', '_y')) -> DataFrame | Join with another DataFrame on columns (SQL-style).",
  "join(other, on=None, how='left', lsuffix='', rsuffix='') -> DataFrame | Join with another DataFrame on the index.",
  "pivot(index=None, columns=None, values=None) -> DataFrame | Reshape: unique values of columns become new columns.",
  "pivot_table(values=None, index=None, columns=None, aggfunc='mean', fill_value=None) -> DataFrame | Spreadsheet-style pivot with aggregation.",
  "melt(id_vars=None, value_vars=None, var_name=None, value_name='value') -> DataFrame | Unpivot: columns become rows.",
  "stack() -> Series | Move columns into the inner index level.",
  "unstack(level=-1) -> DataFrame | Move an index level into columns.",
  "corr(method='pearson', numeric_only=False) -> DataFrame | Pairwise correlation of columns.",
  "map(func) -> DataFrame | Call func on every value.",
  "applymap(func) -> DataFrame | Call func on every value (older name of map).",
  "iterrows() -> iterator | Loop over (index, row Series) pairs; slow for big data.",
  "itertuples(index=True, name='Pandas') -> iterator | Loop over rows as named tuples.",
  "items() -> iterator | Loop over (column name, Series) pairs.",
  "filter(items=None, like=None, regex=None, axis=None) -> DataFrame | Keep columns (or rows) whose labels match.",
  "select_dtypes(include=None, exclude=None) -> DataFrame | Keep columns of some dtypes.",
  "insert(loc, column, value) -> None | Insert a column at a position (in place).",
  "pop(item) -> Series | Remove a column and return it.",
];

const SERIES = [
  ...FRAME_SHARED,
  "describe(percentiles=None) -> Series | Summary statistics.",
  "name: str | The Series name (column name).",
  "dtype: str | The dtype of the values.",
  "str: StringMethods | Vectorised string methods.",
  "dt: DatetimeProperties | Date and time parts of datetime values.",
  "unique() -> ndarray | Distinct values in order of appearance.",
  "map(arg, na_action=None) -> Series | Map each value through a dict, Series or function.",
  "tolist() -> list | The values as a Python list.",
  "to_list() -> list | Same as tolist().",
  "to_frame(name=None) -> DataFrame | A one-column DataFrame.",
  "between(left, right, inclusive='both') -> Series | True where left <= value <= right.",
  "mode(dropna=True) -> Series | Most frequent value(s).",
  "groupby(by=None, level=None, sort=True, dropna=True) -> SeriesGroupBy | Split values into groups.",
  "drop(labels=None, index=None, inplace=False) -> Series | Remove index labels.",
  "set_axis(labels) -> Series | Replace the index labels.",
  "items() -> iterator | Loop over (index, value) pairs.",
];

const GROUPBY_SHARED = [
  "agg(func=None, *args, **kwargs) -> AGG | Aggregate each group (one or more functions, or named aggregations).",
  "aggregate(func=None, *args, **kwargs) -> AGG | Same as agg().",
  "sum(numeric_only=False) -> AGG | Sum per group.",
  "mean(numeric_only=False) -> AGG | Mean per group.",
  "median(numeric_only=False) -> AGG | Median per group.",
  "min() -> AGG | Smallest value per group.",
  "max() -> AGG | Largest value per group.",
  "std(ddof=1) -> AGG | Standard deviation per group.",
  "count() -> AGG | Non-missing values per group.",
  "size() -> Series | Rows per group (missing values included).",
  "nunique(dropna=True) -> AGG | Distinct values per group.",
  "first() -> AGG | First value per group.",
  "last() -> AGG | Last value per group.",
  "apply(func, *args, **kwargs) -> AGG | Call func on each group and combine the results.",
  "transform(func) -> SELFROWS | Per-group result aligned to the original rows.",
  "filter(func) -> SELFROWS | Keep the groups where func returns True.",
  "head(n=5) -> SELFROWS | First n rows of each group.",
  "tail(n=5) -> SELFROWS | Last n rows of each group.",
  "cumsum() -> SELFROWS | Running total within each group.",
  "cumcount(ascending=True) -> Series | Position of each row within its group.",
  "rank(method='average', ascending=True) -> SELFROWS | Rank within each group.",
  "describe() -> DataFrame | Summary statistics per group.",
  "value_counts(normalize=False, sort=True) -> Series | Count values within each group.",
  "get_group(name) -> SELFROWS | The rows of one group.",
  "ngroups: int | Number of groups.",
  "groups: dict | Group name to index labels.",
];

const INDEX = [
  "tolist() -> list | The labels as a Python list.",
  "to_list() -> list | Same as tolist().",
  "unique() -> Index | Distinct labels.",
  "isin(values) -> ndarray | True where the label is in values.",
  "str: StringMethods | Vectorised string methods on the labels.",
  "dtype: str | The dtype of the labels.",
  "name: str | The index name.",
  "size: int | Number of labels.",
];

const STRING_METHODS = [
  "lower() -> Series | Lower-case each string.",
  "upper() -> Series | Upper-case each string.",
  "title() -> Series | Title-case each string.",
  "strip(to_strip=None) -> Series | Remove leading and trailing characters (whitespace by default).",
  "contains(pat, case=True, na=None, regex=True) -> Series | True where the pattern is found.",
  "startswith(pat) -> Series | True where the string starts with pat.",
  "endswith(pat) -> Series | True where the string ends with pat.",
  "replace(pat, repl, regex=False) -> Series | Replace a pattern in each string.",
  "split(pat=None, n=-1, expand=False) -> Series | Split each string.",
  "len() -> Series | Length of each string.",
  "slice(start=None, stop=None) -> Series | Substring by position.",
  "extract(pat, expand=True) -> DataFrame | Regex groups as columns.",
  "cat(others=None, sep=None) -> Series | Concatenate strings.",
  "zfill(width) -> Series | Pad with zeros on the left.",
];

const DATETIME = [
  "year: Series | Year of each date.",
  "month: Series | Month (1-12).",
  "day: Series | Day of the month.",
  "hour: Series | Hour (0-23).",
  "dayofweek: Series | Day of the week (Monday=0).",
  "day_name() -> Series | Weekday name.",
  "month_name() -> Series | Month name.",
  "date: Series | The date part (no time).",
  "strftime(date_format) -> Series | Format as text.",
  "floor(freq) -> Series | Round down to a frequency.",
  "to_period(freq) -> Series | Convert to periods (e.g. 'M').",
];

const INDEXER: string[] = [];

const ROLLING = [
  "mean() -> Series | Mean over each window.",
  "sum() -> Series | Sum over each window.",
  "min() -> Series | Minimum over each window.",
  "max() -> Series | Maximum over each window.",
  "std() -> Series | Standard deviation over each window.",
  "apply(func, raw=False) -> Series | Call func on each window.",
];

const PANDAS = [
  "DataFrame(data=None, index=None, columns=None, dtype=None) -> DataFrame | Build a table from a dict of columns, a list of rows or an array.",
  "Series(data=None, index=None, dtype=None, name=None) -> Series | Build a one-dimensional labelled array.",
  "read_csv(filepath_or_buffer, sep=',', header='infer', usecols=None, parse_dates=None) -> DataFrame | Read a CSV file into a DataFrame.",
  "read_json(path_or_buf, orient=None, lines=False) -> DataFrame | Read JSON into a DataFrame.",
  "read_excel(io, sheet_name=0, header=0) -> DataFrame | Read an Excel sheet into a DataFrame.",
  "read_parquet(path, columns=None) -> DataFrame | Read a Parquet file into a DataFrame.",
  "read_sql(sql, con, params=None) -> DataFrame | Run a SQL query and read the result.",
  "concat(objs, axis=0, join='outer', ignore_index=False, keys=None) -> DataFrame | Stack DataFrames or Series along an axis.",
  "merge(left, right, how='inner', on=None, left_on=None, right_on=None, suffixes=('_x', '_y')) -> DataFrame | Join two DataFrames on columns (SQL-style).",
  "pivot_table(data, values=None, index=None, columns=None, aggfunc='mean', fill_value=None) -> DataFrame | Spreadsheet-style pivot with aggregation.",
  "melt(frame, id_vars=None, value_vars=None, var_name=None, value_name='value') -> DataFrame | Unpivot: columns become rows.",
  "crosstab(index, columns, values=None, aggfunc=None, normalize=False) -> DataFrame | Frequency table of two factors.",
  "get_dummies(data, columns=None, prefix=None, drop_first=False) -> DataFrame | One-hot encode categorical columns.",
  "to_datetime(arg, errors='raise', format=None) -> Series | Parse values as datetimes.",
  "to_numeric(arg, errors='raise') -> Series | Parse values as numbers.",
  "cut(x, bins, labels=None, right=True) -> Series | Bin values into intervals.",
  "qcut(x, q, labels=None) -> Series | Bin values into equal-sized quantiles.",
  "isna(obj) -> SELF | True where a value is missing.",
  "notna(obj) -> SELF | True where a value is present.",
  "unique(values) -> ndarray | Distinct values in order of appearance.",
  "date_range(start=None, end=None, periods=None, freq=None) -> Index | A range of evenly spaced dates.",
  "Timestamp(ts_input) -> scalar | A single point in time.",
  "NA: scalar | pandas' missing-value marker.",
  "NaT: scalar | Missing datetime marker.",
];

const NUMPY = [
  "array(object, dtype=None) -> ndarray | Build an array from a list (or nested lists).",
  "asarray(a, dtype=None) -> ndarray | Convert to an array without copying when possible.",
  "zeros(shape, dtype=float) -> ndarray | Array of zeros.",
  "ones(shape, dtype=float) -> ndarray | Array of ones.",
  "full(shape, fill_value, dtype=None) -> ndarray | Array filled with one value.",
  "empty(shape, dtype=float) -> ndarray | Array with uninitialised values.",
  "arange(start, stop=None, step=1, dtype=None) -> ndarray | Evenly spaced values in [start, stop).",
  "linspace(start, stop, num=50, endpoint=True) -> ndarray | num evenly spaced values from start to stop.",
  "eye(N, M=None, k=0) -> ndarray | 2-D array with ones on the diagonal.",
  "reshape(a, newshape) -> ndarray | Same data, new shape (sizes must match).",
  "transpose(a, axes=None) -> ndarray | Reverse or permute the axes.",
  "concatenate(arrays, axis=0) -> ndarray | Join arrays along an existing axis.",
  "stack(arrays, axis=0) -> ndarray | Join arrays along a new axis.",
  "vstack(tup) -> ndarray | Stack arrays as rows.",
  "hstack(tup) -> ndarray | Stack arrays side by side.",
  "expand_dims(a, axis) -> ndarray | Insert a new axis of length 1 (for broadcasting).",
  "squeeze(a, axis=None) -> ndarray | Remove axes of length 1.",
  "broadcast_to(array, shape) -> ndarray | View the array broadcast to a shape.",
  "where(condition, x=None, y=None) -> ndarray | Pick from x where condition is True, else y.",
  "sum(a, axis=None, keepdims=False) -> ndarray | Sum of elements (over an axis).",
  "mean(a, axis=None, keepdims=False) -> ndarray | Mean of elements (over an axis).",
  "median(a, axis=None) -> ndarray | Median of elements.",
  "std(a, axis=None, ddof=0) -> ndarray | Standard deviation (population, ddof=0).",
  "var(a, axis=None, ddof=0) -> ndarray | Variance (population, ddof=0).",
  "min(a, axis=None) -> ndarray | Smallest element.",
  "max(a, axis=None) -> ndarray | Largest element.",
  "argmax(a, axis=None) -> ndarray | Position of the largest element.",
  "argmin(a, axis=None) -> ndarray | Position of the smallest element.",
  "sort(a, axis=-1) -> ndarray | Sorted copy.",
  "argsort(a, axis=-1) -> ndarray | Positions that would sort the array.",
  "unique(ar, return_counts=False) -> ndarray | Sorted distinct values.",
  "dot(a, b) -> ndarray | Dot product / matrix product.",
  "matmul(a, b) -> ndarray | Matrix product (the @ operator).",
  "sqrt(x) -> ndarray | Square root of each element.",
  "exp(x) -> ndarray | e to the power of each element.",
  "log(x) -> ndarray | Natural logarithm of each element.",
  "abs(x) -> ndarray | Absolute value of each element.",
  "round(a, decimals=0) -> ndarray | Round each element.",
  "cumsum(a, axis=None) -> ndarray | Running total.",
  "clip(a, a_min, a_max) -> ndarray | Limit values to a range.",
  "isnan(x) -> ndarray | True where the value is NaN.",
  "percentile(a, q, axis=None) -> ndarray | Value at the q-th percentile.",
  "maximum(x1, x2) -> ndarray | Element-wise larger value (broadcasts).",
  "minimum(x1, x2) -> ndarray | Element-wise smaller value (broadcasts).",
  "add(x1, x2) -> ndarray | Element-wise sum (broadcasts).",
  "multiply(x1, x2) -> ndarray | Element-wise product (broadcasts).",
  "all(a, axis=None) -> ndarray | True if all elements are True.",
  "any(a, axis=None) -> ndarray | True if any element is True.",
  "nan: scalar | Not a Number (a float marker for missing values).",
  "inf: scalar | Positive infinity.",
  "newaxis: scalar | Use in an index to add an axis of length 1: a[:, np.newaxis].",
  "random: numpy.random | Random numbers.",
  "linalg: numpy.linalg | Linear algebra.",
];

const NUMPY_RANDOM = [
  "default_rng(seed=None) -> Generator | A random generator (preferred API).",
  "seed(seed=None) -> None | Seed the legacy global generator.",
  "rand(*shape) -> ndarray | Uniform values in [0, 1).",
  "randn(*shape) -> ndarray | Standard normal values.",
  "randint(low, high=None, size=None) -> ndarray | Random integers in [low, high).",
  "choice(a, size=None, replace=True, p=None) -> ndarray | Random sample from a.",
  "normal(loc=0.0, scale=1.0, size=None) -> ndarray | Normal (Gaussian) values.",
  "uniform(low=0.0, high=1.0, size=None) -> ndarray | Uniform values in [low, high).",
];

const GENERATOR = [
  "integers(low, high=None, size=None) -> ndarray | Random integers in [low, high).",
  "random(size=None) -> ndarray | Uniform values in [0, 1).",
  "normal(loc=0.0, scale=1.0, size=None) -> ndarray | Normal (Gaussian) values.",
  "choice(a, size=None, replace=True, p=None) -> ndarray | Random sample from a.",
];

const NUMPY_LINALG = [
  "inv(a) -> ndarray | Inverse of a square matrix.",
  "det(a) -> scalar | Determinant.",
  "norm(x, ord=None, axis=None) -> ndarray | Vector or matrix norm.",
  "solve(a, b) -> ndarray | Solve a @ x = b.",
  "eig(a) -> tuple | Eigenvalues and eigenvectors.",
];

const NDARRAY = [
  "shape: tuple | Length of each axis.",
  "ndim: int | Number of axes.",
  "size: int | Number of elements.",
  "dtype: str | Element type.",
  "T: ndarray | Transposed array.",
  "reshape(*shape) -> ndarray | Same data, new shape (-1 lets NumPy work out one axis).",
  "transpose(*axes) -> ndarray | Reverse or permute the axes.",
  "flatten() -> ndarray | A 1-D copy.",
  "ravel() -> ndarray | A 1-D view when possible.",
  "astype(dtype) -> ndarray | Convert to another dtype.",
  "sum(axis=None, keepdims=False) -> ndarray | Sum of elements (over an axis).",
  "mean(axis=None, keepdims=False) -> ndarray | Mean of elements (over an axis).",
  "std(axis=None, ddof=0) -> ndarray | Standard deviation (population, ddof=0).",
  "min(axis=None) -> ndarray | Smallest element.",
  "max(axis=None) -> ndarray | Largest element.",
  "argmax(axis=None) -> ndarray | Position of the largest element.",
  "argmin(axis=None) -> ndarray | Position of the smallest element.",
  "cumsum(axis=None) -> ndarray | Running total.",
  "sort(axis=-1) -> None | Sort in place.",
  "copy() -> ndarray | A copy of the array.",
  "tolist() -> list | Nested Python lists.",
  "dot(b) -> ndarray | Dot product / matrix product.",
  "any(axis=None) -> ndarray | True if any element is True.",
  "all(axis=None) -> ndarray | True if all elements are True.",
  "round(decimals=0) -> ndarray | Round each element.",
  "clip(min=None, max=None) -> ndarray | Limit values to a range.",
  "squeeze(axis=None) -> ndarray | Remove axes of length 1.",
  "item() -> scalar | The single element as a Python number.",
];

const BUILTINS = [
  "print(*values, sep=' ', end='\\n', file=None) -> None | Write values to standard output.",
  "len(obj) -> int | Number of items in a container.",
  "range(start, stop=None, step=1) -> range | Integers from start up to (not including) stop.",
  "enumerate(iterable, start=0) -> iterator | Pairs of (index, item).",
  "zip(*iterables, strict=False) -> iterator | Tuples of items taken in parallel.",
  "sorted(iterable, key=None, reverse=False) -> list | A new sorted list.",
  "reversed(seq) -> iterator | Items in reverse order.",
  "sum(iterable, start=0) -> number | Total of the items.",
  "min(iterable, *, key=None, default=None) -> object | Smallest item.",
  "max(iterable, *, key=None, default=None) -> object | Largest item.",
  "abs(x) -> number | Absolute value.",
  "round(number, ndigits=None) -> number | Round to ndigits (banker's rounding at .5).",
  "map(function, iterable, *iterables) -> iterator | Call function on each item.",
  "filter(function, iterable) -> iterator | Items for which function is true.",
  "isinstance(obj, class_or_tuple) -> bool | True if obj is an instance of the class.",
  "int(x=0, base=10) -> int | Convert to an integer.",
  "float(x=0.0) -> float | Convert to a float.",
  "str(object='') -> str | Text form of an object.",
  "bool(x=False) -> bool | Truth value.",
  "list(iterable=()) -> list | A new list.",
  "dict(**kwargs) -> dict | A new dictionary.",
  "set(iterable=()) -> set | A new set (no duplicates).",
  "frozenset(iterable=()) -> frozenset | An immutable set.",
  "tuple(iterable=()) -> tuple | A new tuple.",
  "input(prompt='') -> str | Read a line from standard input.",
  "open(file, mode='r', encoding=None) -> file | Open a file.",
  "type(obj) -> type | The type of an object.",
  "any(iterable) -> bool | True if any item is true.",
  "all(iterable) -> bool | True if every item is true.",
  "getattr(obj, name, default=None) -> object | Read an attribute by name.",
  "setattr(obj, name, value) -> None | Set an attribute by name.",
  "hasattr(obj, name) -> bool | True if the attribute exists.",
  "repr(obj) -> str | Developer-facing text form.",
  "iter(obj) -> iterator | An iterator over obj.",
  "next(iterator, default=None) -> object | Next item (or default when exhausted).",
  "divmod(a, b) -> tuple | (a // b, a % b).",
  "pow(base, exp, mod=None) -> number | base ** exp (optionally mod).",
  "chr(i) -> str | Character for a Unicode code point.",
  "ord(c) -> int | Unicode code point of a character.",
  "format(value, format_spec='') -> str | Format a value.",
];

/** One table per owner type name. `SELF` / `AGG` / `SELFROWS` are resolved by the owner (see `returnOf`). */
export const API: Record<string, Map<string, ApiEntry>> = {
  pandas: parse("pandas", PANDAS),
  numpy: parse("numpy", NUMPY),
  "numpy.random": parse("numpy.random", NUMPY_RANDOM),
  "numpy.linalg": parse("numpy.linalg", NUMPY_LINALG),
  Generator: parse("Generator", GENERATOR),
  DataFrame: parse("DataFrame", DATAFRAME),
  Series: parse("Series", SERIES),
  DataFrameGroupBy: parse("DataFrameGroupBy", GROUPBY_SHARED),
  SeriesGroupBy: parse("SeriesGroupBy", GROUPBY_SHARED),
  Index: parse("Index", INDEX),
  StringMethods: parse("StringMethods", STRING_METHODS),
  DatetimeProperties: parse("DatetimeProperties", DATETIME),
  Indexer: parse("Indexer", INDEXER),
  Rolling: parse("Rolling", ROLLING),
  ndarray: parse("ndarray", NDARRAY),
  builtins: parse("builtins", BUILTINS),
};

/** Labels shown next to members: what the receiver is. */
export const OWNER_LABEL: Record<string, string> = {
  pandas: "pandas", numpy: "NumPy", "numpy.random": "numpy.random", "numpy.linalg": "numpy.linalg", Generator: "NumPy Generator",
  DataFrame: "DataFrame", Series: "Series", DataFrameGroupBy: "GroupBy", SeriesGroupBy: "GroupBy", Index: "Index",
  StringMethods: ".str", DatetimeProperties: ".dt", Indexer: "indexer", Rolling: "Rolling", ndarray: "ndarray", builtins: "built-in",
};

/** The concrete type a member returns, resolving the placeholders used by shared tables. */
export function returnOf(entry: ApiEntry, owner: string): string | undefined {
  const r = entry.returns;
  if (r === "SELF") return owner === "pandas" ? undefined : owner;
  if (r === "AGG") return owner === "SeriesGroupBy" ? "Series" : "DataFrame";
  if (r === "SELFROWS") return owner === "SeriesGroupBy" ? "Series" : "DataFrame";
  return r;
}

/** `name(params)` for display. */
export const signatureLabel = (prefix: string, e: ApiEntry) => `${prefix}${e.name}(${e.params.join(", ")})`;

export const lookup = (owner: string, name: string): ApiEntry | undefined => API[owner]?.get(name);
export const members = (owner: string): ApiEntry[] => [...(API[owner]?.values() ?? [])];
