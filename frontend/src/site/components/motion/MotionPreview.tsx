import { useRef, useState, type ReactNode } from "react";
import { CountUp } from "../Motion";
import { usePageTransition } from "../nav/usePageTransition";
import { useGsapContext } from "../../lib/anim/useGsapContext";
import { sec } from "../../lib/anim/tokens";
import { useMotionConfig } from "../../lib/motion-studio/config";
import type { MotionEffectKey } from "../../lib/motion-studio/types";
import { lockedReason, EFFECT_INFO } from "./motionStudioModel";
import { SpeedRuler } from "./SpeedRuler";
import "./motionStudio.css";

/** One sample: a title, the switch it demonstrates and whether that effect is active right now (with the reason when it is not). */
function Cell({ id, title, effect, hint, children, wide = false }: { id: string; title: string; effect: MotionEffectKey | null; hint: string; children: ReactNode; wide?: boolean }) {
  const cfg = useMotionConfig();
  const why = effect && !cfg.fx[effect] ? lockedReason(effect, cfg.reasons) ?? `${EFFECT_INFO[effect].label} is switched off` : null;
  return (
    <section aria-labelledby={`pv-${id}`} data-testid={`preview-${id}`} data-active={effect ? (cfg.fx[effect] ? "on" : "off") : "n/a"} className={`border border-surface-border bg-surface-raised p-4 ${wide ? "md:col-span-2" : ""}`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={`pv-${id}`} className="text-sm font-semibold text-ink">{title}</h3>
          <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>
        </div>
        {effect && <span data-testid={`preview-${id}-state`} className={`shrink-0 border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide ${cfg.fx[effect] ? "border-ink text-ink" : "border-surface-border text-ink-muted"}`}>{cfg.fx[effect] ? "Active" : "Off"}</span>}
      </div>
      {children}
      {why && <p className="mt-2 text-xs text-ink-muted" data-testid={`preview-${id}-why`}>{why.replace(/\.$/, "")}. Static version shown.</p>}
    </section>
  );
}

/** Scroll reveal and scroll story share one scrollable list: cards arrive as they scroll in, and the spine fills with the scroll. */
function ScrollSample({ runKey }: { runKey: number }) {
  const cfg = useMotionConfig();
  const box = useRef<HTMLDivElement>(null);
  const spine = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const { scrollReveal, scrollStory } = cfg.fx;
  useGsapContext(box, ({ gsap }, ctx) => {
    const b = box.current; const fill = spine.current; const l = list.current;
    if (!b || !fill || !l) return;
    if (scrollStory) gsap.fromTo(fill, { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: { trigger: l, scroller: b, start: "top top", end: "bottom bottom", scrub: true } });
    if (scrollReveal) l.querySelectorAll<HTMLElement>("[data-step]").forEach((card) => gsap.from(card, { opacity: 0, y: 24, duration: sec("reveal"), ease: "power2.out", scrollTrigger: { trigger: card, scroller: b, start: "top 92%", once: true } }));
    if (scrollStory) ctx.add(() => { b.dataset.scene = "on"; return () => { delete b.dataset.scene; }; }); // marks the storytelling scene only
  }, [runKey, scrollReveal, scrollStory], { effect: false, enabled: scrollReveal || scrollStory, pauseWhenInactive: false });
  const steps = ["Read the rows", "Filter with WHERE", "Group and count", "Join the second table", "Window over a partition", "Ship the result"];
  return (
    <div ref={box} tabIndex={0} role="region" aria-label="Scrollable sample list" data-testid="preview-scrollbox" className="relative h-64 overflow-y-auto border border-surface-border bg-surface-overlay focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
      <div ref={list} className="relative py-3 pl-8 pr-3">
        <div aria-hidden className="ms-spine"><span ref={spine} className="ms-spine__fill" data-testid="preview-story-fill" /></div>
        <ol className="space-y-6">
          {steps.map((s, i) => (
            <li key={`${runKey}-${s}`} data-step className="border border-surface-border bg-surface-raised p-3">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-muted">-- {String(i + 1).padStart(2, "0")}</p>
              <p className="mt-0.5 text-sm text-ink">{s}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function HoverSample() {
  const rows = [["orders", "830 rows"], ["customers", "91 rows"], ["products", "77 rows"]];
  return (
    <ul className="divide-y divide-surface-border border-y border-surface-border" data-testid="preview-hover-rows">
      {rows.map(([name, count]) => (
        <li key={name}>
          {/* A utility lift: the Studio's hover switch removes it site-wide (anim.css), colour stays. */}
          <button type="button" className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm text-ink transition-transform duration-base ease-out hover:-translate-y-0.5 hover:bg-hover/5 focus-visible:-translate-y-0.5">
            <span className="font-mono">{name}</span><span className="font-mono text-xs tabular-nums text-ink-muted">{count}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function CountSample() {
  const [n, setN] = useState(128);
  return (
    <div className="flex items-end justify-between gap-4">
      <p className="font-mono tabular-nums text-figure text-ink" data-testid="preview-count-value"><CountUp value={n} /></p>
      <button type="button" data-testid="preview-count-go" onClick={() => setN((v) => (v >= 900 ? 128 : v + 187))} className="border border-[color:var(--color-border-strong)] px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-fast hover:bg-hover/5">Change the value</button>
    </div>
  );
}

function TransitionSample({ runKey }: { runKey: number }) {
  const [page, setPage] = useState<"a" | "b">("a");
  const area = useRef<HTMLDivElement>(null);
  usePageTransition(area, `${runKey}-${page}`);
  return (
    <div>
      <div ref={area} data-testid="preview-transition-page" data-page={page} className="border border-surface-border bg-surface-overlay p-4">
        <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{page === "a" ? "Route /questions" : "Route /daily"}</p>
        <p className="mt-1 font-display text-base font-semibold text-ink">{page === "a" ? "SQL Problems" : "Daily Learning"}</p>
        <p className="mt-1 text-xs text-ink-muted">{page === "a" ? "Pick a question to practise." : "Today's lesson and exercises."}</p>
      </div>
      <button type="button" data-testid="preview-transition-go" onClick={() => setPage((p) => (p === "a" ? "b" : "a"))} className="mt-3 border border-surface-border px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-fast hover:bg-hover/5">Go to the other page</button>
    </div>
  );
}

/**
 * The live preview. Every sample is a real use of the shared primitive the site uses (a GSAP scene through useGsapContext, the
 * hover utilities, usePageTransition, CountUp, the speed scale), so what you see here is what the site does. `runKey` remounts
 * the samples for "Replay".
 */
export function MotionPreview({ runKey }: { runKey: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-2" data-testid="motion-preview" data-run={runKey} key={runKey}>
      <Cell id="scroll" title="Scroll reveal and storytelling" effect="scrollReveal" hint="Scroll inside the list. Cards arrive; the line fills with your scroll." wide>
        <ScrollSampleStatus runKey={runKey} />
      </Cell>
      <Cell id="hover" title="Hover movement" effect="hover" hint="Hover or focus a row: it lifts a little."><HoverSample /></Cell>
      <Cell id="count" title="Number count-up" effect="countUp" hint="Change the value: the figure counts up."><CountSample /></Cell>
      <Cell id="transition" title="Page transition" effect="pageTransitions" hint="Switch pages as a route change would."><TransitionSample runKey={runKey} /></Cell>
      <Cell id="speed" title="Speed" effect={null} hint="The same one-second move, timed for real." wide><SpeedRuler runKey={runKey} /></Cell>
    </div>
  );
}

/** The scroll sample plus the line telling which of the two effects is running (they are separate switches). */
function ScrollSampleStatus({ runKey }: { runKey: number }) {
  const cfg = useMotionConfig();
  return (
    <>
      <ScrollSample runKey={runKey} />
      <p className="mt-2 text-xs text-ink-muted" data-testid="preview-story-state">Storytelling line: {cfg.fx.scrollStory ? "following your scroll" : "static (full)"}.</p>
    </>
  );
}
