import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { classifyError } from "./diagnostics";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { accountsEnabled, getSupabase, send } from "./supabase";
import { clearLocalData, setDataSink, startDataSync } from "./dataSync";
import { clearActivity, flush as flushActivity, setActivitySink, track, type ActivitySink } from "./activity";
import { looksLikeEmail, usernameToEmail } from "./account";
import { absorbLocalPyStats, backupProgress, getProgress, replaceProgress, resetProgress, setProgressSink } from "./progress";
import { createProgressSync, getActiveSync, setActiveSync } from "./progressSync";
import { syncQueue } from "./syncQueue";
import { clearUnsyncedSignOut, raiseUnsyncedSignOut } from "./syncNotices";
import { clearLearnerData, clearSyncedCopies } from "./localData";
import { withTimeout } from "./withTimeout";

export interface Profile {
  id: string;
  username: string;
  role: "user" | "admin";
  must_change_password: boolean;
  /** Added by migration 002; absent before it is applied. */
  public_profile?: boolean;
  created_at?: string;
}

export interface SignOutOptions {
  /** Sign out even though the latest progress may not be on the account (the learner chose "sign out anyway"). */
  force?: boolean;
  /** Also remove this account's browser-only work from this browser (D10). Permanent; never the default. */
  removeLocalData?: boolean;
}

/** Longest wait for one network step of sign-out (activity flush, the Supabase sign-out call). Mutable for tests only. */
export const signOutLimits = { stepMs: 5000 };

interface AuthState {
  enabled: boolean;
  /** True until the stored session (if any) has been checked. */
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
  signIn(login: string, password: string): Promise<void>;
  signUp(username: string, password: string, email?: string): Promise<{ needsConfirm: boolean }>;
  /** Emails a reset link; only works for accounts that signed up with a real email. */
  resetPassword(email: string): Promise<void>;
  /**
   * Signs out. If the latest progress did not reach the account, nothing is erased and `signedOut` is false: a notice
   * explains and offers a backup. `{ force: true }` (the learner chose "sign out anyway") signs out and clears this browser.
   * `{ removeLocalData: true }` (an explicit, opt-in choice) also removes the learner's browser-only work (lib/localData.ts).
   * Every network step has a time limit (signOutLimits.stepMs), so a stalled connection cannot hang sign-out (audit F-04).
   */
  signOut(opts?: SignOutOptions): Promise<{ signedOut: boolean }>;
  changePassword(password: string): Promise<void>;
  audit(action: string, detail?: Record<string, unknown>): void;
  /** Re-read the profile row after the user changes it (e.g. public profile). */
  refreshProfile(): Promise<void>;
}

/** Supabase Auth messages, reworded for people. Unknown messages pass through unchanged. */
export function friendlyAuthError(msg: string, signedInWithUsername = false): string {
  const m = msg.toLowerCase();
  if (m.includes("invalid login credentials")) {
    // Accounts created with a real email sign in with that email: the server never turns a username into an email.
    return signedInWithUsername
      ? "Wrong username or password. If you added an email to your account, sign in with that email instead."
      : "Wrong username or password.";
  }
  if (m.includes("user already registered") || m.includes("already been registered")) return "That username or email is already taken.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Wait a minute and try again.";
  if (m.includes("should be different")) return "Choose a password different from your current one.";
  if (m.includes("password should be at least")) return "Use at least 8 characters.";
  if (m.includes("failed to fetch") || m.includes("network")) return "Can't reach the server. Check your connection and try again.";
  return msg;
}

/**
 * Sign-in address for a username (ARC-001). The server function `login_address_for_username` returns only a
 * synthetic `@users.sqlpractice.local` address (never a real email); anything else it returns, and any error
 * (function missing, old project), falls back to the address derived from the username.
 */
export async function resolveLoginAddress(sb: Pick<SupabaseClient, "rpc">, username: string): Promise<string> {
  const derived = usernameToEmail(username);
  const synthetic = derived.slice(derived.indexOf("@")); // "@users.sqlpractice.local"
  try {
    const { data } = await sb.rpc("login_address_for_username", { u: username.trim() });
    return typeof data === "string" && data.toLowerCase().endsWith(synthetic) ? data.toLowerCase() : derived;
  } catch {
    return derived;
  }
}

