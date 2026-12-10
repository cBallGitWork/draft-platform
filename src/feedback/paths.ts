import { appPathWithoutSecrets } from "../../convex/signIn/nextPath";

/** Where a manager writes to the admin, from the top bar's Feedback link (#357, spec/12 The frame). */
export const FEEDBACK_PATH = "/feedback";

/** The address's search: the page Feedback was opened from, sent with the report (#2880). */
export type FeedbackSearch = { page?: string };

/** The search as the address holds it, anything else dropped: the page only as a report keeps it. */
export function feedbackSearchOf(search: Record<string, unknown>): FeedbackSearch {
  return { page: appPathWithoutSecrets(search.page) };
}
