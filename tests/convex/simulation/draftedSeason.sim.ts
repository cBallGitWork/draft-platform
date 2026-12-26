import { ConvexError } from "convex/values";
import { expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { TEST_LEAGUE_TEAMS } from "../../../convex/e2e/testLeagueLimits";
import { claimFailedLetter } from "../../../convex/mail/waiverLetterWords";
import { HOUR_MS } from "../../../convex/shared/time";
import { claimedName } from "../../../convex/waivers/claimRows";
import { draftSteps } from "../../support/convex/draft.harness";
import { PL_GAMEWEEKS, setLines } from "../../support/convex/footballRows.harness";
import { changeEveryRules, rulesIn } from "../../support/convex/leagueRules.harness";
import { actingAs, teamsIn } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { scoresChecked } from "../../support/convex/scoreCheck.harness";
import { SEASON_CLUBS, SEASON_PLAYERS, simulationSeed, squadLineOf, type Random } from "../../support/convex/seasonSimulation.harness";
import { ADMIN } from "../../support/convex/signIn.harness";
import { clockRunsTo, type TestConvex } from "../../support/convex/test.harness";
import { failedJobs, latestRun, matchesOf, pressPlay, recordingHeld, runsOut, storedScores, worldHeld, type HeldWorld } from "../../support/convex/testGameweeks.harness";
import { pickUpPlayer } from "../../support/convex/waivers.harness";
import { seededRandom } from "../../support/seededDraw";

// The nightly bots' season (spec/20 S20.29; #3077): `npm run simulate`, beside season.sim.ts. Two leagues of
// bots, one of them classic, draft and play all 38 gameweeks as test mode plays them on staging, from last
// season's matches, with signings and bids between gameweeks. In one league the admin picks by hand; in
// the other he never turns up, so his clock runs out. After each gameweek every team has a score, every
// squad is one its league allows, and the score checker, which shares no code with the site, agrees with
// every score. It runs on the in-memory backend, so it spends nothing on staging.
//
// It prints its seed: `SIM_SEED=<seed> npm run simulate` plays a red run again. Trades aren't played: a
// bot is on the auto team, which is offered none (S20.27).

const SEED = simulationSeed();
console.log(`Drafted season seed: ${SEED} (play it again with SIM_SEED=${SEED} npm run simulate)`);

const wallClock = performance.now.bind(performance);
const STARTED = wallClock();
const progress = (what: string) => console.log(`${what} (${Math.round((wallClock() - STARTED) / 1000)}s)`);

/** Half the clubs, whose 250 men are nearly twice the league's squads: the in-memory backend goes through
 *  every row it holds at each read, so a gameweek's time grows with the men and matches held. */
const WORLD: HeldWorld = { clubs: SEASON_CLUBS.slice(0, 10), gameweeks: PL_GAMEWEEKS };
/** How often the draft is looked at: well inside a manager's own clock. */
const BETWEEN_LOOKS_MS = 3 * PICK_GAP_MS;
/** More looks than any draft here takes: eight teams' picks, each one's clock running out. */
const LOOKS_MOST = 1_000;
/** The signings each league tries between gameweeks. */
const SIGNINGS_A_WEEK = 2;
/** The managers who bid for each man dropped. */
const BIDDERS = 2;

interface League {
  leagueId: Id<"leagues">;
  classic: boolean;
  teams: { _id: Id<"teams">; managerEmail: string }[];
  /** The admin's own team, which isn't on the auto team, so its line-up is the one he left. */
  mine: Id<"teams">;
}

const lineOf = new Map(SEASON_PLAYERS.filter(({ clubId }) => WORLD.clubs.some(({ clubId: code }) => code === clubId)).map((player) => [player.playerId, squadLineOf(player)]));

async function seeded(t: TestConvex, classic: boolean): Promise<League> {
  const { leagueId } = await (await asAdmin(t)).mutation(api.admin.testLeague.seed, {});
  await changeEveryRules(t, leagueId, (rules) => ({ ...rules, classic }));
  const teams = (await teamsIn(t, leagueId)).map(({ _id, managerEmail }) => ({ _id, managerEmail: managerEmail! }));
  return { leagueId, classic, teams, mine: teams.find(({ managerEmail }) => managerEmail === ADMIN)!._id };
}

/** The league drafts: its bots pick for themselves, and the admin picks any man he may when `byHand`. */
async function drafts(t: TestConvex, random: Random, { leagueId, mine }: League, byHand: boolean) {
  const { start, pick, pass } = draftSteps(() => ({ t, leagueId }));
  await start(ADMIN);
  for (let look = 1; ; look += 1) {
    const read = await (await asAdmin(t)).query(api.draft.draftStart.ofLeague, { leagueId });
    if (read.status === "over") break;
    // A pick that fails pauses the draft for the commissioner (S04.36), so it would never end.
    if (look > LOOKS_MOST) throw new Error(`The draft isn't over after ${LOOKS_MOST} looks: ${JSON.stringify(read)}`);
    if (byHand && read.status === "live" && read.onTheClock.teamId === mine) {
      const greyed = await (await asAdmin(t)).query(api.draft.draftPlayers.greyedOut, { leagueId });
      const gone = new Set([...greyed.map(({ playerId }) => playerId), ...(await squads(t, leagueId)).values()].flat());
      await pick(ADMIN, random.oneOf([...lineOf.keys()].filter((code) => !gone.has(code))));
    }
    await pass(BETWEEN_LOOKS_MS);
  }
  await runsOut(t);
}

/** Each of the league's squads, by team. */
async function squads(t: TestConvex, leagueId: Id<"leagues">): Promise<Map<Id<"teams">, number[]>> {
  const rows = (await t.run((ctx) => ctx.db.query("squadPlayers").collect())).filter((row) => row.leagueId === leagueId);
  const held = new Map<Id<"teams">, number[]>();
  for (const { teamId, playerId } of rows) held.set(teamId, [...(held.get(teamId) ?? []), playerId]);
  return held;
}

/** Every squad is one the league allows, and no man is in two. */
async function squadsAreLegal(t: TestConvex, { leagueId, teams }: League, gameweek: number) {
  const size = (await rulesIn(t, leagueId, gameweek)).squad.size!;
  const held = await squads(t, leagueId);
  expect(held.size, "a squad for every team").toBe(teams.length);
  for (const { _id, managerEmail } of teams) {
    expect(held.get(_id)!.length, `${managerEmail}'s squad`).toBeGreaterThanOrEqual(size.minimum);
    expect(held.get(_id)!.length, `${managerEmail}'s squad`).toBeLessThanOrEqual(size.maximum);
  }
  const everyone = [...held.values()].flat();
  expect(new Set(everyone).size, "no man in two squads").toBe(everyone.length);
}

/** A man dropped, and the managers who bid for him since. */
type BidFor = { wanted: number; bidders: string[]; since: number };

/** Whether each manager who bid was written to that signing the man would have broken his squad limits:
 *  one swapped like for like by line can still leave a normal league's squad short in an area. */
async function allRefusedForLimits(t: TestConvex, { leagueId }: League, { wanted, bidders, since }: BidFor): Promise<boolean> {
  return await t.run(async (ctx) => {
    const { subject, body } = claimFailedLetter({ playerName: await claimedName(ctx, wanted), dropName: null, why: "limits" });
    for (const to of bidders) {
      const letters = await ctx.db.query("letters").withIndex("by_to_and_leagueId_and_at", (q) => q.eq("to", to).eq("leagueId", leagueId).gte("at", since)).collect();
      if (!letters.some((letter) => letter.subject === subject && letter.body === body)) return false;
    }
    return true;
  });
}

/** `act`, or false when the league's rules refused it: any other error is the run's failure. */
async function allowed(act: Promise<unknown>): Promise<boolean> {
  try {
    await act;
    return true;
  } catch (error) {
    if (error instanceof ConvexError) return false;
    throw error;
  }
}

/** The week between gameweeks: managers sign free agents, any line for any line, so some fit the man
 *  they came for and some don't; then a man is dropped and two managers bid for him. */
async function moves(t: TestConvex, random: Random, league: League): Promise<{ signed: number; bidFor: BidFor | null }> {
  const { leagueId, teams, mine } = league;
  let signed = 0;
  for (let signing = 0; signing < SIGNINGS_A_WEEK; signing += 1) {
    const held = await squads(t, leagueId);
    const taken = new Set([...held.values()].flat());
    // The admin's first: his line-up is his own, so a man signed for a starter goes into it (S05.76).
    const team = signing === 0 ? teams.find(({ _id }) => _id === mine)! : random.oneOf(teams);
    const free = random.oneOf([...lineOf.keys()].filter((code) => !taken.has(code)));
    if (await allowed(pickUpPlayer(t, leagueId, team.managerEmail, free, random.oneOf(held.get(team._id)!)))) signed += 1;
  }

  const held = await squads(t, leagueId);
  const { minimum } = (await rulesIn(t, leagueId, 1)).squad.size!;
  // The site lets a squad fall under its minimum, with a warning; these managers never do.
  const spare = teams.filter(({ _id }) => held.get(_id)!.length > minimum);
  if (spare.length === 0) return { signed, bidFor: null };
  const dropper = random.oneOf(spare);
  const others = teams.filter((team) => team !== dropper);
  const wanted = random.oneOf(held.get(dropper._id)!);
  if (!(await allowed((await actingAs(t, dropper.managerEmail)).mutation(api.waivers.waivers.drop, { leagueId, playerId: wanted })))) return { signed, bidFor: null };
  const since = Date.now();
  const bidders: string[] = [];
  for (let bid = 0; bid < BIDDERS; bid += 1) {
    const [bidder] = others.splice(random.between(0, others.length - 1), 1);
    const [dropPlayerId] = held.get(bidder._id)!.filter((code) => lineOf.get(code) === lineOf.get(wanted));
    if (dropPlayerId === undefined) continue;
    if (await allowed((await actingAs(t, bidder.managerEmail)).mutation(api.waivers.waiverClaims.putIn, { leagueId, playerId: wanted, dropPlayerId }))) bidders.push(bidder.managerEmail);
  }
  return { signed, bidFor: bidders.length > 0 ? { wanted, bidders, since } : null };
}

test("S20.29: two leagues of bots draft and play a whole season, every score right by the score checker", async () => {
  const random = seededRandom(SEED);
  const { t, before } = await worldHeld(WORLD, true);
  // A classic league goes by a man's line, and these men have no starts or label to give them one.
  await t.run((ctx) => setLines(ctx));
  const leagues = [await seeded(t, false), await seeded(t, true)];
  await t.mutation(internal.migrations.firstRolesVersion.addFirstRoles, {});
  await t.mutation(internal.migrations.firstInstructionsVersion.addFirstInstructions, {});
  for (const league of leagues) {
    expect(league.teams).toHaveLength(TEST_LEAGUE_TEAMS);
    await drafts(t, random, league, !league.classic);
    await squadsAreLegal(t, league, 1);
    const size = (await rulesIn(t, league.leagueId, 1)).squad.size!;
    for (const squad of (await squads(t, league.leagueId)).values()) expect(squad, "a full squad from the draft").toHaveLength(size.maximum);
    progress(`${league.classic ? "The classic league" : "The first league"} drafted`);
  }

  let signed = 0;
  let bidFor = 0;
  for (let gameweek = 1; gameweek <= PL_GAMEWEEKS; gameweek += 1) {
    // Only now, for the same reason WORLD is small.
    await recordingHeld(t, random, matchesOf(gameweek, before));
    const bids = new Map<League, BidFor>();
    if (gameweek > 1) {
      for (const league of leagues) {
        const week = await moves(t, random, league);
        signed += week.signed;
        if (week.bidFor !== null) bids.set(league, week.bidFor);
      }
    }
    await clockRunsTo(t, Date.now() + HOUR_MS);
    expect(await pressPlay(t)).toEqual({ gameweek });
    await runsOut(t);
    expect(await latestRun(t)).toMatchObject({ gameweek, state: "done", problem: null, leaguesLeft: [] });
    for (const league of leagues) {
      expect((await storedScores(t, league.leagueId, gameweek)).size, `every team scored in gameweek ${gameweek}`).toBe(league.teams.length);
      await squadsAreLegal(t, league, gameweek);
    }
    for (const [league, bid] of bids) {
      const won = [...(await squads(t, league.leagueId)).values()].flat().includes(bid.wanted);
      expect(won || (await allRefusedForLimits(t, league, bid)), `the man bid for before gameweek ${gameweek}, ${bid.wanted}, went to a bidder or broke each one's squad limits`).toBe(true);
      if (won) bidFor += 1;
    }
    const { right, said } = await scoresChecked(t, gameweek);
    expect(right, said).toBe(true);
    progress(`Gameweek ${gameweek} played and checked`);
  }

  const { right, said } = await scoresChecked(t);
  expect(right, said).toBe(true);
  console.log(said);
  console.log(`${signed} free agents signed, ${bidFor} men won by a bid`);
  // A season in which nobody could move would check nothing of what a move does.
  expect(signed).toBeGreaterThan(PL_GAMEWEEKS / 2);
  expect(bidFor).toBeGreaterThan(PL_GAMEWEEKS / 2);
  expect(await failedJobs(t)).toEqual([]);
});
