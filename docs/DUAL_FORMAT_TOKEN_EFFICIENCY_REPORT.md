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

## Round TN: theory notes (2026-12-19)

The numbers come from the API `usage` blocks in each agent's transcript, counted with `docs/dual-format/token_usage.py` (deduplicated by message id). Nothing is estimated. All 35 round TN agent transcripts still exist, so every agent is counted.
- Session `75d381e5` is the first lead session. It ended at the second 5-hour usage limit.
- Session `f5346f7e` is the restarted lead session.
- Agents marked "(resumed)" are fresh agents that continued a converter's batch from the files on disk after the restart.
- The first instance of HTS3 wrote no verdicts before the limit, so its tokens bought nothing. A fresh HTS3 redid the review.

### Per agent and per batch
| Agent | Batch | Model | Session | API calls | Input | Output | Cache read | Cache creation |
|---|---|---|---|---:|---:|---:|---:|---:|
| SI (source-issues compiler) | round support | sonnet-5-5 | f5346f7e | 13 | 26 | 12,156 | 760,154 | 73,641 |
| TD2 | de-note-02 | opus-5-5 | 75d381e5 | 75 | 152 | 114,399 | 8,588,808 | 351,042 |
| TD3 | de-note-03 | opus-5-5 | 75d381e5 | 116 | 232 | 172,124 | 17,852,018 | 696,274 |
| TD4 (resumed) | de-note-04 | opus-5-5 | f5346f7e | 67 | 134 | 63,724 | 6,351,791 | 142,459 |
| TD4 | de-note-04 | opus-5-5 | 75d381e5 | 68 | 134 | 87,672 | 8,059,393 | 190,574 |
| TD5 (resumed) | de-note-05 | opus-5-5 | f5346f7e | 62 | 124 | 74,358 | 5,928,989 | 152,340 |
| TD5 | de-note-05 | opus-5-5 | 75d381e5 | 66 | 130 | 94,230 | 7,730,455 | 197,093 |
| TD6 (resumed) | de-note-06 | opus-5-5 | f5346f7e | 89 | 178 | 130,230 | 12,208,572 | 246,184 |
| TD6 | de-note-06 | opus-5-5 | 75d381e5 | 65 | 128 | 54,446 | 5,392,031 | 140,984 |
| TS1 | sql-note-01 | opus-5-5 | 75d381e5 | 111 | 224 | 226,559 | 17,874,687 | 630,848 |
| TS2 | sql-note-02 | opus-5-5 | 75d381e5 | 98 | 196 | 171,732 | 13,627,766 | 540,129 |
| TS3 | sql-note-03 | opus-5-5 | 75d381e5 | 76 | 152 | 130,274 | 9,607,200 | 489,894 |
| TS4 (resumed) | sql-note-04 | opus-5-5 | f5346f7e | 73 | 146 | 44,445 | 5,997,562 | 116,085 |
| TS4 | sql-note-04 | opus-5-5 | 75d381e5 | 76 | 150 | 100,978 | 9,299,186 | 331,544 |
| TS5 (resumed) | sql-note-05 | opus-5-5 | f5346f7e | 89 | 178 | 109,773 | 10,646,807 | 213,725 |
| TS5 | sql-note-05 | opus-5-5 | 75d381e5 | 74 | 146 | 79,123 | 7,726,906 | 172,856 |
| HX1 | de-note-02 | sonnet-5-5 | 75d381e5 | 8 | 16 | 4,688 | 290,292 | 47,537 |
| HX2 | shared (de-note-03 + sql-note-03 fixes) | sonnet-5-5 | f5346f7e | 12 | 24 | 7,659 | 600,641 | 66,062 |
| HX3 | sql-note-01 | sonnet-5-5 | f5346f7e | 10 | 20 | 5,729 | 338,544 | 104,650 |
| HX4 | sql-note-04 | sonnet-5-5 | f5346f7e | 12 | 24 | 6,243 | 586,636 | 48,379 |
| HX5 | de-note-05 | sonnet-5-5 | f5346f7e | 7 | 14 | 3,804 | 286,283 | 52,983 |
| HX6 | de-note-06 | sonnet-5-5 | f5346f7e | 10 | 20 | 5,299 | 476,816 | 45,353 |
| HX7 | de-note-04 | sonnet-5-5 | f5346f7e | 8 | 16 | 4,563 | 345,351 | 42,069 |
| HX8 | sql-note-05 | sonnet-5-5 | f5346f7e | 11 | 22 | 5,710 | 525,661 | 45,221 |
| HTD2 | de-note-02 | opus-5-5 | 75d381e5 | 59 | 116 | 30,099 | 5,718,571 | 311,379 |
| HTD3 | de-note-03 | opus-5-5 | f5346f7e | 76 | 152 | 38,853 | 9,429,607 | 226,252 |
| HTD4 | de-note-04 | opus-5-5 | f5346f7e | 93 | 186 | 54,175 | 12,017,047 | 229,100 |
| HTD5 | de-note-05 | opus-5-5 | f5346f7e | 83 | 166 | 41,581 | 10,553,799 | 218,962 |
| HTD6 | de-note-06 | opus-5-5 | f5346f7e | 82 | 164 | 47,230 | 10,407,293 | 233,786 |
| HTS1 | sql-note-01 | opus-5-5 | f5346f7e | 105 | 210 | 57,863 | 18,223,665 | 300,854 |
| HTS2 | sql-note-02 | opus-5-5 | 75d381e5 | 82 | 164 | 44,131 | 11,059,329 | 225,824 |
| HTS3 | sql-note-03 | opus-5-5 | 75d381e5 | 75 | 148 | 21,726 | 6,056,037 | 116,633 |
| HTS3 | sql-note-03 | opus-5-5 | f5346f7e | 77 | 154 | 49,669 | 10,184,729 | 224,984 |
| HTS4 | sql-note-04 | opus-5-5 | f5346f7e | 70 | 140 | 41,195 | 8,779,918 | 430,425 |
| HTS5 | sql-note-05 | opus-5-5 | f5346f7e | 94 | 188 | 52,104 | 13,400,122 | 254,505 |


