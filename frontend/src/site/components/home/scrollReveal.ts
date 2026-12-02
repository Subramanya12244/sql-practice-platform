import { CINEMATIC_EASE, type GsapKit } from "../../lib/anim";

type Offsets = { x?: number; y?: number; yPercent?: number; stagger?: number };
type Revealable = Iterable<Element> | Element | null;

/**
 * Bring `targets` in as `trigger` scrolls into view, tied to the scroll position: the inline opacity and transform of every
 * target are written as a pure function of the ScrollTrigger's progress, on every update and every refresh. There is no tween
 * to get out of step, so an End/Home jump, an anchor, a fast fling, scroll restoration or a ScrollTrigger refresh land on the
 * right state, and past the range the block is simply visible (inline styles cleared).
 *
 * Why not a scrubbed or `gsap.set` tween: the foundation's scene pauses free-running tweens when it scrolls off screen and
 * plays them again when it returns, which replays old finished `set` tweens and puts stale (hidden) values back after a jump.
 * Plain style writes are not tweens, so that cannot happen. Returns a cleanup that removes the inline styles; register it with
 * `ctx.add(() => revealOnScroll(...))` so unmounting, a dependency change or switching Reduce motion on restores the static page.
 *
 * Only opacity and transform change; the page scrolls natively. The range is short (the block's top travels from 90% to 62% of
 * the viewport). `stagger` is the share of the range between one target and the next.
 */
export function revealOnScroll(kit: GsapKit, targets: Revealable, trigger: Element | null, offsets: Offsets = {}, range: { start?: string; end?: string } = {}): () => void {
  const list: Element[] = !targets ? [] : targets instanceof Element ? [targets] : Array.from(targets);
  if (!trigger || !list.length) return () => {};
  const { stagger = 0, x = 0, y = 32, yPercent = 0 } = offsets;
  const ease = kit.gsap.parseEase(CINEMATIC_EASE.out) as (t: number) => number;
  const n = list.length;
  const step = n > 1 ? Math.min(stagger, 0.6 / (n - 1)) : 0;
  const span = 1 - step * (n - 1);
  const apply = (progress: number) => {
    list.forEach((el, i) => {
      const style = (el as HTMLElement).style;
      const k = ease(Math.max(0, Math.min(1, (progress - i * step) / span)));
      if (k >= 1) { style.removeProperty("opacity"); style.removeProperty("transform"); return; }
      style.opacity = String(k);
      style.transform = `translate(${x * (1 - k)}px, ${y * (1 - k)}px)${yPercent ? ` translateY(${yPercent * (1 - k)}%)` : ""}`;
    });
  };
  const st = kit.ScrollTrigger.create({
    trigger, start: range.start ?? "top 90%", end: range.end ?? "top 62%",
    onUpdate: (self) => apply(self.progress),
    onRefresh: (self) => apply(self.progress),
  });
  apply(st.progress);
  return () => {
    st.kill();
    list.forEach((el) => { (el as HTMLElement).style.removeProperty("opacity"); (el as HTMLElement).style.removeProperty("transform"); });
  };
}
