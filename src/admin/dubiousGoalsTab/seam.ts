import type { FunctionArgs } from "convex/server";
import type { api } from "../../../convex/_generated/api";
import type { DubiousGoal } from "../../../convex/stats/dubiousGoals";
import type { Change } from "../../shared/refusal";

export type { DubiousGoal };

/** Which goal, and who made it: null for no assist. */
type Answer = FunctionArgs<typeof api.stats.dubiousGoals.settle>;

/** What the Dubious goals tab needs from the server (spec/24 S24.16, S24.19, S24.21; #2814). */
export type DubiousGoalsSeam = {
  /** The goals waiting for him, the soonest to lock first, and whether there are more than these,
   *  live (a hook): undefined while they load. */
  useWaiting(): { goals: readonly DubiousGoal[]; more: boolean } | undefined;
  /** How many wait, for the tab, live (a hook): undefined while it loads. */
  useWaitingCount(): number | undefined;
  /** Settles a goal for every league. */
  settle(answer: Answer): Change;
};
