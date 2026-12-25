"""SQL security validation — reject destructive / multi-statement queries.

Uses sqlglot for AST-based parsing rather than string matching alone.

Function policy: a deny-list, not an allow-list. Practice questions use a wide
range of built-ins (window, date, string, JSON, math, generate_series, ...)
and an allow-list would keep breaking legitimate answers. The deny-list covers
functions with side effects outside the result set: sleeping, changing
settings, reading server files, large objects, dblink, signalling backends,
advisory locks, sequences, and the *_to_xml family that runs a query string
(which would bypass this validator). The read-only role, the READ ONLY
transaction and statement_timeout remain the backstop.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import List, Optional, Set

import re

import sqlglot
from sqlglot import exp
from sqlglot.errors import ParseError, TokenError

from app.config import get_settings


# Statement types that are allowed (read-only)
ALLOWED_ROOT_TYPES: Set[type] = {
    exp.Select,
    exp.Union,
    exp.Intersect,
    exp.Except,
    exp.With,  # WITH ... SELECT
}

# Expression types that indicate mutation / DDL
FORBIDDEN_TYPES: Set[type] = {
    exp.Insert,
    exp.Update,
    exp.Delete,
    exp.Drop,
    exp.Create,
    exp.Alter,
    exp.TruncateTable,
    exp.Grant,
    exp.Command,  # CATCH-ALL for VACUUM, COMMENT, REVOKE, etc. when parsed as Command
}

FORBIDDEN_KEYWORDS = {
    "INSERT",
    "UPDATE",
    "DELETE",
    "DROP",
    "ALTER",
    "TRUNCATE",
    "CREATE",
    "GRANT",
    "REVOKE",
    "COMMENT",
    "VACUUM",
    "COPY",
    "CALL",
    "EXECUTE",
    "DO",
    "SET",
    "RESET",
    "SHOW",
    "LISTEN",
    "NOTIFY",
    "LOAD",
    "LOCK",
    "REINDEX",
    "CLUSTER",
    "ANALYZE",
    "DISCARD",
    "PREPARE",
    "DEALLOCATE",
}


# Functions that must never run from the practice editor (lower-case names).
FORBIDDEN_FUNCTIONS: Set[str] = {
    # Sleeping / stalling a connection
    "pg_sleep", "pg_sleep_for", "pg_sleep_until",
    # Changing or reading server settings (set_config can disable statement_timeout)
    "set_config", "current_setting", "pg_reload_conf", "pg_current_logfile",
    # Server files
    "pg_stat_file", "pg_rotate_logfile",
    # Other sessions and the server
    "pg_terminate_backend", "pg_cancel_backend", "pg_promote",
    "pg_switch_wal", "pg_log_backend_memory_contexts",
    "pg_import_system_collations", "pg_backup_start", "pg_backup_stop",
    "pg_start_backup", "pg_stop_backup", "pg_notify",
    "inet_server_addr", "inet_server_port",
    # Sequences (write state even in otherwise read-only queries)
    "nextval", "setval",
    # Large objects (server-side lo_import/lo_export read and write files)
    "loread", "lowrite",
    # Run an arbitrary query string, bypassing this validator
    "query_to_xml", "query_to_xmlschema", "query_to_xml_and_xmlschema",
    "cursor_to_xml", "cursor_to_xmlschema",
    "database_to_xml", "database_to_xmlschema", "database_to_xml_and_xmlschema",
    "schema_to_xml", "schema_to_xmlschema", "schema_to_xml_and_xmlschema",
    # Full-text helpers whose text argument is executed as a query
    "ts_stat", "ts_rewrite",
}

# Whole families, matched by prefix.
FORBIDDEN_FUNCTION_PREFIXES = (
    "pg_read_",          # pg_read_file, pg_read_binary_file
    "pg_ls_",            # pg_ls_dir, pg_ls_logdir, pg_ls_waldir, ...
    "pg_file_",          # adminpack writers
    "lo_",               # lo_import, lo_export, lo_get, lo_put, ...
    "dblink",            # dblink, dblink_exec, dblink_connect, ...
    "pg_advisory_",      # session/transaction advisory locks
    "pg_try_advisory_",
    "pg_replication_",
    "pg_logical_",
    "pg_create_",        # replication slots, restore points
    "pg_drop_replication",
    "pg_copy_",          # replication slot copies
    "pg_stat_reset",
    "pg_wal_replay_",
)

# Padding/repeat functions with a literal length above this are refused: one
# value of repeat('x', 1e9) is ~1 GB that the server builds and the driver
# buffers in full, so the row/byte caps cannot help.
MAX_LITERAL_REPEAT = 1_000_000


def _is_forbidden_function(name: str) -> bool:
    lowered = name.lower()
    return lowered in FORBIDDEN_FUNCTIONS or lowered.startswith(FORBIDDEN_FUNCTION_PREFIXES)


# Transaction control (BEGIN/COMMIT/ROLLBACK/...) needs its own statement, so
# the single-statement and first-token rules in _token_policy_check already
# refuse it without banning columns named "start" or "release".

# First token a read-only practice query may start with.
_ALLOWED_FIRST_TOKENS = {"SELECT", "WITH", "VALUES", "TABLE", "("}

# U&"..." / U&'...' spell identifiers and strings with Unicode escapes, so
# U&"pg\005fsleep" is pg_sleep to PostgreSQL but not to a text match.
_UNICODE_ESCAPE_RE = re.compile(r"\bU&\s*['\"]", re.IGNORECASE)


def _tokens(sql: str):
    return sqlglot.tokenize(sql, dialect="postgres")


def _forbidden_function_call(sql: str) -> Optional[str]:
    """Token scan: any name directly followed by "(" that is on the deny-list.

    Token-based so it also catches quoted ("pg_sleep"(1)) and schema-qualified
    (pg_catalog.pg_sleep(1)) calls, and names sqlglot maps to its own classes.
    """
    try:
        tokens = _tokens(sql)
    except TokenError:
        return "Could not tokenise the query."
    for current, following in zip(tokens, tokens[1:]):
        if following.token_type == sqlglot.TokenType.L_PAREN and current.token_type in (
            sqlglot.TokenType.VAR,
            sqlglot.TokenType.IDENTIFIER,
        ):
            if _is_forbidden_function(current.text):
                return f"Function {current.text}() is not allowed in practice queries."
    return None


def _token_policy_check(sql: str) -> Optional[str]:
    """Checks that do not need a full parse, so they also cover SQL that
    sqlglot cannot parse but PostgreSQL might accept.

    - no U&"..." Unicode-escape identifiers/strings (deny-list bypass)
    - one statement only (no ';' left after the trailing one is stripped)
    - starts like a read-only query (SELECT / WITH / VALUES / TABLE / '(')
    - no forbidden keywords as bare tokens (string literals are ignored)
    - no SELECT ... INTO and no FOR SHARE / FOR KEY SHARE / FOR NO KEY UPDATE
    - no deny-listed function calls
    """
    if _UNICODE_ESCAPE_RE.search(sql):
        return "Unicode-escape names (U&\"...\") are not allowed in practice queries."
    try:
        tokens = _tokens(sql)
    except TokenError:
        return "Could not tokenise the query."
    if not tokens:
        return "No valid SQL statement found."
    if any(t.token_type == sqlglot.TokenType.SEMICOLON for t in tokens):
        return "Multiple statements are not allowed. Submit a single SELECT query."
    if tokens[0].text.upper() not in _ALLOWED_FIRST_TOKENS:
        return "Only SELECT / WITH / set-operation queries are allowed."
    bare_types = {sqlglot.TokenType.STRING, sqlglot.TokenType.IDENTIFIER}
    words = [
        "" if tok.token_type in bare_types else tok.text.upper() for tok in tokens
    ]
    for index, word in enumerate(words):
        if word in FORBIDDEN_KEYWORDS:
            return f"Forbidden keyword: {word}"
        if word == "INTO":
            return "SELECT ... INTO is not allowed."
        if word == "FOR" and index + 1 < len(words) and words[index + 1] in {
            "SHARE", "KEY", "NO", "UPDATE",
        }:
            return "Row locking (FOR UPDATE / FOR SHARE) is not allowed."
    return _forbidden_function_call(sql)


def _literal_number(node: Optional[exp.Expression]) -> Optional[float]:
    if isinstance(node, exp.Literal) and not node.is_string:
        try:
            return float(node.this)
        except ValueError:
            return None
    return None


_LENGTH_FUNCS = {"repeat", "lpad", "rpad", "space"}


def _length_argument(func: exp.Func) -> Optional[exp.Expression]:
    if isinstance(func, exp.Repeat):
        return func.args.get("times")
    if isinstance(func, exp.Pad):
        return func.args.get("expression")
    if isinstance(func, exp.Anonymous) and func.name.lower() in _LENGTH_FUNCS:
        args = func.expressions
        if func.name.lower() == "space":
            return args[0] if args else None
        return args[1] if len(args) > 1 else None
    return None


def _length_problem(length: Optional[exp.Expression]) -> Optional[str]:
    """Policy for repeat/lpad/rpad/space lengths.

    - a plain number literal must be <= MAX_LITERAL_REPEAT;
    - an expression that depends on the data (a column or an aggregate such
      as COUNT(*), e.g. the bar-chart idiom repeat('*', COUNT(*)::int)) is
      allowed;
    - any other constant expression (casts, parentheses, arithmetic,
      subqueries: repeat('x', 1000000000::int)) is refused, because it could
      hide a huge value from the literal check.
    Residual: a data-dependent length can still be large (e.g. a column that
    holds 1e9); statement_timeout and the result byte budget are the backstop.
    """
    if length is None:
        return None
    number = _literal_number(length)
    if number is not None:
        if number > MAX_LITERAL_REPEAT:
            return (
                f"Length {number:g} is too large; keep repeat/lpad/rpad lengths "
                f"under {MAX_LITERAL_REPEAT:,}."
            )
        return None
    if length.find(exp.Select) is not None:
        return "repeat/lpad/rpad lengths cannot come from a subquery."
    if length.find(exp.Column, exp.AggFunc, exp.Window) is not None:
        return None
    return (
        "repeat/lpad/rpad lengths must be a plain number under "
        f"{MAX_LITERAL_REPEAT:,} or come from a column."
    )


def _forbidden_ast_function(node: exp.Expression) -> Optional[str]:
    for func in node.find_all(exp.Func):
        name = func.name if isinstance(func, exp.Anonymous) else func.sql_name()
        if name and _is_forbidden_function(name):
            return f"Function {name}() is not allowed in practice queries."
        problem = _length_problem(_length_argument(func))
        if problem:
            return problem
    return None


def _max_paren_depth(sql: str) -> int:
    depth = deepest = 0
    for ch in sql:
        if ch == "(":
            depth += 1
            deepest = max(deepest, depth)
        elif ch == ")":
            depth = max(0, depth - 1)
    return deepest


@dataclass
class ValidationResult:
    ok: bool
    error: Optional[str] = None
    error_type: Optional[str] = None


def _contains_forbidden_ast(node: exp.Expression) -> Optional[str]:
    """Walk the AST and reject any forbidden node types."""
    for child in node.walk():
        for forbidden in FORBIDDEN_TYPES:
            if isinstance(child, forbidden):
                return f"Forbidden statement type: {type(child).__name__}"
        # Reject DDL-like commands
        if isinstance(child, exp.Command):
            cmd = (child.this or "").upper() if isinstance(child.this, str) else str(child.this).upper()
            return f"Forbidden command: {cmd or 'COMMAND'}"
    return None


def _keyword_fallback_check(sql: str) -> Optional[str]:
    """Secondary defence: scan tokens for forbidden keywords outside of string literals."""
    # Strip single-quoted and dollar-quoted string literals roughly
    cleaned = sql
    # Remove '--' line comments
    lines = []
    for line in cleaned.splitlines():
        if "--" in line:
            line = line[: line.index("--")]
        lines.append(line)
    cleaned = "\n".join(lines)
    # Remove /* */ block comments
    while "/*" in cleaned and "*/" in cleaned:
        start = cleaned.index("/*")
        end = cleaned.index("*/", start) + 2
        cleaned = cleaned[:start] + " " + cleaned[end:]

    # Tokenize roughly on whitespace and punctuation
    tokens = re.findall(r"[A-Za-z_]+", cleaned.upper())
    for token in tokens:
        if token in FORBIDDEN_KEYWORDS:
            return f"Forbidden keyword: {token}"
    return None


def validate_sql(sql: str) -> ValidationResult:
    """Validate that SQL is a single read-only statement."""
    if not sql or not sql.strip():
        return ValidationResult(ok=False, error="SQL query is empty.", error_type="VALIDATION")

    settings = get_settings()
    if len(sql) > settings.query_max_sql_chars:
        return ValidationResult(
            ok=False,
            error=f"Query is too long (limit {settings.query_max_sql_chars:,} characters).",
            error_type="VALIDATION",
        )
    # Deep nesting blows the parser's recursion limit (RecursionError -> 500).
    if _max_paren_depth(sql) > settings.query_max_nesting_depth:
        return ValidationResult(
            ok=False,
            error=f"Query is nested too deeply (limit {settings.query_max_nesting_depth} levels).",
            error_type="VALIDATION",
        )

    stripped = sql.strip().rstrip(";")

    # Parser-independent checks first, so they hold whether or not sqlglot
    # understands the query.
    token_err = _token_policy_check(stripped)
    if token_err:
        error_type = "VALIDATION" if token_err.startswith("No valid") else "FORBIDDEN"
        return ValidationResult(ok=False, error=token_err, error_type=error_type)

    # Reject multiple statements (semicolon-separated)
    # Parse with sqlglot — it can return a list for multiple statements
    try:
        statements = sqlglot.parse(stripped, dialect="postgres")
    except (ParseError, TokenError):
        # Middle ground for SQL sqlglot cannot parse. "SELECT ( ; COMMIT" used
        # to slip through here; it is now refused by _token_policy_check above
        # (second statement), as is anything not starting like a query, any
        # forbidden keyword, SELECT INTO, row locks, U&"..." names and every
        # deny-listed function call. What is left is a single SELECT/WITH
        # statement that sqlglot does not understand: valid PostgreSQL-only
        # syntax or a typo. It goes to PostgreSQL inside a READ ONLY
        # transaction, as the read-only role, under statement_timeout, so the
        # learner sees PostgreSQL's real error and position.
        kw_err = _keyword_fallback_check(stripped)
        if kw_err:
            return ValidationResult(ok=False, error=kw_err, error_type="FORBIDDEN")
        return ValidationResult(ok=True)
    except RecursionError:
        return ValidationResult(
            ok=False,
            error="Query is nested too deeply to check.",
            error_type="VALIDATION",
        )

    # Filter out None (empty statements)
    statements = [s for s in statements if s is not None]

    if len(statements) == 0:
        return ValidationResult(ok=False, error="No valid SQL statement found.", error_type="VALIDATION")

    if len(statements) > 1:
        return ValidationResult(
            ok=False,
            error="Multiple statements are not allowed. Submit a single SELECT query.",
            error_type="FORBIDDEN",
        )

    stmt = statements[0]

    # Unwrap WITH — the root may be With wrapping a Select/Union
    root = stmt
    if isinstance(stmt, exp.With):
        root = stmt.this or stmt

    allowed = False
    for t in ALLOWED_ROOT_TYPES:
        if isinstance(root, t) or isinstance(stmt, t):
            allowed = True
            break

    if not allowed:
        return ValidationResult(
            ok=False,
            error=f"Only SELECT / WITH / set-operation queries are allowed. Got: {type(root).__name__}",
            error_type="FORBIDDEN",
        )

    ast_err = _contains_forbidden_ast(stmt)
    if ast_err:
        return ValidationResult(ok=False, error=ast_err, error_type="FORBIDDEN")

    # SELECT ... INTO creates a table; FOR UPDATE/SHARE takes row locks.
    if stmt.find(exp.Into) is not None:
        return ValidationResult(
            ok=False, error="SELECT ... INTO is not allowed.", error_type="FORBIDDEN"
        )
    if stmt.find(exp.Lock) is not None:
        return ValidationResult(
            ok=False,
            error="Row locking (FOR UPDATE / FOR SHARE) is not allowed.",
            error_type="FORBIDDEN",
        )

    func_err = _forbidden_ast_function(stmt) or _forbidden_function_call(stripped)
    if func_err:
        return ValidationResult(ok=False, error=func_err, error_type="FORBIDDEN")

    kw_err = _keyword_fallback_check(stripped)
    if kw_err:
        return ValidationResult(ok=False, error=kw_err, error_type="FORBIDDEN")

    return ValidationResult(ok=True)


def sanitize_error_message(message: str) -> str:
    """Strip credentials, usernames, hosts and server paths from DB errors.

    Errors go straight to the browser, so connection details, role names and
    file system paths from the database server are replaced. Column/table
    names in ordinary SQL errors are left alone.
    """
    msg = message
    # Remove connection strings
    msg = re.sub(r"postgres(?:ql)?(\+\w+)?://[^\s]+", "[redacted]", msg, flags=re.IGNORECASE)
    msg = re.sub(r"password[=:]\s*\S+", "password=[redacted]", msg, flags=re.IGNORECASE)
    msg = re.sub(r"host[=:]\s*\S+", "host=[redacted]", msg, flags=re.IGNORECASE)
    # libpq/asyncpg: connection to server at "db.local" (10.0.0.5), port 5432 failed
    msg = re.sub(
        r'server at "[^"]*"(\s*\([^)]*\))?(,\s*port \d+)?',
        "server [redacted]",
        msg,
        flags=re.IGNORECASE,
    )
    # for user "alice" / role "sql_readonly" / database "sqlp_x"
    msg = re.sub(
        r'\b(user|role|database)\s+"[^"]*"', r'\1 "[redacted]"', msg, flags=re.IGNORECASE
    )
    # Absolute server paths: "/var/lib/postgresql/data/x", /home/alice/...
    msg = re.sub(r'"/[^"\s]*"', '"[path]"', msg)
    msg = re.sub(r"(?<![\w/])/(?:[\w.-]+/)+[\w.-]*", "[path]", msg)
    msg = re.sub(r"\b[A-Za-z]:\\[^\s\"']+", "[path]", msg)
    # IPv4 addresses
    msg = re.sub(r"\b\d{1,3}(?:\.\d{1,3}){3}\b", "[ip]", msg)
    return msg
