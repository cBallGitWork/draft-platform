import { expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { HOUR_MS } from "../../../convex/shared/time";
import { draftSteps } from "../../support/convex/draft.harness";
import { actingAs } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { SQUAD_SHAPE, type SquadLine } from "../../support/convex/seasonSimulation.harness";
import {
  failedJobs, HELD_GAMEWEEKS, latestRun, menOf, pressPlay, runsOut, squadHeld, storedScores, seasonNow, totalFromRecording, twoSeasons,
} from "../../support/convex/testGameweeks.harness";
import { clockRunsTo, everyRow, silenceConsoleError, SLOW_TEST, type TestConvex } from "../../support/convex/test.harness";

// Test mode's season on staging, as the admin plays it (spec/20 S20.45 to S20.47, S20.26; #3075):
// a seeded league drafts, plays three gameweeks from last season's with a bid settled on the way, is
// reset, drafts again and plays on. Everything goes through the app's own functions, and no job fails.

const GAMEWEEKS_BEFORE_RESET = HELD_GAMEWEEKS - 1;
/** How often the admin looks at the draft room: well inside his own pick's clock. */
const BETWEEN_LOOKS_MS = 3 * PICK_GAP_MS;

test("S20.45: a seeded league drafts, plays three gameweeks, settles a bid, is reset, drafts again and plays on", SLOW_TEST, async () => {
  const t = await twoSeasons();
  const { leagueId, commissioner, managers } = await t.mutation(internal.e2e.seed.seed, {});
  const [me, ...bots] = managers;
  const teams = await teamsBy(t, leagueId, managers);
  const [myTeam, botsTeam] = teams;

  const draft = () => drafted(t, { leagueId, commissioner, me, bots });
  await draft();
  const played = async (gameweek: number) => {
    await clockRunsTo(t, Date.now() + HOUR_MS);
    expect(await pressPlay(t)).toEqual({ gameweek });
    await runsOut(t);
    expect(await latestRun(t)).toMatchObject({ gameweek, state: "done", problem: null, leaguesLeft: [] });
    const stored = await storedScores(t, leagueId, gameweek);
    for (const [index, email] of managers.entries()) expect(stored.get(teams[index]), `${email}, gameweek ${gameweek}`).toBe(await totalFromRecording(t, { leagueId }, email, gameweek));
  };

  await played(1);
  // A bot drops a man, and the admin bids for him: the next press settles it.
  const [wanted] = await squadHeld(t, botsTeam);
  const [goes] = (await squadHeld(t, myTeam)).filter((code) => lineOf(code) === lineOf(wanted));
  await (await actingAs(t, bots[0])).mutation(api.waivers.waivers.drop, { leagueId, playerCode: wanted });
  await (await actingAs(t, me)).mutation(api.waivers.waiverClaims.putIn, { leagueId, playerCode: wanted, dropCode: goes });
  await played(2);
  expect(await squadHeld(t, myTeam)).toContain(wanted);
  expect(await squadHeld(t, myTeam)).not.toContain(goes);
  await played(GAMEWEEKS_BEFORE_RESET);

  // The real feed syncs: the gameweeks played stay as they were played.
  const before = await asPlayed(t);
  await t.mutation(internal.football.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: seasonNow });
  await runsOut(t);
  expect(await asPlayed(t)).toEqual(before);

  // A reset clears the league's deadlines but keeps its history, so once the last gameweek's begins,
  // those before the reset are recorded again and their stars can't be worked out from squads now
  // gone. That is logged and nothing hangs on it, as none of them scores in the new draft's season.
  const errors = silenceConsoleError();
  await (await asAdmin(t)).mutation(api.admin.testMode.resetLeague, { leagueId });
  await runsOut(t);
  expect(await squadHeld(t, myTeam)).toEqual([]);
  expect((await storedScores(t, leagueId, 1)).size).toBe(0);
  await draft();
  await played(HELD_GAMEWEEKS);
  for (let gameweek = 1; gameweek < HELD_GAMEWEEKS; gameweek += 1) expect((await storedScores(t, leagueId, gameweek)).size).toBe(0);
  expect(await failedJobs(t)).toEqual([]);
  expect(errors.mock.calls.filter(([said]) => !/stars at gameweek [123]'s deadline weren't kept/.test(String(said)))).toEqual([]);
});

const lineOf = (playerCode: number) => (Object.keys(SQUAD_SHAPE) as SquadLine[]).find((line) => menOf(line).includes(playerCode));

const teamsBy = (t: TestConvex, leagueId: Id<"leagues">, managers: string[]) =>
  t.run(async (ctx) => {
    const teams = (await ctx.db.query("teams").collect()).filter((team) => team.leagueId === leagueId);
    return managers.map((email) => teams.find(({ managerEmail }) => managerEmail === email)!._id);
  });

/** What the gameweeks before the reset hold: their matches, scores, stats and points. */
async function asPlayed(t: TestConvex) {
  const { fixtures, matchScores, playerMatchStats, finalScores } = (await everyRow(t)) as Record<string, { gameweek?: number }[]>;
  return { fixtures: fixtures.filter(({ gameweek }) => gameweek !== HELD_GAMEWEEKS), matchScores, playerMatchStats, finalScores };
}

/** The league drafts: the bots on auto-pick, `me` picking a man for each of SQUAD_SHAPE's places,
 *  then midfielders. */
async function drafted(t: TestConvex, { leagueId, commissioner, me, bots }: { leagueId: Id<"leagues">; commissioner: string; me: string; bots: string[] }) {
  const { pick, pass } = draftSteps(() => ({ t, leagueId }));
  for (const email of bots) await (await actingAs(t, email)).mutation(api.draft.autoPickSwitch.turnOn, { leagueId });
  const asCommissioner = await actingAs(t, commissioner);
  await asCommissioner.mutation(api.draft.draftStart.start, { leagueId });
  const [myTeam] = await teamsBy(t, leagueId, [me]);
  const places = (Object.entries(SQUAD_SHAPE) as [SquadLine, number][]).flatMap(([line, each]) => Array.from({ length: each }, () => line));
  for (;;) {
    const read = await asCommissioner.query(api.draft.draftStart.ofLeague, { leagueId });
    if (read.status === "over") break;
    if (read.status === "live" && read.onTheClock.teamId === myTeam) {
      const taken = new Set((await t.run((ctx) => ctx.db.query("draftPicks").collect())).map(({ playerCode }) => playerCode));
      await pick(me, menOf(places.shift() ?? "midfield").find((code) => !taken.has(code))!);
    }
    await pass(BETWEEN_LOOKS_MS);
  }
  await runsOut(t);
}
