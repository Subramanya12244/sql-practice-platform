/**
 * Mastery, documented once. "Mastered" is used for five different things; each has one owner and one rule. A page that means one
 * of these concepts must use the owner's function, not its own rule. Phase 5 gave the TOPIC meaning its own single model, so a
 * topic is never called mastered by anything else.
 *
 *  topic   How well a SQL, Python, Pandas or NumPy topic is known: Not started, Learning, Practising, Improving, Proficient or
 *          Mastered, from real attempts (lib/learning/masteryModel.ts, criteria table in docs/DATAFORGE_MASTERY_MODEL.md).
 *          THE topic scorer: pages that mean "how well do I know this topic" use `masteryModel` / `masteryOf`.
 *  lesson  A Daily lesson is "Mastered". Separate from "Completed" (completion is the lower bar). Stays: it describes one lesson,
 *          not a topic, and Daily has its own evidence (knowledge check, independent exercises, revision task).
 *  skill   A skill row on the dashboard is "Mastered". Stays: it aggregates lessons (the lesson rule), not attempts at a topic.
 *  review  A revision item (one question or problem in the review queue) is "Mastered". Stays: it is one item at the top of the
 *          revision ladder. It is also an INPUT to the topic model (reviews remembered after a delay), never a second verdict.
 *  card    A flashcard is mastered. Stays: it is a memory aid in Leitner box 5 and says nothing about a topic.
 *
 * Removed (Phase 5): the topic level "Strong / Developing / Needs practice" of the old `solveAnalytics.masteryFor` (70/40 score). It
 * no longer exists: no screen shows it and no code computes it. "Weak / needs practice" on every surface is the recommender's
 * `weak.recent-failure` condition (`isWeak` in lib/learning/weak.ts), read from the same topic model signals; /planner, /analytics
 * insights, /progress "Practice next" and the weakest-topics line all use it. The one surface that still uses its own wording is
 * the dashboard's "struggling" list (lib/learnerView.ts), which the coordinator aligns with `isWeak` (see PHASE5_FA_NOTES.md).
 *
 * Other numbers that look similar and are NOT mastery levels:
 *  - `insights.practiceNext` orders the unsolved questions of /progress "Practice next" by the topic model (weak topics first, then
 *    lower mastery states). It is a display order of questions, never a level, and it has no weights of its own; the recommender
 *    (lib/learning/recommend.ts) is the one source for "what next" with reasons.
 *  - `readiness.ts` scores interview readiness per area on its own scale. It answers "am I ready for an interview", not "have
 *    I mastered this topic"; its per-topic level words must not be shown beside a topic mastery state.
 */
export const MASTERY_TERMS = {
  topic: {
    label: "Not started, Learning, Practising, Improving, Proficient or Mastered",
    decidedBy: "learning/masteryModel.masteryOf",
    rule: "Highest state whose criteria are all met, from real attempts only. Mastered needs independent solves at the top difficulty the topic has, a share of the topic solved, recent success and scheduled reviews remembered after a delay. A lesson view never counts; no attempts means Not started.",
  },
  lesson: {
    label: "Mastered",
    decidedBy: "dailyProgress.masteryOf",
    rule: "Knowledge check best 80% or more, every required independent exercise passed, revision task done. Optional stretch exercises are a bonus and never gate it.",
  },
  skill: {
    label: "Mastered",
    decidedBy: "skills.skillStatus",
    rule: "Every lesson of the skill is completed and mastered (the lesson rule above).",
  },
  review: {
    label: "Mastered",
    decidedBy: "revision.isMastered",
    rule: "Scheduled at the top of the ladder (the 30 day gap) and answered correctly 3 times in a row.",
  },
  card: {
    label: "Mastered",
    decidedBy: "progress.cards",
    rule: "The flashcard is in Leitner box 5.",
  },
} as const;

export type MasteryConcept = keyof typeof MASTERY_TERMS;
