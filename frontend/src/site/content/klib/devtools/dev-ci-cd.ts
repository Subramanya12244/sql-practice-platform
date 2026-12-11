import { defineConceptNote } from "../../../lib/klib/types";

/** C4 (devtools). Workflow YAML is illustrative (needs GitHub's runners); the job-ordering rule is modelled and executed in Python. */
export default defineConceptNote({
  version: 1,
  id: "dev-ci-cd",
  subject: "devtools",
  category: "Deployment",
  title: "CI/CD pipelines with GitHub Actions",
  difficulty: "Intermediate",
  summary: "Continuous integration builds and tests every change automatically; continuous delivery and deployment carry the tested artifact toward production. A GitHub Actions workflow expresses this as YAML: triggers, jobs, steps, and the needs between jobs.",
  keywords: ["ci/cd", "continuous integration", "continuous delivery", "continuous deployment", "pipeline", "github actions", "workflow", "job", "step", "runner", "needs", "secrets", "branch protection", "artifact"],
  tags: ["ci-cd", "github-actions", "devops", "testing"],
  estMinutes: 20,
  topics: ["dev-deployment-fundamentals", "dev-git-and-github"],
  prerequisites: ["day:d030", "klib:dev-deployment"],
  related: ["klib:dev-testing-strategy", "klib:dev-docker", "day:e140", "note:dbt-deployment", "tool:git"],
  status: "published",
  covers: { notes: ["dbt-deployment"] },

  learn: [
    "The difference between continuous integration, continuous delivery and continuous deployment.",
    "The usual pipeline stages and why cheap, fast checks run first.",
    "The anatomy of a GitHub Actions workflow: triggers, jobs, runners, steps, `needs`, secrets and environments.",
    "How a failing job stops everything that depends on it, and how branch protection turns that into a merge rule.",
  ],
  definition:
    "**Continuous integration (CI)** means every change pushed to the shared repository is automatically built and tested, so problems surface within minutes of the commit. **Continuous delivery (CD)** extends this so every change that passes is packaged and ready to release at the push of a button; **continuous deployment** goes one step further and releases it automatically. A **pipeline** is the ordered set of automated stages; in **GitHub Actions** it is written as a YAML **workflow** in `.github/workflows/`, made of **jobs** (each on a fresh **runner**) made of **steps**.",
  why:
    "Without CI, integration happens late and by hand: branches drift, \"works on my machine\" bugs reach main, and releases become rare, large and risky. Automating build, test and deploy makes every change go through the same checks, keeps main releasable, and turns releases into small routine events that are easy to roll back.",
  analogy:
    "An airport security line for code: every passenger (commit) goes through the same checks in the same order, the quick ones first (ID check = lint), and anyone who fails does not board (merge) or fly (deploy).",
  howItWorks: [
    {
      heading: "CI, continuous delivery, continuous deployment",
      blocks: [
        { type: "steps", items: [
          { title: "Continuous integration", md: "On every push and pull request: install, lint, type-check, unit tests, build. Result reported on the commit / PR.", tone: "definition" },
          { title: "Continuous delivery", md: "Passing builds produce a versioned artifact and deploy automatically to staging; production release is one approved click.", tone: "advanced" },
          { title: "Continuous deployment", md: "Passing builds go all the way to production automatically, guarded by tests, health checks and gradual rollout.", tone: "result" },
        ] },
      ],
    },
    {
      heading: "Pipeline stages",
      blocks: [
        { type: "prose", md: "Order stages from fastest and cheapest to slowest: **lint/format and type checks**, **unit tests**, **build** (image, package), **integration tests** (against real services such as a PostgreSQL container), **deploy to staging**, **smoke tests**, **deploy to production**. Independent stages run in parallel; a failure stops the stages that depend on it, so feedback arrives quickly and nothing broken is deployed." },
      ],
    },
    {
      heading: "Workflow anatomy (GitHub Actions)",
      blocks: [
        { type: "bullets", items: [
          "`on:` the **triggers**: `push`, `pull_request`, `workflow_dispatch` (manual), `schedule` (cron).",
          "`jobs:` each job runs on a fresh **runner** (`runs-on: ubuntu-latest`) and has its own steps; jobs run **in parallel** unless `needs:` orders them.",
          "`steps:` either `uses:` a reusable **action** (`actions/checkout@v4`) or `run:` shell commands.",
          "`services:` start containers (such as PostgreSQL) next to a job for integration tests.",
          "`secrets.NAME` and `vars.NAME` supply credentials and settings without putting them in the file; **environments** add protection rules such as required reviewers before production.",
          "A job whose `needs` failed is **skipped** (unless it opts in with `if: always()` or similar).",
        ] },
        { type: "callout", tone: "tip", title: "Branch protection closes the loop", md: "Make the CI jobs **required status checks** on `main`, so a pull request cannot merge until they pass. Daily e140 walks through the pull-request cycle in detail." },
      ],
    },
  ],
  visual: [
    {
      type: "diagram",
      spec: {
        kind: "lanes",
        title: "A pipeline from pull request to production",
        desc: "Lane Developer: open a pull request. Lane CI: lint and unit tests run in parallel, then build the image, then integration tests with a PostgreSQL service. Lane Review: a reviewer approves and branch protection requires green checks before merge. Lane CD: after merge to main the image is deployed to staging, smoke tested, and then deployed to production after approval of the production environment.",
        provenance: "conceptual",
        direction: "right",
        lanes: [
          { id: "dev", label: "Developer" },
          { id: "ci", label: "CI (every push / PR)" },
          { id: "review", label: "Review + merge" },
          { id: "cd", label: "CD (main branch)" },
        ],
        nodes: [
          { id: "pr", label: "Open pull request", lane: "dev", shape: "actor" },
          { id: "lint", label: "Lint + type check", lane: "ci", tone: "definition" },
          { id: "unit", label: "Unit tests", lane: "ci", tone: "definition" },
          { id: "build", label: "Build image", lane: "ci", tone: "definition" },
          { id: "integ", label: "Integration tests", sub: "PostgreSQL service", lane: "ci", tone: "definition" },
          { id: "approve", label: "Review + required checks", lane: "review", shape: "diamond" },
          { id: "merge", label: "Merge to main", lane: "review" },
          { id: "staging", label: "Deploy staging + smoke test", lane: "cd", tone: "advanced" },
          { id: "prod", label: "Deploy production", sub: "environment approval", lane: "cd", tone: "result" },
        ],
        edges: [
          { from: "pr", to: "lint" },
          { from: "pr", to: "unit" },
          { from: "lint", to: "build", label: "needs" },
          { from: "unit", to: "build", label: "needs" },
          { from: "build", to: "integ", label: "needs" },
          { from: "integ", to: "approve", label: "green" },
          { from: "approve", to: "merge" },
          { from: "merge", to: "staging" },
          { from: "staging", to: "prod", label: "promote same image" },
        ],
        steps: [
          { label: "Step 1: a pull request triggers fast checks in parallel", show: ["pr", "lint", "unit"] },
          { label: "Step 2: build and integration tests run only if those pass", show: ["build", "integ"] },
          { label: "Step 3: review and required checks gate the merge", show: ["approve", "merge"] },
          { label: "Step 4: main deploys to staging, then production", show: ["staging", "prod"] },
        ],
      },
    },
  ],
  syntax: {
    lang: "yaml",
    template: "name: {name}\non: {triggers}\njobs:\n  {job_id}:\n    runs-on: {runner}\n    needs: {needs}\n    steps:\n      - uses: {action}\n      - run: {command}",
    parts: [
      { key: "name", label: "name", md: "Shown in the Actions tab and on pull requests.", optional: true },
      { key: "triggers", label: "on", md: "Events that start the workflow: `push`, `pull_request`, `workflow_dispatch`, `schedule`." },
      { key: "job_id", label: "job id", md: "A key under `jobs`; other jobs refer to it in `needs`." },
      { key: "runner", label: "runs-on", md: "The machine type, e.g. `ubuntu-latest`; every job gets a fresh one." },
      { key: "needs", label: "needs", md: "Jobs that must succeed first; without it jobs run in parallel.", optional: true, tone: "advanced" },
      { key: "action", label: "uses", md: "A reusable action, pinned to a version (`actions/checkout@v4`)." },
      { key: "command", label: "run", md: "Shell commands executed on the runner.", tone: "result" },
    ],
  },
  examples: [
    {
      title: "A CI workflow: lint, unit tests, then integration tests with PostgreSQL",
      lang: "yaml",
      code: `name: ci
on:
  pull_request:
  push:
    branches: [main]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install ruff
      - run: ruff check .

  unit-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -r requirements.txt
      - run: python -m pytest tests/unit

  integration-tests:
    needs: [lint, unit-tests]
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:18
        env:
          POSTGRES_PASSWORD: test
        ports: ["5432:5432"]
        options: >-
          --health-cmd "pg_isready -U postgres"
          --health-interval 5s --health-retries 10
    env:
      DATABASE_URL: postgresql://postgres:test@localhost:5432/postgres
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -r requirements.txt
      - run: python -m pytest tests/integration`,
      run: "none",
      outputNote: "Illustrative: runs only on GitHub's (or self-hosted) runners when saved as `.github/workflows/ci.yml` in a repository with `requirements.txt` and `tests/unit`, `tests/integration` folders. Pin action versions to what your repository has validated.",
      walkthrough: [
        { lines: [1, 5], md: "The workflow runs on every pull request and on pushes to `main`." },
        { lines: [7, 16], md: "`lint` checks out the code, installs Python and runs a linter: the fastest feedback." },
        { lines: [18, 26], md: "`unit-tests` runs in parallel with `lint` (no `needs`), on its own fresh runner, so it repeats checkout and setup." },
        { lines: [28, 29], md: "`integration-tests` waits for both earlier jobs; if either fails it is skipped." },
        { lines: [30, 39], md: "A PostgreSQL service container starts next to the job; the health options make the job wait until it accepts connections. The password is a throwaway for the test database only." },
        { lines: [40, 41], md: "The job-level `env` passes the connection string to the tests, exactly as production would receive configuration." },
        { lines: [42, 48], md: "Integration tests run against the real database engine." },
      ],
    },
    {
      title: "A delivery job: build, push and deploy with an environment gate",
      lang: "yaml",
      code: `  deploy-production:
    needs: [integration-tests]
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    environment: production
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
      - run: docker build -t ghcr.io/example/shop-api:\${{ github.sha }} .
      - run: echo "\${{ secrets.GITHUB_TOKEN }}" | docker login ghcr.io -u \${{ github.actor }} --password-stdin
      - run: docker push ghcr.io/example/shop-api:\${{ github.sha }}
      - run: ./scripts/deploy.sh shop-api \${{ github.sha }}
        env:
          DEPLOY_TOKEN: \${{ secrets.DEPLOY_TOKEN }}`,
      run: "none",
      outputNote: "Illustrative: a job to add under `jobs:` in the workflow above. It needs a container registry, a `production` environment configured in the repository settings, a `DEPLOY_TOKEN` secret and a real `deploy.sh` for your platform.",
      walkthrough: [
        { lines: [1, 3], md: "Runs only after integration tests pass, and only for the `main` branch (pull requests get CI but no deployment)." },
        { lines: [5, 5], md: "The `production` environment can require reviewer approval and holds its own secrets: this is the continuous-delivery button." },
        { lines: [6, 8], md: "Grant the job's token only the permissions it needs." },
        { lines: [11, 13], md: "Build the image once, tagged with the commit SHA (`github.sha`), and push it: the immutable artifact other environments reuse." },
        { lines: [14, 16], md: "Deploy that exact tag. Secrets are referenced with `secrets.NAME`; GitHub masks them in logs." },
      ],
    },
    {
      title: "How needs orders jobs and skips dependents of a failure",
      lang: "python",
      code: `from graphlib import TopologicalSorter

needs = {  # job -> the jobs it needs, as in a workflow's \`needs:\` keys
    "lint": [],
    "unit-tests": [],
    "build-image": ["lint", "unit-tests"],
    "integration-tests": ["build-image"],
    "deploy-staging": ["integration-tests"],
}

def run_pipeline(failing):
    status = {}
    sorter = TopologicalSorter(needs)
    sorter.prepare()
    stage = 1
    while sorter.is_active():
        ready = sorted(sorter.get_ready())
        for job in ready:
            if any(status[dep] != "success" for dep in needs[job]):
                status[job] = "skipped"
            else:
                status[job] = "failure" if job in failing else "success"
        print(f"  stage {stage}: " + ", ".join(f"{job}={status[job]}" for job in ready))
        sorter.done(*ready)
        stage += 1

print("All green:")
run_pipeline(failing=set())
print("unit-tests fails:")
run_pipeline(failing={"unit-tests"})`,
      run: "cpython",
      output: {
        kind: "text",
        text: `All green:
  stage 1: lint=success, unit-tests=success
  stage 2: build-image=success
  stage 3: integration-tests=success
  stage 4: deploy-staging=success
unit-tests fails:
  stage 1: lint=success, unit-tests=failure
  stage 2: build-image=skipped
  stage 3: integration-tests=skipped
  stage 4: deploy-staging=skipped`,
      },
      walkthrough: [
        { lines: [3, 9], md: "The dependency graph a workflow's `needs:` keys describe. This is a Python model of the scheduling rule, not GitHub Actions itself." },
        { lines: [11, 17], md: "`graphlib.TopologicalSorter` hands out the jobs whose dependencies are done; jobs ready together could run in parallel." },
        { lines: [18, 22], md: "The default rule: if any needed job did not succeed, the job is skipped; otherwise it runs (here it fails only if listed in `failing`)." },
        { lines: [27, 30], md: "With everything green, four stages run in order. When `unit-tests` fails, `lint` still completes, but everything downstream is skipped, so nothing is deployed." },
      ],
    },
  ],
  mistakes: [
    {
      title: "Committing secrets into the workflow file",
      wrong: { lang: "yaml", code: "env:\n  DEPLOY_TOKEN: ghp_real_token_here" },
      right: { lang: "yaml", code: "env:\n  DEPLOY_TOKEN: ${{ secrets.DEPLOY_TOKEN }}" },
      why: "Workflow files are part of the repository; anything in them is readable by everyone with access and stays in history. Repository and environment secrets are encrypted and masked in logs.",
    },
    {
      title: "Assuming jobs share files or run in order",
      wrong: { md: "A `test` job that expects the `build` job's output folder to exist, without `needs` or artifacts." },
      right: { md: "Order with `needs:` and pass files explicitly with `actions/upload-artifact` / `actions/download-artifact` (or rebuild in the job)." },
      why: "Each job runs on a fresh runner and jobs run in parallel by default.",
    },
    {
      title: "Rebuilding for production",
      wrong: { md: "A deploy job that checks out the code and builds a new image different from the one CI tested." },
      right: { md: "Build once per commit, tag with the SHA, test that image, and deploy the same tag everywhere." },
      why: "A rebuild can differ (new dependency versions, different base image), so production would run untested bits.",
    },
    {
      title: "CI that does not block merges",
      wrong: { md: "Checks run but are not required, so red pull requests get merged \"just this once\"." },
      right: { md: "Enable branch protection with required status checks and required reviews on `main`." },
      why: "CI only protects `main` if failing checks prevent the merge.",
    },
  ],
  whenToUse: [
    "Every shared repository: at minimum lint and tests on each pull request, required before merge.",
    "Services that deploy often: automate build, staging deploy and smoke tests so releases are small and routine.",
    "Data projects too: run SQL/dbt tests and pipeline unit tests in CI before changes reach scheduled jobs.",
  ],
  whenNotToUse: [
    "Do not adopt continuous deployment to production without good automated tests, health checks and a fast rollback: use continuous delivery with a manual approval until those exist.",
    "Do not put long, flaky end-to-end suites on every push; run them on a schedule or before release and keep the per-push pipeline fast.",
  ],
  interview: [
    { q: "What is the difference between continuous delivery and continuous deployment?", a: "Both build, test and package every change automatically. In continuous delivery the release to production is a deliberate, usually one-click, decision; in continuous deployment every change that passes the pipeline goes to production automatically.", level: "Beginner" },
    { q: "Describe the structure of a GitHub Actions workflow.", a: "A YAML file in `.github/workflows/` with `on:` triggers and `jobs:`. Each job runs on a fresh runner (`runs-on`) and contains `steps` that either `uses:` an action or `run:` shell commands. Jobs run in parallel unless ordered with `needs`; `services` add containers, `secrets`/`vars` supply configuration, `environment` adds protection rules.", level: "Intermediate" },
    { q: "How would you order pipeline stages, and why?", a: "Fast, cheap checks first (lint, type check, unit tests, often in parallel), then build, integration tests against real services, deploy to staging, smoke tests, production. Failing early saves time and runner capacity, and nothing deploys unless everything before it passed.", level: "Intermediate" },
    { q: "How do you keep secrets safe in CI?", a: "Store them as repository or environment secrets (or fetch short-lived credentials via OIDC), never in files or logs; give the workflow token minimal `permissions`; do not expose secrets to workflows triggered from forks; use environment protection for production credentials.", level: "Advanced" },
  ],
  deeperReading: [
    { entryId: "day:e140", label: "Daily e140: GitHub workflows for pipelines (PR cycle, CI, branch protection)", href: "/daily/engineer/day/140" },
    { entryId: "day:d030", label: "Daily d030: Git and GitHub basics", href: "/daily/day/30" },
    { entryId: "note:dbt-deployment", label: "Theory note: dbt deployment (slim CI and production jobs)", href: "/notes/dbt-deployment" },
    { entryId: "tool:git", label: "Interactive tool: Git visualizer", href: "/visual/git" },
  ],
  practice: [
    { kind: "python-exercise", ref: "dag-runner-upstream-failed", href: "/practice/python/dag-runner-upstream-failed", label: "Python: DAG runner with upstream failure propagation" },
    { kind: "python-exercise", ref: "topological-sort", href: "/practice/python/topological-sort", label: "Python: topological sort with cycle detection" },
    { kind: "daily", ref: "e140", href: "/daily/engineer/day/140", label: "Daily e140: GitHub workflows for pipelines" },
    { kind: "visual-tool", ref: "git", href: "/visual/git", label: "Visual tool: Git branches and merges" },
  ],
  revision: [
    "CI: build and test every push/PR. Delivery: always releasable, manual release. Deployment: automatic release.",
    "Stages fast to slow: lint, unit, build, integration, staging, smoke, production.",
    "Workflow = `on` triggers + `jobs`; job = fresh runner + `steps` (`uses` / `run`).",
    "Jobs run in parallel unless `needs`; dependents of a failed job are skipped.",
    "Secrets via `secrets.NAME`; environments add approvals; required checks block merges.",
    "Build the image once per commit and promote that exact tag.",
  ],
  keyTerms: [
    { term: "Runner", md: "The machine (GitHub-hosted or self-hosted) that executes one job." },
    { term: "Action", md: "A reusable step published in a repository, referenced with `uses: owner/name@version`." },
    { term: "Required status check", md: "A branch-protection rule that blocks merging until named CI jobs pass." },
  ],
  references: [
    "GitHub Actions documentation: Workflow syntax for GitHub Actions",
    "GitHub Actions documentation: Using jobs (needs, services, environments)",
    "GitHub documentation: About protected branches",
    "Martin Fowler: Continuous Integration; Jez Humble and David Farley, Continuous Delivery",
  ],
});
