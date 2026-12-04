/** The headings of the three dashboard questions. Shared by the real sheets (lazy chunk) and their placeholders (entry), so both read the same. */
import { STRUGGLE } from "../../lib/dashboardModel";
import { WEAK_RULE } from "../../lib/learning/weak";

export const LEARNED_COPY = { id: "learned", title: "What you have learned", note: "Mastery per topic, from your graded attempts. Reading a lesson does not count; each row says why it has its state." } as const;
export const STRUGGLING_COPY = { id: "struggling", title: "What you are struggling with", note: `Topics where your recent results are weak (at most ${Math.round(WEAK_RULE.maxRecent * 100)}% passed over ${WEAK_RULE.minAttempts} or more graded attempts, the same rule the recommendations use), mistakes that repeat after ${STRUGGLE.minAttempts} graded attempts, and what is due for revision.` } as const;
export const NEXT_COPY = { id: "next-actions", title: "What to do next", note: "Each line says why: it comes from your own results, with the rule that chose it." } as const;
