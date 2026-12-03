/** Which stamps the home sheet shows: every earned one, and one invitation (never twelve empty outlines). Pure, for tests. */
export type StampAchievement = { id: string; name: string; description: string; xp: number; counter: string; target: number; value: number; unlocked: boolean; unlockedAt: string | null };

export type StampSheet = { earned: StampAchievement[]; next: StampAchievement | null };

/**
 * Earned stamps oldest first (a sheet fills in the order you earned them). The "next" stamp is the locked achievement you are closest to
 * (largest share of its target already done); with no progress at all it is the first one in the list, which is the first query.
 */
export function stampSheet(all: StampAchievement[]): StampSheet {
  const earned = all.filter((a) => a.unlocked).sort((a, b) => (a.unlockedAt ?? "").localeCompare(b.unlockedAt ?? "") || all.indexOf(a) - all.indexOf(b));
  let next: StampAchievement | null = null;
  let best = -1;
  for (const a of all) {
    if (a.unlocked) continue;
    const share = a.target > 0 ? Math.min(1, a.value / a.target) : 0;
    if (share > best) { best = share; next = a; }
  }
  return { earned, next };
}

/** "2026-11-12T09:30:00Z" or "2026-11-12" -> "2026-11-12". The stamp prints the day it was earned. */
export const stampDay = (at: string | null) => (at ? at.slice(0, 10) : "");