Per batch. HX2 re-checked fixes in two batches and is listed on its own row.

| Batch | Agents | API calls | Input | Output | Cache read | Cache creation |
|---|---:|---:|---:|---:|---:|---:|
| de-note-02 | 3 | 142 | 284 | 149,186 | 14,597,671 | 709,958 |
| de-note-03 | 2 | 192 | 384 | 210,977 | 27,281,625 | 922,526 |
| de-note-04 | 4 | 236 | 470 | 210,134 | 26,773,582 | 604,202 |
| de-note-05 | 4 | 218 | 434 | 213,973 | 24,499,526 | 621,378 |
| de-note-06 | 4 | 246 | 490 | 237,205 | 28,484,712 | 666,307 |
| round support | 1 | 13 | 26 | 12,156 | 760,154 | 73,641 |
| shared (de-note-03 + sql-note-03 fixes) | 1 | 12 | 24 | 7,659 | 600,641 | 66,062 |
| sql-note-01 | 3 | 226 | 454 | 290,151 | 36,436,896 | 1,036,352 |
| sql-note-02 | 2 | 180 | 360 | 215,863 | 24,687,095 | 765,953 |
| sql-note-03 | 3 | 228 | 454 | 201,669 | 25,847,966 | 831,511 |
| sql-note-04 | 4 | 231 | 460 | 192,861 | 24,663,302 | 926,433 |
| sql-note-05 | 4 | 268 | 534 | 246,710 | 32,299,496 | 686,307 |
| **All agents** | 35 | 2192 | 4,374 | 2,188,544 | 266,932,666 | 7,910,630 |

### Lead (main session), measured
The lead's own usage was counted from the session transcripts, from the first round TN agent spawn (2026-12-19 04:46 UTC) until this report was written. It covers 178 API calls:

| Input | Output | Cache read | Cache creation |
|---:|---:|---:|---:|
| 360 | 121,548 | 38,090,772 | 520,024 |

The lead's later work is not in these numbers: the final gate, the commit, the deploy and the live check.

### Ratios (measured totals divided by counts)
- **All agents:** 2,188,544 output tokens for 127 converted notes, or about 17,200 output tokens per note.
- **Re-check agents (HX1–HX8):** 8 agents on Sonnet, with 33 fixes between them. Each used 3,800 to 7,700 output tokens.
- **First reviews:** used Opus at 30,100 to 57,900 output tokens per batch of 9 to 14 notes. The first HTS3 (21,726 output tokens) is left out of that range, because it stopped at the usage limit before writing any verdicts.

