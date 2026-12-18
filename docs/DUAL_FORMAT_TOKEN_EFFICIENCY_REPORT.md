# Dual-format library: token efficiency report

Date: 2026-12-18. Scope: the selective-execution phase (owner brief of 2026-12-16, about 20:50 IST) and review round R (owner instruction of 2026-12-18: "take up only in review and complete and deploy the published one").

## Where the numbers come from
- Every number below comes from the `usage` blocks that the API returned and that the transcripts recorded. No number is estimated.
- Each assistant message is counted once, deduplicated by message id.
- Subagents: `docs/dual-format/token_usage.py` reads the task transcripts of session `00221c5d` (`/private/tmp/claude-501/…/00221c5d…/tasks/a*.output`).
- Lead (main conversation): the session transcript `~/.claude/projects/…/00221c5d….jsonl`, filtered by timestamp.
- Total = input + output + cache read + cache creation. Cache reads dominate, because every agent turn re-reads its context from the prompt cache.
- Baseline for comparison: `docs/dual-format/token-baseline.json`. It covers the 87 agents of the three earlier sessions (`db80c99a`, `cd1b55c3`, `648710d9`), which did the conversions and reviews before the selective brief. Its total was 410,845,471 tokens.

## Agent counts
| Phase | Agents | Of which on a smaller model |
|---|---:|---:|
| Selective execution (2026-12-16 to 2026-12-17) | 9 with transcripts: A, B, C, D, P1, P2, P2b, P2c, X5 | 2 on Sonnet (B, X5) |
| Review round R (2026-12-18) | 6: HL1, HL2, HRA, HRD, HRE, HRX | 1 on Sonnet (HRX, fix re-checks) |
| Nested agents (an agent starting agents) | 0 | n/a |

**Unavailable metrics.** Some helper agents that reported in this session on 2026-12-16 have no transcript left in the session's task folder, so their usage cannot be measured:
- X2 and X4: review-fix and summary helpers.
- G1: integration helper.

The only figure on record for them is the `subagent_tokens` value at hand-back. It is a context size, not API usage, so it is not counted as usage here: X4 77,060; G1 65,260; X2 66,651.

## Per-agent usage (measured)
| Agent | Task | Model | API calls | Input | Output | Cache read | Cache creation | Total |
|---|---|---|---:|---:|---:|---:|---:|---:|
| A | Cheat sheet conversion (1 source) | Opus | 81 | 164 | 77,611 | 13,264,714 | 396,990 | 13,739,479 |
| B | Shortcuts: 6 kept, 1 re-checked, 8 converted | Sonnet | 132 | 264 | 132,336 | 24,215,290 | 815,494 | 25,163,384 |
| C | SQL lessons: 5 re-checked, 13 converted; HC review of B's 8 | Opus | 233 | 474 | 204,816 | 40,918,367 | 1,013,644 | 42,137,301 |
| D | UI status integration, Coming soon, e2e | Opus | 146 | 292 | 98,603 | 22,013,266 | 616,493 | 22,728,654 |
| P1 | Re-check of 37 fixed parked notes | Opus | 248 | 498 | 88,740 | 49,154,254 | 814,876 | 50,058,368 |
| P2 | First review, parked chunk 1 (16 notes) | Opus | 71 | 142 | 55,333 | 14,896,620 | 892,955 | 15,845,050 |
| P2b | First review, parked chunk 2 (16 notes) and re-checks | Opus | 275 | 554 | 108,467 | 49,304,348 | 1,560,309 | 50,973,678 |
| P2c | First review, parked chunk 3 (16 notes) | Opus | 191 | 384 | 80,975 | 29,565,357 | 781,586 | 30,428,302 |
| X5 | Minor fixes, 12 notes | Sonnet | 42 | 86 | 20,665 | 2,804,481 | 153,410 | 2,978,642 |
| HL1 | Round R: 7 lessons and their re-check | Opus | 91 | 186 | 41,370 | 9,897,961 | 331,179 | 10,270,696 |
| HL2 | Round R: 6 lessons and the cheat sheet | Opus | 84 | 168 | 43,315 | 10,856,947 | 212,759 | 11,113,189 |
| HRA | Round R: a108–a116 (8) and re-checks | Opus | 132 | 270 | 56,181 | 21,770,669 | 613,847 | 22,440,967 |
| HRD | Round R: d026–d033 (8) and re-check | Opus | 100 | 202 | 45,049 | 14,289,521 | 563,975 | 14,898,747 |
| HRE | Round R: e109–e117 (8) and re-check | Opus | 105 | 212 | 51,816 | 15,210,351 | 519,515 | 15,781,894 |
| HRX | Round R: re-check of 9 fixed notes | Sonnet | 60 | 120 | 23,280 | 4,624,391 | 112,364 | 4,760,155 |
| **Subagents, all** | | | **1,991** | **4,016** | **1,128,557** | **322,786,537** | **9,399,396** | **333,318,506** |
| Selective phase (9) | | | 1,419 | 2,858 | 867,546 | 246,136,697 | 7,045,757 | 254,052,858 |
| Round R (6) | | | 572 | 1,158 | 261,011 | 76,649,840 | 2,353,639 | 79,265,648 |

