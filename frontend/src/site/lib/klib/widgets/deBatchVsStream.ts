/**
 * de-batch-vs-stream: the same page-click events counted per page and per hour (09:00–10:00, 10:00–11:00) by
 *  - an hourly BATCH job that runs at the top of the hour over the events that have arrived for the previous hour, and
 *  - a STREAM job that updates the count on every event, closing a window when the watermark (max event time seen minus
 *    5 minutes of allowed lateness) passes its end; an event for a closed window is dropped to a side output.
 * Times are minutes after 09:00 on a virtual clock. A conceptual simulation of the model (no Spark, Flink or Kafka is run).
 */
import type { Scenario, WidgetStep } from "./core";

export type Page = "home" | "pricing";
export const PAGES: Page[] = ["home", "pricing"];
export interface ClickEvent { id: string; page: Page; /** event time */ ev: number; /** arrival (processing) time */ arr: number }

export const WINDOW_MIN = 60;
export const ALLOWED_LATENESS = 5;
export const BATCH_AT = 60;

export const hhmm = (min: number) => `${String(9 + Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
export const windowLabel = (start: number) => `${hhmm(start)}–${hhmm(start + WINDOW_MIN)}`;
const windowOf = (ev: number) => Math.floor(ev / WINDOW_MIN) * WINDOW_MIN;

export type Counts = Record<Page, number>;
export interface StreamWindow { start: number; counts: Counts; final: boolean }
export interface BatchResult { start: number; counts: Counts; at: number; backfill?: boolean }
export type Verdict = "on time" | "late, within allowed lateness" | "too late, dropped";

export interface BvsStep extends WidgetStep {
  clock: number;
  kind: "start" | "event" | "batch" | "backfill";
  event?: ClickEvent & { verdict: Verdict };
  arrived: string[];
  stream: { windows: StreamWindow[]; watermark: number | null; dropped: string[] };
  batch: { published: BatchResult[]; pending: string[] };
}
export interface BvsScenario extends Scenario<BvsStep> { events: ClickEvent[]; backfillAt?: number }

const zero = (): Counts => ({ home: 0, pricing: 0 });
const countIn = (evs: ClickEvent[], start: number): Counts => {
  const c = zero();
  for (const e of evs) if (windowOf(e.ev) === start) c[e.page]++;
  return c;
};
const fmtCounts = (c: Counts) => `home ${c.home}, pricing ${c.pricing}`;

/** Build the steps for an event list: arrivals in processing-time order, the 10:00 batch run, and an optional backfill. */
export function simulate(events: ClickEvent[], backfillAt?: number): BvsStep[] {
  type Tick = { at: number; kind: "event"; e: ClickEvent } | { at: number; kind: "batch" } | { at: number; kind: "backfill" };
  const ticks: Tick[] = [...events.map((e) => ({ at: e.arr, kind: "event" as const, e })), { at: BATCH_AT, kind: "batch" as const }];
  if (backfillAt !== undefined) ticks.push({ at: backfillAt, kind: "backfill" });
  ticks.sort((a, b) => a.at - b.at || (a.kind === "event" ? -1 : 1)); // an event arriving exactly at 10:00 is in time for the run

  const arrived: ClickEvent[] = [];
  const windows = new Map<number, StreamWindow>();
  const dropped: string[] = [];
  let maxEv = -Infinity;
  const published: BatchResult[] = [];
  const included = new Set<string>();
  const snap = () => ({
    arrived: arrived.map((e) => e.id),
    stream: { windows: [...windows.values()].sort((a, b) => a.start - b.start).map((w) => ({ ...w, counts: { ...w.counts } })), watermark: Number.isFinite(maxEv) ? maxEv - ALLOWED_LATENESS : null, dropped: [...dropped] },
    batch: { published: published.map((p) => ({ ...p, counts: { ...p.counts } })), pending: arrived.filter((e) => !included.has(e.id)).map((e) => e.id) },
  });

  const steps: BvsStep[] = [{
    clock: 0, kind: "start", title: "One stream of clicks, two ways to count it",
    text: `Both jobs count clicks per page per hour. The batch job waits and runs at ${hhmm(BATCH_AT)} over the hour that just ended. The stream job updates its count the moment each event arrives and treats a window as final once the watermark (latest event time seen minus ${ALLOWED_LATENESS} minutes) passes the window's end.`,
    ...snap(),
  }];

  for (const t of ticks) {
    if (t.kind === "event") {
      const e = t.e;
      arrived.push(e);
      const start = windowOf(e.ev);
      const w = windows.get(start);
      let verdict: Verdict;
      if (w?.final) { verdict = "too late, dropped"; dropped.push(e.id); }
      else {
        verdict = e.arr - e.ev > 0 && e.ev < maxEv ? "late, within allowed lateness" : "on time";
        const win = w ?? { start, counts: zero(), final: false };
        win.counts[e.page]++;
        windows.set(start, win);
      }
      maxEv = Math.max(maxEv, e.ev);
      const wm = maxEv - ALLOWED_LATENESS;
      const closed: number[] = [];
      for (const win of windows.values()) if (!win.final && wm >= win.start + WINDOW_MIN) { win.final = true; closed.push(win.start); }
      const batchNote = published.some((p) => p.start === start)
        ? ` For batch, the ${windowLabel(start)} result was already published at ${hhmm(published.find((p) => p.start === start)!.at)}, so this event is missing from it until that hour is reprocessed.`
        : ` For batch it only waits in storage; it appears in a result at ${hhmm(start + WINDOW_MIN)} at the earliest.`;
      const streamNote = verdict === "too late, dropped"
        ? `The stream job already closed ${windowLabel(start)} (watermark ${hhmm(wm)}), so the event goes to a side output and the count does not change.`
        : `The stream count for ${windowLabel(start)} is updated immediately, at ${hhmm(e.arr)}${verdict !== "on time" ? `, even though the event happened at ${hhmm(e.ev)}: the watermark had not yet passed ${hhmm(start + WINDOW_MIN)}` : ""}.`;
      steps.push({
        clock: e.arr, kind: "event", event: { ...e, verdict },
        title: `${hhmm(e.arr)}: ${e.id} (${e.page}, happened ${hhmm(e.ev)}) arrives${verdict === "on time" ? "" : `: ${verdict}`}`,
        text: `${streamNote}${closed.length ? ` The watermark is now ${hhmm(wm)}, past ${hhmm(closed[0] + WINDOW_MIN)}, so ${windowLabel(closed[0])} becomes final.` : ""}${batchNote}`,
        ...snap(),
      });
    } else if (t.kind === "batch") {
      const start = BATCH_AT - WINDOW_MIN;
      const take = arrived.filter((e) => windowOf(e.ev) === start);
      take.forEach((e) => included.add(e.id));
      const counts = countIn(take, start);
      published.push({ start, counts, at: t.at });
      const firstEv = take.length ? Math.min(...take.map((e) => e.arr)) : t.at;
      steps.push({
        clock: t.at, kind: "batch", title: `${hhmm(t.at)}: the hourly batch job runs`,
        text: `The batch job reads the ${take.length} events that have arrived for ${windowLabel(start)} and publishes ${fmtCounts(counts)}. Its first event arrived at ${hhmm(firstEv)}, so that click became visible ${t.at - firstEv} minutes later; the stream showed it at once.`,
        ...snap(),
      });
    } else {
      const start = BATCH_AT - WINDOW_MIN;
      const take = arrived.filter((e) => windowOf(e.ev) === start);
      take.forEach((e) => included.add(e.id));
      const counts = countIn(take, start);
      const old = published.find((p) => p.start === start && !p.backfill);
      published.push({ start, counts, at: t.at, backfill: true });
      steps.push({
        clock: t.at, kind: "backfill", title: `${hhmm(t.at)}: ${windowLabel(start)} is reprocessed (backfill)`,
        text: `The regular ${hhmm(t.at)} run only covers its own hour, so the late events are counted only when someone re-runs ${windowLabel(start)}. The corrected result is ${fmtCounts(counts)} (it was ${old ? fmtCounts(old.counts) : "not published"}). Batch can include arbitrarily late data by recomputing; the stream gave a fast answer but dropped what came after its watermark.`,
        ...snap(),
      });
    }
  }
  return steps;
}

