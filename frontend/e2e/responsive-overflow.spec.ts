import { test } from "./fixtures";
import { expectNoPageOverflow } from "./support/overflow";

/**
 * No page scrolls sideways: document scrollWidth <= clientWidth + 1 at three phone widths and one desktop width.
 * Wide content (code, tables, editors) must scroll inside its own box, never widen the page. On failure the message lists
 * the elements that stick out past the viewport (e2e/support/overflow.ts), culprits first.
 *
 * Phone projects (viewport narrower than 800 px: mobile, firefox-mobile, webkit-mobile) check 360, 390 and 414 px;
 * desktop projects check their own width (1440 px).
 */
const PHONE_WIDTHS = [360, 390, 414];

const ROUTES = [
  "/dashboard",
  "/daily",
  "/daily/day/1",
  "/daily/day/3",
  "/daily/day/5", // two tables, four code blocks
  "/daily/day/24", // the widest overflow before the Resources grid fix (278 px at 360)
  "/daily/day/47", // tables and code
  "/daily/day/85", // late-phase lesson
  "/daily/placement",
  "/questions",
  "/questions/q01-product-revenue",
  "/questions/custom",
  "/practice/python/cart-line-total",
  "/knowledge-library",
  "/knowledge-library/sql/sql-joins", // printed note
  "/handwritten/lesson/ctes", // handwritten note
  "/workspace",
  "/profile",
  "/login",
  "/questions/q01-product-revenue#share=v1.q1bKUbJSKi7MUdJRSlayUgp29XF1DlEwtFbSUapQslIqtCo0MNQtKMpPKU0u0S1KLUvNK01VqgUA", // shared query
];

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => { throw new Error(`page error: ${e.message}`); });
});

for (const route of ROUTES) {
  test(`no sideways scroll: ${route.split("#")[0]}${route.includes("#share=") ? " (shared query)" : ""}`, async ({ page, viewport }) => {
    const base = viewport ?? { width: 1440, height: 900 };
    const widths = base.width < 800 ? PHONE_WIDTHS : [base.width];
    for (const [i, width] of widths.entries()) {
      await page.setViewportSize({ width, height: base.height });
      // the same URL with a #fragment is a same-document navigation: reload so the page is laid out fresh at this width
      if (i > 0 && route.includes("#")) await page.reload();
      else await page.goto(route);
      await expectNoPageOverflow(page, `${route} @ ${width}px`);
    }
  });
}
