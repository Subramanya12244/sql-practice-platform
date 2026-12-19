# QA report: HTD2, batch de-note-02 (round TN)

Reviewer label: HTD2. Date: 2026-12-19. Converter: TD2.

The review set had 9 theory notes in `frontend/src/site/content/handwritten/note/`: cloud-data-warehouses, cloud-gcp-overview, cloud-iam, cloud-monitoring, cloud-networking, cloud-object-storage, cloud-orchestration, cloud-security and dbt-deployment.

**Result:**
- 5 notes are published: cloud-data-warehouses, cloud-gcp-overview, cloud-iam, cloud-networking, cloud-security.
- 4 notes have changes requested and stay in `review`: cloud-monitoring, cloud-object-storage, cloud-orchestration, dbt-deployment. Every defect is [minor]. There are no [major] defects.

Verdicts are in each note's `review` field. Each defect line has the form "section / block (file:line) | wrong | right", plus the reason. Each note also has a "Checks" line.

## Verdicts

| Note | Content | Visual | Status | Issues |
|---|---|---|---|---|
| cloud-data-warehouses | passed | passed | published | none (PDF p9 "SORTKEY" × "." overlap is the PARKED #14 false-positive pattern; recorded as a limitation) |
| cloud-gcp-overview | passed | passed | published | none |
| cloud-iam | passed | passed | published | none |
| cloud-monitoring | changes-requested | passed | review | [minor] `cloud-monitoring.ts:108`: Glue `numFailedTasks` annotation must say the metric counts failed tasks, not failed jobs, and point to the EventBridge rule (source issue 3) |
| cloud-networking | passed | passed | published | none |
| cloud-object-storage | changes-requested | changes-requested | review | [minor] `cloud-object-storage.ts:144`: the timeline caption says "slower to read" at each step, but STANDARD_IA is not slower; [minor visual] `cloud-object-storage.ts:65`: the unbreakable `abfss://…` cell pushes the Google Cloud column off PDF p2 (outOfPage: G, gs, Pr, na, St) |
| cloud-orchestration | changes-requested | passed | review | [minor] `cloud-orchestration.ts:52`: add a hedge on the status of ADF Workflow Orchestration Manager (source issue 4) |
| cloud-security | passed | passed | published | none |
| dbt-deployment | changes-requested | passed | review | [minor] `dbt-deployment.ts:141`: label that profiles.yml has no `ci` output although `--target ci` is used; [minor] `dbt-deployment.ts:159`: a lone top-level `exclude` in `no_heavy` does not select "everything except heavy" |

The exact replacement text is in each note's `review.notes`.

## Converter's QA points
- **Added facts.** All four are correct:
  - PostgreSQL RLS: superusers always bypass it; owners bypass it unless `FORCE ROW LEVEL SECURITY` is set.
  - Reserved subnet addresses: AWS and Azure reserve 5, Google Cloud reserves 4.
  - `MaxAttempts` counts retries, so `MaxAttempts: 2` means at most 3 runs.
  - Unsalted hashes of guessable values can be brute-forced.
- **Simplified models.** The IAM evaluator, the dbt state comparison and the object-storage pruning example are each labelled as a model in their `outputNote`.
- **Edge directions.** All three diagrams are correct:
  - IAM decision flow: Deny → denied; no Allow → implicit deny; boundary/SCP → denied or allowed.
  - Envelope encryption.
  - dbt slim-CI defer: prod parents point to CI children, and the deferred `ref()` edges are dashed.
- **Source issues.**
  - dbt selectors comment: the annotation is correct.
  - dbt lone `exclude`: needs a hedge [minor].
  - dbt `--target ci`: not labelled [minor].
  - Glue `numFailedTasks`: only half-labelled [minor].
  - ADF Workflow Orchestration Manager: needs a hedge [minor]. The reviewer believes its retirement was announced. This could not be verified offline, so the requested text is neutral.

## Checks run
- **Gate.** `npx vitest run src/test/handwrittenNotes.test.ts -t "note:<ref>"` was run per note before review: 74 passed in total. A combined run after the verdicts were written also gave 74 passed. `npx tsc -b`: exit 0.
- **TN checks.** `TN_LABEL=de-note-02 TN_IDS=… npx vitest run src/test/dualQaStaticTn.test.ts src/test/dualQaPdfTn.test.ts`: 20 passed.
  - Static: 0 broken, 0 longLines, 0 crowded.
  - PDF: 0 missing headings, 0 missing code lines, 0 blank pages. One overlap (cloud-data-warehouses p9). One outOfPage (cloud-object-storage p2).
- **Source hashes.** All 9 `sourceHash` values match `shasum -a 1` of the printed sources.
- **Content.** Each printed `.md` was read side by side with its note, in full. For every note, each annotation and walkthrough line number was checked against the code. The runnable outputs were confirmed by the gate. The arithmetic was checked by hand (1470 min, average 100000, 500 MB, 1997 top-5).
- **DOM.** The lead's `de-note-02-visual-{desktop,mobile}.json` was read: 18 entries each, `bad: []`. Every entry has status 200, overflow 0, no empty, clipped or overlapping SVGs, one h1, no heading skips, and no contrast or console errors.

## Limitations (no screenshots)
- The cloud-data-warehouses PDF p9 overlap ("SORTKEY" × ".") could only be confirmed with a screenshot. It matches the known false-positive pattern, so it is not failed.
- The cloud-object-storage PDF p2 out-of-page text is inferred from text fragments only. If the lead classes it as an engine defect (PDF table cells do not break long inline-code tokens), the visual side may pass.
- The rendering of the `timeline` and `conceptmap` diagrams was judged only from the spec and the DOM JSON. The JSON shows no empty, clipped or overlapping SVG.

## Systemic notes
- Long URL or path tokens in 3-column comparison grids risk PDF overflow. Split them, or move them into code blocks.
- When a converter flags a source issue in its report, the note itself must also label it. Here, two of the four flagged issues were left unlabelled in the note.
