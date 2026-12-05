/**
 * Visual Notes playback: timeline logic for the Player (contract §5). No React here; the DOM is only read in
 * `collectSections`, everything else is pure and driven by an injectable scheduler so tests can use fake time.
 *
 *   order     document order of [data-vn-anim] inside each [data-vn-section]; inside one <svg> ascending data-vn-step
 *             (an element without a step keeps the step of the element before it, so it stays next to it).
 *   parallel  elements of the same SVG with the same step start together.
 *   duration  per kind (TIMING) x factor, factor = Motion Studio speedScale / local speed (0.5, 1, 1.5, 2).
 *   overlap   the next unit starts after OVERLAP of the previous unit's longest duration, so writing flows.
 *   cap       a section longer than SECTION_MAX (at 1x) is compressed proportionally (big ER diagrams stay short).
 *   reduced   no timeline at all (`buildTimeline` returns null): the note is complete.
 */
export type AnimKind = "stroke" | "text" | "pop" | "mark" | "fade";
export const ANIM_KINDS: readonly AnimKind[] = ["stroke", "text", "pop", "mark", "fade"];

/** Base timings in ms at 1x (Motion Studio "normal", local speed 1). */
export const TIMING = {
  text: { base: 180, perChar: 16, min: 240, max: 1200 },
  /** Stroke length classes by geometric length in px (getTotalLength; pathLength="1" does not change it). */
  stroke: { s: 280, m: 460, l: 700, xl: 950 },
  pop: 340,
  mark: 520,
  fade: 320,
  overlap: 0.7,
  sectionGap: 600,
  sectionMax: 12000,
  minDur: 120,
} as const;

export interface AnimSpec {
  kind: AnimKind;
  /** text/mark: characters; stroke: length in px (0 = unknown, counts as "m"). */
  size: number;
  /** Elements with the same group key start together (same SVG + same step). */
  group?: string;
}
export interface TimelineEntry { start: number; dur: number }
/** Entries are in element order and their starts never decrease. */
export interface SectionTimeline { entries: TimelineEntry[]; total: number }

export function strokeClass(len: number): "s" | "m" | "l" | "xl" {
  if (!(len > 0)) return "m";
  return len < 60 ? "s" : len < 240 ? "m" : len < 600 ? "l" : "xl";
}

export function baseDuration(spec: AnimSpec): number {
  switch (spec.kind) {
    case "text": {
      const t = TIMING.text;
      return Math.min(t.max, Math.max(t.min, t.base + t.perChar * spec.size));
    }
    case "stroke": return TIMING.stroke[strokeClass(spec.size)];
    case "pop": return TIMING.pop;
    case "mark": return TIMING.mark;
    default: return TIMING.fade;
  }
}

/** Multiply base durations by this. Slower Motion Studio speed (scale 1.6) and a lower local speed both lengthen. */
export const speedFactor = (speed: number, speedScale: number): number => (speed > 0 ? speedScale / speed : speedScale);

export function buildSectionTimeline(specs: AnimSpec[], factor = 1): SectionTimeline {
  const raw: TimelineEntry[] = [];
  let cursor = 0;
  let i = 0;
  while (i < specs.length) {
    let j = i + 1;
    const g = specs[i].group;
    if (g !== undefined) while (j < specs.length && specs[j].group === g) j++;
    let longest = 0;
    for (let k = i; k < j; k++) {
      const dur = baseDuration(specs[k]);
      longest = Math.max(longest, dur);
      raw.push({ start: cursor, dur });
    }
    cursor += longest * TIMING.overlap;
    i = j;
  }
  let total = raw.reduce((m, e) => Math.max(m, e.start + e.dur), 0);
  if (total > TIMING.sectionMax) {
    const k = TIMING.sectionMax / total;
    for (const e of raw) { e.start *= k; e.dur = Math.max(TIMING.minDur, e.dur * k); }
    total = raw.reduce((m, e) => Math.max(m, e.start + e.dur), 0);
  }
  const entries = raw.map((e) => ({ start: Math.round(e.start * factor), dur: Math.max(1, Math.round(e.dur * factor)) }));
  return { entries, total: entries.reduce((m, e) => Math.max(m, e.start + e.dur), 0) };
}

