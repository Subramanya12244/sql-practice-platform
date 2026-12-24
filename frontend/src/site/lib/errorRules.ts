/**
 * Which known PostgreSQL error a message is: its rule id, SQLSTATE and stable title. Small on purpose: the entry bundle needs
 * only the title (lib/mistakes.ts files mistakes by it), while the hint text and its "did you mean" logic live in
 * lib/errorHelp.ts, which loads with the editor and results panels. Order matters: the first matching rule wins
 * (a qualified column before the plain one, ROUND on a float before any unknown function).
 */
export const ERROR_RULES = [
  { id: "notGrouped", test: /column "([^"]+)" must appear in the GROUP BY clause or be used in an aggregate function/i, code: "42803", title: "Column not grouped" },
  { id: "aggInWhere", test: /aggregate functions are not allowed in WHERE/i, code: "42803", title: "Aggregate in WHERE" },
  { id: "nestedAgg", test: /aggregate function calls cannot be nested/i, code: "42803", title: "Nested aggregate" },
  { id: "windowInFilter", test: /window functions are not allowed in (WHERE|HAVING)/i, code: "42P20", title: "Window function in a filter" },
  { id: "ambiguous", test: /column reference "([^"]+)" is ambiguous/i, code: "42702", title: "Ambiguous column" },
  { id: "missingFrom", test: /missing FROM-clause entry for table "([^"]+)"/i, code: "42P01", title: "Unknown table alias" },
  { id: "tableTwice", test: /table name "([^"]+)" specified more than once/i, code: "42712", title: "Table used twice without an alias" },
  // INSERT / UPDATE / MERGE target columns: column "x" of relation "t" does not exist
  { id: "targetColumn", test: /column "([^"]+)" of relation "([^"]+)" does not exist/i, code: "42703", title: "Unknown column" },
  // A qualified reference: column o.foo does not exist (PostgreSQL does not quote it)
  { id: "qualifiedColumn", test: /column ([A-Za-z_][\w$]*)\.([^\s"]+|"[^"]+") does not exist/i, code: "42703", title: "Unknown column" },
  { id: "column", test: /column "([^"]+)" does not exist/i, code: "42703", title: "Unknown column" },
  { id: "table", test: /relation "([^"]+)" does not exist/i, code: "42P01", title: "Unknown table" },
  { id: "divZero", test: /division by zero/i, code: "22012", title: "Division by zero" },
  { id: "operator", test: /operator does not exist: (\w[\w ]*) [=<>!~]+ (\w[\w ]*)/i, code: "42883", title: "Type mismatch" },
  { id: "roundFloat", test: /function round\(double precision, integer\) does not exist/i, code: "42883", title: "ROUND on a float" },
  { id: "function", test: /function ([\w.]+)\(([^)]*)\) does not exist/i, code: "42883", title: "No matching function" },
  { id: "notBoolean", test: /argument of (\w+(?: \w+)?) must be type boolean, not type ([\w ]+)/i, code: "42804", title: "Type mismatch" },
  { id: "columnType", test: /column "([^"]+)" is of type ([\w ]+?) but expression is of type ([\w ]+)/i, code: "42804", title: "Type mismatch" },
  { id: "branchTypes", test: /(UNION|INTERSECT|EXCEPT|CASE|COALESCE|VALUES|GREATEST|LEAST|ARRAY) types ([\w ]+?) and ([\w ]+?) cannot be matched/i, code: "42804", title: "Type mismatch" },
  { id: "badInput", test: /invalid input syntax for type ([\w ]+?): "([^"]*)"/i, code: "22P02", title: "Value doesn't fit the type" },
  { id: "setColumnCount", test: /each (UNION|INTERSECT|EXCEPT) query must have the same number of columns/i, code: "42601", title: (m: RegExpMatchArray) => `${m[1]} column count` },
  { id: "manyRows", test: /more than one row returned by a subquery used as an expression/i, code: "21000", title: "Subquery returned many rows" },
  { id: "duplicateKey", test: /duplicate key value violates unique constraint "([^"]+)"/i, code: "23505", title: "Duplicate key" },
  { id: "notNull", test: /null value in column "([^"]+)"(?: of relation "([^"]+)")? violates not-null constraint/i, code: "23502", title: "Missing required value" },
  { id: "syntaxEnd", test: /syntax error at end of input/i, code: "42601", title: "Syntax error" },
  { id: "syntaxNear", test: /syntax error at or near "([^"]*)"/i, code: "42601", title: "Syntax error" },
] as const;

export type ErrorRuleId = (typeof ERROR_RULES)[number]["id"];

/** The first rule the message matches, with its match, or null. */
export function matchErrorRule(message: string | null | undefined): { rule: (typeof ERROR_RULES)[number]; m: RegExpMatchArray; title: string } | null {
  if (!message) return null;
  for (const rule of ERROR_RULES) {
    const m = message.match(rule.test);
    if (m) return { rule, m, title: typeof rule.title === "function" ? rule.title(m) : rule.title };
  }
  return null;
}

/** The stable title of a known PostgreSQL error ("Unknown column" ...), or undefined. Same as `explainError(message)?.title`. */
export function errorTitle(message: string | null | undefined): string | undefined {
  return matchErrorRule(message)?.title;
}

/** The SQLSTATE a PostgreSQL message stands for, when it is one of the known errors (the worker forwards the message only). */
export function sqlstateOf(message: string | null | undefined): string | undefined {
  return matchErrorRule(message)?.rule.code;
}