/** Delivers queued activity to the account. Duplicate ids and minutes are ignored by the database. */
function activitySink(sb: SupabaseClient, userId: string): ActivitySink {
  return {
    async send(events, minutes, session) {
      const results = await Promise.all([
        events.length ? sb.from("learning_events").upsert(events.map((e) => ({ id: e.id, user_id: userId, type: e.type, ref: e.ref ?? null, meta: e.meta ?? {}, session_id: e.session || null, at: e.at })), { onConflict: "id", ignoreDuplicates: true }) : null,
        minutes.length ? sb.from("active_minutes").upsert(minutes.map((m) => ({ user_id: userId, minute: m })), { onConflict: "user_id,minute", ignoreDuplicates: true }) : null,
        session.id ? sb.from("learning_sessions").upsert({ id: session.id, user_id: userId, started_at: session.started, last_activity_at: session.last }, { onConflict: "id" }) : null,
      ]);
      // A missing table (migration 007 not applied) or a policy refusal keeps the queue for later.
      return results.every((r) => !r || !r.error);
    },
  };
}

/** Remove supabase-js's stored session (`sb-<project>-auth-token`, plus its PKCE verifier) from this browser. */
export function dropStoredSession(storage: Pick<Storage, "length" | "key" | "removeItem"> | null = typeof localStorage === "undefined" ? null : localStorage) {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && /^sb-.+-auth-token(-code-verifier)?$/.test(k)) keys.push(k); }
    keys.forEach((k) => storage.removeItem(k));
  } catch { /* storage blocked: nothing stored either */ }
}

