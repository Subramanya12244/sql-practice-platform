import { defineHandwrittenNote } from "../../../lib/dual/types";

/** Handwritten counterpart of content/notes/airflow/airflow-connections.md (/notes/airflow-connections). Converter D3. */
export default defineHandwrittenNote({
  version: 1,
  sourceId: "note:airflow-connections",
  sourceHash: "1c6656d17776",
  title: "Airflow Connections: named credentials resolved at run time",
  summary: "A Connection is a named credential record (conn_id) that operators and hooks look up at run time, first in a secrets backend, then in AIRFLOW_CONN_ environment variables, then in the encrypted metadata database, so secrets stay out of DAG code.",
  author: "D3",
  status: "published",
  review: { content: "passed", visual: "passed", reviewer: "HRX", notes: ["lead: fixed per HP1 re-check: diamond sub is now 'conn_id, upper case'; the full name AIRFLOW_CONN_WAREHOUSE moved to the diagram caption", "lead: fixed per HP1: diamond label shortened to '2 env var set?' with the variable name in the sub, so no mid-token split", "Content: changes-requested. (1) how-it-works example (:75, :78, :81): the output line `conn_type: postgresql`, the walkthrough 'scheme = type' and the outputNote 'Airflow reads the same URI parts into the Connection fields' imply the Connection's conn_type is `postgresql`. Airflow normalises it: Connection._normalize_conn_type maps 'postgresql' to 'postgres' (airflow/models/connection.py:229-231, Airflow 2.10.5), so the source URI (.md:41) yields conn_type='postgres'. Fix: print the label as `scheme:` and add to the walkthrough/outputNote that Airflow maps the scheme `postgresql` to conn_type `postgres`. (2) examples, code annotation line 12 (:126): '`ds` is templated per run' is imprecise: in a TaskFlow `@task` function `ds=None` is injected from the run's context; no Jinja templating happens and the f-string is plain Python. Say '`ds` is injected from the run context'.", "Everything else checked: env-var naming, URI encoding, hooks resolved at run time, secrets backends match the source; cpython example re-run and matches; code verbatim. Optional: sequence edge m5 (:153) labels the external API -> task arrow 'response -> len(resp.json())'; the response returns through HttpHook.run and the task computes len.", "Visual: changes-requested. (1) examples sequence diagram: message label `HttpHook(http_conn_id=\"sales_api\")` is one 34-character token (rule 9); at 390 px it breaks into 'HttpHook( / http_conn / _id=\"sales / _api\")'. Fix: label 'HttpHook(\"sales_api\")' or 'HttpHook, conn sales_api'. (2) how-it-works decision diamond '2 AIRFLOW_CONN_WAREHOUSE?' breaks as 'AIRFLOW_CON / N_WAREHOUS / E?' at 390 px; put the env-var name in the sub or shorten to 'AIRFLOW_CONN_* env var?'.", "Checks: Playwright scan e2e/dual-qa-h4.spec.ts on preview build dist-site-h4r at 390 and 1280 px, light and dark, reduced motion: status 200, no horizontal overflow, switcher present, every SVG non-empty, no clipped SVG text, one h1 and no skipped heading levels, axe contrast clean, no console errors (qa/h4-visual-*.json). PDF (src/test/dualQaPdfH4.test.ts): 9 pages, title and all 11 section headings present, nothing outside the page, no overlaps, no blank pages. Every mobile diagram screenshot inspected (qa/screens/H4/). Engine-wide issues only (do not fail the note): E-A sequence actor headers (HttpHoo/k, connecti/on).", "X4: fixed scheme label (how-it-works example code/output/walkthrough/outputNote: postgresql -> conn_type postgres), ds annotation (examples), HttpHook sequence label and env-var diamond label shortened", "HP1 re-check, content passed: example prints 'scheme: postgresql'; walkthrough and outputNote say Airflow maps it to conn_type postgres; line-12 annotation says ds is injected from the run context. Skipped optional item does not block: sequence m5 returns api -> task, skipping the hook lane (a simplification, not a wrong fact).", "HP1 visual: [minor] how-it-works / flow diamond '2 AIRFLOW_CONN_* env var?' | wrong: still breaks mid-token at 390 px and in the PDF (p2) as 'AIRFLOW_CON / N_* env var?'; the sub 'AIRFLOW_CONN_WAREHOUSE, upper case' splits as 'AIRFLOW_CONN_ / WAREHOUSE,' | right: label '2 env var set?' (no long token in the diamond) with sub 'AIRFLOW_CONN_*' or the name in the step text. The HttpHook sequence label now wraps at the parenthesis and quote ('HttpHook( / \"sales_api\" / )'), which is readable; actor headers splitting is engine E-A. Scan e2e/dual-qa-p1.spec.ts and PDF test otherwise clean (qa/p1-visual-*.json, qa/p1-pdf.json); screenshot qa/screens/P1/note-airflow-connections-390-dark-diagram1.png.", "HP1 re-check of the lead's fix: diamond label '2 env var set?' no longer splits. [minor] how-it-works / flow diamond sub | wrong: 'AIRFLOW_CONN_WAREHOUSE' still splits inside the token as 'AIRFLOW_CONN_ / WAREHOUSE' at 390 px (screens/P1/note-airflow-connections-390-dark-diagram1.png) and in the PDF p2 | right: move the variable name to the caption or step text and keep the diamond sub short (e.g. 'AIRFLOW_CONN_*'). Rest of the scan and PDF clean.", "HRX re-check (2026-12-18): visual passed (content stays passed). The environment variable name is now in the flow caption ('Step 2 reads the environment variable AIRFLOW_CONN_WAREHOUSE'); the diamond is '2 env var set?' with sub 'conn_id, upper case', which wraps at the space and no longer splits a token at 390 px (qa/screens/HRX/note-airflow-connections-390-dark-diagram1.png) or in the PDF (page 2). Scan at 390 and 1280 px, light and dark: no overflow, clipping, overlap, contrast or console errors (qa/hrx-visual-*.json); PDF 9 pages clean (qa/hrx-pdf.json); gate green."] },
  sections: [
    {
      id: "big-idea",
      heading: "The big idea: credentials out of DAG code",
      kicker: "1",
      covers: ["Introduction", "Definition", "Why it matters"],
      blocks: [
        { type: "prose", md: "Pipelines talk to **databases, buckets and APIs**. Connections keep the host, login and password for those systems **out of DAG code**." },
        { type: "callout", tone: "definition", title: "Connection", md: "A named record (`conn_id`) with **type, host, schema, login, password, port** and JSON **`extra`**. Operators and hooks receive a `conn_id` and **look it up at run time**." },
        {
          type: "compare",
          left: { title: "Hard-coded secret", tone: "warning", blocks: [{ type: "bullets", style: "cross", items: ["leaks through **Git and logs**", "must be changed in **every DAG**"] }] },
          right: { title: "Connection", tone: "result", blocks: [{ type: "bullets", style: "check", items: ["**centralised**: one record per system", "can live in a **vault**"] }] },
          verdict: "Why it matters: one place to rotate, nothing secret in the repository.",
        },
      ],
    },
    {
      id: "how-it-works",
      heading: "How it works: the lookup order for a conn_id",
      kicker: "2",
      layout: "wide",
      covers: ["How it works"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "flow",
            title: "Resolving a conn_id: first source that has it wins",
            caption: "Step 2 reads the environment variable `AIRFLOW_CONN_WAREHOUSE`: the prefix `AIRFLOW_CONN_` plus the conn_id in upper case.",
            desc: "A task asks for conn_id warehouse. Airflow checks 1 the configured secrets backend (Vault, AWS Secrets Manager, GCP Secret Manager), 2 the environment variable AIRFLOW_CONN_WAREHOUSE, 3 the metadata database, where UI or CLI-created passwords are encrypted with the Fernet key. The first source that defines it supplies the credentials.",
            provenance: "conceptual",
            direction: "right",
            nodes: [
              { id: "ask", label: "conn_id=\"warehouse\"", shape: "pill" },
              { id: "sb", label: "1 Secrets backend?", sub: "Vault, AWS SM, GCP SM", shape: "diamond", tone: "definition" },
              { id: "env", label: "2 env var set?", sub: "conn_id, upper case", shape: "diamond" },
              { id: "db", label: "3 Metadata DB", sub: "password Fernet-encrypted", shape: "db" },
              { id: "use", label: "credentials", sub: "hook opens the connection", tone: "result" },
            ],
            edges: [
              { from: "ask", to: "sb" },
              { from: "sb", to: "use", label: "found" },
              { from: "sb", to: "env", label: "not found" },
              { from: "env", to: "use", label: "found" },
              { from: "env", to: "db", label: "not found" },
              { from: "db", to: "use" },
            ],
            steps: [
              { label: "Ask by name", show: ["ask"] },
              { label: "Secrets backend first", show: ["sb", "use"] },
              { label: "Then the environment variable", show: ["env"] },
              { label: "Then the metadata database", show: ["db"] },
            ],
          },
        },
        {
          type: "example",
          example: {
            title: "The env var name and the URI parts, checked with the stdlib",
            lang: "python",
            code: "from urllib.parse import quote, unquote, urlsplit\n\ndef env_var(conn_id):\n    return \"AIRFLOW_CONN_\" + conn_id.upper()\n\nfor conn_id in (\"warehouse\", \"sales_api\", \"my_db\"):\n    print(conn_id, \"->\", env_var(conn_id))\n\nuri = \"postgresql://etl_user:s3cret@warehouse.internal:5432/analytics\"\np = urlsplit(uri)\nprint(\"scheme:\", p.scheme)\nprint(\"login:\", p.username, \"| password:\", p.password)\nprint(\"host:\", p.hostname, \"| port:\", p.port, \"| schema:\", p.path.lstrip(\"/\"))\n\nraw = \"p@ss/word\"\nbad = urlsplit(f\"postgresql://etl_user:{raw}@warehouse.internal:5432/analytics\")\ngood = urlsplit(f\"postgresql://etl_user:{quote(raw, safe='')}@warehouse.internal:5432/analytics\")\nprint(\"not encoded -> host:\", bad.hostname)\nprint(\"encoded     -> host:\", good.hostname, \"| password:\", unquote(good.password))",
            run: "cpython",
            output: { kind: "text", text: "warehouse -> AIRFLOW_CONN_WAREHOUSE\nsales_api -> AIRFLOW_CONN_SALES_API\nmy_db -> AIRFLOW_CONN_MY_DB\nscheme: postgresql\nlogin: etl_user | password: s3cret\nhost: warehouse.internal | port: 5432 | schema: analytics\nnot encoded -> host: ss\nencoded     -> host: warehouse.internal | password: p@ss/word" },
            walkthrough: [
              { lines: [3, 4], md: "Naming rule: `AIRFLOW_CONN_` + the `conn_id` **upper case**." },
              { lines: [9, 13], md: "The source's URI split into the Connection fields: scheme = type, path = schema. Airflow then maps the scheme `postgresql` to the conn_type `postgres`." },
              { lines: [15, 19], md: "A raw `@` or `/` in the password breaks the URI (the host becomes `ss`); `quote()` fixes it." },
            ],
            outputNote: "This parses the URI with Python's `urllib.parse`, not Airflow. Airflow reads the same URI parts into the Connection fields, but normalises the scheme `postgresql` to conn_type `postgres`.",
          },
        },
      ],
    },
    {
      id: "syntax",
      heading: "Syntax and configuration: three ways to define one",
      kicker: "3",
      covers: ["Syntax and configuration"],
      blocks: [
        {
          type: "code", lang: "text",
          code: "# URI form in an environment variable\nexport AIRFLOW_CONN_WAREHOUSE='postgresql://etl_user:s3cret@warehouse.internal:5432/analytics'\n\n# JSON form (2.3+)\nexport AIRFLOW_CONN_SALES_API='{\"conn_type\": \"http\", \"host\": \"https://api.example.com\", \"password\": \"token123\"}'\n\n# CLI into the metadata DB\nairflow connections add warehouse --conn-uri 'postgresql://etl_user:s3cret@warehouse.internal:5432/analytics'\nairflow connections get warehouse\nairflow connections test warehouse   # needs test_connection enabled in config",
          annotations: [
            { line: 2, note: "URI form: `type://login:password@host:port/schema`." },
            { line: 5, note: "JSON form (2.3+): explicit field names.", tone: "definition" },
            { line: 8, note: "CLI: stores it in the metadata DB." },
            { line: 10, note: "Only if `test_connection` is enabled in config.", tone: "warning" },
          ],
        },
        {
          type: "code", lang: "text",
          code: "export AIRFLOW__SECRETS__BACKEND=airflow.providers.amazon.aws.secrets.secrets_manager.SecretsManagerBackend\nexport AIRFLOW__SECRETS__BACKEND_KWARGS='{\"connections_prefix\": \"airflow/connections\"}'",
          caption: "Secrets backend: AWS Secrets Manager, looked up under the `airflow/connections` prefix.",
          annotations: [
            { line: 1, note: "The backend class: consulted **before** env vars and the DB.", tone: "result" },
            { line: 2, note: "Where in the vault connections live." },
          ],
        },
      ],
    },
    {
      id: "examples",
      heading: "Example: hooks take a conn_id inside the task",
      kicker: "4",
      layout: "wide",
      covers: ["Examples"],
      blocks: [
        {
          type: "code", lang: "python",
          code: "from airflow.decorators import task\nfrom airflow.providers.postgres.hooks.postgres import PostgresHook\nfrom airflow.providers.http.hooks.http import HttpHook\n\n@task\ndef top_customers():\n    hook = PostgresHook(postgres_conn_id=\"warehouse\")\n    return hook.get_records(\"SELECT customer_id FROM dim_customer LIMIT 5\")\n\n@task\ndef fetch_orders(ds=None):\n    resp = HttpHook(method=\"GET\", http_conn_id=\"sales_api\").run(f\"/orders?date={ds}\")\n    return len(resp.json())",
          annotations: [
            { line: 7, note: "Hook created **inside** the task: resolved at run time, not at parse time.", tone: "result" },
            { line: 8, note: "The hook opens the real connection and runs the query." },
            { line: 12, note: "`sales_api` = the HTTP connection from the JSON env var; `ds` is injected from the run context." },
          ],
        },
        {
          type: "diagram",
          spec: {
            kind: "sequence",
            title: "fetch_orders: task → hook → resolved credentials → API",
            desc: "The task builds an HttpHook with http_conn_id sales_api. The hook resolves the connection (secrets backend, env var, metadata DB) and gets host and password. It then calls the external API with /orders?date={ds}; the response comes back and the task returns len(resp.json()).",
            provenance: "conceptual",
            lanes: [
              { id: "task", label: "task fetch_orders" },
              { id: "hook", label: "HttpHook" },
              { id: "store", label: "connection lookup" },
              { id: "api", label: "external API" },
            ],
            nodes: [
              { id: "task", label: "task fetch_orders", lane: "task", shape: "actor" },
              { id: "hook", label: "HttpHook", lane: "hook" },
              { id: "store", label: "connection lookup", sub: "backend / env / DB", lane: "store", shape: "db" },
              { id: "api", label: "external API", lane: "api", shape: "service" },
            ],
            edges: [
              { id: "m1", from: "task", to: "hook", label: "HttpHook(\"sales_api\")", kind: "message" },
              { id: "m2", from: "hook", to: "store", label: "get sales_api", kind: "message" },
              { id: "m3", from: "store", to: "hook", label: "host + password", kind: "return", tone: "definition" },
              { id: "m4", from: "hook", to: "api", label: "GET /orders?date={ds}", kind: "message" },
              { id: "m5", from: "api", to: "task", label: "response → len(resp.json())", kind: "return", tone: "result" },
            ],
          },
        },
      ],
    },
    {
      id: "architecture",
      heading: "Architecture: the hook resolves, then connects",
      kicker: "5",
      covers: ["Architecture"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "Task with conn_id → hook → credential stores → external system",
            desc: "A task with a conn_id uses a hook. The hook resolves credentials from the secrets backend, the AIRFLOW_CONN_ env var or the metadata DB, in that order, then opens the real connection to the external system.",
            provenance: "conceptual",
            direction: "right",
            groups: [
              { id: "stores", label: "resolved in order", tone: "definition", style: "dashed" },
            ],
            nodes: [
              { id: "task", label: "Task with conn_id" },
              { id: "hook", label: "Hook", tone: "definition", shape: "service" },
              { id: "secrets", label: "Secrets backend", sub: "1st", group: "stores", shape: "db" },
              { id: "env", label: "AIRFLOW_CONN_ env var", sub: "2nd", group: "stores", shape: "note" },
              { id: "metadb", label: "Metadata DB", sub: "3rd", group: "stores", shape: "db" },
              { id: "system", label: "External system", tone: "result", shape: "service" },
            ],
            edges: [
              { from: "task", to: "hook" },
              { from: "hook", to: "secrets" },
              { from: "hook", to: "env" },
              { from: "hook", to: "metadb" },
              { from: "hook", to: "system", label: "real connection", tone: "result" },
            ],
          },
        },
      ],
    },
    {
      id: "practical",
      heading: "Practical example: same DAG, three environments",
      kicker: "6",
      covers: ["Practical example"],
      blocks: [
        {
          type: "diagram",
          spec: {
            kind: "architecture",
            title: "One conn_id, a different value in each environment",
            desc: "Dev, staging and prod run the same DAG code that asks for conn_id warehouse. Each environment's secrets backend defines warehouse differently, so promoting a DAG needs no code changes.",
            provenance: "conceptual",
            direction: "down",
            groups: [
              { id: "dev", label: "dev" },
              { id: "stg", label: "staging" },
              { id: "prd", label: "prod", tone: "result" },
            ],
            nodes: [
              { id: "dag", label: "same DAG code", sub: "conn_id=\"warehouse\"", shape: "doc", tone: "definition" },
              { id: "d", label: "warehouse → dev DB", group: "dev", shape: "db" },
              { id: "s", label: "warehouse → staging DB", group: "stg", shape: "db" },
              { id: "p", label: "warehouse → prod DB", group: "prd", shape: "db" },
            ],
            edges: [
              { from: "dag", to: "d" },
              { from: "dag", to: "s" },
              { from: "dag", to: "p" },
            ],
          },
        },
        { type: "margin", tone: "result", md: "Promotion = deploy the same file. The **secrets store** differs, not the code." },
      ],
    },
    {
      id: "mistakes",
      heading: "Common mistakes",
      kicker: "7",
      tone: "warning",
      covers: ["Common mistakes"],
      blocks: [
        {
          type: "bullets", style: "cross",
          items: [
            "Credentials in **DAG code or Variables**.",
            "Opening hook connections at **DAG top level** (runs on every parse).",
            "**Losing the Fernet key**, which makes stored passwords unreadable.",
            "Special characters **not URL-encoded** in connection URIs (see the `p@ss/word` run above).",
          ],
        },
      ],
    },
    {
      id: "performance",
      heading: "Performance and best practices",
      kicker: "8",
      covers: ["Performance and best practices"],
      blocks: [
        {
          type: "comparison",
          title: "Connection hygiene",
          columns: [{ title: "Do" }, { title: "Avoid" }],
          rows: [
            { label: "Storage", cells: ["a **secrets backend** in production", "passwords only in the metadata DB"], verdict: "good" },
            { label: "Naming", cells: ["one `conn_id` per logical system, same in every environment", "`warehouse_prod` ids baked into code"], verdict: "good" },
            { label: "Privileges", cells: ["least-privilege credentials per connection", "one admin login everywhere"], verdict: "good" },
            { label: "Hooks", cells: ["create them **inside task code**", "at DAG top level"], verdict: "good" },
          ],
        },
      ],
    },
    {
      id: "interview",
      heading: "Exercises and interview questions",
      kicker: "9",
      covers: [
        "Exercises",
        "Interview questions",
        "How does Airflow manage credentials?",
        "What is the difference between a Connection and a hook?",
        "How do you keep secrets out of the metadata DB?",
        "How do you manage connections across environments?",
      ],
      blocks: [
        {
          type: "steps",
          items: [
            { title: "Which env var defines connection `my_db`?", md: "`AIRFLOW_CONN_MY_DB`." },
            { title: "Where do extra options like an AWS region go?", md: "In the connection's `extra` JSON." },
            { title: "What encrypts passwords stored in the metadata DB?", md: "The **Fernet key** (`AIRFLOW__CORE__FERNET_KEY`)." },
            { title: "How does Airflow manage credentials?", md: "Connections identified by `conn_id`, resolved from a secrets backend, env vars or the encrypted metadata DB." },
            { title: "Connection vs hook?", md: "The **Connection stores** credentials; the **hook is code** that uses them to talk to the system." },
            { title: "Keep secrets out of the metadata DB?", md: "Configure a secrets backend such as Vault or AWS Secrets Manager." },
            { title: "Connections across environments?", md: "Same `conn_id` everywhere, different values per environment's secrets store." },
          ],
        },
      ],
    },
  ],
  takeaways: [
    "Connection = named credentials (`conn_id`).",
    "Lookup: secrets backend, env var, metadata DB.",
    "`AIRFLOW_CONN_<ID>` env vars, URI or JSON.",
    "Hooks use connections; operators use hooks.",
    "Fernet key encrypts DB-stored passwords.",
    "Never hard-code secrets.",
  ],
  omitted: [{ heading: "Quick revision", reason: "The printed Quick revision list is carried over verbatim as this sheet's takeaways card." }],
  omittedCode: [{ index: 3, reason: "Mermaid flowchart source; redrawn natively as the architecture diagram in section 5 with the same nodes and edges." }],
});
