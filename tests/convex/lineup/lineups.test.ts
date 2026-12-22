import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Lineup } from "../../../convex/lineup/lineup";
import { lineupRefusals } from "../../../convex/lineup/lineupWords";
import { refusals } from "../../../convex/shared/leagueAccess";
import { FIRST_GAMEWEEK } from "../../../convex/gameweeks/usedGameweeks";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { DEFAULT_DEADLINE_RULE } from "../../../convex/gameweeks/deadline";
import { holdGameweeks, holdGameweeksPastTheSeason, holdMatchState, KICKS_OFF_IN, rulesWith, setUsed } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { COMMISSIONER, actingAs, type TestConvex, ANN, BOB, EVE, freshLeague } from "../../support/convex/leagues.harness";
import { FIRST_SUB, REMOVED_ROLE } from "../../support/convex/lineup.harness";
import { BOBS, FOUR_FOUR_TWO, FREE_AGENT, holdPlayers, holdSquad, nameOf, NEXT, REVERSED_BENCH, saved, sent, SQUAD, STARTERS } from "../../support/convex/lineupSquad.harness";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { openingLineup, shownLineup } from "../../../src/myTeam/tactics/lineupEdits";

// Storing a lineup (#8, spec/05: "A lineup rolls over to the next gameweek if the manager doesn't
// touch it"): a save is from the next gameweek not begun, a read takes the newest from that
// gameweek or before, and the squad decides who is still in it: as it is now for a gameweek not
// begun, as it stood at the deadline for one begun (#415).

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
let bobsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam, bobsTeam] } = await freshLeague({ managers: [ANN, BOB], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await holdSquad(t, leagueId, annsTeam);
  await holdSquad(t, leagueId, bobsTeam, [BOBS]);
  await holdPlayers(t, [FREE_AGENT]);
});

const as = async (email: string) => {
  const person = await actingAs(t, email);
  return {
    save: (lineup: Lineup) => person.mutation(api.lineup.lineups.save, { leagueId, lineup: sent(lineup) }),
    mine: (gameweek: number) => t.run((ctx) => lineupInGameweek(ctx, leagueId, teamOf(email), gameweek)),
  };
};
/** The team the manager runs: only Ann and Bob run one. */
const teamOf = (email: string): Id<"teams"> => {
  if (email === ANN) return annsTeam;
  if (email === BOB) return bobsTeam;
  throw new Error(`${email} runs no team in the league`);
};
/** Ann's team's lineup rows. */
const lineupRows = () => t.run(async (ctx) => (await ctx.db.query("lineups").collect()).filter((row) => row.teamId === annsTeam));