/** Null when motion is reduced: the Player then never hides anything. */
export function buildTimeline(sections: AnimSpec[][], opts: { speed: number; speedScale: number; reduced: boolean }): SectionTimeline[] | null {
  if (opts.reduced) return null;
  const f = speedFactor(opts.speed, opts.speedScale);
  return sections.map((s) => buildSectionTimeline(s, f));
}

// ── DOM collection ──────────────────────────────────────────────────────
export interface CollectedSection { id: string; el: Element; items: Element[]; specs: AnimSpec[] }

const kindOf = (el: Element): AnimKind => {
  const k = el.getAttribute("data-vn-anim") as AnimKind;
  return ANIM_KINDS.includes(k) ? k : "fade";
};
function sizeOf(el: Element, kind: AnimKind): number {
  if (kind === "text" || kind === "mark") return (el.textContent ?? "").trim().length;
  if (kind === "stroke") {
    const hint = Number(el.getAttribute("data-vn-len"));
    if (hint > 0) return hint;
    try { return (el as SVGGeometryElement).getTotalLength?.() ?? 0; } catch { return 0; }
  }
  return 0;
}
/** The outermost <svg> inside `section` that contains `el`, if any. */
function svgOf(el: Element, section: Element): Element | null {
  let found: Element | null = null;
  for (let p: Element | null = el.parentElement; p && p !== section; p = p.parentElement) if (p.tagName.toLowerCase() === "svg") found = p;
  return found;
}

/** Elements of one section in playback order (see the header comment) with their specs. */
export function orderSection(section: Element): { items: Element[]; specs: AnimSpec[] } {
  const all = Array.from(section.querySelectorAll("[data-vn-anim]"));
  const svgs = new Map<Element, { els: Element[]; steps: number[] }>();
  const units: (Element | Element[])[] = [];
  for (const el of all) {
    const svg = el.tagName.toLowerCase() === "svg" ? null : svgOf(el, section);
    if (!svg) { units.push(el); continue; }
    let rec = svgs.get(svg);
    if (!rec) { rec = { els: [], steps: [] }; svgs.set(svg, rec); units.push(rec.els); }
    const s = Number(el.getAttribute("data-vn-step"));
    rec.steps.push(el.hasAttribute("data-vn-step") && Number.isFinite(s) ? s : rec.steps.length ? rec.steps[rec.steps.length - 1] : 0);
    rec.els.push(el);
  }
  const items: Element[] = [];
  const specs: AnimSpec[] = [];
  let svgN = 0;
  for (const u of units) {
    if (!Array.isArray(u)) {
      const kind = kindOf(u);
      items.push(u);
      specs.push({ kind, size: sizeOf(u, kind) });
      continue;
    }
    const rec = [...svgs.values()].find((r) => r.els === u)!;
    const order = u.map((el, i) => ({ el, step: rec.steps[i], i })).sort((a, b) => a.step - b.step || a.i - b.i);
    for (const o of order) {
      const kind = kindOf(o.el);
      items.push(o.el);
      specs.push({ kind, size: sizeOf(o.el, kind), group: `svg${svgN}:${o.step}` });
    }
    svgN++;
  }
  return { items, specs };
}

export function collectSections(root: ParentNode): CollectedSection[] {
  return Array.from(root.querySelectorAll("[data-vn-section]")).map((el) => ({ id: el.getAttribute("data-vn-section") ?? "", el, ...orderSection(el) }));
}

// ── Controller ──────────────────────────────────────────────────────────
export type PlayState = "idle" | "playing" | "paused" | "done" | "full";
export interface Scheduler { now(): number; set(fn: () => void, ms: number): unknown; clear(h: unknown): void }
export const realScheduler: Scheduler = {
  now: () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};
export interface PlaybackHooks {
  /** Items [0, upTo) of `section` are on (data-vn-on), the rest off. */
  apply(section: number, upTo: number): void;
  /**
   * A section became current (scroll it into view). `auto` is true unless the learner picked this section (Previous/Next):
   * playback advancing, Play and Replay. The Player then scrolls only when the section is not already in view.
   */
  onSection?(section: number, auto: boolean): void;
  onState?(state: PlayState, section: number): void;
}

/**
 * Section-by-section playback. idle (complete, nothing hidden) → play → playing ⇄ paused → done. "full" = Show everything.
 * Sections before the current one are fully on, the current one reveals over time, later ones are off.
 */
export class PlaybackController {
  state: PlayState = "idle";
  section = 0;
  private shown: number[];
  private t0 = 0;
  private carried = 0;
  private timer: unknown = null;

