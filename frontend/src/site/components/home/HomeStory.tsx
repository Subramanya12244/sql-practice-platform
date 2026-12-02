import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { SplitText } from "../anim";
import { CINEMATIC_EASE, peekGsap, useGsapContext } from "../../lib/anim";
import { revealOnScroll } from "./scrollReveal";
import { MARK_ROWS } from "../../../brandGeometry.js";
import { STORY_STEPS, type StoryKind } from "./homeData";
import "./home.css";

/** Eyebrow, a split-text heading that rises when it scrolls in (once), and an optional intro line. */
export function HomeSectionHead({ id, eyebrow, title, intro }: { id: string; eyebrow: string; title: string; intro?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useGsapContext(ref, (kit, ctx) => {
    const el = ref.current;
    if (!el) return;
    ctx.add(() => revealOnScroll(kit, el.querySelectorAll("[data-split-piece]"), el, { y: 0, yPercent: 105, stagger: 0.04 }));
  }, []);
  return (
    <div ref={ref} id={id} className="home-head">
      <p className="text-label uppercase text-accent">{eyebrow}</p>
      <SplitText as="h2" text={title} mask className="font-display text-h2 text-ink sm:text-h1" />
      {intro ? <p className="home-head__intro">{intro}</p> : null}
    </div>
  );
}

const BAR_H = 14;
const row = (i: number) => 8 + i * 22;

/** Decorative drawing for one step: the same five rows, treated differently at each stage. aria-hidden. */
function StepArt({ kind }: { kind: StoryKind }) {
  const rows = [0, 1, 2, 3, 4];
  let body: ReactNode;
  if (kind === "rows") {
    const w = [196, 142, 180, 112, 164];
    const dx = [0, 18, 6, 30, 12];
    body = rows.map((i) => <rect key={i} data-art="" className="home-art-bar" x={12 + dx[i]} y={row(i)} width={w[i]} height={BAR_H} rx="3" />);
  } else if (kind === "query") {
    body = (
      <>
        <text data-art="" className="home-art-label" x="12" y="124">WHERE total &gt; 100</text>
        {rows.map((i) => <rect key={i} data-art="" className={i === 1 || i === 3 ? "home-art-bar home-art-bar--dim" : "home-art-bar home-art-bar--accent"} x="12" y={row(i)} width="216" height={BAR_H} rx="3" />)}
      </>
    );
  } else if (kind === "clean") {
    body = rows.map((i) => (
      <g key={i} data-art="">
        <rect className="home-art-bar home-art-bar--brand" x="12" y={row(i)} width="190" height={BAR_H} rx="3" />
        <circle className="home-art-ok" cx="220" cy={row(i) + BAR_H / 2} r="5" />
      </g>
    ));
  } else if (kind === "model") {
    body = (
      <>
        {[0, 1, 2].map((i) => <rect key={i} data-art="" className="home-art-bar home-art-bar--secondary" x="12" y={row(i + 1)} width="104" height={BAR_H} rx="3" />)}
        {[0, 1].map((i) => <rect key={i} data-art="" className="home-art-bar home-art-bar--accent" x="156" y={row(i + 1.5)} width="72" height={BAR_H} rx="3" />)}
        <path data-art="" className="home-art-line" d="M116 66H156" />
        <text data-art="" className="home-art-label" x="12" y="14">FACT</text>
        <text data-art="" className="home-art-label" x="156" y="30">DIM</text>
      </>
    );
  } else {
    body = (
      <g data-art="" transform="translate(52 -6) scale(2.1)">
        {MARK_ROWS.map((d) => <path key={d} className="home-art-mark-row" d={d} />)}
      </g>
    );
  }
  return (
    <div className="home-step__art" aria-hidden>
      <svg viewBox="0 0 240 132" focusable="false">{body}</svg>
    </div>
  );
}

/**
 * The scroll story: raw rows to a learned skill, five steps. Native scrolling only, no pin. After hydration (and never under
 * reduced motion) GSAP + ScrollTrigger scrub the spine as you scroll, mark each step reached/active, and bring each step in
 * once. Server HTML shows the full spine and every step in place.
 */
export function HomeStory() {
  const root = useRef<HTMLElement>(null);
  // Safety nets for the page's scroll scenes (this section loads first; they cover the whole home page): the page above the
  // scenes changes height after hydration (progress cards arrive from storage), so positions are re-measured when the document
  // resizes, and re-evaluated when a scroll ends (a keyboard End or Home jump). Both are no-ops until GSAP has loaded.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => peekGsap()?.ScrollTrigger.refresh(), 200); }) : null;
    ro?.observe(document.body);
    const onEnd = () => peekGsap()?.ScrollTrigger.update();
    window.addEventListener("scrollend", onEnd);
    return () => { clearTimeout(timer); ro?.disconnect(); window.removeEventListener("scrollend", onEnd); };
  }, []);
  useGsapContext(root, (kit, ctx) => {
    const { gsap, ScrollTrigger } = kit;
    const el = root.current;
    if (!el) return;
    const list = el.querySelector<HTMLElement>(".home-story__list");
    const fill = el.querySelector<HTMLElement>(".home-story__fill");
    if (list && fill) {
      gsap.fromTo(fill, { scaleY: 0 }, { scaleY: 1, ease: CINEMATIC_EASE.linear, scrollTrigger: { trigger: list, start: "top 65%", end: "bottom 65%", scrub: true } });
    }
    el.querySelectorAll<HTMLElement>(".home-step").forEach((step) => {
      ScrollTrigger.create({
        trigger: step, start: "top 60%", end: "bottom 60%",
        onToggle: (self) => { step.dataset.active = self.isActive ? "true" : "false"; },
        onEnter: () => { step.dataset.reached = "true"; },
        onEnterBack: () => { step.dataset.reached = "true"; },
      });
      const copy = step.querySelector<HTMLElement>(".home-step__copy");
      const art = step.querySelectorAll<SVGElement>("[data-art]");
      if (copy) ctx.add(() => revealOnScroll(kit, copy, step, { y: 28 }));
      if (art.length) ctx.add(() => revealOnScroll(kit, art, step, { y: 0, x: -22, stagger: 0.06 }, { start: "top 85%", end: "top 55%" }));
    });
  }, []);

  return (
    <section ref={root} aria-labelledby="home-story" className="home-story">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <HomeSectionHead id="home-story" eyebrow="The path" title="From raw rows to a learned skill" intro="Five steps, each one a real place on the site. Scroll down the line or jump straight in." />
        <div className="home-story__list">
          <div className="home-story__spine" aria-hidden><span className="home-story__fill" /></div>
          <ol className="home-story__steps" aria-label="From raw rows to a learned skill">
          {STORY_STEPS.map((s, i) => (
            <li key={s.kind} className="home-step" data-kind={s.kind}>
              <span className="home-step__dot" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
              <div className="home-step__copy">
                <p className="home-step__kicker">{s.step}</p>
                <h3 className="home-step__title">{s.title}</h3>
                <p className="home-step__body">{s.body}</p>
                <Link to={s.to} className="home-step__cta">{s.cta} <ArrowRight className="h-4 w-4" aria-hidden /></Link>
              </div>
              <StepArt kind={s.kind} />
            </li>
          ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
