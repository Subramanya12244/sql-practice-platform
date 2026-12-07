#!/usr/bin/env node
/**
 * Motion Studio wiring check: fails when an effect switch has no consumer, so no dead switch ships.
 *
 *   node scripts/check-motion-wiring.mjs            level 1 (default): every MotionEffectKey is READ by code in src/site outside
 *                                                   lib/motion-studio (a primitive, a hook or a component reads `fx.<key>`,
 *                                                   `motionEffectOn("<key>")` or passes `effect: "<key>"`).
 *   node scripts/check-motion-wiring.mjs --strict   level 2 as well: at least one PAGE-LEVEL file (not a primitive, not the Studio
 *                                                   itself) uses the primitive that carries the effect, so the switch changes a
 *                                                   real page and not only the preview.
 *   --json                                          machine-readable output.
 * Exit code 1 on any failure.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "src", "site");
const strict = process.argv.includes("--strict");
const json = process.argv.includes("--json");

const types = readFileSync(join(src, "lib", "motion-studio", "types.ts"), "utf8");
const body = /export interface MotionEffects \{([\s\S]*?)\n\}/.exec(types)?.[1] ?? "";
const keys = [...body.matchAll(/^\s*(\w+)\s*:\s*boolean/gm)].map((m) => m[1]);
if (keys.length < 5) { console.error(`check-motion-wiring: found only ${keys.length} effect keys in types.ts`); process.exit(1); }

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx|css)$/.test(n) && !/\.test\./.test(n)) out.push(p);
  }
  return out;
}
const files = walk(src).map((p) => ({ rel: relative(src, p).split("\\").join("/"), text: readFileSync(p, "utf8") }));

const inStudioLib = (f) => f.rel.startsWith("lib/motion-studio/");
const isPrimitiveLayer = (f) => f.rel.startsWith("lib/anim/") || f.rel.startsWith("components/anim/") || /^components\/nav\/use\w+\.ts$/.test(f.rel) || f.rel === "components/Motion.tsx" || f.rel === "components/visual/MotionToggle.tsx" || f.rel.startsWith("styles/");
const isStudio = (f) => f.rel.startsWith("components/motion/") || f.rel.startsWith("pages/MotionStudio");

const readers = (k) => new RegExp(`\\bfx\\.${k}\\b|\\bfx\\[\\s*["']${k}["']\\s*\\]|motionEffectOn\\(\\s*["']${k}["']|effect\\s*[:=]\\s*["']${k}["']|data-df-fx-${k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`);
// The primitive (or CSS selector) that carries each effect; a page that uses it is a page-level consumer.
const PRIMITIVES = {
  scrollReveal: /\bfx\.scrollReveal\b|<Reveal\b|\buseSplitReveal\b/,
  hover: /\bfx\.hover\b|data-df-fx-hover|\bhover:-?(translate|scale|rotate)-|group-hover:-?(translate|scale|rotate)-/,
  pageTransitions: /\busePageTransition\b/,
  scrollStory: /\buseGsapContext\b/,
  countUp: /\bCountUp\b/,
  ambient: /data-df-fx-ambient/,
};

const report = keys.map((k) => {
  const re = readers(k);
  const readersOutside = files.filter((f) => !inStudioLib(f) && !isStudio(f) && re.test(f.text)).map((f) => f.rel);
  const prim = PRIMITIVES[k];
  const pageUsers = prim ? files.filter((f) => !inStudioLib(f) && !isPrimitiveLayer(f) && !isStudio(f) && f.rel !== "lib/motion.ts" && prim.test(f.text)).map((f) => f.rel) : [];
  return { key: k, readers: readersOutside, pageConsumers: pageUsers, ok: readersOutside.length > 0, pageOk: pageUsers.length > 0 };
});

const failures = report.filter((r) => !r.ok || (strict && !r.pageOk));
if (json) console.log(JSON.stringify({ strict, report, failed: failures.map((f) => f.key) }, null, 2));
else {
  for (const r of report) {
    console.log(`${r.ok ? "ok  " : "FAIL"} ${r.key.padEnd(20)} read by ${r.readers.length} file(s): ${r.readers.slice(0, 3).join(", ")}`);
    console.log(`     page-level consumers: ${r.pageConsumers.length ? r.pageConsumers.slice(0, 4).join(", ") + (r.pageConsumers.length > 4 ? ` (+${r.pageConsumers.length - 4})` : "") : "none"}${strict && !r.pageOk ? "  <-- FAIL (strict)" : ""}`);
  }
  console.log(failures.length ? `\ncheck-motion-wiring: ${failures.length} effect(s) not wired: ${failures.map((f) => f.key).join(", ")}` : "\ncheck-motion-wiring: every effect switch has a consumer.");
}
process.exit(failures.length ? 1 : 0);
