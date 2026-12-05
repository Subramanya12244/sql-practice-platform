/**
 * Lab item refs without any data (safe for the entry chunk): recognise a Phase 6 ref and link to the page where it is worked on.
 * The catalogue with topics and titles is lib/lab/items.ts (lazy chunks only).
 */
import { LAB_REF } from "./contract";

export const isLabRef = (ref: string): boolean => LAB_REF.test(ref);

/** The page where the learner works on a lab item (existing routes only). */
export function labItemPath(ref: string): string {
  const colon = ref.indexOf(":");
  const kind = ref.slice(0, colon);
  const id = ref.slice(colon + 1).split("#")[0];
  if (kind === "case") return `/lab/cases/${id}`;
  if (kind === "debug") return `/lab/debug/${id}`;
  if (kind === "cap") return `/projects-lab/${id}`;
  return "/lab/pipeline";
}

/** A readable fallback title when the catalogue is not loaded: "debug:sql-region-order-count" gives "sql region order count". */
export const labRefFallbackTitle = (ref: string): string => ref.slice(ref.indexOf(":") + 1).replace("#", ": ").replace(/-/g, " ");
