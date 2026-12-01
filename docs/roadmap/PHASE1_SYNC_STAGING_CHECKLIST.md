# Phase 1 sync safety: staging verification checklist

Status: **not run.** Everything in Phase 1 for account sync was tested against an in-memory fake Supabase client (`frontend/src/test/siteSyncFake.ts`). The fake proves the browser code's decisions (what it reads, merges, writes, retries, and shows). It does not prove how real Supabase behaves: Auth, row-level security, PostgREST error shapes, latency, or two requests truly racing. A human must run the steps below against a **staging** Supabase project (never production) before this ships.

Covers findings DL-001, ARC-003, ARC-002, DL-002, DL-011, ARC-010, DL-013, DL-014, ARC-021.

## Setup

1. A free separate Supabase project with migrations `001` to the latest applied, and e-mail confirmation off.
2. Build the site against it: `VITE_SUPABASE_URL=... VITE_SUPABASE_ANON_KEY=... npm run dev:site` (the publishable/anon key only, never the service-role key).
3. Two browsers (or one normal window and one private window), called A and B. Open DevTools in both (Network and Application tabs).
4. Create a throwaway account `sync_check_<random>` and sign in on both. Delete it from the dashboard afterwards.

For each step, record **pass / fail / not run**, the date and the project name.

## 1. Two devices at the same time (DL-001, ARC-003)

1. A and B signed in, both on the Daily Learning page. Note the completed-day count (probably 0).
2. On A, complete one Daily exercise. Wait for the account menu to say **Synced**.
3. Without reloading B, on B complete a different exercise (a different day if possible).
4. Expected: in the dashboard table editor, `profiles.state.daily.days` contains **both** days. B's screen now also shows A's day.
5. Switch to A's tab (or click away and back). Expected: A shows B's day within a few seconds, without a reload.
6. Pass criterion: neither device's work is missing in the database or on either screen.

Tight race (cannot be forced by hand, run twice): complete an exercise on A and B within one second of each other. Expected: after the next write or tab focus on each, both devices show both. A brief overwrite is a known limit (no compare-and-swap, see "Known gaps"); permanent loss is a failure.

## 2. Failed first sync, then recovery (ARC-002, DL-002)

1. On A, sign in normally. In DevTools Network, block requests to `*.supabase.co` (request blocking, not the Offline preset, so the page itself still loads), then reload the page.
2. Expected after reload with the network blocked: the site works, the account menu says **Not syncing** with **Retry now**.
3. Do an exercise. Unblock the network.
4. Expected: within about a minute (or at once on **Retry now**) the menu says **Synced** and the exercise is in `profiles.state`.

## 3. Offline, then online (ARC-002)

1. On A, signed in and Synced, set DevTools to Offline.
2. Solve a SQL practice question and finish a Daily exercise.
3. Expected: menu shows **Not syncing / You are offline**, and the work is visible on A.
4. Go back online. Expected: **Synced** within seconds (browser `online` event); `progress` rows and `profiles.state` contain the work; `mock_sessions` has no duplicate if a mock was finished while offline.

## 4. Sign-out with unsynced work (ARC-002)

1. On A, go Offline, complete an exercise, click **Sign out**.
2. Expected: a dialog, "Your latest progress is not on your account yet", with **Download backup**, **Try again**, **Stay signed in**, and **Sign out anyway**. Nothing is erased and you are still signed in.
3. Click **Download backup**: a `dataforge-progress-backup.json` file downloads and contains the exercise.
4. Click **Stay signed in**, go online, wait for Synced, **Sign out**. Expected: signs out at once, no dialog.
5. Repeat step 1 and choose **Sign out anyway**. Expected: signed out and this browser's progress cleared (the learner chose this). Sign back in: the account has everything that was synced before the outage and not the offline exercise.
6. Importing the downloaded backup (section 6) restores the exercise.

## 5. Reset on a signed-in device (DL-013)

1. On A (signed in, with several completed days), Settings, **Reset progress in this browser**.
2. Expected: a panel says what it does. **This browser only** is selected. Choose **Reset this browser**.
3. Expected: A shows empty progress; `profiles.state` in the dashboard is **unchanged**. Do one action on A. Expected: the account still has all its days, and A's screen gets them back.
4. Repeat, choose **Delete my account progress too**. Expected: the button stays disabled until you type `DELETE`. After it runs, `profiles.state` is `{}` and the `progress` and `mock_sessions` rows for the user are gone. (If a row-level policy refuses the delete, the page must say it was not deleted and leave this browser as it was.)
5. Signed-out Reset still works as a plain confirm.

## 6. Import (DL-014, ARC-010)

1. Export progress on A. Do some more work on A. Import the older export.
2. Expected: a panel shows the counts and offers **Merge (recommended)** and **Replace everything here**. Merge keeps the newer work and adds anything the file has. Nothing changes before you choose.
3. Choose **Replace** on a signed-in device: this browser takes the file, but the account's copy returns at the next sync (stated in the panel). Check `profiles.state` was not reduced.
4. Hand-edit an export so `activeDays` is a string, and a second copy with `"version": 2`. Expected for each: a clear message, nothing applied, no console error from rendering.

## 7. Newer schema version (DL-011)

1. In DevTools Application, Local Storage, edit `sqlp.public.progress` and change `"version":1` to `"version":2`. Reload.
2. Expected: a notice says the saved progress is from a newer version and is protected. Do an action. In Local Storage the `sqlp.public.progress` value is still the edited `version: 2` text, and a `sqlp.public.progress.bak.<time>` key holds a copy.
3. Signed in at the same time: the account state must not be reduced by this (check `profiles.state`).
4. Change it back to `1` and reload: normal operation; the backup key remains until you remove it.
5. Replace the value with `{not json`, reload. Expected: a notice, a `.bak` copy of the bad text, and a fresh empty record.

## 8. Storage failures (ARC-010)

1. Open the site in a window where storage is full or blocked (DevTools: Application, Storage, fill to quota; or block site data in browser settings).
2. Expected: one persistent warning "This browser is not saving your progress", shown once, not once per action.

## Known gaps to decide on after this run

- **No compare-and-swap.** `profiles` has no `updated_at` or version column, so two writes within a few hundred milliseconds can overwrite each other once; each device re-merges at its next write, focus or sign-out, so it is repaired, not permanent. A real fix needs a migration (a `state_version` integer, `update ... where state_version = :seen`), which the owner must apply. Not done in Phase 1 (migrations 013 and 014 belong to the security agent).
- **Removals are local.** Removing a bookmark or a "read" tick is not propagated to other devices (the merge is a union). It is not resurrected on the same device.
- **Other signed-in devices can re-upload** after "Delete my account progress", because they keep their local copy.
- **`docs/SUPABASE.md` "Known limitations"** still says two open browsers do not see each other until reload. That is now only true for devices that never regain focus; update the sentence after this run.
- Run `siteSupabaseSyncLive.test.ts` and `e2e/sync.spec.ts` against staging as well (`SUPABASE_STAGING_URL`, `SUPABASE_STAGING_ANON_KEY`, `E2E_SYNC=1`); they predate this change and exercise sign-up, sign-in merge and RLS.
