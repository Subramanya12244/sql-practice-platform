import { describe, expect, it } from "vitest";
import {
  baseDuration, buildSectionTimeline, buildTimeline, collectSections, orderSection, PlaybackController, speedFactor, strokeClass, TIMING,
  type AnimSpec, type PlayState, type Scheduler,
} from "../site/lib/vnotes/playback";

function fakeScheduler() {
  let t = 0;
  const q: { at: number; fn: () => void }[] = [];
  const s: Scheduler & { advance(ms: number): void; pending(): number } = {
    now: () => t,
    set: (fn, ms) => { const h = { at: t + ms, fn }; q.push(h); return h; },
    clear: (h) => { const i = q.indexOf(h as never); if (i >= 0) q.splice(i, 1); },
    advance(ms) {
      const end = t + ms;
      for (;;) {
        q.sort((a, b) => a.at - b.at);
        const n = q[0];
        if (!n || n.at > end) break;
        q.shift();
        t = n.at;
        n.fn();
      }
      t = end;
    },
    pending: () => q.length,
  };
  return s;
}

const text = (n: number): AnimSpec => ({ kind: "text", size: n });

describe("durations", () => {
  it("text scales with length within bounds, strokes by length class, others fixed", () => {
    expect(baseDuration(text(0))).toBe(TIMING.text.min);
    expect(baseDuration(text(20))).toBe(TIMING.text.base + 20 * TIMING.text.perChar);
    expect(baseDuration(text(5000))).toBe(TIMING.text.max);
    expect(strokeClass(0)).toBe("m");
    expect(strokeClass(30)).toBe("s");
    expect(strokeClass(900)).toBe("xl");
    expect(baseDuration({ kind: "stroke", size: 30 })).toBe(TIMING.stroke.s);
    expect(baseDuration({ kind: "stroke", size: 300 })).toBe(TIMING.stroke.l);
    expect(baseDuration({ kind: "pop", size: 0 })).toBe(TIMING.pop);
    expect(baseDuration({ kind: "mark", size: 4 })).toBe(TIMING.mark);
    expect(baseDuration({ kind: "fade", size: 0 })).toBe(TIMING.fade);
  });

  it("speed: local 2x halves, Motion Studio slow (1.6) lengthens", () => {
    expect(speedFactor(1, 1)).toBe(1);
    expect(speedFactor(2, 1)).toBe(0.5);
    expect(speedFactor(0.5, 1)).toBe(2);
    expect(speedFactor(1, 1.6)).toBe(1.6);
    const one = buildSectionTimeline([text(20), { kind: "pop", size: 0 }], 1);
    const fast = buildSectionTimeline([text(20), { kind: "pop", size: 0 }], speedFactor(2, 1));
    expect(fast.total).toBe(Math.round(one.total / 2));
    expect(fast.entries[0].dur).toBe(Math.round(one.entries[0].dur / 2));
  });
});

describe("timeline", () => {
  it("is sequential with overlap and never decreasing starts", () => {
    const tl = buildSectionTimeline([text(10), { kind: "stroke", size: 100 }, { kind: "pop", size: 0 }]);
    const d0 = baseDuration(text(10));
    expect(tl.entries[0].start).toBe(0);
    expect(tl.entries[1].start).toBe(Math.round(d0 * TIMING.overlap));
    expect(tl.entries[2].start).toBeGreaterThan(tl.entries[1].start);
    expect(tl.total).toBe(tl.entries[2].start + tl.entries[2].dur);
  });

  it("elements of one SVG step start together", () => {
    const tl = buildSectionTimeline([
      { kind: "pop", size: 0, group: "svg0:1" }, { kind: "text", size: 5, group: "svg0:1" }, { kind: "stroke", size: 50, group: "svg0:2" },
    ]);
    expect(tl.entries[0].start).toBe(tl.entries[1].start);
    expect(tl.entries[2].start).toBe(Math.round(Math.max(TIMING.pop, baseDuration(text(5))) * TIMING.overlap));
  });

  it("caps a very long section", () => {
    const tl = buildSectionTimeline(Array.from({ length: 300 }, () => text(40)));
    expect(tl.total).toBeLessThanOrEqual(TIMING.sectionMax + TIMING.minDur);
    expect(tl.entries.every((e) => e.dur >= TIMING.minDur)).toBe(true);
  });

  it("reduced motion builds no timeline at all", () => {
    expect(buildTimeline([[text(3)]], { speed: 1, speedScale: 1, reduced: true })).toBeNull();
    expect(buildTimeline([[text(3)], []], { speed: 1, speedScale: 1, reduced: false })).toHaveLength(2);
  });
});

