/**
 * Prints the help sections the tour spec needs as JSON on stdout. Run by `e2e/help-tours.spec.ts` through the vite-node CLI (the
 * registry uses import.meta.glob and imports JSON, which plain Node cannot run), the same way `npm run content:registry` runs.
 */
import { SECTIONS } from "../src/site/help/registry";

const out = SECTIONS.map((s) => ({ id: s.id, title: s.title, home: s.home, pending: (s as { pending?: unknown }).pending, tour: s.tour }));
process.stdout.write(JSON.stringify(out));
