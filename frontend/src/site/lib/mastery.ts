/**
 * Mastery, documented once. DataForge has no single score for "mastered": the word is used for five different things, each
 * with one owner and one rule. A page that means one of these concepts must use the owner's function, not its own rule.
 *
 *  topic   A SQL or Python topic's level (Strong / Developing / Needs practice). This is THE mastery scorer for practice:
 *          pages that mean "how well do I know this topic" use it.
 *  lesson  A Daily lesson is "Mastered". Separate from "Completed" (completion is the lower bar).
 *  skill   A skill row on the dashboard is "Mastered".
 *  review  A revision item (a question or problem in the review queue) is "Mastered".
 *  card    A flashcard is mastered.
 *
 * Other numbers that look similar and are NOT mastery levels:
 *  - `insights.topicScores` ranks topics by weakness to choose what to practise next (Review, Progress). It is a
 *    recommendation order, never shown as a level.
 *  - `readiness.ts` scores interview readiness per area on its own scale (Strong / Developing / Needs improvement).
 *    It answers "am I ready for an interview", not "have I mastered this topic".
 */
export const MASTERY_TERMS = {
  topic: {
    label: "Strong, Developing or Needs practice",
    decidedBy: "solveAnalytics.masteryFor",
    rule: "A score from completion (harder questions count more), recent session results, attempts per solve and solves without hints. Strong needs a score of 70 or more and at least 3 solves.",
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
