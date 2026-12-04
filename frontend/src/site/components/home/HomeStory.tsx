import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SchemaEyebrow } from "../ledger";
import { CINEMATIC_EASE, peekGsap, useGsapContext } from "../../lib/anim";
import { useMotionConfig } from "../../lib/motion-studio/config";
import { revealOnScroll } from "./scrollReveal";
import { CountryChart, JoinDiagram, RawTape, RowStrips, TraceColumn } from "./StoryArt";
import { DrawRule, HomeHead, useDrawState } from "./HomeParts";
import { STORY_STEPS, type StoryKind } from "./homeData";
import "./home.css";

const ART: Record<StoryKind, () => ReactNode> = {
  rows: () => <RawTape />,
  query: () => <RowStrips />,
  clean: () => <TraceColumn />,
  model: () => <JoinDiagram />,
  insight: () => <CountryChart />,
};

const q = (el: Element, sel: string) => [...el.querySelectorAll<HTMLElement>(sel)];

/**
 * The five-step story, one ledger rule down the index margin and five different compositions beside it (a paper tape, row strips
 * being filtered, a trace column, a fact joined to a dimension, a chart), all drawn from the same Northwind rows.
 * Server HTML and reduced motion show every composition in its finished state. After hydration, when GSAP arrives, each composition
 * plays once as it scrolls in (nothing loops, nothing is pinned), and the copy comes in tied to the scroll position.
 */
export function HomeStory() {
  const root = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const spine = useDrawState(list, 0.05);

  // The page above this section changes height after hydration (progress arrives from storage), so scene positions are re-measured when
  // the document resizes and re-evaluated when a scroll ends (a keyboard End or Home jump). Both are no-ops until GSAP has loaded.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => peekGsap()?.ScrollTrigger.refresh(), 200); }) : null;
    ro?.observe(document.body);
    const onEnd = () => peekGsap()?.ScrollTrigger.update();
    window.addEventListener("scrollend", onEnd);
    return () => { clearTimeout(timer); ro?.disconnect(); window.removeEventListener("scrollend", onEnd); };
  }, []);

  // Two Motion Studio switches share this scene: "scroll reveal" (the copy comes in tied to the scroll position) and "scroll storytelling"
  // (each composition plays once as it scrolls in). The scene runs while either is on and builds only the parts that are on.
  const { fx } = useMotionConfig();
  useGsapContext(root, (kit, ctx) => {
    const { gsap } = kit;
    const el = root.current;
    if (!el) return;
    const ease = CINEMATIC_EASE.out;
    const timeline = (step: Element) => gsap.timeline({ defaults: { ease }, scrollTrigger: { trigger: step, start: "top 70%", once: true } });
    el.querySelectorAll<HTMLElement>(".hm-step").forEach((step) => {
      const kind = step.dataset.kind as StoryKind;
      const copy = step.querySelector<HTMLElement>(".hm-step__copy");
      if (copy && fx.scrollReveal) ctx.add(() => revealOnScroll(kit, copy, step, { y: 24 }));
      if (!fx.scrollStory) return;
      if (kind === "rows") {
        timeline(step).from(q(step, '[data-s="line"]'), { opacity: 0, x: -16, duration: 0.4, stagger: 0.09 });
      } else if (kind === "query") {
        const out = q(step, ".is-out");
        timeline(step)
          .from(q(step, ".hm-strips__bar"), { scaleX: 0, transformOrigin: "0 50%", duration: 0.5, stagger: 0.035 })
          .from(out, { opacity: 1, duration: 0.6, stagger: 0.025 }, ">0.35");
      } else if (kind === "clean") {
        const rows = q(step, '[data-s="trace"]');
        const tl = timeline(step);
        tl.set(rows, { attr: { "data-now": "false" } }, 0);
        rows.forEach((row, i) => {
          const at = i * 0.55;
          tl.from(row.querySelector(".hm-trace__code"), { opacity: 0, x: -10, duration: 0.3 }, at)
            .from(row.querySelector(".hm-trace__val"), { opacity: 0, duration: 0.3 }, at + 0.28)
            .set(row, { attr: { "data-now": "true" } }, at);
          if (i < rows.length - 1) tl.set(row, { attr: { "data-now": "false" } }, at + 0.55);
        });
      } else if (kind === "model") {
        timeline(step)
          .from(q(step, '[data-s="fact"]'), { opacity: 0, x: -14, duration: 0.35, stagger: 0.12 })
          .from(q(step, '[data-s="dim"]'), { opacity: 0, x: 14, duration: 0.35, stagger: 0.07 }, "<0.1")
          .from(q(step, '[data-s="wire"]'), { scaleX: 0, svgOrigin: "0 0", duration: 0.6, stagger: 0.16 }, ">0.1");
      } else if (kind === "insight") {
        timeline(step)
          .from(q(step, ".hm-chart__n, .hm-chart__unit"), { opacity: 0, y: 12, duration: 0.5, stagger: 0.1 })
          .from(q(step, ".hm-chart__bar"), { scaleX: 0, transformOrigin: "0 50%", duration: 0.7, stagger: 0.09 }, "<0.2")
          .from(q(step, ".hm-chart__v, .hm-chart__k"), { opacity: 0, duration: 0.4, stagger: 0.05 }, "<0.3");
      }
    });
  }, [fx.scrollReveal, fx.scrollStory], { effect: false, enabled: fx.scrollReveal || fx.scrollStory, pauseWhenInactive: false }); // one-shot, scroll-triggered timelines: nothing free-running to pause

  return (
    <section ref={root} aria-labelledby="home-story" className="hm-section hm-story">
      <div className="hm-wrap">
        <DrawRule />
        <HomeHead id="home-story" eyebrow={<SchemaEyebrow>rows to answer</SchemaEyebrow>} title="From raw rows to an answer you can defend" intro="Five steps, each one a real place on the site. Every picture below is drawn from the same Northwind rows." />
        <div ref={list} className="hm-story__list">
          <span className="hm-story__spine" data-draw={spine} aria-hidden />
          <ol className="hm-story__steps" aria-label="From raw rows to an answer you can defend">
            {STORY_STEPS.map((s, i) => (
              <li key={s.kind} className="hm-step hm-grid" data-kind={s.kind}>
                <div className="hm-step__key hm-margin"><SchemaEyebrow section={i + 1}>{s.part}</SchemaEyebrow></div>
                <div className="hm-step__copy">
                  <h3 className="hm-step__title">{s.title}</h3>
                  <p className="hm-step__body">{s.body}</p>
                  <Link to={s.to} className="hm-link">{s.cta} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
                </div>
                <div className="hm-step__art">{ART[s.kind]()}</div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
