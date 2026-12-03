import { MARK_BOX, MARK_PATH, MARK_ROWS, MARK_VIEWBOX, WORDMARK, lockupMetrics } from "../brandGeometry.js";

/**
 * The DataForge mark: an anvil cut into three rows, the way a table is cut into rows (see docs/DATAFORGE_BRAND_IDENTITY.md).
 * Pure SVG paths from one shared geometry, so the app, the favicon files and the social cards draw the same shape. It is a single
 * flat colour, and it draws nothing else (no gradient, no id, no filter), so any number can sit on a page.
 *
 *   variant "color"  the site identity (Phase 4B): bone on charcoal, charcoal on paper, with the working face in ember. The colours
 *                    are the tokens --color-mark and --color-mark-ember in site.css. USE_BRAND_BLUE below restores the old product blue.
 *   variant "mono"   the surrounding text colour (`currentColor`), for one-colour uses
 *   variant "heated" the same drawing as "color" (kept so existing call sites do not change)
 *   tight            crop to the mark's own ink box, so it aligns with text; otherwise it sits on its 64 x 64 grid (tiles)
 *   label            set when the mark alone names something; without it the mark is hidden from assistive technology
 */
export type BrandMarkVariant = "color" | "mono" | "heated";

/**
 * ONE-LINE REVERT: set this to true to draw the old single-colour product-blue mark (and the ember face only on "heated") instead of
 * bone and ember. The tokens and the old classes are all still there; see docs/roadmap/PHASE4B_DESIGN_SYSTEM.md.
 */
const USE_BRAND_BLUE = false;

/** In forced-colours mode (Windows High Contrast) the page takes the system canvas, so the mark takes the system text colour like the wordmark; a theme colour could land on the wrong canvas. */
const FILL = USE_BRAND_BLUE ? "fill-brand forced-colors:fill-current" : "fill-mark forced-colors:fill-current";
const FILL_EMBER = USE_BRAND_BLUE ? "fill-brand-ember forced-colors:fill-current" : "fill-mark-ember forced-colors:fill-current";
/** The face is ember on every "color" mark unless the old blue is restored (then only "heated" has it). */
const FACE_EMBER = (variant: BrandMarkVariant) => variant === "heated" || (!USE_BRAND_BLUE && variant === "color");

/** The mark's three rows. With the ember face: the working face in ember, the waist and base in the mark colour. Without: one flat path. */
function MarkShape({ ember }: { ember: boolean }) {
  return ember ? (
    <>
      <path className={FILL_EMBER} d={MARK_ROWS[0]} />
      <path className={FILL} d={`${MARK_ROWS[1]}${MARK_ROWS[2]}`} />
    </>
  ) : (
    <path className={FILL} d={MARK_PATH} />
  );
}

export function BrandMark({ size = 28, className = "", variant = "color", tight = false, label }: { size?: number; className?: string; variant?: BrandMarkVariant; tight?: boolean; label?: string }) {
  const fill = variant === "mono" ? "fill-current" : FILL;
  const viewBox = tight ? `${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.width} ${MARK_BOX.height}` : MARK_VIEWBOX;
  const height = tight ? (size * MARK_BOX.height) / MARK_BOX.width : size;
  return (
    <svg width={size} height={height} viewBox={viewBox} className={`shrink-0 ${className}`} focusable="false" {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      {FACE_EMBER(variant) ? <MarkShape ember /> : <path className={fill} d={MARK_PATH} />}
    </svg>
  );
}

/**
 * The horizontal lockup: the mark and the word "DataForge" ("Data" Medium, "Forge" Bold, the application's own Inter), with the word
 * drawn from outlines rather than typed. Outlines mean the logo never waits for a web font, so it cannot shift the header when the
 * font arrives, and it is the same drawing as the files in /brand.
 *
 *   height   the lockup's height in px (default 32); its width follows from the drawing
 *   compact  below 360 px wide only the mark is shown
 *   label    set to name the logo as an image; leave it off when the logo sits inside a link or heading that already has the name
 */
export function BrandLogo({ height = 32, className = "", compact = false, label }: { height?: number; className?: string; compact?: boolean; label?: string }) {
  const L = lockupMetrics();
  const width = (height * L.width) / L.height;
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <span className={`inline-flex items-center text-ink ${className}`}>
      <svg width={width} height={height} viewBox={`0 0 ${L.width} ${L.height}`} focusable="false" className={compact ? "max-[359px]:hidden" : undefined} {...a11y}>
        <g transform={`scale(${L.scale})`}><MarkShape ember={!USE_BRAND_BLUE} /></g>
        <g className="fill-current" transform={`translate(${L.textX} ${L.baseline})`}>
          <path d={WORDMARK.data} />
          <path d={WORDMARK.forge} />
        </g>
      </svg>
      {compact && (
        <svg width={(MARK_BOX.width * L.scale * height) / L.height} height={(MARK_BOX.height * L.scale * height) / L.height} viewBox={`${MARK_BOX.x} ${MARK_BOX.y} ${MARK_BOX.width} ${MARK_BOX.height}`} focusable="false" className="hidden max-[359px]:block" {...a11y}>
          <MarkShape ember={!USE_BRAND_BLUE} />
        </svg>
      )}
    </span>
  );
}
