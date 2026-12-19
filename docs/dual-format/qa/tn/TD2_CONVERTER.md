# TD2 converter report: de-note-02 (round TN, 2026-12-19)

All 9 notes are written to `frontend/src/site/content/handwritten/note/<ref>.ts`. Each has `author: "TD2"`, `status: "review"` and `review: { content: "pending", visual: "pending" }`.

## Gates (real runs)
- `npx vitest run src/test/handwrittenNotes.test.ts -t "note:(…9 refs…) "`: **74 passed**, 0 failed. This covers every cpython and pglite example's output match.
- `TN_LABEL=de-note-02 TN_IDS=<9 ids> npx vitest run src/test/dualQaStaticTn.test.ts`: **10 passed**. Every note has 0 `broken`, 0 `longLines` (none over 24 characters) and 0 `crowded`. Output: `qa/tn/de-note-02-static.json`.
- `npx tsc -b`: exit 0, no output.
- Not run, as the protocol requires: Playwright, preview builds, `klib:index`, `dual:status`, the full suite, the PDF check and any screenshots.

## Per note
| Note | Hash | Sections | Drawn | Visual blocks | Code kept / total | New examples | Omitted |
|---|---|---|---|---|---|---|---|
| cloud-data-warehouses | 2a5d2b17d10f | 10 | 4 | 8 | 5/6 | 1 pglite (printed Northwind query, made-up rows) | Quick revision (takeaways); code 5 Mermaid (redrawn) |
| cloud-gcp-overview | 93302d6e9f65 | 10 | 3 | 6 | 2/3 | none | Quick revision; code 2 Mermaid |
| cloud-iam | edc9a3a18b8d | 10 | 2 | 6 | 5/6 | 1 cpython (Allow/Deny evaluator) | Quick revision; code 5 Mermaid |
| cloud-monitoring | 3a503cb6b53e | 10 | 2 | 6 | 6/7 | 1 pglite (printed freshness query), 1 cpython (freshness/volume alert) | Quick revision; code 6 Mermaid |
| cloud-networking | 3df94038b1fd | 10 | 4 | 6 | 4/5 | 1 cpython (`ipaddress` CIDR/peering) | Quick revision; code 4 Mermaid |
| cloud-object-storage | e8fc87e6321f | 10 | 3 | 7 | 4/5 | 1 cpython (Hive-prefix pruning, file sizing) | Quick revision; code 3 Mermaid |
| cloud-orchestration | 84b88860f8bf | 10 | 4 | 8 | 4/5 | 1 cpython (Step Functions retry backoff) | Quick revision; code 4 Mermaid |
| cloud-security | 51aa94b97420 | 10 | 2 | 4 | 4/5 | 1 cpython/pandas (row filter + PII masking) | Quick revision; code 4 Mermaid |
| dbt-deployment | fcade22c56cb | 10 | 4 | 5 | 6/7 | 1 cpython (state:modified+ / defer model), 1 pglite (printed post-run query) | Quick revision; code 6 Mermaid |

Each Mermaid diagram is redrawn natively with the same nodes and edges. Where a printed node label was longer than 24 characters, the label is split into `label` and `sub`, and the full text is kept in the caption or `desc`. Cloud CLI, JSON, YAML, KQL and boto3/google-cloud code is kept verbatim in `code` blocks, captioned "as printed, not run here". No output is presented as executed unless it was executed.

## Source issues
1. **dbt-deployment, `selectors.yml`:** the comment `# exclude slow tables from the nightly job` sits inside the `nightly` selector, but `nightly` excludes nothing. The exclusion is a separate `no_heavy` selector. The code is kept verbatim, and the annotation on line 10 says that `nightly` excludes nothing. The note also uses a top-level `exclude:` as a selector's whole definition. dbt docs show `exclude` inside `union`/`intersection`, so this is **unverified**: QA please check.
2. **dbt-deployment, `profiles.yml`:** it defines only `dev` and `prod`, but the commands and the GitHub Actions job use `--target ci`. A `ci` output would be needed. This is not changed in the note.
3. **cloud-monitoring:** the "alarm on Glue job failures" uses `glue.driver.aggregate.numFailedTasks`. That metric counts failed Spark **tasks**, which can be retried inside a job that succeeds. The annotation says "failed Spark tasks", and the EventBridge rule is shown as the job-state signal.
4. **cloud-orchestration:** the status of "Workflow Orchestration Manager in ADF" (possible retirement) could not be verified offline. It is kept as printed.

## Points for QA
- **Facts I added that the source does not print:**
  - cloud-security margin: superusers always bypass PostgreSQL RLS; table owners bypass it unless `FORCE ROW LEVEL SECURITY` is set.
  - cloud-networking outputNote: providers reserve a few addresses per subnet.
  - cloud-orchestration example: `MaxAttempts` counts retries, so there are at most 3 runs in total.
  - cloud-security outputNote: unsalted hashes of guessable values can be brute-forced.
- **Simplified models (each labelled in its outputNote):**
  - the IAM evaluator: Effect, Action and Resource only;
  - the dbt state comparison: one checksum per model;
  - the object-storage pruning example: key prefixes only.
- **Illustrative diagram values:** the block date ranges in the cloud-data-warehouses pruning diagram, and the "customers set A/B" split in the star-schema diagram.
- **Diagrams to check for direction:**
  - IAM decision flow (yes/no branches);
  - envelope encryption (`data`/`data key` both point to `encrypted data`; `data key`/`master key` both point to `encrypted data key`);
  - dbt slim-CI defer diagram (prod parents to CI children, dashed for deferred `ref()`).
- **Visual evidence:** no screenshot or DOM check was run by TD2. Rendering of the `timeline` (object-storage lifecycle) and `conceptmap` (object anatomy) diagrams needs the lead's DOM JSON.
- **Interview "Exercises" headings:** each is covered with its sub-questions in one section 10 per note. Some interview answers appear only in comparison grids, for example DISTKEY vs SORTKEY and MWAA vs Step Functions.

## Not converted
None.
