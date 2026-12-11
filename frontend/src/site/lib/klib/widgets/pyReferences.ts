/**
 * py-references: Python names are labels bound to objects. Hand-traced states (names → objects) after each top-level line,
 * CPython 3.12+ semantics. src/test/klibWidgetsPy.test.ts executes the scenario code line by line in CPython and checks, per
 * step, every shown name's repr, type and which names share one object (id()).
 * Simplification stated to the learner: small ints inside a list are drawn inline as values, not as separate objects.
 */
import type { Scenario, WidgetStep } from "./core";

export interface PyObject {
  /** Stable label within the scenario, e.g. "L1". */
  id: string;
  type: string;
  repr: string;
  /** false when the repr is not stable (functions print an address); the test then checks only the type. */
  checkRepr?: boolean;
}

export interface RefStep extends WidgetStep {
  /** 1-based line just executed (also the line the driver runs in the test); null before anything runs. */
  run: number | null;
  lines: number[];
  /** Name (or expression such as add.__defaults__[0]) → object id, in display order. */
  names: { name: string; obj: string }[];
  objects: PyObject[];
  /** Names and object ids that changed in this step (emphasised). */
  changed: string[];
  stdout: string;
}

export interface RefScenario extends Scenario<RefStep> { code: string }

type State = { names: { name: string; obj: string }[]; objects: PyObject[]; stdout: string };

/** Step builder: each call records the state after executing `run`. */
function trace(code: string) {
  const steps: RefStep[] = [];
  let st: State = { names: [], objects: [], stdout: "" };
  const api = {
    step(run: number, title: string, text: string, change: (s: State) => void, changed: string[]) {
      const next: State = { names: st.names.map((n) => ({ ...n })), objects: st.objects.map((o) => ({ ...o })), stdout: st.stdout };
      change(next);
      st = next;
      steps.push({ run, lines: [run], title, text, names: next.names, objects: next.objects, changed, stdout: next.stdout });
      return api;
    },
    steps: () => steps,
    code,
  };
  return api;
}
const bind = (s: State, name: string, obj: string) => {
  const n = s.names.find((x) => x.name === name);
  if (n) n.obj = obj; else s.names.push({ name, obj });
};
const obj = (s: State, o: PyObject) => { s.objects.push(o); };
const set = (s: State, id: string, repr: string) => { s.objects.find((o) => o.id === id)!.repr = repr; };

// ── Scenario 1: aliasing ────────────────────────────────────────────────
const ALIAS_CODE = `a = [1, 2]
b = a
b.append(3)
c = list(a)
c.append(4)
a = a + [5]
print(a, b, c)`;

const alias = trace(ALIAS_CODE)
  .step(1, "a = [1, 2] creates a list and binds a to it", "The right side runs first: Python builds a new list object. Then the name a is bound to that object. A name is a label, not a box that holds the list.", (s) => { obj(s, { id: "L1", type: "list", repr: "[1, 2]" }); bind(s, "a", "L1"); }, ["a", "L1"])
  .step(2, "b = a binds a second name to the same list", "Assignment never copies. b now refers to the very same list object as a (a is b is True). There is still only one list.", (s) => bind(s, "b", "L1"), ["b"])
  .step(3, "b.append(3) mutates the shared list", "append changes the object in place. Because a and b label the same list, the change is visible through both names: both show [1, 2, 3].", (s) => set(s, "L1", "[1, 2, 3]"), ["L1"])
  .step(4, "c = list(a) makes a new list (a shallow copy)", "list(a) builds a second list object with the same elements. c refers to that copy, so a is c is False even though a == c is True.", (s) => { obj(s, { id: "L2", type: "list", repr: "[1, 2, 3]" }); bind(s, "c", "L2"); }, ["c", "L2"])
  .step(5, "c.append(4) changes only the copy", "The copy is a separate object, so mutating it leaves the list that a and b share untouched.", (s) => set(s, "L2", "[1, 2, 3, 4]"), ["L2"])
  .step(6, "a = a + [5] builds a new list and rebinds a", "+ on lists creates a brand-new list [1, 2, 3, 5]. Then a is rebound to it. b still refers to the old list, which did not change: rebinding a name never affects other names.", (s) => { obj(s, { id: "L3", type: "list", repr: "[1, 2, 3, 5]" }); bind(s, "a", "L3"); }, ["a", "L3"])
  .step(7, "print shows three different lists", "a is the new list, b is the original shared list, c is the copy.", (s) => { s.stdout += "[1, 2, 3, 5] [1, 2, 3] [1, 2, 3, 4]\n"; }, []);

// ── Scenario 2: rebinding vs mutation ──────────────────────────────────
const REBIND_CODE = `x = 10
y = x
y += 1
nums = [1, 2]
alias = nums
alias += [3]
print(x, y, nums)`;

