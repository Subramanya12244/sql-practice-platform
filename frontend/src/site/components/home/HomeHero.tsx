import { useRef } from "react";
import { ArrowRight, Play } from "lucide-react";
import { ButtonLink, Container } from "../ui";
import { DepthCard, SplitText } from "../anim";
import { CINEMATIC_EASE, sec, useGsapContext, useSplitReveal } from "../../lib/anim";
import { MARK_ROWS, MARK_VIEWBOX } from "../../../brandGeometry.js";
import { HeroPipeline } from "./HeroPipeline";
import "./home.css";

/**
 * The home intro. Server HTML is the final layout: the headline is real text (SplitText keeps one readable copy), the anvil
 * mark is a quiet watermark at rest. After hydration, and only if the lazy GSAP chunk arrives quickly, the headline words
 * rise through a mask and the three mark rows slide in once. Nothing loops. Reduced motion: GSAP is never requested.
 */
export function HomeHero({ startHref, started, stats }: { startHref: string; started: boolean; stats: [string, string][] }) {
  const heroRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  useSplitReveal(titleRef, { trigger: "load", mask: true });
  const mountedAt = useRef(typeof performance !== "undefined" ? performance.now() : 0);
  useGsapContext(heroRef, ({ gsap }) => {
    if (performance.now() - mountedAt.current > 1500) return; // late arrival: leave the page as it is
    const rows = heroRef.current?.querySelectorAll<SVGPathElement>(".home-mark path");
    if (!rows?.length) return;
    gsap.from(rows, { opacity: 0, x: -48, duration: sec("hero"), ease: CINEMATIC_EASE.out, stagger: 0.14 });
  }, []);

  return (
    <section ref={heroRef} className="home-hero relative overflow-hidden border-b border-surface-border">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_50%_0%,rgb(var(--color-accent)/0.14),transparent)]" aria-hidden />
      <div className="hero-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" aria-hidden />
      <div className="home-mark" aria-hidden>
        <svg viewBox={MARK_VIEWBOX} focusable="false">{MARK_ROWS.map((d) => <path key={d} d={d} />)}</svg>
      </div>
      <Container className="relative py-14 sm:py-20">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center">
          <div className="stagger">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-surface-border bg-surface-raised px-3 py-1 text-xs font-medium text-ink-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden /> SQL · Python · Analytics · Data Engineering
            </p>
            <div ref={titleRef} className="home-h1">
              <SplitText as="h1" text="Become a Data Professional." mask className="max-w-3xl font-display text-display text-ink" />
            </div>
            <p className="mt-5 max-w-2xl text-lead text-ink-muted">
              Learn SQL, Python, analytics and data engineering through interactive lessons, real-world projects and hands-on practice.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to={startHref} size="lg">
                <Play className="h-4 w-4" aria-hidden /> {started ? "Continue learning" : "Start Learning"}
              </ButtonLink>
              <ButtonLink to="/daily" variant="secondary" size="lg">
                Explore Curriculum <ArrowRight className="h-4 w-4" aria-hidden />
              </ButtonLink>
            </div>
            <dl className="mt-10 grid max-w-xl grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              {stats.map(([n, label]) => (
                <div key={label}>
                  <dd className="font-display text-2xl font-bold tabular-nums text-ink">{n}</dd>
                  <dt className="text-xs text-ink-faint">{label}</dt>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-xs text-ink-faint">PostgreSQL and Python run in your browser. No install; sign-up is optional.</p>
          </div>
          <div className="animate-fade-up [animation-delay:120ms]">
            <DepthCard><HeroPipeline /></DepthCard>
          </div>
        </div>
      </Container>
    </section>
  );
}
