import { defineConceptNote } from "../../../lib/klib/types";

/** C4 (devtools). Release strategies are conceptual; the config, rollback and migration mechanics are executed. */
export default defineConceptNote({
  version: 1,
  id: "dev-deployment",
  subject: "devtools",
  category: "Deployment",
  title: "Deployment: environments, configuration, release strategies and rollbacks",
  difficulty: "Intermediate",
  summary: "Deploying safely means building one artifact, promoting it through environments that differ only in configuration from environment variables, releasing it gradually (rolling, blue/green or canary), being able to roll back quickly, and changing the database schema in backward-compatible steps.",
  keywords: ["deployment", "environments", "staging", "production", "environment variables", "configuration", "secrets", "rolling deployment", "blue green", "canary", "rollback", "database migration", "expand and contract", "health check"],
  tags: ["deployment", "devops", "release"],
  estMinutes: 22,
  topics: ["dev-deployment-fundamentals", "dev-environment-variables"],
  prerequisites: ["klib:dev-docker"],
  related: ["klib:dev-ci-cd", "klib:dev-cloud-fundamentals", "klib:dev-backend-architecture", "note:dbt-deployment", "day:e122", "day:e156"],
  status: "published",
  covers: { notes: ["dbt-deployment"] },

  learn: [
    "Why the same build artifact moves through development, staging and production, with only configuration changing.",
    "How to read configuration and secrets from environment variables and fail fast when something is missing.",
    "How rolling, blue/green and canary releases differ in risk, speed and cost.",
    "What makes a rollback fast, and why database migrations must stay compatible with the previous release.",
  ],
  definition:
    "**Deployment** is getting a new version of software running where users can reach it. A sound process builds an immutable **artifact** once (for example a container image tagged with the commit), promotes it through **environments** (development, staging, production) whose differences live only in **configuration** supplied as environment variables, replaces old instances using a **release strategy**, verifies health, and keeps the previous version ready for a **rollback**.",
  why:
    "Most outages follow a change. If every environment is built differently, staging proves nothing; if configuration is baked into code, secrets leak and each environment needs a rebuild; if a release replaces everything at once, a bug hits every user; if a migration drops a column the old version still reads, rollback is impossible. Deployment practice exists to make change routine, observable and reversible.",
  analogy:
    "Changing the tyres on a moving bus: you swap one wheel at a time (rolling), keep a second bus ready and move passengers across (blue/green), or first let a few passengers ride the new bus and watch (canary). Either way you keep the old tyres in the boot until the trip is over (rollback).",
  howItWorks: [
    {
      heading: "Build once, promote the same artifact",
      blocks: [
        { type: "steps", items: [
          { title: "Build", md: "CI builds and tests one artifact (image `shop-api:3f9c2e1`). It is never rebuilt for another environment.", tone: "definition" },
          { title: "Staging", md: "The artifact runs with staging configuration against staging data; smoke and integration tests run here.", tone: "advanced" },
          { title: "Production", md: "The very same artifact is released with production configuration, then verified with health checks and monitoring.", tone: "result" },
        ] },
      ],
    },
    {
      heading: "Configuration from the environment",
      blocks: [
        { type: "prose", md: "Anything that differs between environments (database URL, log level, feature flags, API keys) is read from **environment variables** at start-up, as the Twelve-Factor App recommends. Code holds safe defaults for non-secret values only. Secrets come from the platform's secret manager and are injected as variables or files; they never live in the repository or the image. Validate configuration at start-up and **refuse to start** if something required is missing, rather than failing on the first request." },
        { type: "callout", tone: "tip", title: ".env files", md: "A local `.env` file is convenient for development; list it in `.gitignore` and commit a `.env.example` with variable names and dummy values instead." },
      ],
    },
    {
      heading: "Release strategies",
      blocks: [
        { type: "bullets", items: [
          "**Recreate**: stop all old instances, start new ones. Simple, but causes downtime.",
          "**Rolling**: replace instances in small batches, waiting for each batch to pass health checks. No extra capacity needed; old and new versions serve traffic side by side for a while.",
          "**Blue/green**: run the new version (green) as a full second environment next to the current one (blue), test it, then switch traffic at the load balancer. Rollback is switching back. Needs double capacity during the switch.",
          "**Canary**: send a small share of traffic to the new version, compare its error rate and latency with the old one, and widen step by step or abort.",
          "**Feature flags** separate deploying code from releasing a feature: ship the code switched off, then turn it on for some users.",
        ] },
      ],
    },
    {
      heading: "Rollbacks and database migrations",
      blocks: [
        { type: "prose", md: "Rolling back the application means redeploying the previous artifact, which is fast only if the artifact still exists and the database still works with it. Because old and new versions run at the same time during a rolling or canary release, schema changes follow **expand and contract**: first add (new nullable columns, new tables) in a release that the old code ignores; backfill; switch the code to the new structure; and only in a later release remove what nothing reads any more." },
        { type: "callout", tone: "warning", title: "Destructive migrations are one-way", md: "Dropping or renaming a column in the same release that stops using it breaks the still-running old instances and makes rollback impossible. Separate expand and contract by at least one release." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "flow",
        title: "One artifact promoted through environments",
        desc: "A commit is built and tested once into an image tagged with the commit id. The same image is deployed to staging with staging configuration, verified, then deployed to production with production configuration. A failed production health check triggers a rollback to the previous image.",
        provenance: "conceptual",
        direction: "right",
        nodes: [
          { id: "commit", label: "Commit 3f9c2e1", shape: "pill" },
          { id: "build", label: "Build + test once", sub: "image shop-api:3f9c2e1", tone: "definition" },
          { id: "staging", label: "Staging", sub: "same image + staging env vars", tone: "advanced" },
          { id: "verify", label: "Smoke tests pass?", shape: "diamond" },
          { id: "prod", label: "Production", sub: "same image + prod env vars", tone: "result" },
          { id: "health", label: "Healthy?", shape: "diamond" },
          { id: "rollback", label: "Roll back", sub: "redeploy previous image", tone: "warning" },
        ],
        edges: [
          { from: "commit", to: "build" },
          { from: "build", to: "staging", label: "deploy" },
          { from: "staging", to: "verify" },
          { from: "verify", to: "prod", label: "yes: promote" },
          { from: "prod", to: "health" },
          { from: "health", to: "rollback", label: "no", tone: "warning", style: "dashed" },
        ],
        steps: [
          { label: "Step 1: build and test one immutable artifact", show: ["commit", "build"] },
          { label: "Step 2: deploy it to staging and verify", show: ["staging", "verify"] },
          { label: "Step 3: promote the same artifact to production", show: ["prod", "health"] },
          { label: "Step 4: if health checks fail, redeploy the previous artifact", show: ["rollback"] },
        ],
      },
    },
    {
      type: "comparison",
      title: "Release strategies compared",
      columns: [{ title: "Rolling", tone: "definition" }, { title: "Blue/green", tone: "advanced" }, { title: "Canary", tone: "result" }],
      rows: [
        { label: "How", cells: ["Replace instances batch by batch", "Second full environment, switch traffic at once", "Small traffic share first, then widen"] },
        { label: "Extra capacity", cells: ["None or one batch", "A full second environment", "A few new instances"] },
        { label: "Rollback", cells: ["Roll forward or back batch by batch", "Switch traffic back", "Stop sending traffic to the canary"] },
        { label: "Blast radius of a bug", cells: ["Grows with each batch", "All users after the switch", "Only the canary share"] },
        { label: "Needs", cells: ["Health checks; old/new compatibility", "Load balancer switch; data compatibility", "Metrics per version; traffic splitting"] },
      ],
      note: "All three run old and new versions against the same database at some point, so schema changes must be backward compatible.",
    },
  ],
  examples: [
    {
      title: "Configuration from environment variables, validated at start-up",
      lang: "python",
      code: `DEFAULTS = {"APP_ENV": "development", "LOG_LEVEL": "DEBUG", "WORKERS": "1"}
REQUIRED = ["DATABASE_URL"]

def load_settings(environ):  # in a real app: load_settings(os.environ)
    settings = dict(DEFAULTS)
    settings.update({k: v for k, v in environ.items() if k in DEFAULTS or k in REQUIRED})
    missing = [k for k in REQUIRED if k not in settings]
    if missing:
        raise RuntimeError(f"missing required setting(s): {', '.join(missing)}")
    settings["WORKERS"] = int(settings["WORKERS"])
    return settings

def redact(url):  # never print or log a password
    scheme, rest = url.split("://", 1)
    credentials, host = rest.rsplit("@", 1)
    return f"{scheme}://{credentials.split(':')[0]}:***@{host}"

environments = [
    {"APP_ENV": "staging", "DATABASE_URL": "postgresql://app:s3cret@db-staging:5432/shop"},
    {"APP_ENV": "production", "LOG_LEVEL": "INFO", "WORKERS": "4",
     "DATABASE_URL": "postgresql://app:pr0d-pw@db-prod:5432/shop"},
    {"APP_ENV": "production"},
]
for env in environments:
    try:
        s = load_settings(env)
        print(s["APP_ENV"], s["LOG_LEVEL"], s["WORKERS"], redact(s["DATABASE_URL"]))
    except RuntimeError as exc:
        print("startup refused:", exc)`,
      run: "cpython",
      output: {
        kind: "text",
        text: `staging DEBUG 1 postgresql://app:***@db-staging:5432/shop
production INFO 4 postgresql://app:***@db-prod:5432/shop
startup refused: missing required setting(s): DATABASE_URL`,
      },
      walkthrough: [
        { lines: [1, 2], md: "Safe defaults for non-secret settings; the database URL (which holds a secret) has no default and is required." },
        { lines: [4, 11], md: "Defaults are overlaid with whatever the environment provides, required keys are checked, and strings are converted (environment variables are always text). The function takes a mapping so it can be tested; the app passes `os.environ`." },
        { lines: [13, 16], md: "Mask the password before anything is printed or logged." },
        { lines: [18, 23], md: "Three environments for the **same code**: staging uses defaults, production overrides log level and workers, and a misconfigured production is missing its database URL." },
        { lines: [24, 29], md: "The misconfigured environment refuses to start with a clear message, instead of starting and failing on the first request." },
      ],
    },
    {
      title: "A rolling release that halts and rolls back on a failed health check",
      lang: "python",
      code: `def rolling_update(fleet, new_version, is_healthy, batch_size=1):
    previous = dict(fleet)
    names = list(fleet)
    for i in range(0, len(names), batch_size):
        batch = names[i:i + batch_size]
        for name in batch:
            fleet[name] = new_version
        ok = all(is_healthy(fleet[name]) for name in batch)
        print(f"  {batch} -> {new_version}: {'healthy' if ok else 'health check FAILED'}")
        if not ok:
            fleet.update(previous)  # roll back every instance already changed
            print("  rolled back:", fleet)
            return False
    print("  complete:", fleet)
    return True

fleet = {"web-1": "v1", "web-2": "v1", "web-3": "v1"}
is_healthy = lambda version: version != "v3"  # pretend v3 has a bug

print("Release v2:")
rolling_update(fleet, "v2", is_healthy)
print("Release v3:")
rolling_update(fleet, "v3", is_healthy)`,
      run: "cpython",
      output: {
        kind: "text",
        text: `Release v2:
  ['web-1'] -> v2: healthy
  ['web-2'] -> v2: healthy
  ['web-3'] -> v2: healthy
  complete: {'web-1': 'v2', 'web-2': 'v2', 'web-3': 'v2'}
Release v3:
  ['web-1'] -> v3: health check FAILED
  rolled back: {'web-1': 'v2', 'web-2': 'v2', 'web-3': 'v2'}`,
      },
      walkthrough: [
        { lines: [1, 3], md: "A model of what an orchestrator does (not a real deployment tool): remember the current versions so they can be restored." },
        { lines: [4, 9], md: "Replace one batch, then wait for its health checks before touching the next batch." },
        { lines: [10, 13], md: "On failure stop immediately and restore the previous version on every instance already changed." },
        { lines: [17, 23], md: "v2 rolls out across all three instances. v3 fails on the first instance, so only that instance was ever affected, and the fleet returns to v2; the other two kept serving v2 throughout." },
      ],
    },
    {
      title: "Expand and contract: a migration both versions can live with",
      lang: "sql",
      setup: `CREATE TABLE customers (id int PRIMARY KEY, full_name text NOT NULL);
INSERT INTO customers VALUES (1, 'Asha Rao'), (2, 'Ben Okafor'), (3, 'Chen Li');`,
      code: `-- Release N (expand): new nullable columns; the running v1 code is unaffected
ALTER TABLE customers ADD COLUMN first_name text, ADD COLUMN last_name text;

-- Backfill existing rows (in batches on a large table)
UPDATE customers
SET first_name = split_part(full_name, ' ', 1),
    last_name  = split_part(full_name, ' ', 2)
WHERE first_name IS NULL;

-- v1 still reads full_name, v2 reads the new columns: both work
SELECT id, full_name, first_name, last_name
FROM customers
ORDER BY id;

-- Release N+2 (contract), only when no running code reads full_name:
-- ALTER TABLE customers DROP COLUMN full_name;`,
      run: "pglite",
      output: {
        kind: "table",
        columns: ["id", "full_name", "first_name", "last_name"],
        rows: [[1, "Asha Rao", "Asha", "Rao"], [2, "Ben Okafor", "Ben", "Okafor"], [3, "Chen Li", "Chen", "Li"]],
      },
      walkthrough: [
        { lines: [1, 2], md: "Expand: adding nullable columns does not affect queries that do not mention them, so v1 instances keep working during the release." },
        { lines: [4, 8], md: "Backfill the new columns from the old one. The `WHERE first_name IS NULL` makes the step safe to re-run; on big tables run it in batches to keep transactions short. (Splitting names on a space is a teaching simplification.)" },
        { lines: [10, 13], md: "Both shapes are present: old code reads `full_name`, new code reads `first_name`/`last_name`. Until v2 also writes `full_name` (or a trigger keeps it in sync) during the transition, rows written by one version may lack the other's columns; plan that dual-write step." },
        { lines: [15, 16], md: "Contract: drop the old column only in a later release, after no running version (and no rollback target) reads it." },
      ],
    },
    {
      title: "Environment variables in the shell and in containers",
      lang: "bash",
      code: `export APP_ENV=staging
export DATABASE_URL="postgresql://app@db-staging:5432/shop"
python -m shop_api

APP_ENV=production LOG_LEVEL=INFO python -m shop_api

docker run --env-file ./staging.env -e WORKERS=2 shop-api:3f9c2e1`,
      run: "none",
      outputNote: "Illustrative: needs a `shop_api` package and Docker. The password is not in these commands on purpose; a real deployment injects it from a secret manager.",
      walkthrough: [
        { lines: [1, 3], md: "`export` sets variables for the shell and every process it starts; the app reads them at start-up." },
        { lines: [5, 5], md: "Prefixing a command sets variables for that one process only." },
        { lines: [7, 7], md: "Containers receive configuration the same way: from an env file and `-e` flags, with the **same image** for every environment." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Rebuilding per environment",
      wrong: { md: "Building a \"staging image\" and a separate \"production image\" from the same commit, with config baked in." },
      right: { md: "Build one image per commit and inject environment-specific configuration at run time." },
      why: "A rebuild can pull different dependency versions, so what you tested in staging is not what runs in production.",
    },
    {
      title: "Secrets in the repository",
      wrong: { lang: "python", code: "DATABASE_URL = \"postgresql://app:pr0d-pw@db-prod:5432/shop\"" },
      right: { lang: "python", code: "import os\nDATABASE_URL = os.environ[\"DATABASE_URL\"]  # injected from the secret manager" },
      why: "Anything committed stays in Git history and is visible to everyone with repository access.",
    },
    {
      title: "Dropping a column in the same release that stops using it",
      wrong: { lang: "sql", code: "ALTER TABLE customers DROP COLUMN full_name;  -- shipped with v2" },
      right: { md: "Release N adds columns and backfills; v2 switches to them; release N+2 drops `full_name`." },
      why: "During the rollout v1 instances still query `full_name` and start failing, and rolling back to v1 is no longer possible.",
    },
    {
      title: "No health checks, so bad releases look successful",
      wrong: { md: "The deployment \"succeeds\" as soon as processes start, even if they cannot reach the database." },
      right: { md: "Expose a readiness check that verifies dependencies, gate each batch on it, and watch error rates after release." },
      why: "Rolling and canary strategies only limit damage if something tells them to stop.",
    },
  ],
  whenToUse: [
    "Rolling: the default for stateless services with health checks and backward-compatible changes.",
    "Blue/green: when you need an instant, whole-environment switch and rollback, and can afford double capacity briefly.",
    "Canary: high-traffic services where per-version metrics can reveal problems on a small share of users first.",
  ],
  whenNotToUse: [
    "Do not run old and new versions side by side (rolling, canary) when the change is incompatible, such as a breaking API or schema change; make it compatible first or schedule a maintenance window with recreate.",
    "Do not use environment variables for large structured config or binary data; mount a config file and keep only references in variables.",
  ],
  interview: [
    { q: "Why build the artifact once and promote it?", a: "So the thing tested in staging is byte-for-byte what runs in production. Environments differ only in configuration supplied at run time; rebuilding risks different dependency versions and untested changes.", level: "Beginner" },
    { q: "Compare rolling, blue/green and canary deployments.", a: "Rolling replaces instances in batches with health checks; no extra capacity, but old and new run together. Blue/green stands up a full new environment and switches traffic at once; instant rollback, double capacity. Canary sends a small share of traffic to the new version and widens it based on metrics; smallest blast radius, needs per-version monitoring.", level: "Intermediate" },
    { q: "How do you deploy a schema change without downtime?", a: "Expand and contract: add new structures in a backward-compatible way, backfill, deploy code that uses them (dual-writing if needed), and remove the old structures in a later release once nothing reads them. Avoid long locks by batching backfills.", level: "Advanced" },
    { q: "Where should configuration and secrets live?", a: "Configuration that varies by environment in environment variables (or mounted config), read and validated at start-up. Secrets in a secret manager, injected at run time, never in code, images or logs.", level: "Beginner" },
    { q: "What makes a rollback fast and safe?", a: "Keeping previous artifacts available, automated redeploy of a specific version, health checks to detect problems early, and database changes that the previous version can still work with.", level: "Intermediate" },
  ],
  deeperReading: [
    { entryId: "day:e122", label: "Daily e122: configuration and secrets (hands-on)", href: "/daily/engineer/day/122" },
    { entryId: "day:e156", label: "Daily e156: configuration and packaging pipelines", href: "/daily/engineer/day/156" },
    { entryId: "note:dbt-deployment", label: "Theory note: dbt deployment (environments and targets for data models)", href: "/notes/dbt-deployment" },
  ],
  practice: [
    { kind: "python-exercise", ref: "layered-config-loader", href: "/practice/python/layered-config-loader", label: "Python: layered config with env overrides" },
    { kind: "python-exercise", ref: "parse-config", href: "/practice/python/parse-config", label: "Python: parse a key-value config file" },
    { kind: "daily", ref: "e122", href: "/daily/engineer/day/122", label: "Daily e122: configuration and secrets" },
  ],
  revision: [
    "Build once, promote the same artifact; only configuration differs per environment.",
    "Config from environment variables, validated at start-up; secrets from a secret manager.",
    "Rolling = batches + health checks; blue/green = switch environments; canary = small share first.",
    "Rollback = redeploy the previous artifact; it must still work with the database.",
    "Schema changes: expand, backfill, switch, contract in a later release.",
  ],
  keyTerms: [
    { term: "Artifact", md: "The immutable output of a build (container image, wheel) that gets deployed." },
    { term: "Readiness check", md: "An endpoint or probe that says whether an instance can serve traffic yet." },
    { term: "Feature flag", md: "A runtime switch that turns code paths on or off without redeploying." },
    { term: "Expand and contract", md: "A migration pattern that adds new structure first and removes old structure later, so two versions can coexist." },
  ],
  references: [
    "The Twelve-Factor App: III. Config, V. Build, release, run",
    "Kubernetes documentation: Deployments (rolling update strategy)",
    "Martin Fowler: BlueGreenDeployment; Danilo Sato: CanaryRelease (martinfowler.com)",
  ],
});