const AuthCtx = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth outside AuthProvider");
  return ctx;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!accountsEnabled);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const stopSyncRef = useRef<(() => void) | undefined>(undefined);

  useEffect(() => {
    if (!accountsEnabled) return;
    let unsub: (() => void) | undefined;
    let activeUser: string | null = null;
    getSupabase().then(async (sb) => {
      const onSession = async (s: Session | null) => {
        setSession(s);
        const uid = s?.user.id ?? null;
        if (uid === activeUser) return;
        activeUser = uid;
        stopSyncRef.current?.();
        stopSyncRef.current = undefined;
        if (!uid) {
          setProfile(null);
          setProgressSink(null);
          setActiveSync(null);
          setDataSink(null);
          setActivitySink(null);
          return;
        }
        const { data } = await sb.from("profiles").select("*").eq("id", uid).single();
        setProfile((data as Profile) ?? null);
        // The sink is installed before the first sync, so work done while the account is unreachable is queued, not lost.
        // A failed first sync does not stop sign-in: it shows as "not syncing" and is retried (syncQueue.ts).
        const sync = createProgressSync({ sb, userId: uid, local: { get: getProgress, replace: replaceProgress, backup: backupProgress }, queue: syncQueue });
        setActiveSync(sync);
        setProgressSink(sync.sink);
        const detach = [sync.attachBrowserTriggers(), syncQueue.attach()];
        stopSyncRef.current = () => { detach.forEach((d) => d()); sync.stop(); };
        await sync.start();
        syncQueue.enqueue("data-init", () => startDataSync(sb, uid));
        await syncQueue.flush();
        setActivitySink(activitySink(sb, uid));
      };
      const { data } = await sb.auth.getSession();
      await onSession(data.session);
      setReady(true);
      const sub = sb.auth.onAuthStateChange((event, s) => {
        if (event === "SIGNED_IN" && s && s.user.id !== activeUser) {
          send(sb.from("audit_log").insert({ user_id: s.user.id, action: "login", detail: { provider: s.user.app_metadata?.provider } }));
          track("login");
        }
        void onSession(s);
      });
      unsub = () => sub.data.subscription.unsubscribe();
    }).catch(() => setReady(true));
    return () => { unsub?.(); stopSyncRef.current?.(); };
  }, []);

  const signIn = useCallback(async (login: string, password: string) => {
    const sb = await getSupabase();
    const typed = login.trim();
    const byUsername = !looksLikeEmail(typed);
    const email = byUsername ? await resolveLoginAddress(sb, typed) : typed;
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) { classifyError(new Error(error.message), "AUTHENTICATION_ERROR", "account_sync", { code: "AUTH_FAILED" }); throw new Error(friendlyAuthError(error.message, byUsername)); }
  }, []);

  const signUp = useCallback(async (username: string, password: string, email?: string) => {
    const sb = await getSupabase();
    const { data, error } = await sb.auth.signUp({
      email: email?.trim() || usernameToEmail(username),
      password,
      options: { data: { username: username.trim() }, emailRedirectTo: `${window.location.origin}/account` },
    });
    if (error) { classifyError(new Error(error.message), "AUTHENTICATION_ERROR", "account_sync", { code: "AUTH_FAILED" }); throw new Error(friendlyAuthError(error.message)); }
    return { needsConfirm: !data.session };
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    const sb = await getSupabase();
    const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/account?reset=1` });
    if (error) throw new Error(friendlyAuthError(error.message));
  }, []);

  const signOut = useCallback(async (opts?: SignOutOptions) => {
    const sb = await getSupabase();
    const sync = getActiveSync();
    // Python counters kept only in this browser go into the record first, so the final push carries them (F-03).
    if (sync) absorbLocalPyStats();
    if (!opts?.force && sync) {
      // Push once and look at the result (finalFlush has its own 8 s limit). If the account does not have everything, do not erase anything here.
      const synced = await sync.finalFlush();
      if (!synced) {
        raiseUnsyncedSignOut();
        return { signedOut: false };
      }
    }
    clearUnsyncedSignOut();
    // The audit row is best effort: started, never awaited.
    if (session) send(sb.from("audit_log").insert({ user_id: session.user.id, action: "logout", detail: {} }));
    setProgressSink(null);
    setActiveSync(null);
    stopSyncRef.current?.();
    setDataSink(null);
    // Each network step is time-limited: a stalled request must not keep the learner signed in (F-04).
    await withTimeout(flushActivity(), signOutLimits.stepMs, "activity flush timed out").catch(() => undefined);
    setActivitySink(null);
    // supabase-js removes the local session even when the server call fails. If the call stalls instead, drop the stored session
    // here so this browser is signed out anyway (the server session then simply expires).
    const done = await withTimeout(Promise.resolve(sb.auth.signOut()), signOutLimits.stepMs, "sign-out timed out").then(() => true, () => false);
    if (!done) {
      dropStoredSession();
      setSession(null);
      setProfile(null);
    }
    // Account progress lives on the server (it was confirmed above, or the learner chose to sign out anyway):
    // don't leave it in a shared browser.
    resetProgress();
    clearLocalData();
    clearActivity();
    clearSyncedCopies();
    // Browser-only work is removed only when the learner asked for it (D10).
    if (opts?.removeLocalData) clearLearnerData();
    return { signedOut: true };
  }, [session]);

  const changePassword = useCallback(async (password: string) => {
    const sb = await getSupabase();
    const { error } = await sb.auth.updateUser({ password });
    if (error) throw new Error(friendlyAuthError(error.message));
    if (session) {
      await sb.from("profiles").update({ must_change_password: false }).eq("id", session.user.id);
      await sb.from("audit_log").insert({ user_id: session.user.id, action: "password_change", detail: {} });
      setProfile((p) => (p ? { ...p, must_change_password: false } : p));
    }
  }, [session]);

  const audit = useCallback((action: string, detail: Record<string, unknown> = {}) => {
    if (!session) return;
    void getSupabase().then((sb) => sb.from("audit_log").insert({ user_id: session.user.id, action, detail }));
  }, [session]);

  const refreshProfile = useCallback(async () => {
    if (!session) return;
    const sb = await getSupabase();
    const { data } = await sb.from("profiles").select("*").eq("id", session.user.id).single();
    if (data) setProfile(data as Profile);
  }, [session]);

  const value = useMemo<AuthState>(
    () => ({ enabled: accountsEnabled, ready, session, profile, signIn, signUp, resetPassword, signOut, changePassword, audit, refreshProfile }),
    [ready, session, profile, signIn, signUp, resetPassword, signOut, changePassword, audit, refreshProfile],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}
