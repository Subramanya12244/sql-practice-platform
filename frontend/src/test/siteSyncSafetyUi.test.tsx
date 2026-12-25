// What the learner sees and can do (sync status, sign-out warning, Reset, Import) through the real components and the
// real AuthProvider against the in-memory fake Supabase. Does not prove layout or real-browser behaviour.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { resetServer } from "./siteSyncFake";

const server = vi.hoisted(() => ({ current: null as unknown as import("./siteSyncFake").FakeServer }));
vi.mock("../site/lib/supabase", async () => {
  const fake = await import("./siteSyncFake");
  server.current = fake.newServer();
  const client = fake.makeClient(server.current);
  return { accountsEnabled: true, getSupabase: async () => client, send: (q: PromiseLike<unknown>) => { Promise.resolve(q).catch(() => undefined); } };
});

import { AuthProvider, useAuth } from "../site/lib/auth";
import { SyncNotices, SyncStatusLine } from "../site/components/SyncNotices";
import { ImportProgress, ResetProgress } from "../site/components/ProgressDataControls";
import { getProgress, recordStudy, replaceProgress, resetProgress, setProgressSink, type Progress } from "../site/lib/progress";
import { resetNotices } from "../site/lib/syncNotices";
import { syncQueue } from "../site/lib/syncQueue";

const S = () => server.current;
const empty = (): Progress => ({ version: 1, questions: {}, activeDays: [], cards: {}, migrations: ["q98-142-to-q147-191"] });
const settle = (ms = 60) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const days = (st: Record<string, unknown>) => Object.keys(((st.daily as Progress["daily"]) ?? { days: {} }).days).sort();
const twenty = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`d${String(i + 1).padStart(3, "0")}`, { passed: ["g1"], completedAt: "2026-11-01T10:00:00.000Z" }]));

let auth: ReturnType<typeof useAuth>;
function Probe() { auth = useAuth(); return null; }
function App({ children }: { children?: React.ReactNode }) {
  return <MemoryRouter><AuthProvider><Probe /><SyncNotices />{children}</AuthProvider></MemoryRouter>;
}

async function signedIn(p: Progress, children?: React.ReactNode) {
  replaceProgress(p);
  const before = S().profileUpdates;
  render(<App>{children}</App>);
  const t0 = Date.now();
  while (S().profileUpdates === before && Date.now() - t0 < 5000) await settle(20);
  await settle();
}

beforeEach(() => { localStorage.clear(); resetServer(S()); resetProgress(); resetNotices(); syncQueue.reset(); syncQueue.setBackoff([60_000]); });
afterEach(() => { cleanup(); setProgressSink(null); syncQueue.reset(); vi.restoreAllMocks(); });

describe("sync status in the account menu", () => {
  it("shows Synced with the time, then Not syncing with Retry when the account cannot be reached, then Synced again after Retry", async () => {
    await signedIn(empty(), <SyncStatusLine />);
    expect(screen.getByRole("group", { name: "Sync status" }).textContent).toMatch(/Synced\./);
    S().offline = true;
    recordStudy("d001", { id: "s1", startedAt: "2026-11-11T10:00:00.000Z", endedAt: "2026-11-11T10:01:00.000Z", activeSec: 60, awaySec: 0 });
    await waitFor(() => expect(screen.getByRole("group", { name: "Sync status" }).textContent).toMatch(/Not syncing\./));
    expect(screen.getByRole("group", { name: "Sync status" }).textContent).toMatch(/kept on this device/);
    S().offline = false;
    fireEvent.click(screen.getByRole("button", { name: /retry now/i }));
    await waitFor(() => expect(screen.getByRole("group", { name: "Sync status" }).textContent).toMatch(/Synced\./));
    expect(days(S().state)).toEqual(["d001"]);
  });
});

