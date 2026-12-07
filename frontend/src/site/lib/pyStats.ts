/**
 * Python practice counters per problem slug, as kept in the progress record and the account (audit F-03). Pure helpers, shared by
 * lib/progress.ts and lib/account.ts.
 */
export interface PyStat { attempts: number; passes: number; firstSolvedAt?: string; lastAt: string; lastOk: boolean }
export type PyStats = Record<string, PyStat>;

/** Keep only well-formed counters: account data and old local copies are untrusted. */
export function sanitizePyStats(raw: unknown): PyStats | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: PyStats = {};
  for (const [slug, v] of Object.entries(raw as Record<string, unknown>)) {
    const s = v as Partial<PyStat> | null;
    if (!s || typeof s !== "object") continue;
    const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
    if (typeof s.lastAt !== "string") continue;
    out[slug] = { attempts: n(s.attempts), passes: n(s.passes), lastAt: s.lastAt, lastOk: s.lastOk === true, ...(typeof s.firstSolvedAt === "string" ? { firstSolvedAt: s.firstSolvedAt } : {}) };
  }
  return Object.keys(out).length ? out : undefined;
}

/** Per problem: the higher counts, the earliest first solve, the latest check (a pass wins a tie). Commutative and idempotent. */
export function mergePyStats(a: PyStats | undefined, b: PyStats | undefined): PyStats | undefined {
  if (!a) return b;
  if (!b) return a;
  const out: PyStats = { ...b };
  for (const [slug, x] of Object.entries(a)) {
    const y = out[slug];
    if (!y) { out[slug] = x; continue; }
    const first = !x.firstSolvedAt ? y.firstSolvedAt : !y.firstSolvedAt ? x.firstSolvedAt : x.firstSolvedAt < y.firstSolvedAt ? x.firstSolvedAt : y.firstSolvedAt;
    const last = x.lastAt > y.lastAt || (x.lastAt === y.lastAt && x.lastOk) ? x : y;
    out[slug] = { attempts: Math.max(x.attempts, y.attempts), passes: Math.max(x.passes, y.passes), lastAt: last.lastAt, lastOk: last.lastOk, ...(first ? { firstSolvedAt: first } : {}) };
  }
  return Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
}

