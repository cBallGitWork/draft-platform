import { expect, test } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { emailLeagueJobFailed } from "../../../convex/shared/leagueJobFailures";
import { FAILURE_EMAIL_GAP_MS } from "../../../convex/admin/feedFailureEmails";
import type { LeagueJob } from "../../../convex/football/feed/feedSchedule";
import { PRODUCT_NAME } from "../../../convex/shared/product";
import { adminCreatesLeague, freshLeague, LEAGUE_NAME } from "../../support/convex/leagues.harness";
import { ADMIN, sentToday, setSentToday, spendTodaysEmails, type SentEmail } from "../../support/convex/signIn.harness";
import { everyJobRuns, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";

// A league job that fails emails the admin, naming the league, at most once a day per job, as
// feeds do: the first failure at once, repeats that day to the run logs only (S15.15, #2874).

const FAILURE = "the scorer threw";
const OTHER_LEAGUE = "Sunday League";

/** `job` failing in the league at `at`, as its caller records it, and the email's job run. */
async function fails(t: TestConvex, leagueId: Id<"leagues">, job: LeagueJob, at: number) {
  await t.run(async (ctx) => emailLeagueJobFailed(ctx, job, (await ctx.db.get("leagues", leagueId))!, { at, failure: FAILURE }));
  await everyJobRuns(t);
}

/** A league with its sign-in links sent, and the admin's emails from then on. */
async function watchedLeague() {
  const fresh = await freshLeague();
  await everyJobRuns(fresh.t);
  const before = fresh.sent.length;
  return { ...fresh, toAdmin: (): SentEmail[] => fresh.sent.slice(before).filter(({ to }) => to === ADMIN) };
}

test("S15.15: a league job's first failure emails the admin at once, naming the league, the job and why", async () => {
  const { t, leagueId, toAdmin } = await watchedLeague();
  const counted = await sentToday(t);
  await fails(t, leagueId, "tradeClose", Date.now());

  expect(toAdmin().map(({ subject }) => subject)).toEqual([`${PRODUCT_NAME}: a trade couldn't be made in ${LEAGUE_NAME}`]);
  expect(toAdmin()[0].text).toContain(`A trade couldn't be made in ${LEAGUE_NAME} on `);
  expect(toAdmin()[0].text).toContain(FAILURE);
  expect(await sentToday(t)).toBe(counted + 1);
});

test("S15.15: repeats that day go only to the run logs; another job, another league or the next day emails again", async () => {
  const { t, leagueId, toAdmin } = await watchedLeague();
  const other = await adminCreatesLeague(t, undefined, OTHER_LEAGUE);
  const now = Date.now();

  await fails(t, leagueId, "liveScores", now);
  await fails(t, leagueId, "liveScores", now + FAILURE_EMAIL_GAP_MS - 1);
  expect(toAdmin()).toHaveLength(1);

  await fails(t, leagueId, "gameweekScoring", now);
  await fails(t, other, "liveScores", now);
  await fails(t, leagueId, "liveScores", now + FAILURE_EMAIL_GAP_MS);
  expect(toAdmin().map(({ subject }) => subject)).toEqual([
    `${PRODUCT_NAME}: live scores failed in ${LEAGUE_NAME}`,
    `${PRODUCT_NAME}: gameweek scoring failed in ${LEAGUE_NAME}`,
    `${PRODUCT_NAME}: live scores failed in ${OTHER_LEAGUE}`,
    `${PRODUCT_NAME}: live scores failed in ${LEAGUE_NAME}`,
  ]);
});

test("S15.15: with the day's emails all gone it is logged and not sent, and the next failure tries again", async () => {
  const { t, leagueId, toAdmin } = await watchedLeague();
  const logged = silenceConsoleError();
  await spendTodaysEmails(t);

  await fails(t, leagueId, "waiverRun", Date.now());
  expect(toAdmin()).toEqual([]);
  expect(logged).toHaveBeenCalledWith(expect.stringContaining(FAILURE));

  await setSentToday(t, 0);
  await fails(t, leagueId, "waiverRun", Date.now());
  expect(toAdmin()).toHaveLength(1);
});