describe("sign-out with unsynced work shows a warning and a backup", () => {
  it("opens the dialog, offers Download backup, and only clears this browser when the learner chooses to", async () => {
    await signedIn(empty());
    S().offline = true;
    recordStudy("d001", { id: "s1", startedAt: "2026-11-11T10:00:00.000Z", endedAt: "2026-11-11T10:01:00.000Z", activeSec: 60, awaySec: 0 });
    await act(async () => { await auth.signOut(); });
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toMatch(/not on your account yet/i);
    expect(screen.getByRole("button", { name: /download backup/i })).toBeTruthy();
    expect(getProgress().daily?.days.d001).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /stay signed in/i }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(getProgress().daily?.days.d001).toBeDefined();
    expect(S().signOuts).toBe(0);

    await act(async () => { await auth.signOut(); });
    fireEvent.click(await screen.findByRole("button", { name: /sign out anyway/i }));
    await waitFor(() => expect(S().signOuts).toBe(1));
    expect(getProgress().daily).toBeUndefined();
  });
});

describe("DL-013: Reset on a signed-in device", () => {
  it("defaults to this browser only, says so, and leaves the account's 20 days alone", async () => {
    await signedIn({ ...empty(), daily: { startedOn: "2026-11-01", days: twenty } } as Progress, <ResetProgress>Reset progress in this browser</ResetProgress>);
    expect(days(S().state)).toHaveLength(20);
    fireEvent.click(screen.getByRole("button", { name: /reset progress in this browser/i }));
    const group = screen.getByRole("group", { name: "Reset progress" });
    expect(group.textContent).toMatch(/Your account keeps everything/);
    expect((screen.getByRole("radio", { name: /this browser only/i }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Reset this browser" }));
    expect(getProgress().daily).toBeUndefined();
    expect(screen.getByRole("status").textContent).toMatch(/account still has its copy/i);
    expect(days(S().state)).toHaveLength(20);
    expect(S().writes.filter((w) => w.op === "delete")).toHaveLength(0);
  });

  it("deleting the account's progress needs the explicit option and the typed word, and reports a failure without resetting this browser", async () => {
    await signedIn({ ...empty(), daily: { startedOn: "2026-11-01", days: twenty } } as Progress, <ResetProgress>Reset progress in this browser</ResetProgress>);
    fireEvent.click(screen.getByRole("button", { name: /reset progress in this browser/i }));
    fireEvent.click(screen.getByRole("radio", { name: /delete my account progress too/i }));
    const go = screen.getByRole("button", { name: /delete from account and this browser/i }) as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/type delete/i), { target: { value: "DELETE" } });
    expect(go.disabled).toBe(false);

    S().failWrites = true;
    await act(async () => { fireEvent.click(go); });
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/was not deleted/i));
    expect(Object.keys(getProgress().daily?.days ?? {})).toHaveLength(20);
    S().failWrites = false;
    expect(days(S().state)).toHaveLength(20);

    await act(async () => { fireEvent.click(screen.getByRole("button", { name: /delete from account and this browser/i })); });
    await waitFor(() => expect(S().state).toEqual({ resetAt: expect.any(String) }));
    expect(getProgress().daily).toBeUndefined();
  });

  it("signed out it is a plain confirm, and nothing happens until it is clicked", async () => {
    replaceProgress({ ...empty(), activeDays: ["2026-11-01"] });
    render(<App><ResetProgress>Reset</ResetProgress></App>);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(getProgress().activeDays).toEqual(["2026-11-01"]);
  });

  it("a confirmed reset also forgets the placement result, so /daily no longer skips the days it placed past", async () => {
    replaceProgress({ ...empty(), activeDays: ["2026-11-01"] });
    localStorage.setItem("df.placement.v1", JSON.stringify({ at: "2026-11-01T00:00:00.000Z", sid: "pl-1", blocks: {} }));
    render(<App><ResetProgress>Reset</ResetProgress></App>);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    // The confirm button says "Reset progress" signed out and "Reset this browser" signed in; both run the same reset.
    fireEvent.click(await screen.findByRole("button", { name: /^Reset (progress|this browser)$/ }));
    await waitFor(() => expect(getProgress().activeDays ?? []).toEqual([]));
    await waitFor(() => expect(localStorage.getItem("df.placement.v1")).toBeNull());
  });
});

