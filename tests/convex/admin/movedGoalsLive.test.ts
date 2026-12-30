// The admin moving a goal, making it an own goal and giving it back during play, while another goal
// doesn't yet fit the score (#4830; spec/07 S07.18, S07.11). The match is sportmonksLeague.harness.ts's:
// Hull v Everton at 67 minutes, Hull's scorer with the 12th-minute goal (502, 1-0) and the 45th's (506,
// 2-0), Everton's penalty (504) Dewsbury-Hall's. Sportmonks sends a goal with no score for a minute
// while VAR checks it, and a ruled-out goal can stay in its list, so two goals read 1-0.

import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { RawFixture } from "../../../convex/football/feed/sportmonksRaw";
import { SPORTMONKS_TOKEN_ENV } from "../../../convex/football/feed/sportmonksUrls";
import { HOUR_MS } from "../../../convex/shared/time";
import { HULL_KEEPER, HULL_SCORER, LEAGUE_KICKOFF } from "../../support/convex/gameweekScores.harness";
import { asAdmin } from "../../support/convex/feeds.harness";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { fullTimeRead, TOKEN } from "../../support/convex/sportmonks.harness";
import { LEAGUE_LIVE_READ, liveRead, readLeague, tickReads } from "../../support/convex/sportmonksLeague.harness";
import { DEWSBURY_HALL } from "../../support/convex/teamPoints.harness";
import { silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";

const { moveGoal, makeOwnGoal, giveGoalBack } = api.admin.matchStatEdits;
const FIRST = { fixtureCode: HULL_EVERTON, eventId: 502 };
const SECOND = { fixtureCode: HULL_EVERTON, eventId: 506 };
const PENALTY = 504;

let t: TestConvex;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  ({ t } = await readLeague());
  // A goal that doesn't fit the score fails the read's stats, which logs it.
  silenceConsoleError();
  await tickReads(t, LEAGUE_LIVE_READ, liveRead());
});

const statsOf = async (playerCode: number) =>
  (await t.run((ctx) => ctx.db.query("playerMatchStats").collect())).find((row) => row.playerCode === playerCode)!.stats;
/** The scorer's goals, the keeper's and Dewsbury-Hall's own goals. */
const goals = async () => [(await statsOf(HULL_SCORER)).goals_scored ?? 0, (await statsOf(HULL_KEEPER)).goals_scored ?? 0, (await statsOf(DEWSBURY_HALL)).own_goals ?? 0];

const noScore = (raw: RawFixture) => void (raw.events!.find(({ id }) => id === PENALTY)!.result = null);
const twoOneNils = (raw: RawFixture) => void (raw.events!.find(({ id }) => id === SECOND.eventId)!.result = "1-0");

test.each([
  ["a goal sent with no score", noScore],
  ["two goals both sent as 1-0", twoOneNils],
])("S07.18: during play with %s, the admin moves a goal, makes another an own goal and gives it back, each on the right man", async (_, change) => {
  await tickReads(t, LEAGUE_LIVE_READ + 60_000, liveRead(change));
  const [scorer, keeper, own] = await goals();
  const admin = await asAdmin(t);

  await admin.mutation(moveGoal, { ...FIRST, playerCode: HULL_KEEPER });
  expect(await goals()).toEqual([scorer! - 1, keeper! + 1, own]);
  await admin.mutation(makeOwnGoal, { ...SECOND, playerCode: DEWSBURY_HALL });
  expect(await goals()).toEqual([scorer! - 2, keeper! + 1, own! + 1]);
  await admin.mutation(giveGoalBack, SECOND);
  expect(await goals()).toEqual([scorer! - 1, keeper! + 1, own]);
});

test("S07.11, S07.18: a goal the admin moved during play while another awaited its score has the winning goal on his man once the score comes and the match ends", async () => {
  await tickReads(t, LEAGUE_LIVE_READ + 60_000, liveRead(noScore));
  await (await asAdmin(t)).mutation(moveGoal, { ...FIRST, playerCode: HULL_KEEPER });

  await tickReads(t, LEAGUE_KICKOFF + 2 * HOUR_MS, fullTimeRead());
  expect([(await statsOf(HULL_SCORER)).winning_goal, (await statsOf(HULL_KEEPER)).winning_goal]).toEqual([0, 1]);
});