  constructor(private timelines: SectionTimeline[], private hooks: PlaybackHooks, private sched: Scheduler = realScheduler, private gap: number = TIMING.sectionGap) {
    // -1: unknown, so the first layout always writes every section (idle DOM carries no data-vn-on at all).
    this.shown = timelines.map(() => -1);
  }

  get count() { return this.timelines.length; }
  /** Milliseconds into the current section (for tests and the status line). */
  get elapsed() { return this.state === "playing" ? this.sched.now() - this.t0 : this.carried; }

  private setState(s: PlayState) { this.state = s; this.hooks.onState?.(s, this.section); }
  private applyTo(i: number, upTo: number) {
    if (this.shown[i] === upTo) return;
    this.shown[i] = upTo;
    this.hooks.apply(i, upTo);
  }
  private stopTimer() { if (this.timer !== null) { this.sched.clear(this.timer); this.timer = null; } }
  private layout(current: number) {
    this.timelines.forEach((t, i) => this.applyTo(i, i < current ? t.entries.length : 0));
  }

  private tick = () => {
    this.timer = null;
    if (this.state !== "playing") return;
    const tl = this.timelines[this.section];
    const el = this.sched.now() - this.t0;
    let upTo = this.shown[this.section];
    while (upTo < tl.entries.length && tl.entries[upTo].start <= el) upTo++;
    this.applyTo(this.section, upTo);
    const last = this.section >= this.count - 1;
    const end = tl.total + (last ? 0 : this.gap);
    if (el >= end) {
      if (last) { this.setState("done"); return; }
      this.begin(this.section + 1, true, true);
      return;
    }
    const next = upTo < tl.entries.length ? Math.min(tl.entries[upTo].start, end) : end;
    this.timer = this.sched.set(this.tick, Math.max(0, next - el));
  };

  private begin(i: number, play: boolean, auto: boolean) {
    this.stopTimer();
    if (i >= this.count) { this.section = Math.max(0, this.count - 1); this.layout(this.count); this.setState("done"); return; }
    this.section = Math.max(0, i);
    this.layout(this.section);
    this.carried = 0;
    this.hooks.onSection?.(this.section, auto);
    if (play) { this.t0 = this.sched.now(); this.setState("playing"); this.tick(); } else this.setState("paused");
  }

  /** Start section `i` (earlier sections complete, later ones hidden), playing or paused at its beginning. */
  startAt(i: number, play: boolean) { if (this.count) this.begin(i, play, false); }

  play() {
    if (!this.count) return;
    if (this.state === "playing") return;
    if (this.state === "paused") { this.t0 = this.sched.now() - this.carried; this.setState("playing"); this.tick(); return; }
    if (this.state === "idle") { this.begin(this.section, true, true); return; }
    this.replay();
  }
  pause() {
    if (this.state !== "playing") return;
    this.carried = this.sched.now() - this.t0;
    this.stopTimer();
    this.setState("paused");
  }
  toggle() { if (this.state === "playing") this.pause(); else this.play(); }
  replay() { if (this.count) this.begin(0, true, true); }

  /** Jump to section `i`. While playing or paused the jump keeps that state; otherwise it only moves the current section. */
  goTo(i: number, play?: boolean) {
    const target = Math.max(0, Math.min(this.count - 1, i));
    if (this.state === "playing" || this.state === "paused") { this.begin(target, play ?? this.state === "playing", false); return; }
    if (play) { this.begin(target, true, false); return; }
    this.section = target;
    this.hooks.onSection?.(target, false);
    this.hooks.onState?.(this.state, target);
  }
  next() { if (this.section < this.count - 1) this.goTo(this.section + 1); }
  prev() { if (this.section > 0) this.goTo(this.section - 1); }

  showAll() {
    this.stopTimer();
    this.layout(this.count);
    this.setState("full");
  }

  /** New durations (speed change): keep the relative position inside the current section. */
  retime(timelines: SectionTimeline[]) {
    const old = this.timelines[this.section]?.total || 1;
    const ratio = (timelines[this.section]?.total ?? old) / old;
    const el = this.elapsed * ratio;
    this.timelines = timelines;
    if (this.state === "playing") { this.stopTimer(); this.t0 = this.sched.now() - el; this.tick(); } else this.carried = el;
  }

  dispose() { this.stopTimer(); }
}