describe("DL-014 / ARC-010: Import asks first, merges by default, rejects bad files", () => {
  const fileOf = (obj: unknown, name = "backup.json") => {
    const text = typeof obj === "string" ? obj : JSON.stringify(obj);
    const f = new File([text], name, { type: "application/json" });
    if (typeof f.text !== "function") Object.defineProperty(f, "text", { value: async () => text }); // older jsdom has no Blob.text
    return f;
  };
  const pick = async (f: File) => {
    const input = document.querySelector("input[type=file]") as HTMLInputElement;
    await act(async () => { fireEvent.change(input, { target: { files: [f] } }); });
  };

  it("describes the file, changes nothing until Merge, and Merge keeps newer local work", async () => {
    replaceProgress({ ...empty(), questions: { "7": { attempts: 3, solvedAt: "2026-11-10T10:00:00.000Z", practiced: true } }, activeDays: ["2026-11-10"] });
    render(<App><ImportProgress>Import</ImportProgress></App>);
    await settle();
    await pick(fileOf({ ...empty(), questions: { "5": { attempts: 1, solvedAt: "2026-10-01T10:00:00.000Z", practiced: true } }, activeDays: ["2026-10-01"] }));
    const confirm = await screen.findByRole("group", { name: "Confirm import" });
    expect(confirm.textContent).toMatch(/1 solved question/);
    expect(Object.keys(getProgress().questions)).toEqual(["7"]);
    fireEvent.click(screen.getByRole("button", { name: /merge/i }));
    expect(Object.keys(getProgress().questions).sort()).toEqual(["5", "7"]);
    expect(screen.getByRole("status").textContent).toMatch(/Merged/);
  });

  it("Replace is explicit, and Cancel changes nothing", async () => {
    replaceProgress({ ...empty(), questions: { "7": { attempts: 3, practiced: true } } });
    render(<App><ImportProgress>Import</ImportProgress></App>);
    await settle();
    await pick(fileOf({ ...empty(), questions: { "5": { attempts: 1, practiced: true } } }));
    fireEvent.click(await screen.findByRole("button", { name: /cancel/i }));
    expect(Object.keys(getProgress().questions)).toEqual(["7"]);
    await pick(fileOf({ ...empty(), questions: { "5": { attempts: 1, practiced: true } } }));
    fireEvent.click(await screen.findByRole("button", { name: /replace everything here/i }));
    expect(Object.keys(getProgress().questions)).toEqual(["5"]);
  });

  it("a malformed file shows a clear message and applies nothing", async () => {
    replaceProgress({ ...empty(), activeDays: ["2026-11-10"] });
    render(<App><ImportProgress>Import</ImportProgress></App>);
    await settle();
    await pick(fileOf({ version: 1, questions: {}, activeDays: "oops" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/activeDays.*damaged.*Nothing was imported/);
    expect(screen.queryByRole("group", { name: "Confirm import" })).toBeNull();
    expect(getProgress().activeDays).toEqual(["2026-11-10"]);
  });
});

describe("ARC-010: the storage warning is shown once", () => {
  it("renders one persistent alert however many writes fail", async () => {
    render(<App />);
    await settle();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("full", "QuotaExceededError"); });
    const { recordVisit } = await import("../site/lib/progress");
    recordVisit("a", "A", "/a"); recordVisit("b", "B", "/b"); recordVisit("c", "C", "/c");
    await settle();
    const alerts = screen.getAllByRole("alert").filter((a) => /not saving your progress/i.test(a.textContent ?? ""));
    expect(alerts).toHaveLength(1);
  });
});
