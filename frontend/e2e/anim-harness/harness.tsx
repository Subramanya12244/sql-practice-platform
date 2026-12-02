// Dev-only harness for the Phase 4 animation foundation. NOT part of any production route or build (the site build's input is
// site.html only). Served by `vite --config vite.site.config.ts` at /e2e/anim-harness/index.html and driven by run.mjs.
import { StrictMode, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../src/index.css";
import "../../src/site/site.css";
import { Bubble, DepthCard, DepthLayer, PipelineEdge, PipelineNode, PipelineNodeGroup, SplitText, Sticker } from "../../src/site/components/anim";
import { MotionToggle } from "../../src/site/components/visual/MotionToggle";
import { useGsapContext, useReducedMotionGate, useSplitReveal } from "../../src/site/lib/anim";

function Intro() {
  const ref = useRef<HTMLDivElement>(null);
  useSplitReveal(ref, { trigger: "load", mask: true });
  return <div ref={ref}><SplitText as="h1" mask text="Forge data skills, row by row" className="font-display text-display" /></div>;
}
function Story() {
  const ref = useRef<HTMLDivElement>(null);
  useSplitReveal(ref, { trigger: "scroll" });
  return <div ref={ref}><SplitText as="h2" text="This heading is far below the fold and reveals on scroll" className="text-h1" /></div>;
}
function Scene() {
  const ref = useRef<HTMLDivElement>(null);
  useGsapContext(ref, ({ gsap }) => {
    gsap.from(".scene-card", { opacity: 0, y: 24, stagger: 0.05, duration: 0.5, scrollTrigger: { trigger: ref.current, start: "top 85%", once: true } });
  }, []);
  return <div ref={ref} className="grid gap-3 sm:grid-cols-3">{["One", "Two", "Three"].map((t) => <div key={t} className="scene-card rounded-card border border-surface-border bg-surface-raised p-4">{t}</div>)}</div>;
}
function Pipeline() {
  const [sel, setSel] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const nodes = [{ id: "src", label: "CSV source", kind: "source" as const, detail: "Reads orders.csv." }, { id: "clean", label: "Clean", kind: "transform" as const, detail: "Drops duplicate rows." }, { id: "wh", label: "Warehouse", kind: "store" as const, detail: "Loads the star schema." }];
  const shown = nodes.find((n) => n.id === (hover ?? sel));
  return (
    <div>
      <svg viewBox="0 0 560 90" className="w-full max-w-xl" role="group" aria-label="Pipeline">
        <PipelineNodeGroup ids={nodes.map((n) => n.id)} label="Orders pipeline">
          {nodes.slice(1).map((n, i) => <PipelineEdge key={n.id} d={`M${i * 190 + 160} 45 L${i * 190 + 190} 45`} active={sel === n.id} />)}
          {nodes.map((n, i) => <PipelineNode key={n.id} id={n.id} x={i * 190 + 4} y={16} label={n.label} kind={n.kind} detail={n.detail} selected={sel === n.id} onSelect={setSel} onPreview={setHover} />)}
        </PipelineNodeGroup>
      </svg>
      <p data-testid="pipeline-detail" className="mt-2 text-sm text-ink-muted">{shown ? `${shown.label}: ${shown.detail}` : "Hover, focus or tap a stage."}</p>
    </div>
  );
}
function Gate() { const g = useReducedMotionGate(); return <output data-testid="gate" className="text-xs text-ink-faint">{JSON.stringify(g)}</output>; }

function Harness() {
  return (
    <main className="mx-auto max-w-4xl space-y-8 p-4 sm:p-8">
      <Intro />
      <div className="flex flex-wrap items-center gap-3"><MotionToggle /><Gate /></div>
      <section aria-label="Bubbles" className="flex flex-wrap gap-3 pb-16">
        <Bubble label="Window function" kind="sql" detail="Computes across rows related to the current row." />
        <Bubble label="Generator" kind="python" detail="Yields values one at a time, lazily." />
        <Bubble label="Idempotent load" kind="data-engineering" detail="Re-running a load gives the same result." />
      </section>
      <section aria-label="Stickers" className="grid gap-3 sm:grid-cols-3">
        <Sticker title="First join" tone="sql" state="earned" href="#join">Joined two tables.</Sticker>
        <Sticker title="Lazy streams" tone="python" state="new" onClick={() => undefined}>Used a generator.</Sticker>
        <Sticker title="Idempotent" tone="data-engineering" state="locked">Not yet earned.</Sticker>
      </section>
      <section aria-label="Pipeline"><Pipeline /></section>
      <section aria-label="Depth">
        <DepthCard className="max-w-sm rounded-card border border-surface-border bg-surface-raised p-5">
          <DepthLayer z={24} shift={6}><h3 className="text-h3">Layered card</h3></DepthLayer>
          <DepthLayer z={8} shift={3}><p className="text-sm text-ink-muted">Tilts toward the mouse; lifts on keyboard focus.</p></DepthLayer>
          <DepthLayer z={32} shift={8}><a href="#open" className="mt-3 inline-block text-accent underline">Open</a></DepthLayer>
        </DepthCard>
      </section>
      <div style={{ height: 1200 }} aria-hidden="true" />
      <Story />
      <Scene />
      <p id="end">End of page.</p>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<StrictMode><Harness /></StrictMode>);
