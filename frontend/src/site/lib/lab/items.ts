/**
 * The Phase 6 lab item catalogue: every graded lab item as a Phase 5 `ItemRef` (ref, domain, topic, difficulty) plus a title for the
 * Mistake Notebook and recommendations. The data is `content/lab/items.json`, GENERATED from the content (case studies, debugging
 * challenges, pipeline scenarios, capstone projects) by src/test/siteLabItems.test.ts, which also fails when it drifts
 * (regenerate with LAB_ITEMS_WRITE=1). The topic rules are written down in that test and in PHASE6_INTEGRATION_NOTES.md.
 *
 * Who imports it: the learner-model modules that are loaded lazily (signals, recommendations) and the Mistake Notebook page. Not
 * the entry chunk: lib/learning/topics.ts only takes lab items as an optional argument of `catalogue()`.
 */
import type { ItemRef } from "../learning/contract";
import data from "../../content/lab/items.json";

export const LAB_ITEMS_VERSION = 1;

export interface LabItem extends ItemRef {
  /** "Case title: task title", the challenge title, "Scenario: Transform", "Capstone title: task title". */
  title: string;
}

export const LAB_ITEMS: readonly LabItem[] = (data as { v: number; items: LabItem[] }).items;

const BY_REF = new Map(LAB_ITEMS.map((i) => [i.ref, i]));
export const labItem = (ref: string): LabItem | undefined => BY_REF.get(ref);
export { isLabRef, labItemPath } from "./refs";
