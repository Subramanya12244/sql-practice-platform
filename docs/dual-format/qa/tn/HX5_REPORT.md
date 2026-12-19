# HX5 re-check report (round TN)

Notes: spark-caching, spark-driver-executors, spark-performance (fixes requested by HTD5, applied by lead).

- Diff vs pre-fix copies: only the fix line and the review block differ in each note.
- spark-caching: OFF_HEAP row now ["Off-heap memory (needs `spark.memory.offHeap.enabled`)", "Spilled to disk"]. StorageLevel.OFF_HEAP = useDisk, useMemory, useOffHeap all true; requirement moved to the "Where the data lives" column. Correct.
- spark-driver-executors: group label "unified (heap): 9.42 GB". Matches HTD5; unified memory is on-heap. Correct.
- spark-performance: line-8 annotation matches HTD5 text. skewedPartitionFactor=5, skewedPartitionThresholdInBytes=256MB (also in spark-joins.ts:93). Correct.
- Lead evidence de-note-05-fix-{static,pdf,visual-desktop,visual-mobile}.json read: clean.
- Gate `handwrittenNotes.test.ts -t note:(3 notes)`: 18 passed, before and after the edits.
- Verdict: all 3 passed, reviewer HX5, status published. Minor: lead notes read "lead: lead: fixed" (duplicated prefix), harmless.
