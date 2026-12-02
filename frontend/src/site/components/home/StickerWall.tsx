import { useRef, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Sticker, type StickerTone } from "../anim";
import { useGsapContext } from "../../lib/anim";
import { revealOnScroll } from "./scrollReveal";
import { ACHIEVEMENTS } from "../../lib/gamification";
import { useGamification } from "../../lib/useGamification";
import type { Task } from "../../lib/tasks";
import { HomeSectionHead } from "./HomeStory";
import { STICKER_SAMPLES } from "./homeData";
import "./home.css";

/** Which achievements go on the wall (a fixed, readable order: the list never reshuffles when progress loads). */
const WALL_IDS = ["first-query", "sql-beginner", "python-explorer", "first-project", "streak-7", "de-explorer", "mock-pass", "sql-50"];
const TONE: Record<string, StickerTone> = { sql: "sql", python: "python", project: "ember", longestStreak: "ember", deNotes: "data-engineering", mockPassed: "ember", track: "data-engineering" };

/**
 * Sticker wall: real achievements from the learner's progress (earned or locked, written in words; account data when signed in,
 * this browser otherwise), mixed with a few static concept stickers. The first render and the server HTML show the honest empty
 * state ("Locked"); earned ones switch after mount. Hover straightens and lifts a sticker (hover devices only); focus does the
 * same; tap or Enter opens it. Entrance (GSAP, once) moves the wrappers, never the sticker, so its own tilt and hover keep working.
 */
export function StickerWall({ projectTasks }: { projectTasks?: { slug: string; tasks: Task[] }[] }) {
  const g = useGamification(projectTasks);
  const nav = useNavigate();
  const root = useRef<HTMLElement>(null);
  const stickers = WALL_IDS.map((id) => g.achievements.find((a) => a.id === id)).filter((a) => a != null);
  const earned = g.achievements.filter((a) => a.unlocked).length;

  useGsapContext(root, (kit, ctx) => {
    const el = root.current;
    if (!el) return;
    ctx.add(() => revealOnScroll(kit, el.querySelectorAll(".home-wall > li"), el.querySelector(".home-wall"), { y: 34, stagger: 0.05 }));
  }, []);

  // A sticker is a real link; this keeps the click inside the single-page app (modifier clicks still open a new tab).
  const onClick = (e: MouseEvent<HTMLUListElement>) => {
    const a = (e.target as Element).closest<HTMLAnchorElement>("a.df-sticker");
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const href = a.getAttribute("href");
    if (href?.startsWith("/")) { e.preventDefault(); nav(href); }
  };

  return (
    <section ref={root} aria-labelledby="home-wall" className="home-wall-section">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <HomeSectionHead id="home-wall" eyebrow="Your wall" title="Stickers you earn by doing the work" intro="Each sticker is a real achievement, earned from your own practice. Locked ones show what is next." />
        <ul className="home-wall" aria-label="Achievements and concept stickers" onClick={onClick}>
          {stickers.map((a) => (
            <li key={a.id}>
              <Sticker title={a.name} tone={TONE[a.counter] ?? "sql"} state={a.unlocked ? "earned" : "locked"} href="/achievements">{a.description} +{a.xp} XP</Sticker>
            </li>
          ))}
          {STICKER_SAMPLES.slice(0, 4).map((s) => (
            <li key={s.title}><Sticker title={s.title} tone={s.tone} href={s.to}>{s.note}</Sticker></li>
          ))}
        </ul>
        <p className="home-wall__meta">
          <span><span className="home-wall__count">{earned} of {ACHIEVEMENTS.length}</span> achievements earned</span>
          <Link to="/achievements" className="font-semibold text-accent hover:underline">See every achievement and mission</Link>
        </p>
      </div>
    </section>
  );
}
