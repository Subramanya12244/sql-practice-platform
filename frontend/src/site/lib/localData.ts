/**
 * Every browser-storage key the site writes, by what it holds (audit F-02, owner decision D10).
 *
 *  - `synced`: kept in the learner's account as well (lib/progressSync.ts, lib/dataSync.ts, lib/activity.ts). Sign-out clears these
 *    once the account has them; that path is unchanged and lives in auth.tsx (resetProgress, clearLocalData, clearActivity).
 *  - `learner`: the learner's own work that exists ONLY in this browser (Python check history and code, lab and assessment drafts,
 *    résumé edits, ...). Never removed silently: only when the learner ticks "Also remove this account's data from this browser" at
 *    sign-out (`clearLearnerData`). Removal is permanent, and the sign-out copy says so.
 *  - `preference`: how the site looks and behaves on this device (theme, motion, layout). Never removed by sign-out.
 *  - `session`: short-lived technical state (chunk reload guard, GitHub access hint). Left alone.
 *
 * Entries ending in "." are prefixes. src/test/siteLocalData.test.ts scans the source for every `sqlp.` / `df.` storage literal and
 * fails when one is not listed here, so a new feature cannot add learner data that sign-out does not know about.
 */
export type LocalDataKind = "synced" | "learner" | "preference" | "session";

export const LOCAL_KEYS: Readonly<Record<string, LocalDataKind>> = {
  // Synced with the account
  "sqlp.public.progress": "synced", // lib/progress.ts: the progress record (Daily, SQL, events, revision, ...)
  "sqlp.viz.": "synced", // lib/dataSync.ts
  "sqlp.project.": "synced",
  "sqlp.dq.rules.": "synced",
  "sqlp.dq.rulesAt.": "synced",
  "sqlp.dq.runs.": "synced",
  "sqlp.activity.queue": "synced", // lib/activity.ts
  "sqlp.activity.minutes": "synced",
  "sqlp.activity.sentMinutes": "synced",
  "sqlp.activity.session": "synced",
  "sqlp.py.stats": "synced", // lib/pyPractice.ts: merged into the record's pyStats (F-03) before sign-out pushes

  // Learner work kept only in this browser
  "sqlp.public.progress.bak.": "learner", // backups of an unreadable or newer progress record (lib/progress.ts)
  "sqlp.public.mock": "learner", // lib/mock.ts: mock interview in progress
  "sqlp.py.history.": "learner", // per-problem Python checks, with the submitted code
  "sqlp.py.draft.": "learner",
  "sqlp.py.workspace.": "learner",
  "sqlp.pyassess.history": "learner",
  "sqlp.pyassess.code.": "learner",
  "sqlp.pyassess.active": "learner",
  "sqlp.assess.": "learner", // assessment sessions and drafts (also covers sqlp.assess.active, sqlp.assess.practice.*)
  "sqlp.lab.": "learner", // lib/lab/store.ts
  "sqlp.case.": "learner", // lib/lab/contract.ts
  "sqlp.debug.": "learner", // debugging challenges (also covers sqlp.debug.draft., sqlp.debug.diag.)
  "sqlp.pipe.": "learner",
  "sqlp.guided.dq": "learner",
  "sqlp.guided.de": "learner",
  "sqlp.resume.edits": "learner", // lib/resume.ts
  "sqlp.answer.": "learner", // career answer practice
  "sqlp.saved.": "learner", // saved queries (lib/datasets.ts)
  "sqlp.history.": "learner", // query history (lib/datasets.ts)
  "sqlp.custom.datasets": "learner",
  "sqlp.snippets.": "learner", // lib/workspace.ts
  "sqlp.exec.": "learner", // lib/vizHistory.ts
  "sqlp.qtabs.": "learner", // open question tabs (PracticePanel)
  "sqlp.solve.active": "learner", // running solve timer
  "sqlp.reviews.seen": "learner",
  "sqlp.reminders": "learner", // lib/plannerWeek.ts
  "sqlp.reminder.notified": "learner",
  "sqlp.reminder.dismissed.": "learner",
  "sqlp.handoff": "learner",
  "sqlp.vnotes.recent.v1": "learner",
  "sqlp.vnotes.downloads.v1": "learner",
  "sqlp.klib.recent.v1": "learner", // lib/klib/recent.ts: recently viewed library entries
  "sqlp.klib.progress.v1": "learner", // lib/klib/progress.ts: concept notes marked read
  "sqlp.klib.pack.v1": "learner", // lib/klib/export.ts: study pack selection
  "sqlp.dual.selection.v1": "learner", // lib/dual/selection.ts: topics chosen for a printed / handwritten PDF export
  "sqlp.diag.log": "learner", // diagnostics log (error messages can name what the learner did)
  "sqlp.snapshots.": "learner", // lib/snapshots/store.ts: editor history (automatic snapshots, named checkpoints), never synced
  "df.p4.seenSolved": "learner",
  "df.celebrated.": "learner",
  "df.daily.pos.v1": "learner",
  "df.placement.v1": "learner", // lib/placement.ts: placement check result (recommended day, phases placed past)
  "df.placement.draft.v1": "learner", // components/placement/placementDraft.ts: placement check in progress (answers so far)

  // Preferences of this device
  "sqlp.theme": "preference",
  "sqlp.themeStudio.v1": "preference",
  "sqlp.themeStudio.v1.backup": "preference",
  "sqlp.themeStudio.css": "preference",
  "sqlp.motionStudio.v1": "preference",
  "sqlp.motionStudio.prev": "preference",
  "sqlp.visual.reduceMotion": "preference",
  "sqlp.visual.interview.ui": "preference",
  "sqlp.vnotes.prefs.v1": "preference",
  "sqlp.klib.sheet.v1": "preference", // components/klib/sheet: paper / slate sheet choice
  "sqlp.solve.targetPref": "preference",
  "sqlp.editor.engine": "preference", // lib/editor/engine.ts: monaco | codemirror | auto, chosen for this device
  "sqlp.editor.accessory.keys": "preference", // lib/editorTools/accessoryKeys.ts: the touch accessory bar's key order (E9)
  "sqlp.editor.shortcuts": "preference", // lib/editorTools/shortcuts.ts: the learner's rebound palette shortcuts (E4)
  "sqlp.editor.accessory": "preference", // lib/editorTools/shortcuts.ts: touch accessory bar on/off (E4, shared with E9)
  "sqlp.editor.inlineResults": "preference", // lib/editorTools/shortcuts.ts: inline results strip under the editor on/off (E4)
  "df.sidebar.collapsed": "preference",
  "df.goal.v1": "preference", // lib/learnerGoal.ts: the goal chosen at onboarding
  "df.help.v1": "preference", // help/progress.ts: tours seen, help panel state

  // Technical, short-lived
  "df.chunkReload": "session",
  "sqlp.gh.access": "session",
  "sqlp.gh.relink": "session", // lib/githubToken.ts: an old GitHub link was removed to connect again
  // sessionStorage, this tab only. No token. Bound to the signed-in account: another account's record is ignored and removed
  // (lib/githubToken.ts readPendingRepo / dropForeignPending), so a sign-out or account switch in the tab never reuses it.
  "sqlp.gh.pending": "session", // lib/githubToken.ts: the repository an unfinished export created, for the retry
  "sqlp.gh.pick": "session", // pages/PortfolioExportPage.tsx: export selection kept across the GitHub redirect
};

