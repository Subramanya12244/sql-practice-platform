# Pull-request checks and branch protection (audit ARC-005)

Phase 1 adds `.github/workflows/ci.yml`. It runs on every pull request and on every push to a branch other than `main`. It has read-only permissions, uses no secrets and never deploys. `deploy.yml` is unchanged and still deploys on a push to `main`.

The workflow only reports a result. It protects `main` only after the owner turns on the settings below. These are GitHub repository settings; the implementation did not change any of them.

## What the check runs

Job name: **Checks** (workflow name: CI). Steps, in order, mirroring `deploy.yml`:

1. Checkout, Node 22, `npm ci` in `frontend`.
2. `npx tsc -b` and `npm run lint`.
3. Python 3.13 environment (`.venv-daily`, `frontend/src/site/content/daily/requirements.txt`) and `npx vitest run` with `DAILY_PYTHON` pointing to it.
4. Python 3.12, `pytest backend/tests` and `scripts/check_python_blocks.py`.
5. `npm run build:site` (with `VITE_SITE_URL` set) and `npm run check:prerender`.
6. Chromium installed with `npx playwright install --with-deps chromium`, then a smoke subset of `frontend/e2e` on the desktop project against the built site: `smoke.spec.ts`, the route-load tests of `prod-smoke.spec.ts`, `a11y-basics.spec.ts`, `projects-lab.spec.ts` and `brand.spec.ts`. The site is served by `frontend/scripts/serve-dist.mjs`, which resolves `/path` to `/path/index.html`, returns 404 for unknown paths and applies the generated `_headers` (so the real Content-Security-Policy is tested). `vite preview` is not used because it returns the home page for every route (audit UX-017).

The job has a 30 minute limit. Measured locally (system Chrome, warm caches, an otherwise idle step each): the build and prerender take under 1 minute, and the browser subset takes a few minutes. The full Vitest suite was not timed on its own, so check the duration of the first real run and adjust `timeout-minutes` if needed.

Not in the smoke run, on purpose: sign-in (the CI build has no Supabase variables) and the two Daily Learning lesson tests that start Python (large downloads). The full e2e suite stays a manual run.

## Settings the owner must enable

Repository, Settings, Rules (or Branches), protect `main`:

1. **Require a pull request before merging.** Approvals required: 0 is enough for a one-person project; raise it when there is a second reviewer.
2. **Require status checks to pass before merging**, and add the check named **Checks**. The name only appears in the search box after the workflow has run once on a pull request, so open a first pull request, wait for the run, then add it.
3. **Require branches to be up to date before merging.** The check then runs on the code that will actually be on `main`.
4. **Do not allow direct pushes to `main`** (this is the effect of rule 1). Also turn on **Do not allow bypassing the above settings** so administrators follow the same path. Without it the owner can still push straight to `main`.
5. **Block force pushes** and **block deletions** of `main`.
6. Recommended with it: Settings, Code security, enable **Dependabot security updates** (audit ARC-005).

Optional, for the owner to run once instead of clicking (check the JSON against the current GitHub API documentation before running; it overwrites the existing rule):

```
gh api -X PUT repos/<owner>/<repo>/branches/main/protection --input - <<'JSON'
{
  "required_status_checks": { "strict": true, "contexts": ["Checks"] },
  "enforce_admins": true,
  "required_pull_request_reviews": { "required_approving_review_count": 0 },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
JSON
```

## Things to know

- A push to a pull request branch triggers both the `pull_request` run and the `push` run (different concurrency groups), so each update runs the job twice. Only the `pull_request` run is needed for the merge rule. If the minutes matter, remove the `push` trigger later.
- `deploy.yml` can still be started by hand on any branch (`workflow_dispatch`) and still exposes the Cloudflare token to every step (audit ARC-013). That is outside this change; branch protection does not cover it.
- The deploy on `main` does not wait for this check. With the protection above, nothing reaches `main` without it, which gives the same result.
