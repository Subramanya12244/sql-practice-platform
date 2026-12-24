// G (dual-format library): a non-preview build never advertises an unpublished handwritten note (switcher, badges, filter).
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { FormatSwitcher, hasHandwritten } from "../site/components/dual/switcher/FormatSwitcher";
import { FormatBadges, availabilityOf, matchesFormat } from "../site/components/dual/select/FormatBadges";
import { DUAL_PREVIEW, statusOf } from "../site/lib/dual/registry";
import dual from "../site/content/klib/generated/dual.json";
import inventory from "../../../docs/dual-format/inventory.json";

const unpublishedSource = (): string | undefined =>
  (inventory as { records: { sourceId: string; status: string }[] }).records.find((r) => r.status !== "published" && statusOf(r.sourceId) !== "published")?.sourceId;

// D: an unpublished note from the committed list (guide:cte, the old pin, was published by QA on 2026-12-16). Since round R
// (2026-12-18) every note file is published, so fall back to a printed source with no note file yet (pending). Round PR
// (2026-12-20) published the SQL patterns (the old fallback pattern:anti-join), so the fallback is now a pending Daily lesson.
const UNPUB = Object.keys(dual.preview).find((id) => id.startsWith("guide:")) ?? Object.keys(dual.preview)[0] ?? unpublishedSource();

describe("format availability without the preview flag", () => {
  it("the test build is not a preview build", () => expect(DUAL_PREVIEW).toBe(false));

  // Skips once every printed source has a published note (possible after round DL, 2026-12-24).
  it.skipIf(!UNPUB)("draft/review notes are not shown: no switcher, printed-only badge, filtered as printed only", () => {
    if (!UNPUB) return;
    expect(statusOf(UNPUB)).not.toBe("published");
    expect(hasHandwritten(UNPUB)).toBe(false);
    // D: a printed page without a published note shows "Coming soon" (no link); the handwritten view renders nothing.
    const sw = renderToString(<MemoryRouter><FormatSwitcher sourceId={UNPUB} current="printed" /></MemoryRouter>);
    expect(sw).toContain("Coming soon");
    expect(sw).not.toContain("/handwritten/");
    expect(renderToString(<MemoryRouter><FormatSwitcher sourceId={UNPUB} current="handwritten" /></MemoryRouter>)).toBe("");
    expect(availabilityOf(UNPUB)).toEqual({ printed: true, handwritten: false, preview: false });
    const html = renderToString(<FormatBadges id={UNPUB} />);
    expect(html).toContain("Printed");
    expect(html).not.toContain("data-hw"); // D: no "✓ Handwritten notes" badge, only "Coming soon"
    expect(html).toContain("Coming soon");
    expect(matchesFormat(UNPUB, "handwritten")).toBe(false);
    expect(matchesFormat(UNPUB, "printed")).toBe(true);
  });

  it("entries that are not printed sources get no format badge and match no format filter", () => {
    for (const id of ["vn:sql:q06", "klib:sql-cte", "tool:api", "dataset:northwind"]) {
      expect(availabilityOf(id), id).toBeNull();
      expect(renderToString(<FormatBadges id={id} />), id).toBe("");
      expect(matchesFormat(id, "printed"), id).toBe(false);
      expect(matchesFormat(id, ""), id).toBe(true);
    }
  });
});
