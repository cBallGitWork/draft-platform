// scripts/record-match.mjs loads this under plain node: import only types, or other files by explicit `.ts` path.

/** What a caught failure says, whether or not it was thrown as an Error. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The error's message, logged so a failure is seen in Convex's logs as well as wherever the caller records it. */
export function logFailure(what: string, error: unknown): string {
  const message = errorMessage(error);
  console.error(`${what}: ${message}`);
  return message;
}

/** How a failure line names a league: "League <id> (<name>)". */
export function leagueLabel(league: { _id: string; name: string }): string {
  return `League ${league._id} (${league.name})`;
}

/** A run's outcome: what `work` returns, or `{ ok: false, error }` with the failure logged under
 *  `failureWords` when it throws. Each feed wraps its run in it before recording the run's row. */
export async function outcomeOf<Ok extends { ok: true }>(
  failureWords: string,
  work: () => Promise<Ok>,
): Promise<Ok | { ok: false; error: string }> {
  try {
    return await work();
  } catch (error: unknown) {
    return { ok: false, error: logFailure(failureWords, error) };
  }
}

/** Runs a scheduled job's `work`, a mutation of its own (`ctx.runMutation`), so one that fails on an
 *  error keeps nothing it wrote. Convex never runs a failed job again, so the failure is logged under
 *  `failureWords` and `tell` handed its message, to schedule another job that tells of it: that one
 *  still can when this one is past a Convex limit. */
export async function orTell(failureWords: string, work: () => Promise<null>, tell: (error: string) => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch (error: unknown) {
    await tell(logFailure(failureWords, error));
  }
}