describe("DOM order", () => {
  it("document order, SVG children by ascending data-vn-step (stepless items stay with the previous)", () => {
    const root = document.createElement("div");
    root.innerHTML = `
      <section data-vn-section="a">
        <h2 data-vn-anim="text" id="h">Heading</h2>
        <svg>
          <path data-vn-anim="stroke" data-vn-step="2" id="p2" />
          <rect data-vn-anim="pop" data-vn-step="1" id="r1" />
          <text data-vn-anim="text" id="t1">label</text>
          <g><path data-vn-anim="stroke" data-vn-step="0" id="p0" /></g>
        </svg>
        <p data-vn-anim="fade" id="after">after</p>
      </section>
      <section data-vn-section="b"><p data-vn-anim="mark" id="m">x</p></section>`;
    const secs = collectSections(root);
    expect(secs.map((s) => s.id)).toEqual(["a", "b"]);
    expect(secs[0].items.map((e) => e.id)).toEqual(["h", "p0", "r1", "t1", "p2", "after"]);
    const { specs } = orderSection(secs[0].el);
    expect(specs.map((s) => s.kind)).toEqual(["text", "stroke", "pop", "text", "stroke", "fade"]);
    expect(specs[1].group).toBe("svg0:0");
    expect(specs[2].group).toBe(specs[3].group); // r1 + t1 start together
    expect(specs[0].group).toBeUndefined();
    expect(specs[3].size).toBe(5);
  });
});

describe("controller", () => {
  const tls = () => [buildSectionTimeline([text(10), text(10)]), buildSectionTimeline([{ kind: "pop", size: 0 }])];
  function setup() {
    const sched = fakeScheduler();
    const on: number[][] = [[], []];
    const states: PlayState[] = [];
    const sections: number[] = [];
    const c = new PlaybackController(tls(), {
      apply: (i, upTo) => { on[i] = [upTo]; },
      onSection: (i) => sections.push(i),
      onState: (s) => states.push(s),
    }, sched, 500);
    return { c, sched, on, states, sections };
  }

  it("plays section by section and ends done", () => {
    const { c, sched, on, states, sections } = setup();
    expect(c.state).toBe("idle");
    c.play();
    expect(c.state).toBe("playing");
    expect(on).toEqual([[1], [0]]); // first element starts at 0
    const t = tls();
    sched.advance(t[0].entries[1].start);
    expect(on[0]).toEqual([2]);
    sched.advance(t[0].total - t[0].entries[1].start + 500);
    expect(c.section).toBe(1);
    expect(on[1]).toEqual([1]);
    sched.advance(t[1].total);
    expect(c.state).toBe("done");
    expect(states.at(-1)).toBe("done");
    expect(sections).toEqual([0, 1]);
    expect(sched.pending()).toBe(0);
  });

  it("pause halts mid-section and resume continues from the same point", () => {
    const { c, sched, on } = setup();
    c.play();
    const t = tls();
    sched.advance(10);
    c.pause();
    expect(c.state).toBe("paused");
    expect(sched.pending()).toBe(0);
    sched.advance(10_000);
    expect(on[0]).toEqual([1]);
    expect(c.elapsed).toBe(10);
    c.play();
    sched.advance(t[0].entries[1].start - 10);
    expect(on[0]).toEqual([2]);
    expect(c.section).toBe(0);
  });

  it("next/previous jump while playing; earlier sections complete, later hidden", () => {
    const { c, on } = setup();
    c.play();
    c.next();
    expect(c.section).toBe(1);
    expect(on[0]).toEqual([2]);
    expect(c.state).toBe("playing");
    c.prev();
    expect(c.section).toBe(0);
    expect(on[1]).toEqual([0]);
  });

  it("show everything reveals all and stops; replay restarts at section 1", () => {
    const { c, sched, on } = setup();
    c.play();
    c.showAll();
    expect(c.state).toBe("full");
    expect(on).toEqual([[2], [1]]);
    expect(sched.pending()).toBe(0);
    c.replay();
    expect(c.state).toBe("playing");
    expect(c.section).toBe(0);
    expect(on[1]).toEqual([0]);
  });

  it("retime keeps the relative position; dispose clears timers", () => {
    const { c, sched } = setup();
    c.play();
    sched.advance(100);
    const slow = [buildSectionTimeline([text(10), text(10)], 2), buildSectionTimeline([{ kind: "pop", size: 0 }], 2)];
    c.retime(slow);
    expect(c.elapsed).toBeCloseTo(200, 0);
    c.dispose();
    expect(sched.pending()).toBe(0);
  });
});
