// A match the admin marks abandoned during play and unmarks after full time (#4406; spec/05 S05.46,
// spec/10 S10.24): the mark took the men's records, so the read after the undo moves nobody's
// points, and no line the live reads stored before the mark is left disagreeing with his final
// points. A mark made after full time keeps its lines: they are the whole match's. The league and
// its match are sportmonksLeague.harness.ts's; sportmonksUnmarkedMidMatch.test.ts undoes one in play.

import { expect, test, vi } from "vitest";
import { api } from "../../../../convex/_generated/api";
import { SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/feed/sportmonksUrls";
import { SM_EVENT_TYPE } from "../../../../convex/football/feed/sportmonksIds";
import type { RawFixture } from "../../../../convex/football/feed/sportmonksRaw";
import { SPORTMONKS_STAT_IDS } from "../../../../convex/football/feed/sportmonksStats";
import { WORKED_OUT } from "../../../../convex/football/feed/sportmonksPlayerStats";
import { HOUR_MS, MINUTE_MS } from "../../../../convex/shared/time";
import { HULL_KEEPER, LEAGUE_KICKOFF } from "../../../support/convex/gameweekScores.harness";
import { actingAs, ADMIN } from "../../../support/convex/leagues.harness";
import { HULL_EVERTON } from "../../../support/convex/matchStats.harness";
import { fullTimeRead, TOKEN } from "../../../support/convex/sportmonks.harness";
import { LEAGUE_LIVE_READ, lateRunReads, liveRead, readLeague, tickReads } from "../../../support/convex/sportmonksLeague.harness";
import { silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM } from "../../../support/recorded/sportmonks.payloads";

const FULL_TIME = LEAGUE_KICKOFF + 2 * HOUR_MS;
/** Rangers' penalty, sent as Everton's: the one goal Hull's keeper lets in in the recording. */
const PENALTY = 504;

/** Hull's keeper letting in `goals`, each Everton's penalty, the second on 85'. */
const hullConcede = (goals: 0 | 2) => (raw: RawFixture) => {
  const penalty = raw.events!.find(({ id }) => id === PENALTY)!;
  raw.events = raw.events!.filter(({ id }) => id !== PENALTY);
  if (goals === 2) raw.events.push(penalty, { ...penalty, id: 507, minute: 85, type_id: SM_EVENT_TYPE.goal, result: "2-2" });
  raw.scores!.find(({ description, score }) => description === "CURRENT" && score.participant === "away")!.score.goals = goals;
  const details = raw.lineups!.find((man) => man.player_id === SM.schmeichel)!.details!;
  details.find((detail) => detail.type_id === SPORTMONKS_STAT_IDS.goals_conceded)!.data!.value = goals;
};

/** The stats of every points line stored for Hull's keeper, in the order stored. */
const keepersSteps = (t: TestConvex) =>
  t.run(async (ctx) =>
    (await ctx.db.query("thresholdStepReads").collect()).flatMap(({ steps }) => steps.filter((step) => step.playerCode === HULL_KEEPER).map(({ stat }) => stat)),
  );

async function markedAt(t: TestConvex, at: number) {
  vi.setSystemTime(at);
  await (await actingAs(t, ADMIN)).mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
}
async function unmarkedAt(t: TestConvex, at: number) {
  vi.setSystemTime(at);
  await (await actingAs(t, ADMIN)).mutation(api.match.abandonedMatches.unmark, { fixtureCode: HULL_EVERTON });
}

async function cleanSheetRead() {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  const league = await readLeague();
  // A mark makes the gameweek final, which asks for its recap, and Claude isn't set up here.
  silenceConsoleError();
  await tickReads(league.t, LEAGUE_LIVE_READ, liveRead(hullConcede(0)));
  expect(await keepersSteps(league.t)).toContain(WORKED_OUT.cleanSheet);
  return league.t;
}

test("S05.46 S10.24: a mark made during play and taken off after full time leaves no clean sheet line standing for a keeper who let in two", async () => {
  const t = await cleanSheetRead();
  await markedAt(t, LEAGUE_LIVE_READ + 3 * MINUTE_MS);
  await tickReads(t, FULL_TIME, fullTimeRead(hullConcede(2)));
  await unmarkedAt(t, FULL_TIME + 5 * MINUTE_MS);
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, fullTimeRead(hullConcede(2)));
  expect(await keepersSteps(t)).not.toContain(WORKED_OUT.cleanSheet);
});

test("S05.46 S10.24: a mark made after full time and taken off keeps the match's lines, the clean sheet's going included", async () => {
  const t = await cleanSheetRead();
  await tickReads(t, FULL_TIME, fullTimeRead(hullConcede(2)));
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, fullTimeRead(hullConcede(2)));
  const lines = await keepersSteps(t);  expect(lines.filter((stat) => stat === WORKED_OUT.cleanSheet)).toHaveLength(2);
  await markedAt(t, FULL_TIME + 20 * MINUTE_MS);
  await unmarkedAt(t, FULL_TIME + 25 * MINUTE_MS);
  expect(await keepersSteps(t)).toEqual(lines);
});