describe("a saved lineup", () => {
  test("is saved from the next gameweek not begun and rolls over to every one after it", async () => {
    const ann = await as(ANN);
    expect(await ann.save(FOUR_FOUR_TWO)).toBe(NEXT);

    expect(await ann.mine(NEXT)).toEqual(saved(FOUR_FOUR_TWO, NEXT));
    expect(await ann.mine(NEXT + 3)).toEqual(saved(FOUR_FOUR_TWO, NEXT));
    // Before it, no row is in force: the team holds its squad on the bench.
    expect(await ann.mine(NEXT - 1)).toEqual(saved({ starters: [], bench: SQUAD }, null));
  });

  test("keeps each starter's role as given, and refuses one his slot doesn't offer (#10)", async () => {
    const ann = await as(ANN);
    const [keeper, ...rest] = FOUR_FOUR_TWO.starters;
    const sweeper: Lineup = { ...FOUR_FOUR_TWO, starters: [{ ...keeper, role: "sweeperKeeper" }, ...rest] };
    await ann.save(sweeper);
    expect(await ann.mine(NEXT)).toEqual(saved(sweeper, NEXT));
    const misplaced: Lineup = { ...FOUR_FOUR_TWO, starters: [{ ...keeper, role: "poacher" }, ...rest] };
    await expectRefused(ann.save(misplaced), `Poacher isn't a role for centre in goal, so ${nameOf(keeper.playerCode)} can't play it.`); // one-home-ok: pins the exact words a manager reads
  });

  test("saves a role removed from the set as the slot's first, never refused for it (#841)", async () => {
    const ann = await as(ANN);
    const [keeper, ...rest] = FOUR_FOUR_TWO.starters;
    const removed: Lineup = { ...FOUR_FOUR_TWO, starters: [{ ...keeper, role: REMOVED_ROLE }, ...rest] };
    await ann.save(removed);
    // With no stars, the slot's first: saved as no role, as a dropped starter is (stars/bestRole.ts).
    const onFirst: Lineup = { ...FOUR_FOUR_TWO, starters: [keeper, ...rest] };
    expect(await ann.mine(NEXT)).toEqual(saved(onFirst, NEXT));
  });

  test("S05.53 saves a starter on a removed role on the role he'd get dropped into that slot: his best-star one", async () => {
    const ann = await as(ANN);
    const [keeper, ...rest] = FOUR_FOUR_TWO.starters;
    const ratings = [
      { area: "goalkeeper" as const, role: "shotStopper", perMatch: 2, stars: 2 },
      { area: "goalkeeper" as const, role: "distributor", perMatch: 3, stars: 4.5 },
    ];
    await t.run((ctx) => ctx.db.insert("playerRoleStars", { playerCode: keeper.playerCode, matches: 3, ratings }));
    await ann.save({ ...FOUR_FOUR_TWO, starters: [{ ...keeper, role: REMOVED_ROLE }, ...rest] });
    expect(await ann.mine(NEXT)).toEqual(saved({ ...FOUR_FOUR_TWO, starters: [{ ...keeper, role: "distributor" }, ...rest] }, NEXT));
  });

  test("saved again before the same deadline replaces the first, one row for the gameweek", async () => {
    const ann = await as(ANN);
    await ann.save(FOUR_FOUR_TWO);
    expect(await ann.save(REVERSED_BENCH)).toBe(NEXT);

    expect(await ann.mine(NEXT)).toEqual(saved(REVERSED_BENCH, NEXT));
    expect(await lineupRows()).toHaveLength(1);
  });

  test("saved once the deadline has passed is from the gameweek after, and the begun one keeps the old", async () => {
    const ann = await as(ANN);
    await ann.save(FOUR_FOUR_TWO);
    vi.advanceTimersByTime(KICKS_OFF_IN - DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS);

    expect(await ann.save(REVERSED_BENCH)).toBe(NEXT + 1);
    expect(await ann.mine(NEXT)).toEqual(saved(FOUR_FOUR_TWO, NEXT));
    expect(await ann.mine(NEXT + 1)).toEqual(saved(REVERSED_BENCH, NEXT + 1));
  });

  test("is from gameweek 1 before the season's gameweeks have arrived", async () => {
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("gameweeks").collect()) await ctx.db.delete("gameweeks", row._id);
      // Their matches are held, and count their gameweeks among the season's (#1618), but none has
      // kicked off: a save follows the league's deadlines, as its screens do (#1764).
      for (const row of await ctx.db.query("fixtures").collect()) await ctx.db.patch("fixtures", row._id, { kickoff: row.kickoff! + NEXT * WEEK_MS });
    });
    expect(await (await as(ANN)).save(FOUR_FOUR_TWO)).toBe(FIRST_GAMEWEEK);
  });

  test(`is saved from the next gameweek not begun with ${PL_GAMEWEEKS + 1} gameweeks held (#872)`, async () => {
    await holdGameweeksPastTheSeason(t, 1);
    expect(await (await as(ANN)).save(FOUR_FOUR_TWO)).toBe(NEXT);
  });

  test("is refused once every gameweek has begun", async () => {
    vi.advanceTimersByTime((PL_GAMEWEEKS - NEXT + 1) * WEEK_MS);
    await expectRefused((await as(ANN)).save(FOUR_FOUR_TWO), lineupRefusals.seasonOver);
  });

  test("is refused once the last gameweek of a league that ends early has begun (spec/13)", async () => {
    const last = PL_GAMEWEEKS - 2;
    await setUsed(t, leagueId, PL_GAMEWEEKS - 1, false);
    await setUsed(t, leagueId, PL_GAMEWEEKS, false);
    vi.advanceTimersByTime((last - NEXT) * WEEK_MS);
    expect(await (await as(ANN)).save(FOUR_FOUR_TWO)).toBe(last);

    vi.advanceTimersByTime(WEEK_MS);
    await expectRefused((await as(ANN)).save(FOUR_FOUR_TWO), lineupRefusals.seasonOver);
  });

  test("is refused through a gameweek the league doesn't play, from its deadline until its last match is over (spec/13)", async () => {
    await setUsed(t, leagueId, NEXT, false);
    expect(await (await as(ANN)).save(FOUR_FOUR_TWO)).toBe(NEXT);
    vi.advanceTimersByTime(KICKS_OFF_IN - DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS);
    await expectRefused((await as(ANN)).save(REVERSED_BENCH), lineupRefusals.unplayedGameweek);

    await holdMatchState(t, NEXT, "fullTime");
    expect(await (await as(ANN)).save(REVERSED_BENCH)).toBe(NEXT + 1);
  });
});

test("a team holds the lineup it got with its squad, its first, picked from its squad (spec/05, #637, #1040)", async () => {
  expect(await (await as(ANN)).mine(NEXT)).toEqual(saved(FOUR_FOUR_TWO, NEXT));
  // Bob's one player, a centre midfielder, stands in the 4-4-2's first midfield slot.
  expect(await (await as(BOB)).mine(NEXT)).toEqual(saved({ starters: [{ playerCode: BOBS, area: "midfield", lane: "left" }], bench: [] }, NEXT));
});

