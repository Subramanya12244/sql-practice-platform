# HX1 re-check (round TN)

All four notes passed on every pending side; status set to published, reviewer HX1.

- cloud-monitoring (content): diff vs pre-fix is review line + annotation line 2 only. Code line 2 is the numFailedTasks metric line. EventBridge rule exists below. Passed.
- cloud-object-storage (content + visual): caption now "dearer to read" + Glacier restore. abfss path split into two code spans so the cell wraps; still reads as one URL (thin space between spans). de-note-02-fix-pdf.json outOfPage []; DOM desktop/mobile bad []. Passed.
- cloud-orchestration (content): Azure Workflow Orchestration Manager hedge present. Passed.
- dbt-deployment (content): profiles.yml caption notes missing `ci` output. Annotation line 13 still targets `exclude:`. Suggested `- exclude: [{method: tag, value: heavy}]` inside the union is valid YAML and dbt selector syntax. Passed.

Gate: handwrittenNotes -t note:(cloud-monitoring|cloud-object-storage|cloud-orchestration|dbt-deployment): 36 passed before and after the verdict writes.
