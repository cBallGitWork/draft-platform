// The deadline recorder's tests' shared setup (#150, #748): a signed-in deployment with a league and
// the recorded whole season synced, gameweek 8's opener and how to postpone it, and the reads of
// what the recorder left.

import { beforeEach } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { MINUTE_MS } from "../../../convex/shared/time";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { kickoffOf } from "../../../convex/football/feed/sportmonks";
import { SM_STATE } from "../../../convex/football/feed/sportmonksIds";
import { matchesOf, recordedKickoffs, seasonRounds } from "../recorded/season.payloads";
import { syncWith } from "./seasonSync.harness";
import { setUsed } from "./leagueRules.harness";
import { actingAs, COMMISSIONER, type TestConvex, freshLeague } from "./leagues.harness";

/** Gameweek 8 in the recorded season, its matches all after the harness's clock starts. */
export const GAMEWEEK = 8;
/** The recorded whole season, none of it played, synced before each test. */
export const payloads = recordedKickoffs();
export const kickoffsOf = (gameweek: number) =>
  seasonRounds(payloads).filter(({ name }) => name === String(gameweek)).flatMap(({ fixtures }) => fixtures!.map((match) => kickoffOf(match)!)).toSorted((a, b) => a - b);
export const [OPENER] = kickoffsOf(GAMEWEEK);
/** The first rules' deadline, before a kickoff. */
export const deadlineBefore = (kickoff: number) => kickoff - FIRST_RULES.deadline.minutesBeforeFirstKickoff * MINUTE_MS;

/** The season with gameweek 8's opener postponed, as Sportmonks sends one: its old date still on it. */
export function openerPostponed() {
  const moved = recordedKickoffs();
  matchesOf(moved).find((match) => kickoffOf(match) === OPENER)!.state_id = SM_STATE.postponed;
  return moved;
}

/** The test's deployment and its league, fresh for each test once `useDeadlineRecorderDeployment` has run. */
export let t: TestConvex;
export let leagueId: Id<"leagues">;

/** Gives each test of the file a fresh deployment with a league, and the recorded season synced. */
export function useDeadlineRecorderDeployment(): void {
  beforeEach(async () => {
    ({ t, leagueId } = await freshLeague());
    await syncWith(t, payloads);
  });
}

export const recordPassed = () => t.run((ctx) => recordPassedDeadlines(ctx));
export const passedRows = () => t.run((ctx) => ctx.db.query("passedDeadlines").collect());
export const shownDeadline = async (gameweek: number) =>
  (await (await actingAs(t, COMMISSIONER)).query(api.gameweeks.leagueGameweeks.ofLeague, { leagueId }))[gameweek - 1].deadline;
export const setUsedIn = (gameweek: number, used: boolean) => setUsed(t, leagueId, gameweek, used);
/** Gameweek 8's opener as held, less its system fields. */
export const heldOpener = () =>
  t.run(async (ctx) => {
    const row = (await ctx.db.query("fixtures").collect()).find((fixture) => fixture.kickoff === OPENER)!;
    const { _id, _creationTime, droppedAt, competition, round, ...fields } = row;
    return fields;
  });

/** markDropped run on the held fixtures as if the feed had sent every one but gameweek 8's opener. */
export async function markOpenerDropped() {
  const opener = await heldOpener();
  return t.mutation(internal.football.matches.droppedRows.markDropped, {
    competition: PREMIER_LEAGUE,
    table: "fixtures",
    sentKeys: matchesOf(payloads).map(({ id }) => id).filter((code) => code !== opener.fixtureId),
    droppedAt: Date.now(),
    paginationOpts: { cursor: null, numItems: matchesOf(payloads).length },
  });
}
