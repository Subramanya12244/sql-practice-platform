/**
 * Knowledge Library teaching widgets: the shared, DOM-free core (D2).
 *
 * A widget is a pure simulator that turns a small, fixed, real-looking example into an ordered list of steps. Every step carries
 * its own plain-text narration (`title` + `text`), so the whole explanation also works as a text list without any animation.
 * Views (components/klib/widgets/*) only render the current step.
 *
 * Provenance: everything a widget shows is computed in the browser by these simulators, so every widget is labelled
 * "Conceptual simulation". The SQL simulators' results are checked against PostgreSQL (PGlite) and the Python traces against
 * CPython in src/test/klibWidgets*.test.ts; that is stated as a verification note, never as "executed".
 */

export interface WidgetStep {
  /** Short heading, e.g. "WHERE keeps 5 of 7 rows". */
  title: string;
  /** One or two plain sentences: what happens in this step and why. Read aloud by the live region. */
  text: string;
}

export interface Scenario<S extends WidgetStep = WidgetStep> {
  id: string;
  label: string;
  /** One sentence shown under the scenario picker. */
  blurb: string;
  steps: S[];
}

/** Label shown on every widget (same chip style as the /visual provenance badge). */
export const SIMULATION_LABEL = "Conceptual simulation";
export const SIMULATION_TITLE = "A deterministic teaching simulation with a fixed example. It runs in your browser; no database, network or interpreter is used.";

/** Small deterministic PRNG (mulberry32). Used where a widget shows "random" jitter, so every run is the same. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value as PostgreSQL's text output would print it in a result grid (NULL shown as the word NULL). */
export const sqlCell = (v: string | number | boolean | null | undefined): string => (v === null || v === undefined ? "NULL" : typeof v === "boolean" ? (v ? "t" : "f") : String(v));

export type Tone = "ok" | "bad" | "warn" | "info" | "muted";
export type Cell = string | number | boolean | null;

/** One row of a table a simulator wants shown. `tone` + `status` give the state in colour AND words. */
export interface SimRow {
  cells: Cell[];
  tone?: Tone;
  status?: string;
  active?: boolean;
  dim?: boolean;
  /** Column indexes whose value just changed. */
  hot?: number[];
}
export interface SimTable { caption: string; columns: string[]; rows: SimRow[] }

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
