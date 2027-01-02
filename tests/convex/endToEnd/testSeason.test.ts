import { expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { HOUR_MS } from "../../../convex/shared/time";
import { draftSteps } from "../../support/convex/draft.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, teamsIn } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { SQUAD_SHAPE, type SquadLine } from "../../support/convex/seasonSimulation.harness";
import {
  failedJobs, HELD_GAMEWEEKS, latestRun, menOf, pressPlay, runsOut, squadHeld, storedScores, seasonNow, totalFromRecording, twoSeasons,
} from "../../support/convex/testGameweeks.harness";
import { ADMIN } from "../../support/convex/signIn.harness";
import { clockRunsTo, everyRow, silenceConsoleError, SLOW_TEST, type TestConvex } from "../../support/convex/test.harness";

// Test mode's season on staging, as the admin plays it (spec/20 S20.27, S20.46, S20.47, S20.50, S20.26;
// #3075): the league he seeds drafts, plays three gameweeks from last season's with a bid settled on the way, is
// reset, drafts again and plays on. Everything goes through the app's own functions, and no job fails.

/** Smaller squads than a league's own, so ten of them leave men free to bid for in a world this size,
 *  and the two drafts are soon done. */
const SQUAD_SIZE = 12;
/** One keeper each, not a new league's two (S03.13): this world holds too few for every team to have two. */
const KEEPERS_EACH = 1;
const GAMEWEEKS_BEFORE_RESET = HELD_GAMEWEEKS - 1;
/** Two drafts of ten teams and four gameweeks: the longest a busy machine takes. */
const LONGEST_MS = 4 * SLOW_TEST.timeout;
/** How often the admin looks at the draft room: well inside his own pick's clock. */
const BETWEEN_LOOKS_MS = 3 * PICK_GAP_MS;

test("S20.50: a seeded league drafts, plays three gameweeks, settles a bid, is reset, drafts again and plays on", { timeout: LONGEST_MS }, async () => {
  const t = await twoSeasons();
  const { leagueId } = await (await asAdmin(t)).mutation(api.admin.testLeague.seed, {});
  await changeEveryRules(t, leagueId, ({ squad, ...rules }) => ({
    ...rules,
    squad: { ...squad, size: { minimum: SQUAD_SIZE, maximum: SQUAD_SIZE }, minimumByArea: { ...squad.minimumByArea!, goalkeeper: KEEPERS_EACH } },
  }));
  const teams = await teamsIn(t, leagueId);
  const { _id: myTeam } = teams.find(({ managerEmail }) => managerEmail === ADMIN)!;
  const { _id: botsTeam, managerEmail: bot } = teams.find(({ managerEmail }) => managerEmail !== ADMIN)!;

  const draft = () => drafted(t, leagueId, myTeam);
  await draft();
  const played = async (gameweek: number) => {
    await clockRunsTo(t, Date.now() + HOUR_MS);
    expect(await pressPlay(t)).toEqual({ gameweek });
    await runsOut(t);
    expect(await latestRun(t)).toMatchObject({ gameweek, state: "done", problem: null, leaguesLeft: [] });
    const stored = await storedScores(t, leagueId, gameweek);
    for (const { _id, managerEmail } of teams) expect(stored.get(_id), `${managerEmail}, gameweek ${gameweek}`).toBe(await totalFromRecording(t, { leagueId }, managerEmail!, gameweek));
  };

  await played(1);
  // A bot drops a man, and the admin bids for him: the next press settles it.
  const [wanted] = await squadHeld(t, botsTeam);
  const [goes] = (await squadHeld(t, myTeam)).filter((code) => lineOf(code) === lineOf(wanted));
  await (await actingAs(t, bot!)).mutation(api.waivers.waivers.drop, { leagueId, playerId: wanted });
  await (await asAdmin(t)).mutation(api.waivers.waiverClaims.putIn, { leagueId, playerId: wanted, dropPlayerId: goes });
  await played(2);
  expect(await squadHeld(t, myTeam)).toContain(wanted);
  expect(await squadHeld(t, myTeam)).not.toContain(goes);
  await played(GAMEWEEKS_BEFORE_RESET);

  // The real feed syncs: the gameweeks played stay as they were played.
  const before = await asPlayed(t);
  await t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: seasonNow });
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

const lineOf = (playerId: number) => (Object.keys(SQUAD_SHAPE) as SquadLine[]).find((line) => menOf(line).includes(playerId));

/** What the gameweeks before the reset hold: their matches, scores, stats and points. */
async function asPlayed(t: TestConvex) {
  const { fixtures, matchScores, playerMatchStats, finalScores } = (await everyRow(t)) as Record<string, { gameweek?: number }[]>;
  return { fixtures: fixtures.filter(({ gameweek }) => gameweek !== HELD_GAMEWEEKS), matchScores, playerMatchStats, finalScores };
}

/** The league drafts, starting and picking as the admin does: its bots pick for themselves, and he
 *  takes a man for each of SQUAD_SHAPE's places, the midfielders last, so his smaller squad still
 *  meets a new league's minimums (S03.13), passing over any the draft room greys out for him (S04.35), and
 *  where that is a whole line, for an eleven he still needs (S04.74), taking any man it allows. */
async function drafted(t: TestConvex, leagueId: Id<"leagues">, myTeam: Id<"teams">) {
  const { start, pick, pass } = draftSteps(() => ({ t, leagueId }));
  await start(ADMIN);
  const places = (Object.entries(SQUAD_SHAPE) as [SquadLine, number][]).flatMap(([line, each]) => Array.from({ length: line === "midfield" ? 0 : each }, () => line));
  for (;;) {
    const read = await (await asAdmin(t)).query(api.draft.draftStart.ofLeague, { leagueId });
    if (read.status === "over") break;
    if (read.status === "live" && read.onTheClock.teamId === myTeam) {
      const taken = new Set((await t.run((ctx) => ctx.db.query("draftPicks").collect())).map(({ playerId }) => playerId));
      const greyed = new Set((await (await asAdmin(t)).query(api.draft.draftPlayers.greyedOnTheClock, { leagueId })).map(({ playerId }) => playerId));
      const free = (codes: readonly number[]) => codes.find((code) => !taken.has(code) && !greyed.has(code));
      await pick(ADMIN, (free(menOf(places.shift() ?? "midfield")) ?? free((Object.keys(SQUAD_SHAPE) as SquadLine[]).flatMap((line) => menOf(line))))!);
    }
    await pass(BETWEEN_LOOKS_MS);
  }
  await runsOut(t);
}
