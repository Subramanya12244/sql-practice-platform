import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Bubble } from "../anim";
import { useGsapContext } from "../../lib/anim";
import { revealOnScroll } from "./scrollReveal";
import { HomeSectionHead } from "./HomeStory";
import { CONCEPT_GROUPS } from "./homeData";
import "./home.css";

/**
 * Concept bubbles for SQL, Python and Data Engineering. Each bubble shows its one-line detail on mouse hover, on keyboard
 * focus and on tap or click (the foundation Bubble). Beside every bubble is a real link to the topic, so the detail never has
 * to hold a link and the keyboard path is Tab to the bubble, Tab to its arrow. A tap anywhere else closes a pinned bubble.
 */
export function ConceptBubbles() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const onDown = (e: PointerEvent) => {
      el.querySelectorAll<HTMLElement>('.df-bubble[data-open="true"]').forEach((b) => {
        if (b.contains(e.target as Node)) return;
        // The Bubble closes on Escape: send it the same key so there is one close path.
        b.querySelector("button")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      });
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  useGsapContext(root, (kit, ctx) => {
    const el = root.current;
    if (!el) return;
    ctx.add(() => revealOnScroll(kit, el.querySelectorAll(".home-cluster"), el.querySelector(".home-concepts__grid"), { y: 36, stagger: 0.12 }));
  }, []);

  return (
    <section ref={root} aria-labelledby="home-concepts" className="home-concepts">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <HomeSectionHead id="home-concepts" eyebrow="Concepts" title="Touch an idea, then go practise it" intro="Hover, focus or tap a bubble for the one-line version. The arrow beside it opens the real lesson or practice." />
        <div className="home-concepts__grid">
          {CONCEPT_GROUPS.map((g) => (
            <article key={g.kind} className="home-cluster" data-kind={g.kind}>
              <h3 className="home-cluster__title"><Link to={g.to}>{g.title}</Link></h3>
              <p className="home-cluster__blurb">{g.blurb}</p>
              <ul className="home-cluster__list" aria-label={g.title}>
                {g.concepts.map((c) => (
                  <li key={c.label} className="home-concept">
                    <Bubble kind={g.kind} label={c.label} detail={c.detail} />
                    <Link to={c.to} className="home-concept__go" aria-label={c.action}><ArrowUpRight className="h-4 w-4" aria-hidden /></Link>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