const rebind = trace(REBIND_CODE)
  .step(1, "x = 10 binds x to an int object", "Integers are objects too, and they are immutable: their value can never change.", (s) => { obj(s, { id: "I10", type: "int", repr: "10" }); bind(s, "x", "I10"); }, ["x", "I10"])
  .step(2, "y = x: both names refer to the same int", "Again no copy is made: x is y is True.", (s) => bind(s, "y", "I10"), ["y"])
  .step(3, "y += 1 on an int rebinds y to a new object", "An int cannot be changed in place, so y += 1 computes a new int 11 and rebinds y. x still refers to 10.", (s) => { obj(s, { id: "I11", type: "int", repr: "11" }); bind(s, "y", "I11"); }, ["y", "I11"])
  .step(4, "nums = [1, 2] binds nums to a list", "Lists are mutable: the same object can change its contents.", (s) => { obj(s, { id: "L1", type: "list", repr: "[1, 2]" }); bind(s, "nums", "L1"); }, ["nums", "L1"])
  .step(5, "alias = nums: two names, one list", "alias and nums refer to the same list object.", (s) => bind(s, "alias", "L1"), ["alias"])
  .step(6, "alias += [3] on a list mutates it in place", "For a list, += calls list.__iadd__, which extends the existing object and returns it, so alias stays bound to the same list. nums sees [1, 2, 3] too. Same operator, different effect: it depends on whether the type is mutable.", (s) => set(s, "L1", "[1, 2, 3]"), ["L1"])
  .step(7, "print shows 10 11 [1, 2, 3]", "x kept its int, y got a new int, and the list changed for both of its names.", (s) => { s.stdout += "10 11 [1, 2, 3]\n"; }, []);

// ── Scenario 3: mutable default argument ───────────────────────────────
const DEFAULT_CODE = `def add(item, bucket=[]): bucket.append(item); return bucket
first = add(1)
second = add(2)
fresh = add(3, [])
print(first, second, fresh, first is second)`;

const DEF = "add.__defaults__[0]";
const defaults = trace(DEFAULT_CODE)
  .step(1, "def runs once and creates the default list once", "Default values are evaluated a single time, when def executes. The empty list is stored on the function object (add.__defaults__) and reused by every call that omits bucket.", (s) => { obj(s, { id: "F", type: "function", repr: "<function add>", checkRepr: false }); obj(s, { id: "D", type: "list", repr: "[]" }); bind(s, "add", "F"); bind(s, DEF, "D"); }, ["add", DEF, "F", "D"])
  .step(2, "first = add(1) appends to the default list", "bucket was omitted, so bucket is the stored default list. append mutates it to [1] and the function returns that same object; first now refers to the default list.", (s) => { set(s, "D", "[1]"); bind(s, "first", "D"); }, ["first", "D"])
  .step(3, "second = add(2) reuses the same default list", "No new list is made: the default object now holds [1, 2], and second refers to it too. first changed as well, because first, second and the default are one object.", (s) => { set(s, "D", "[1, 2]"); bind(s, "second", "D"); }, ["second", "D"])
  .step(4, "fresh = add(3, []) passes its own list", "An explicit argument replaces the default, so this call appends to a new list and the default stays [1, 2]. The usual fix is bucket=None with `if bucket is None: bucket = []` inside.", (s) => { obj(s, { id: "L3", type: "list", repr: "[3]" }); bind(s, "fresh", "L3"); }, ["fresh", "L3"])
  .step(5, "print shows the shared default", "first and second are the same object, so first is second is True.", (s) => { s.stdout += "[1, 2] [1, 2] [3] True\n"; }, []);

export const REFERENCE_SCENARIOS: RefScenario[] = [
  { id: "alias", label: "List aliasing", blurb: "Two names, one list: mutation is shared, rebinding is not.", code: ALIAS_CODE, steps: alias.steps() },
  { id: "rebind", label: "Rebinding vs mutation", blurb: "Why += makes a new int but changes a list in place.", code: REBIND_CODE, steps: rebind.steps() },
  { id: "default", label: "Mutable default", blurb: "A default list is created once and shared by every call.", code: DEFAULT_CODE, steps: defaults.steps() },
];

/** Plain-language summary of one state (aria-label and text alternative). */
export function describeRefs(step: RefStep): string {
  const parts = step.objects.map((o) => {
    const names = step.names.filter((n) => n.obj === o.id).map((n) => n.name);
    return names.length ? `${names.join(" and ")} ${names.length > 1 ? "refer" : "refers"} to ${o.type} ${o.repr}` : `${o.type} ${o.repr} has no names`;
  });
  return parts.length ? parts.join("; ") + "." : "No names yet.";
}