### Retries and rework
- **Usage limits:** two 5-hour limits paused the round.
  - After the first, agents resumed with SendMessage.
  - After the second, the session restarted. TS4, TS5, TD4, TD5 and TD6 restarted from disk as "(resumed)" agents, and HTS3 started over.
- **Fix rounds:** 33 small fixes needed one round each, and every re-check passed on the first try. One note (recursive-cte) has a [major] defect and was not reworked.

## Round PR: SQL Patterns and the recursive-cte rework (2026-12-19 to 2026-12-20)

**Method:** the same as round TN. The numbers are API `usage` blocks counted by `docs/dual-format/token_usage.py`, deduplicated by message id; nothing is estimated. All 9 round PR agent transcripts still exist and are counted.
- **The limit pause:** TP2, TP3 and HRC hit the 5-hour usage limit at 2am IST on 2026-12-20. Each was resumed with SendMessage in the same transcript, so its numbers include the work done both before and after the pause.

### Per agent and per batch
| Agent | Batch | Model | Session | API calls | Input | Output | Cache read | Cache creation |
|---|---|---|---|---:|---:|---:|---:|---:|
| SI (source-issues compiler) | round support | sonnet-5-5 | f5346f7e | 14 | 28 | 5,875 | 746,028 | 57,148 |
| TP2 | sql-lesson-pattern-02 | opus-5-5 | f5346f7e | 89 | 178 | 111,305 | 11,277,606 | 613,118 |
| TP3 | sql-lesson-pattern-03 | opus-5-5 | f5346f7e | 135 | 268 | 159,587 | 18,142,679 | 650,028 |
| HX10 | sql-lesson-pattern-03 | sonnet-5-5 | f5346f7e | 7 | 14 | 3,795 | 299,216 | 39,128 |
| HX9 | sql-lesson-pattern-02 | sonnet-5-5 | f5346f7e | 9 | 18 | 6,904 | 408,121 | 59,842 |
| HRC | rework (recursive-cte) | opus-5-5 | f5346f7e | 27 | 54 | 13,989 | 1,509,351 | 295,352 |
| HTP2 | sql-lesson-pattern-02 | opus-5-5 | f5346f7e | 58 | 116 | 42,615 | 6,734,337 | 183,831 |
| HTP3 | sql-lesson-pattern-03 | opus-5-5 | f5346f7e | 57 | 114 | 48,969 | 6,786,213 | 197,332 |
| TR1 | rework (recursive-cte) | sonnet-5-5 | f5346f7e | 17 | 36 | 12,487 | 960,875 | 77,194 |


| Batch | Agents | API calls | Input | Output | Cache read | Cache creation |
|---|---:|---:|---:|---:|---:|---:|
| round support | 1 | 14 | 28 | 5,875 | 746,028 | 57,148 |
| rework (recursive-cte) | 2 | 44 | 90 | 26,476 | 2,470,226 | 372,546 |
| sql-lesson-pattern-02 | 3 | 156 | 312 | 160,824 | 18,420,064 | 856,791 |
| sql-lesson-pattern-03 | 3 | 199 | 396 | 212,351 | 25,228,108 | 886,488 |
| **All agents** | 9 | 413 | 826 | 405,526 | 46,864,426 | 2,172,973 |

### Lead (main session), measured
Counted from the session transcript, starting when `PATTERNS_ROUND.md` was written (2026-12-19 17:43 UTC) and ending when this report was written. That is 46 API calls.

| Input | Output | Cache read | Cache creation |
|---:|---:|---:|---:|
| 92 | 29,980 | 12,961,088 | 318,245 |

**Not included:**
- the about 8 lead calls spent reconciling the scope before that point;
- the final gate and the report edits after this point.

### Ratios (measured)
- **Converters:** TP2 produced 111,305 output tokens for 10 patterns, about 11,100 per pattern. TP3 produced 159,587 for 12, about 13,300 per pattern.
- **First reviews (Opus):** 42,615 output tokens for 10 patterns (HTP2) and 48,969 for 12 (HTP3).
- **Fix re-checks (Sonnet):** HX9 used 6,904 output tokens for 4 notes and HX10 used 3,795 for 2.
- **Rework:** TR1 (Sonnet) used 12,487 output tokens to rework the note, and HRC (Opus) used 13,989 to review the whole note.