export const ON_TIME_EVENTS: ClickEvent[] = [
  { id: "e1", page: "home", ev: 5, arr: 5 },
  { id: "e2", page: "pricing", ev: 12, arr: 12 },
  { id: "e3", page: "home", ev: 31, arr: 31 },
  { id: "e4", page: "home", ev: 47, arr: 47 },
  { id: "e5", page: "pricing", ev: 58, arr: 58 },
  { id: "e6", page: "home", ev: 64, arr: 64 },
];

export const LATE_EVENTS: ClickEvent[] = [
  { id: "e1", page: "home", ev: 5, arr: 5 },
  { id: "e2", page: "pricing", ev: 12, arr: 12 },
  { id: "e3", page: "home", ev: 31, arr: 31 },
  { id: "e4", page: "home", ev: 47, arr: 47 },
  { id: "e6", page: "home", ev: 64, arr: 64 },
  { id: "e5", page: "pricing", ev: 58, arr: 66 },
  { id: "e7", page: "pricing", ev: 72, arr: 72 },
  { id: "e8", page: "home", ev: 50, arr: 75 },
];

export const BVS_SCENARIOS: BvsScenario[] = [
  { id: "on-time", label: "Events on time", blurb: "Every click arrives when it happens: compare when each job shows it.", events: ON_TIME_EVENTS, steps: simulate(ON_TIME_EVENTS) },
  { id: "late", label: "Late events", blurb: "Two clicks from 09:xx arrive after 10:00: one within the stream's allowed lateness, one after it.", events: LATE_EVENTS, backfillAt: 120, steps: simulate(LATE_EVENTS, 120) },
];