Lead (main conversation), measured from the session transcript:

| Window | Messages | Input | Output | Cache read | Cache creation | Total |
|---|---:|---:|---:|---:|---:|---:|
| From 2026-12-16 15:20 UTC (selective brief) | 168 | 338 | 114,449 | 33,955,554 | 697,043 | 34,767,384 |
| Of which round R, from 2026-12-18 07:55 UTC | 87 | 174 | 48,261 | 14,694,179 | 203,664 | 14,946,278 |

## Output
- **Published notes:** 67 when the selective brief arrived. 204 after round R, so 137 were newly published across both phases.
  - Counts at the brief: 16 day, 22 note, 19 guide, 4 map, 6 shortcut, 0 lesson, 0 cheatsheet.
  - Counts now: 80 day, 40 note, 33 guide, 17 map, 15 shortcut, 18 lesson, 1 cheatsheet.
- **New conversions:** 22. These are the 8 shortcuts, the 13 SQL lessons and the cheat sheet. Every other published note reused a draft or review that already existed.
- **Notes in review now:** 0. Drafts: 0. Not started: 301 sources, which stay parked and untouched.

## Ratios (measured totals divided by counts)
- Round R published 47 notes: 38 first reviews and 9 re-checks of earlier fixes, plus 10 re-checks of round-R fixes.
  - Subagents: 79,265,648 / 47 = **1.69 M tokens per published note**.
  - With the round-R lead included: 94,211,926 / 47 = **2.00 M**.
  - Output tokens only: 261,011 / 47 = **5,553 per note**.
- **Selective phase:** 90 notes published (from 67 to 157, at the 2026-12-17 afternoon pause), for 254,052,858 subagent tokens: **2.82 M per published note**. That figure includes the 22 conversions, D's UI work and the e2e suite, so it is not a pure review cost.
- **Earlier baseline:** 410,845,471 tokens for the 87 earlier agents. Those agents produced the drafts and reviews that both later phases reused, so their per-note cost cannot be separated cleanly. It is reported only as context.

## Retries and rework (counted from the review records)
- **Round R:** 10 notes needed one [minor] fix and a re-check: d026, d032, joins, subqueries, a111, a114, a115, a116, e111 and e117.
  - a116 needed a second engine fix: a tighter PDF threshold in `lib/vnotes/pdf/doc.ts`.
  - No note needed a [major] rework.
- **Selective phase:** a092 went through 3 re-check rounds, airflow-connections through 3, interview-revision through 2, and P2c's 5 notes through 1.
- **Interruptions:** 2 account switches and 2 owner pauses ended agent sessions. All 7 paused agents resumed from their saved transcripts by message. The agents ended by account switches were relaunched from file state.

## Duplicate work avoided
- **One shared preview build for round R.** It ran once, and once more after the fixes, on port 4500, instead of one build per agent: 2 builds instead of about 12, each prerendering 2,031 pages. The shared server also removed the build contention from the selective phase, when the load average reached about 47.
- **Reuse.** No note that existed was regenerated. Drafts, review findings and fixes were kept and finished.
- **Single ownership.** Each review set had one owner and no file had two writers. Minor fixes were applied by the lead or by X5 and then re-checked by the original reviewer, never by the fixer.
- **Scope.** The 301 parked sources were not touched: no work was done only to raise percentages. Round R took only notes that were already in review.
- **Smaller model for routine passes.** Sonnet ran shortcuts, fixes and fix re-checks: B, X5 and HRX.
- **Short handoffs.** One shared brief file (`docs/dual-format/REVIEW_ROUND_R.md`) replaced 6 long prompts, and reports were capped at 10 to 15 lines.

## Not measured
- The wall-clock time of each agent is in the task notifications, but this report does not use it.
- Cost in currency: no prices are applied.
- The agents without transcripts are listed above.
