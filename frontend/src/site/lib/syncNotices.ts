/**
 * Persistent notices about where the learner's progress is (or is not) being saved. One small store the layout
 * renders (components/SyncNotices.tsx). Every notice is raised once and stays until it is fixed or dismissed, so a
 * failing write does not produce a message per write.
 */
import { useSyncExternalStore } from "react";
import { classifyError } from "./diagnostics";

export interface Notices {
  /** localStorage refused a write (full, blocked, private mode): progress lives in memory for this tab only. */
  storageFailed: boolean;
  /** Saved progress was written by a newer version of the app: it is kept untouched and nothing new is saved over it. */
  newerVersion: boolean;
  /** Saved progress could not be read; the raw text was kept under this backup key and the learner starts fresh. */
  unreadable: boolean;
  backupKey: string | null;
  /** Sign-out was stopped because the latest progress did not reach the account. */
  unsyncedSignOut: boolean;
}

const INITIAL: Notices = { storageFailed: false, newerVersion: false, unreadable: false, backupKey: null, unsyncedSignOut: false };
let state: Notices = INITIAL;
const listeners = new Set<() => void>();

function set(patch: Partial<Notices>) {
  const next = { ...state, ...patch };
  if ((Object.keys(next) as (keyof Notices)[]).every((k) => next[k] === state[k])) return;
  state = next;
  // Raised from inside storage reads that can run while React renders: tell subscribers afterwards.
  queueMicrotask(() => listeners.forEach((l) => l()));
}

export const getNotices = () => state;
export const subscribeNotices = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export const useNotices = (): Notices => useSyncExternalStore(subscribeNotices, getNotices, () => INITIAL);

export function noteStorageFailure(err?: unknown) {
  if (state.storageFailed) return;
  set({ storageFailed: true });
  classifyError(err ?? new Error("localStorage write failed"), "APPLICATION_ERROR", "account_sync",{ code: "STORAGE_WRITE_FAILED" });
}
export const noteStorageRecovered = () => { if (state.storageFailed) set({ storageFailed: false }); };
export const noteNewerVersion = (backupKey: string | null) => set({ newerVersion: true, backupKey });
export const noteUnreadable = (backupKey: string | null) => set({ unreadable: true, backupKey });
export const dismissProgressNotice = () => set({ unreadable: false });
export const raiseUnsyncedSignOut = () => set({ unsyncedSignOut: true });
export const clearUnsyncedSignOut = () => set({ unsyncedSignOut: false });
/** Tests only. */
export const resetNotices = () => { state = INITIAL; listeners.forEach((l) => l()); };
