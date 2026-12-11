import { defineConceptNote } from "../../../lib/klib/types";

/**
 * C4 (devtools). PostgreSQL as a server, not as a SQL dialect (the SQL notes cover the language).
 * Server commands (psql, pg_dump, VACUUM) are illustrative; the SQL parts that work in PGlite are executed.
 */
export default defineConceptNote({
  version: 1,
  id: "dev-postgresql-server",
  subject: "devtools",
  category: "Databases",
  title: "PostgreSQL as a server: psql, roles, schemas, VACUUM and backups",
  difficulty: "Intermediate",
  summary: "Running PostgreSQL means more than writing SQL: connecting with psql and connection strings, organizing a cluster into databases and schemas, granting least privilege through roles, letting autovacuum clean up row versions, and taking backups with pg_dump.",
  keywords: ["postgresql server", "psql", "connection string", "role", "grant", "database vs schema", "search_path", "postgresql.conf", "pg_hba.conf", "vacuum", "autovacuum", "mvcc", "pg_dump", "pg_restore", "connection pooling"],
  tags: ["postgresql", "database-admin", "devops"],
  estMinutes: 25,
  topics: ["dev-postgresql", "dev-database-connections"],
  prerequisites: ["note:intro-to-sql", "day:d031"],
  related: ["map:postgresql-fundamentals", "note:python-database-connectivity", "note:transactions", "note:indexes", "klib:dev-docker", "day:e091"],
  status: "published",
  covers: { notes: ["python-database-connectivity", "transactions"] },

  learn: [
    "How a PostgreSQL server is organized: cluster, databases, schemas, and the `search_path` that resolves unqualified names.",
    "How to connect with psql and connection strings, and which psql meta-commands you will use every day.",
    "How roles, `LOGIN` and `GRANT` give each application and person only the rights they need.",
    "Why updates leave dead row versions behind (MVCC), and what VACUUM and autovacuum do about it.",
    "How logical backups with `pg_dump` / `pg_restore` work, and where configuration lives.",
  ],
  definition:
    "A **PostgreSQL server** (one running instance, also called a **cluster**) manages several **databases**. Each client connection is to exactly one database and is served by its own backend process. Inside a database, **schemas** are namespaces that hold tables, views and functions. **Roles** are the accounts: a role with `LOGIN` can connect, and privileges are granted to roles. The server keeps old row versions for concurrent readers (**MVCC**) and reclaims them with **VACUUM**, normally run automatically by **autovacuum**.",
  why:
    "Applications fail in production for server reasons as often as for SQL reasons: a wrong connection string, a role with too many (or too few) privileges, tables in the wrong schema, a table bloated because vacuum could not keep up, or no tested backup. Knowing the server's moving parts lets you set up a database safely for an app, debug \"relation does not exist\" and \"permission denied\" quickly, and recover when something goes wrong.",
  analogy:
    "The server is an office building. Databases are separate floors (you take the lift to one floor per visit), schemas are rooms on a floor, tables are filing cabinets. Roles are staff badges that open specific doors, and VACUUM is the cleaning crew that clears out superseded paperwork so the cabinets do not overflow.",
  howItWorks: [
    {
      heading: "Cluster, databases, schemas",
      blocks: [
        { type: "prose", md: "A query can join tables across schemas of the same database (`crm.customers JOIN billing.invoices`), but not across databases: a connection is bound to one database. Roles, however, are cluster-wide. Every database starts with a `public` schema. An unqualified name like `customers` is looked up through the `search_path` setting (by default `\"$user\", public`): the first schema that contains it wins." },
        { type: "callout", tone: "tip", title: "One app, one database, several schemas", md: "A common layout is one database per application, with schemas for areas (`staging`, `core`, `reporting`) and schema-qualified names in migrations and pipelines so nothing depends on `search_path`." },
      ],
    },
    {
      heading: "Connecting: psql and connection strings",
      blocks: [
        { type: "prose", md: "Clients need host, port (default 5432), database, user and a password or other credential. libpq-based clients (psql, psycopg) accept a URI `postgresql://user:password@host:5432/dbname?sslmode=require` or a keyword string `host=... dbname=... user=...`. Special characters in the password must be percent-encoded in the URI. Passwords should come from the environment, a `~/.pgpass` file or a secret store, never from code." },
        { type: "prose", md: "Which clients may connect, from where, and how they authenticate (for example `scram-sha-256`) is decided by `pg_hba.conf`. Each connection costs a server process, so `max_connections` is a real limit; web apps use a **connection pool** (in the driver, or a pooler such as PgBouncer) instead of opening a connection per request." },
      ],
    },
    {
      heading: "Roles and privileges",
      blocks: [
        { type: "bullets", items: [
          "`CREATE ROLE name LOGIN PASSWORD '...'` makes a user; a role without `LOGIN` acts as a group.",
          "`GRANT readonly TO analyst` makes `analyst` a member and gives it the group's privileges.",
          "Access needs two levels: `USAGE` on the schema **and** a privilege (`SELECT`, `INSERT`...) on the table.",
          "`ALTER DEFAULT PRIVILEGES` covers tables created later; `GRANT ... ON ALL TABLES` only covers existing ones.",
          "Applications connect as a dedicated role that owns nothing it does not need, never as a superuser.",
        ] },
      ],
    },
    {
      heading: "MVCC, VACUUM and autovacuum",
      blocks: [
        { type: "prose", md: "An `UPDATE` writes a **new row version** and marks the old one as expired; a `DELETE` only marks it. Old versions stay until no running transaction can still see them, so readers never block writers. **VACUUM** marks the space of these dead versions as reusable and keeps the visibility map current; `VACUUM FULL` rewrites the table to return space to the operating system but takes an exclusive lock. **ANALYZE** refreshes the statistics the planner uses. **Autovacuum** runs both in the background based on how many rows changed; it also freezes old transaction ids to prevent transaction-id wraparound." },
        { type: "callout", tone: "warning", title: "What blocks cleanup", md: "A long-running or `idle in transaction` session keeps old row versions visible, so VACUUM cannot remove them and tables bloat. Watch for these sessions in `pg_stat_activity`." },
      ],
    },
    {
      heading: "Configuration and backups",
      blocks: [
        { type: "prose", md: "Settings live in `postgresql.conf` (or are changed with `ALTER SYSTEM`), can be overridden per role, database or session, and are visible through `SHOW name` and the `pg_settings` view. Some take effect on reload, some need a restart (`pg_settings.context` says which)." },
        { type: "prose", md: "`pg_dump` makes a consistent **logical** backup of one database (SQL text, or the custom format `-Fc` that `pg_restore` can restore selectively and in parallel). Roles and other cluster-wide objects need `pg_dumpall --globals-only`. **Physical** backups (`pg_basebackup` plus WAL archiving) copy the whole cluster and allow point-in-time recovery. A backup only counts once a restore has been tested." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "architecture",
        title: "Inside one PostgreSQL server",
        desc: "Clients psql and an application connect through pg_hba.conf authentication to the server. The server holds cluster-wide roles and two databases. Database shop has schemas public, crm and billing with tables. Each connection is bound to one database. Autovacuum workers and the WAL serve the whole cluster; pg_dump reads one database for a logical backup.",
        provenance: "conceptual",
        direction: "right",
        groups: [
          { id: "clients", label: "Clients", tone: "graphite" },
          { id: "cluster", label: "Server (cluster): roles, config, WAL", tone: "definition" },
          { id: "shop", label: "Database: shop", tone: "result" },
          { id: "other", label: "Database: analytics", tone: "result", style: "dashed" },
        ],
        nodes: [
          { id: "psql", label: "psql", sub: "interactive terminal", shape: "actor", group: "clients" },
          { id: "app", label: "Application", sub: "connection pool", shape: "service", group: "clients" },
          { id: "hba", label: "pg_hba.conf", sub: "who, from where, how", shape: "doc", group: "cluster" },
          { id: "roles", label: "Roles", sub: "cluster-wide: app_rw, readonly", shape: "box", tone: "advanced", group: "cluster" },
          { id: "av", label: "Autovacuum", sub: "VACUUM + ANALYZE", shape: "service", group: "cluster" },
          { id: "public", label: "schema public", shape: "db", group: "shop" },
          { id: "crm", label: "schema crm", sub: "customers", shape: "db", group: "shop" },
          { id: "billing", label: "schema billing", sub: "invoices", shape: "db", group: "shop" },
          { id: "an", label: "schema reporting", shape: "db", group: "other" },
          { id: "dump", label: "pg_dump", sub: "logical backup of one database", shape: "doc" },
        ],
        edges: [
          { from: "psql", to: "hba", label: "connect" },
          { from: "app", to: "hba", label: "connect" },
          { from: "hba", to: "roles", label: "authenticate as a role" },
          { from: "roles", to: "crm", label: "GRANT USAGE / SELECT" },
          { from: "av", to: "billing", label: "reclaim dead rows", style: "dashed" },
          { from: "crm", to: "dump", label: "pg_dump shop", style: "dotted" },
        ],
        steps: [
          { label: "Step 1: a client connects to one database and is authenticated", show: ["psql", "app", "hba", "roles"] },
          { label: "Step 2: schemas organize objects inside that database", show: ["public", "crm", "billing", "an"] },
          { label: "Step 3: autovacuum keeps tables healthy in the background", show: ["av"] },
          { label: "Step 4: pg_dump backs up one database at a time", show: ["dump"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "Database vs schema",
      columns: [{ title: "Database", tone: "definition" }, { title: "Schema", tone: "result" }],
      rows: [
        { label: "Contains", cells: ["Schemas", "Tables, views, functions, types"] },
        { label: "Chosen by", cells: ["The connection (`dbname=`); switch with `\\c` in psql", "Qualified name `schema.table` or `search_path`"] },
        { label: "Cross-queries", cells: ["Not in one query (needs extensions such as postgres_fdw)", "Yes, join across schemas freely"] },
        { label: "Typical use", cells: ["Separate applications or tenants", "Areas of one application: staging, core, reporting"] },
        { label: "Backup unit", cells: ["`pg_dump dbname`", "`pg_dump -n schema dbname`"] },
      ],
    },
  ],
  syntax: {
    lang: "text",
    template: "postgresql://{user}:{password}@{host}:{port}/{dbname}?{options}",
    parts: [
      { key: "user", label: "user", md: "The role to log in as (must have `LOGIN`)." },
      { key: "password", label: "password", md: "Percent-encode special characters. Prefer leaving it out and supplying it via `PGPASSWORD`, `~/.pgpass` or a secret store.", optional: true, tone: "warning" },
      { key: "host", label: "host", md: "Server name or IP; a Compose service name inside a container network." },
      { key: "port", label: "port", md: "Default `5432`.", optional: true },
      { key: "dbname", label: "dbname", md: "The one database this connection uses." },
      { key: "options", label: "options", md: "For example `sslmode=require`, `application_name=etl`, `connect_timeout=5`.", optional: true, tone: "advanced" },
    ],
  },
  examples: [
    {
      title: "A psql session: the meta-commands you use daily",
      lang: "bash",
      code: `psql "postgresql://app_admin@localhost:5432/shop"

shop=> \\l
shop=> \\dn
shop=> \\dt crm.*
shop=> \\d crm.customers
shop=> \\du
shop=> \\x auto
shop=> \\c analytics
analytics=> \\q`,
      run: "none",
      outputNote: "Illustrative: needs a running PostgreSQL server and the `psql` client (for example the Docker setup in the Docker note). Backslash meta-commands are interpreted by psql itself, not sent to the server as SQL; they take the rest of the line as arguments, so do not put SQL comments after them.",
      walkthrough: [
        { lines: [1, 1], md: "Connect with a URI; psql prompts for the password (or reads `PGPASSWORD` / `~/.pgpass`). The prompt shows the current database." },
        { lines: [3, 5], md: "`\\l` lists the server's databases, `\\dn` the schemas of the current one, `\\dt crm.*` the tables in one schema." },
        { lines: [6, 7], md: "`\\d table` describes a table; `\\du` lists roles with attributes such as Superuser or Cannot login." },
        { lines: [8, 10], md: "`\\x auto` switches wide results to one-field-per-line; `\\c` opens a new connection to a different database, because a connection cannot switch databases with SQL." },
      ],
    },
    {
      title: "Schemas and search_path decide which table a name means",
      lang: "sql",
      setup: `-- make the example re-runnable: schemas other than public persist between runs
DROP SCHEMA IF EXISTS crm CASCADE;
DROP SCHEMA IF EXISTS billing CASCADE;
CREATE SCHEMA crm;
CREATE SCHEMA billing;
CREATE TABLE crm.customers (id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE billing.customers (id int PRIMARY KEY, card_last4 text NOT NULL);
INSERT INTO crm.customers VALUES (1, 'Asha'), (2, 'Ben'), (3, 'Chen');
INSERT INTO billing.customers VALUES (1, '4242');`,
      code: `SET search_path = billing, public;
SELECT current_schema() AS first_in_path,
       (SELECT count(*) FROM customers) AS unqualified_rows,
       (SELECT count(*) FROM crm.customers) AS crm_rows;
RESET search_path;`,
      run: "pglite",
      output: { kind: "table", columns: ["first_in_path", "unqualified_rows", "crm_rows"], rows: [["billing", "1", "3"]] },
      walkthrough: [
        { lines: [1, 1], md: "Two schemas each contain a table called `customers`. Setting `search_path` to `billing, public` makes `billing` the first place unqualified names are looked up." },
        { lines: [2, 3], md: "`current_schema()` reports `billing`, and the unqualified `customers` resolves to `billing.customers` (1 row)." },
        { lines: [4, 4], md: "A schema-qualified name ignores `search_path`: `crm.customers` has 3 rows. Qualify names in migrations and pipelines." },
        { lines: [5, 5], md: "`RESET` returns the session to the server's default setting." },
      ],
    },
    {
      title: "Least privilege: a read-only group and a login role",
      lang: "sql",
      setup: `-- make the example re-runnable: roles are cluster-wide and persist between runs
DROP SCHEMA IF EXISTS reporting CASCADE;
DROP ROLE IF EXISTS analyst_ana;
DROP ROLE IF EXISTS readonly;
CREATE SCHEMA reporting;
CREATE TABLE reporting.daily_sales (day date PRIMARY KEY, revenue numeric(10,2) NOT NULL);`,
      code: `CREATE ROLE readonly NOLOGIN;
GRANT USAGE ON SCHEMA reporting TO readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO readonly;
CREATE ROLE analyst_ana LOGIN PASSWORD 'change-me' IN ROLE readonly;
SELECT rolname, rolcanlogin,
       has_table_privilege(rolname, 'reporting.daily_sales', 'SELECT') AS can_select,
       has_table_privilege(rolname, 'reporting.daily_sales', 'INSERT') AS can_insert
FROM pg_roles
WHERE rolname IN ('readonly', 'analyst_ana')
ORDER BY rolname;`,
      run: "pglite",
      output: {
        kind: "table",
        columns: ["rolname", "rolcanlogin", "can_select", "can_insert"],
        rows: [["analyst_ana", true, true, false], ["readonly", false, true, false]],
      },
      walkthrough: [
        { lines: [1, 1], md: "`readonly` has no `LOGIN`: it is a group that only carries privileges." },
        { lines: [2, 3], md: "Two grants are needed: `USAGE` to look inside the schema and `SELECT` on its tables. `ON ALL TABLES` covers existing tables only; use `ALTER DEFAULT PRIVILEGES` for future ones." },
        { lines: [4, 4], md: "`analyst_ana` can log in and is created as a member of `readonly`, inheriting its privileges. (Use a real secret, never a password in a script you commit.)" },
        { lines: [5, 10], md: "`has_table_privilege` checks effective rights: both roles may `SELECT`, neither may `INSERT`, and only the member can log in." },
      ],
    },
    {
      title: "MVCC: an UPDATE writes a new row version",
      lang: "sql",
      setup: `CREATE TABLE stock (id int PRIMARY KEY, qty int NOT NULL);
INSERT INTO stock VALUES (1, 10), (2, 5);
CREATE TABLE version_log (step text, id int, qty int, tuple_location text);`,
      code: `INSERT INTO version_log SELECT 'before', id, qty, ctid::text FROM stock;
UPDATE stock SET qty = qty - 1 WHERE id = 1;
INSERT INTO version_log SELECT 'after', id, qty, ctid::text FROM stock;
SELECT id, step, qty, tuple_location FROM version_log ORDER BY id, step DESC;`,
      run: "pglite",
      output: {
        kind: "table",
        columns: ["id", "step", "qty", "tuple_location"],
        rows: [[1, "before", 10, "(0,1)"], [1, "after", 9, "(0,3)"], [2, "before", 5, "(0,2)"], [2, "after", 5, "(0,2)"]],
      },
      walkthrough: [
        { lines: [1, 1], md: "`ctid` is the system column giving a row version's physical location as (page, item). Row 1 is at `(0,1)`, row 2 at `(0,2)`." },
        { lines: [2, 2], md: "The update does not overwrite row 1 in place: PostgreSQL writes a new version at `(0,3)` and marks `(0,1)` as dead once no transaction needs it." },
        { lines: [3, 4], md: "Row 2 was not updated, so it stays at `(0,2)`. The dead version at `(0,1)` occupies space until VACUUM marks it reusable; that is the job autovacuum does continuously." },
      ],
    },
    {
      title: "Checking vacuum health and settings",
      lang: "sql",
      code: `SELECT relname, n_live_tup, n_dead_tup, last_vacuum, last_autovacuum, last_autoanalyze
FROM pg_stat_user_tables
ORDER BY n_dead_tup DESC
LIMIT 5;

VACUUM (VERBOSE, ANALYZE) stock;

SHOW autovacuum;
SELECT name, setting, context FROM pg_settings WHERE name LIKE 'autovacuum%' ORDER BY name;`,
      run: "none",
      outputNote: "Illustrative: statistics and autovacuum activity come from a real, busy server, so the numbers differ on every system and none are shown. `VACUUM` must run outside a transaction block, one statement at a time; run these in psql against your own server.",
      walkthrough: [
        { lines: [1, 4], md: "`pg_stat_user_tables` shows live and dead row-version estimates per table and when vacuum and analyze last ran. Tables with many dead rows and an old `last_autovacuum` deserve a look." },
        { lines: [6, 6], md: "A manual `VACUUM (VERBOSE, ANALYZE)` reclaims dead versions for reuse and refreshes planner statistics, reporting what it did." },
        { lines: [8, 9], md: "`SHOW` and `pg_settings` reveal the autovacuum settings; `context` tells whether a change needs a reload (`sighup`) or a restart (`postmaster`)." },
      ],
    },
    {
      title: "Logical backup and restore with pg_dump",
      lang: "bash",
      code: `pg_dump --format=custom --file=shop.dump "postgresql://backup_user@db.internal:5432/shop"
pg_dumpall --globals-only --file=globals.sql -h db.internal -U postgres

createdb -h localhost -U postgres shop_restore_test
pg_restore --dbname=shop_restore_test --jobs=4 --no-owner shop.dump
pg_restore --list shop.dump | head`,
      run: "none",
      outputNote: "Illustrative: requires PostgreSQL client tools and servers to back up and restore into. Always restore into a scratch database to prove the backup works.",
      walkthrough: [
        { lines: [1, 1], md: "Dump one database in the custom format: compressed, consistent (taken in one snapshot while the database stays online) and restorable selectively." },
        { lines: [2, 2], md: "Roles and tablespaces are cluster-wide, so `pg_dump` does not include them; `pg_dumpall --globals-only` does." },
        { lines: [4, 5], md: "Create an empty database and restore into it with parallel jobs; `--no-owner` assigns objects to the restoring role, useful when original roles do not exist." },
        { lines: [6, 6], md: "`--list` prints the archive's table of contents without restoring anything." },
      ],
    },
    {
      title: "Reading and building a connection string safely",
      lang: "python",
      code: `from urllib.parse import parse_qs, quote, unquote, urlsplit

password = "s3cr@t/pw"                       # contains characters with URL meaning
url = f"postgresql://report_user:{quote(password, safe='')}@db.internal:5432/shop?sslmode=require&application_name=etl"
print(url.replace(quote(password, safe=""), "***"))

parts = urlsplit(url)
print("user    :", parts.username)
print("host    :", parts.hostname)
print("port    :", parts.port)
print("database:", parts.path.lstrip("/"))
print("options :", {k: v[0] for k, v in parse_qs(parts.query).items()})
print("password round-trips:", unquote(parts.password) == password)

keyword_form = " ".join([f"host={parts.hostname}", f"port={parts.port}",
                         f"dbname={parts.path.lstrip('/')}", f"user={parts.username}", "sslmode=require"])
print(keyword_form)`,
      run: "cpython",
      output: {
        kind: "text",
        text: `postgresql://report_user:***@db.internal:5432/shop?sslmode=require&application_name=etl
user    : report_user
host    : db.internal
port    : 5432
database: shop
options : {'sslmode': 'require', 'application_name': 'etl'}
password round-trips: True
host=db.internal port=5432 dbname=shop user=report_user sslmode=require`,
      },
      walkthrough: [
        { lines: [3, 4], md: "`@` and `/` would break the URI, so the password is percent-encoded with `quote(..., safe='')` before it goes into the string." },
        { lines: [5, 5], md: "Print or log connection strings only with the password masked." },
        { lines: [7, 13], md: "`urlsplit` recovers each part a driver needs; query parameters become libpq options such as `sslmode`. Decoding the password gives back the original exactly." },
        { lines: [15, 17], md: "The same settings in libpq's keyword/value form, which psql and psycopg also accept (password left out: supply it from the environment)." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Connecting the application as a superuser",
      wrong: { lang: "text", code: "DATABASE_URL=postgresql://postgres:pw@db:5432/shop" },
      right: { lang: "text", code: "DATABASE_URL=postgresql://shop_app:pw@db:5432/shop   -- owns only what it needs" },
      why: "A superuser bypasses every permission check: one SQL-injection bug or bad migration can drop anything in the cluster. Give the app a dedicated role with the minimum privileges.",
    },
    {
      title: "Granting SELECT but not USAGE on the schema",
      wrong: { lang: "sql", code: "GRANT SELECT ON ALL TABLES IN SCHEMA reporting TO readonly;\n-- readonly: permission denied for schema reporting" },
      right: { lang: "sql", code: "GRANT USAGE ON SCHEMA reporting TO readonly;\nGRANT SELECT ON ALL TABLES IN SCHEMA reporting TO readonly;\nALTER DEFAULT PRIVILEGES IN SCHEMA reporting GRANT SELECT ON TABLES TO readonly;" },
      why: "Schema access and table access are separate privileges, and `ON ALL TABLES` does not cover tables created later.",
    },
    {
      title: "Treating schemas and databases as interchangeable",
      wrong: { md: "Putting staging and reporting data in two databases and then trying to join them in one query." },
      right: { md: "Use schemas in one database for data you query together; use separate databases for things that must stay isolated." },
      why: "A connection reads one database; cross-database joins need extensions such as postgres_fdw.",
    },
    {
      title: "Disabling autovacuum or leaving transactions open",
      wrong: { md: "Turning autovacuum off \"for performance\", or an app that keeps a session `idle in transaction` for hours." },
      right: { md: "Leave autovacuum on (tune it per table if needed), commit promptly, and set `idle_in_transaction_session_timeout`." },
      why: "Dead row versions accumulate (bloat, slower scans), statistics go stale, and in the worst case the server must stop to prevent transaction-id wraparound.",
    },
    {
      title: "A backup that was never restored",
      wrong: { md: "A nightly `pg_dump` cron job nobody has ever restored from." },
      right: { md: "Restore regularly into a scratch database, check row counts, and back up globals (roles) too." },
      why: "Backups fail silently (wrong database, missing roles, full disk); only a restore proves them.",
    },
  ],
  whenToUse: [
    "Setting up a database for a new application: create a database, schemas, an owner role and a least-privilege app role.",
    "Debugging \"relation does not exist\" (check schema and `search_path`) or \"permission denied\" (check `USAGE` and table grants).",
    "Before going live: confirm autovacuum is on, connections go through a pool, and a backup has been restored successfully.",
  ],
  whenNotToUse: [
    "On a managed PostgreSQL service, do not hand-edit server files: change settings through the provider's parameter groups and use its backups (but still test restores).",
    "Do not use `pg_dump` as the only backup for a large, busy database that needs point-in-time recovery: use physical backups with WAL archiving.",
  ],
  interview: [
    { q: "What is the difference between a database and a schema in PostgreSQL?", a: "A server (cluster) holds databases; a connection is bound to one database. A schema is a namespace inside a database holding tables, views and functions; queries can join across schemas but not across databases. Roles are cluster-wide.", level: "Beginner" },
    { q: "Why does PostgreSQL need VACUUM?", a: "MVCC: updates and deletes leave old row versions so concurrent transactions see a consistent snapshot. VACUUM marks versions no transaction can see as reusable space, updates the visibility map, and freezes old transaction ids to prevent wraparound. Autovacuum does this automatically; ANALYZE refreshes planner statistics.", level: "Intermediate" },
    { q: "VACUUM vs VACUUM FULL?", a: "Plain VACUUM runs alongside normal reads and writes and makes space reusable inside the table but rarely shrinks the file. VACUUM FULL rewrites the table into a new, compact file and returns space to the OS, but holds an ACCESS EXCLUSIVE lock for the whole time.", level: "Intermediate" },
    { q: "How would you give an analyst read-only access to one schema?", a: "Create a NOLOGIN group role, `GRANT USAGE ON SCHEMA` and `GRANT SELECT ON ALL TABLES IN SCHEMA` to it, add `ALTER DEFAULT PRIVILEGES` for future tables, then create the analyst's LOGIN role as a member of the group.", level: "Intermediate" },
    { q: "pg_dump vs physical backup?", a: "pg_dump is a logical, consistent snapshot of one database that restores across versions and selectively, but restores by replaying SQL and has no point-in-time recovery. Physical backups (pg_basebackup + archived WAL) copy the whole cluster at file level and allow restoring to any moment covered by the WAL.", level: "Advanced" },
    { q: "Why use a connection pool?", a: "Each PostgreSQL connection is a server process with memory cost and `max_connections` is limited; opening a connection per request is slow and can exhaust it. A pool keeps a small set of connections open and lends them to requests.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "map:postgresql-fundamentals", label: "Mind map: PostgreSQL fundamentals", href: "/mindmaps/postgresql-fundamentals" },
    { entryId: "note:python-database-connectivity", label: "Theory note: Python database connectivity (drivers, parameters, pooling)", href: "/notes/python-database-connectivity" },
    { entryId: "note:transactions", label: "Theory note: transactions (the other half of MVCC)", href: "/notes/transactions" },
    { entryId: "day:e091", label: "Daily e091: Python to PostgreSQL connections", href: "/daily/engineer/day/91" },
    { entryId: "day:e155", label: "Daily e155: PostgreSQL in a Docker container", href: "/daily/engineer/day/155" },
  ],
  practice: [
    { kind: "daily", ref: "e091", href: "/daily/engineer/day/91", label: "Daily e091: Python to PostgreSQL connections" },
    { kind: "daily", ref: "e155", href: "/daily/engineer/day/155", label: "Daily e155: PostgreSQL in a container" },
    { kind: "project", ref: "csv-to-postgres-etl", href: "/projects-lab/csv-to-postgres-etl", label: "Project: CSV to PostgreSQL ETL" },
  ],
  revision: [
    "Server (cluster) > databases > schemas > tables; one connection = one database; roles are cluster-wide.",
    "Unqualified names follow `search_path` (default `\"$user\", public`); qualify names in migrations.",
    "Access = `USAGE` on schema + table privilege; `ALTER DEFAULT PRIVILEGES` for future tables.",
    "Apps use a dedicated least-privilege role and a connection pool, never a superuser.",
    "UPDATE/DELETE leave dead versions (MVCC); autovacuum reclaims them and runs ANALYZE.",
    "Long-open transactions block cleanup.",
    "`pg_dump -Fc` + `pg_restore` for one database; `pg_dumpall --globals-only` for roles; test restores.",
  ],
  keyTerms: [
    { term: "Cluster", md: "In PostgreSQL terms, one server instance and its data directory, holding several databases." },
    { term: "search_path", md: "The ordered list of schemas used to resolve unqualified object names." },
    { term: "MVCC", md: "Multiversion concurrency control: each transaction sees a snapshot, implemented by keeping several row versions." },
    { term: "Dead tuple", md: "A row version no longer visible to any transaction; VACUUM makes its space reusable." },
    { term: "pg_hba.conf", md: "Host-based authentication file: which roles may connect to which databases, from where, and with what method." },
  ],
  references: [
    "PostgreSQL 18 documentation: psql",
    "PostgreSQL 18 documentation: Schemas (Data Definition)",
    "PostgreSQL 18 documentation: Database Roles and Privileges",
    "PostgreSQL 18 documentation: Connection Strings (libpq)",
    "PostgreSQL 18 documentation: Routine Vacuuming",
    "PostgreSQL 18 documentation: Backup and Restore (SQL Dump, Continuous Archiving)",
    "PostgreSQL 18 documentation: The pg_hba.conf File",
  ],
});