/** Local copies of synced data that no other module clears at sign-out. */
export const SYNCED_LOCAL_COPIES = ["sqlp.py.stats"] as const;

export function clearSyncedCopies(storage: Pick<Storage, "removeItem"> | null = typeof localStorage === "undefined" ? null : localStorage) {
  for (const k of SYNCED_LOCAL_COPIES) {
    try { storage?.removeItem(k); } catch { /* blocked */ }
  }
}

/** The kind of a concrete storage key (longest matching prefix wins), or null when it is not ours. */
export function kindOf(key: string): LocalDataKind | null {
  if (LOCAL_KEYS[key]) return LOCAL_KEYS[key];
  let best: string | null = null;
  for (const k of Object.keys(LOCAL_KEYS)) if (k.endsWith(".") && key.startsWith(k) && (!best || k.length > best.length)) best = k;
  return best ? LOCAL_KEYS[best] : null;
}

/**
 * Remove the learner's browser-only work (kind `learner`) from `storage`. Explicit opt-in only (sign-out checkbox). Returns the keys
 * removed. Storage that cannot be read or written is skipped without throwing.
 */
export function clearLearnerData(storage: Pick<Storage, "length" | "key" | "removeItem"> | null = typeof localStorage === "undefined" ? null : localStorage): string[] {
  if (!storage) return [];
  const doomed: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && kindOf(k) === "learner") doomed.push(k);
    }
  } catch {
    return [];
  }
  for (const k of doomed) {
    try { storage.removeItem(k); } catch { /* blocked: leave it */ }
  }
  return doomed;
}