describe("read against the squad as it is now", () => {
  test("a starter and a sub who left drop out, and a newcomer goes to the end of the bench", async () => {
    await (await as(ANN)).save(FOUR_FOUR_TWO);
    const [goneStarter] = STARTERS;
    const goneSub = FIRST_SUB;
    const newcomer = FREE_AGENT;
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("squadPlayers").collect()) {
        if (row.playerCode === goneStarter || row.playerCode === goneSub) await ctx.db.delete("squadPlayers", row._id);
      }
      await ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerCode: newcomer });
    });

    expect(await (await as(ANN)).mine(NEXT)).toEqual({
      fromGameweek: NEXT,
      starters: FOUR_FOUR_TWO.starters.filter(({ playerCode }) => playerCode !== goneStarter),
      bench: [...FOUR_FOUR_TWO.bench.filter((playerCode) => playerCode !== goneSub), newcomer],
      leftSquad: [goneStarter, goneSub],
      joinedBench: [newcomer],
      vacated: FOUR_FOUR_TWO.starters.filter(({ playerCode }) => playerCode === goneStarter),
    });
  });

  test("the Tactics screen shows the lineup the server reads, by the same rule (#597)", async () => {
    const ann = await as(ANN);
    await ann.save(FOUR_FOUR_TWO);
    // The screen holds the lineup it opened on while the squad changes under it.
    const opened = openingLineup({ lineup: await ann.mine(NEXT), classicFormations: [] });
    const [goneStarter] = STARTERS;
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("squadPlayers").collect()) {
        if (row.playerCode === goneStarter) await ctx.db.delete("squadPlayers", row._id);
      }
      await ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerCode: FREE_AGENT });
    });
    const squadNow = [...SQUAD.filter((playerCode) => playerCode !== goneStarter), FREE_AGENT];

    const held = await ann.mine(NEXT);
    expect(shownLineup(opened, opened, squadNow)).toEqual({ starters: held.starters, bench: held.bench, vacated: held.vacated });
  });
});

describe("who may save and read", () => {
  test("a signed-out caller is refused", async () => {
    await expectRefused(t.mutation(api.lineup.lineups.save, { leagueId, lineup: sent(FOUR_FOUR_TWO) }), refusals.signedOut);
  });

  test("someone running no team in the league is refused, its commissioner included", async () => {
    for (const email of [EVE, COMMISSIONER]) {
      const person = await as(email);
      await expectRefused(person.save(FOUR_FOUR_TWO), refusals.runsNoTeam);
    }
  });

  test("saves only to the caller's own team", async () => {
    const bobsRows = () => t.run(async (ctx) => (await ctx.db.query("lineups").collect()).filter((row) => row.teamId === bobsTeam));
    const bobsBefore = await bobsRows();
    await (await as(ANN)).save(REVERSED_BENCH);
    expect(await bobsRows()).toEqual(bobsBefore);
    expect(await (await as(ANN)).mine(NEXT)).toEqual(saved(REVERSED_BENCH, NEXT));
  });
});

describe("a lineup refused, with the reason", () => {
  test("a player not in the squad, a free agent or another team's", async () => {
    const lineup = { ...FOUR_FOUR_TWO, bench: [...FOUR_FOUR_TWO.bench, FREE_AGENT, BOBS] };
    await expectRefused((await as(ANN)).save(lineup), lineupRefusals.notInSquad([nameOf(FREE_AGENT), nameOf(BOBS)]));
  });

  test("a squad player left out of it", async () => {
    const lineup = { ...FOUR_FOUR_TWO, bench: FOUR_FOUR_TWO.bench.slice(1) };
    await expectRefused((await as(ANN)).save(lineup), lineupRefusals.leftOut([nameOf(FIRST_SUB)]));
  });

  test("two players in one cell, and a player outside his areas, every reason given", async () => {
    const before = await lineupRows();
    const [keeper, firstBack, ...rest] = FOUR_FOUR_TWO.starters;
    const lineup = { ...FOUR_FOUR_TWO, starters: [{ ...keeper, area: "attack", lane: "left" }, { ...firstBack, lane: "leftCentre" }, ...rest] };
    await expectRefused(
      (await as(ANN)).save(lineup),
      `${nameOf(keeper.playerCode)} plays GK, so he can't play left in attack. ` +
        `${nameOf(firstBack.playerCode)} and ${nameOf(rest[0].playerCode)} are in the same spot, left-centre in defence. Only one player fits there. ` + // one-home-ok: pins the exact words a manager reads
        "The league needs at least 1 in goal. You have 0.", // one-home-ok: pins the exact words a manager reads
    );
    expect(await lineupRows()).toEqual(before);
  });

  test("under the area limits in force in the gameweek it is saved for", async () => {
    await t.run(async (ctx) => {
      const rules = rulesWith({});
      rules.areaLimits.attack = { minimum: 3, maximum: 5 };
      await ctx.db.insert("leagueRules", { leagueId, fromGameweek: NEXT, rules });
    });
    await expectRefused((await as(ANN)).save(FOUR_FOUR_TWO), "The league needs at least 3 forwards. You have 2."); // one-home-ok: pins the exact words a manager reads
  });
});
