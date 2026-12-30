import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { COMMISSIONER, ANN } from "../../support/convex/leagues.harness";
import { FIRST_SUB } from "../../support/convex/lineup.harness";
import { BOBS, FOUR_FOUR_TWO, FREE_AGENT, holdPlayers, lineupsLeague, type LineupsLeague, nameOf, NEXT, passNextDeadline, saved, squadMoves, STARTERS } from "../../support/convex/lineupSquad.harness";
import { lineupInGameweek, lineupsInGameweek } from "../../../convex/lineup/lineups";
import { SQUAD_MOVES_READ_MOST, squadMovesFrom } from "../../../convex/squads/squadPlace";
import { passedDeadlineOf } from "../../../convex/gameweeks/passedDeadlines";
import { MINUTE_MS } from "../../../convex/shared/time";

// A begun gameweek keeps the squad as it stood at its deadline (#415): a lineup read for it undoes
// the squad moves made since, while the gameweek after takes the squad as it is now.
// The rest of storing a lineup is in lineups.test.ts.

let t: LineupsLeague["t"];
let leagueId: LineupsLeague["leagueId"];
let annsTeam: LineupsLeague["annsTeam"];
let bobsTeam: LineupsLeague["bobsTeam"];
let as: LineupsLeague["as"];
beforeEach(async () => {
  // Each test writes the lineups it reads.
  ({ t, leagueId, annsTeam, bobsTeam, as } = await lineupsLeague({ withoutLineup: true }));
});

describe("a begun gameweek keeps the squad as it stood at its deadline (#415)", () => {
  const commissioner = () => squadMoves(t, leagueId, COMMISSIONER);
  /** Bob's lineup, written as it is stored: his one player on the bench. */
  const bobsLineup = () =>
    t.run((ctx) => ctx.db.insert("lineups", { leagueId, teamId: bobsTeam, fromGameweek: NEXT, starters: [], bench: [BOBS] }));
  const lineupOf = (teamId: Id<"teams">, gameweek: number) => t.run((ctx) => lineupInGameweek(ctx, leagueId, teamId, gameweek));

  test("a starter released, one moved and a newcomer assigned after it change only the next gameweek (S05.92)", async () => {
    await (await as(ANN)).save(FOUR_FOUR_TWO);
    await bobsLineup();
    await passNextDeadline(t);
    const [released, moved] = STARTERS;
    const by = await commissioner();
    await by.release(released);
    await by.move(moved, bobsTeam);
    await by.assign(FREE_AGENT, annsTeam);

    expect(await lineupOf(annsTeam, NEXT)).toEqual(saved(FOUR_FOUR_TWO, NEXT));
    expect(await lineupOf(bobsTeam, NEXT)).toEqual(saved({ starters: [], bench: [BOBS] }, NEXT));
    // The next gameweek's eleven, written from it (S05.92): no sub fits the released keeper's slot, so
    // it stays empty, and the first sub, a midfielder, comes on for the man moved.
    expect(await lineupOf(annsTeam, NEXT + 1)).toEqual({
      fromGameweek: NEXT + 1,
      starters: [{ playerCode: FIRST_SUB, area: "midfield", lane: "centre" }, ...FOUR_FOUR_TWO.starters.filter(({ playerCode }) => playerCode !== released && playerCode !== moved)],
      bench: [...FOUR_FOUR_TWO.bench.filter((playerCode) => playerCode !== FIRST_SUB), FREE_AGENT],
      leftSquad: [released],
      joinedBench: [FREE_AGENT],
      vacated: FOUR_FOUR_TWO.starters.filter(({ playerCode }) => playerCode === released),
    });
    expect(await lineupOf(bobsTeam, NEXT + 1)).toEqual({ ...saved({ starters: [], bench: [BOBS] }, NEXT), bench: [BOBS, moved], joinedBench: [moved] });
  });

  test("read for both teams at once, each undoes only its own moves from the one list", async () => {
    await (await as(ANN)).save(FOUR_FOUR_TWO);
    await bobsLineup();
    await passNextDeadline(t);
    const [moved] = STARTERS;
    await (await commissioner()).move(moved, bobsTeam);

    // As entries: t.run returns only Convex values.
    const lineups = new Map(await t.run(async (ctx) => [...(await lineupsInGameweek(ctx, leagueId, [annsTeam, bobsTeam], NEXT))]));
    expect(lineups.get(annsTeam)).toEqual(saved(FOUR_FOUR_TWO, NEXT));
    expect(lineups.get(bobsTeam)).toEqual(saved({ starters: [], bench: [BOBS] }, NEXT));
  });

  test("a player released after it and assigned back is in it once, as he was", async () => {
    await (await as(ANN)).save(FOUR_FOUR_TWO);
    await passNextDeadline(t);
    const by = await commissioner();
    await by.release(FIRST_SUB);
    await by.assign(FIRST_SUB, annsTeam);

    expect(await lineupOf(annsTeam, NEXT)).toEqual(saved(FOUR_FOUR_TWO, NEXT));
  });

  test("S05.92: a player whose draft pick was undone after it counts as leaving, so it still holds him (#4518)", async () => {
    await (await as(ANN)).save(FOUR_FOUR_TWO);
    await passNextDeadline(t);
    // As takeBackPick leaves it: his squad row gone and his undone pick filed.
    await t.run(async (ctx) => {
      const place = await ctx.db.query("squadPlayers").withIndex("by_leagueId_and_playerCode", (q) => q.eq("leagueId", leagueId).eq("playerCode", FIRST_SUB)).unique();
      await ctx.db.delete("squadPlayers", place!._id);
      await ctx.db.insert("leagueEvents", { leagueId, at: Date.now(), by: ANN, event: { kind: "pickUndone", playerCode: FIRST_SUB, playerName: nameOf(FIRST_SUB), teamId: annsTeam, teamName: "Ann's" } });
    });

    expect(await lineupOf(annsTeam, NEXT)).toEqual(saved(FOUR_FOUR_TWO, NEXT));
  });

  test("a player who left before it stays out of it, though he is back since", async () => {
    await (await as(ANN)).save(FOUR_FOUR_TWO);
    const by = await commissioner();
    await by.release(FIRST_SUB);
    await passNextDeadline(t);
    await by.assign(FIRST_SUB, annsTeam);

    expect(await lineupOf(annsTeam, NEXT)).toEqual({
      ...saved(FOUR_FOUR_TWO, NEXT),
      bench: FOUR_FOUR_TWO.bench.filter((playerCode) => playerCode !== FIRST_SUB),
      leftSquad: [FIRST_SUB],
    });
  });

  test("a player who joined before it but after the lineup was saved sits at the end of its bench", async () => {
    await (await as(ANN)).save(FOUR_FOUR_TWO);
    const by = await commissioner();
    await by.assign(FREE_AGENT, annsTeam);
    await passNextDeadline(t);
    await by.release(FREE_AGENT);

    expect(await lineupOf(annsTeam, NEXT)).toEqual({ ...saved(FOUR_FOUR_TWO, NEXT), bench: [...FOUR_FOUR_TWO.bench, FREE_AGENT], joinedBench: [FREE_AGENT] });
  });

  describe("S05.25: men who joined after the save keep their bench order at the deadline, whoever leaves after it (#4794)", () => {
    const SECOND_SIGNING = 997;
    /** As a trade that went through leaves it (tradeReview.ts): his row now Bob's, and his trade filed. */
    const tradedToBob = (playerCode: number) =>
      t.run(async (ctx) => {
        const place = await ctx.db.query("squadPlayers").withIndex("by_leagueId_and_playerCode", (q) => q.eq("leagueId", leagueId).eq("playerCode", playerCode)).unique();
        await ctx.db.delete("squadPlayers", place!._id);
        await ctx.db.insert("squadPlayers", { leagueId, teamId: bobsTeam, playerCode });
        const event = { kind: "playerTraded", playerCode, playerName: nameOf(playerCode), teamId: bobsTeam, teamName: "Bob's", fromTeamId: annsTeam, fromTeamName: "Ann's" } as const;
        await ctx.db.insert("leagueEvents", { leagueId, at: Date.now(), by: ANN, event });
      });
    const leaves = {
      traded: tradedToBob,
      released: async (playerCode: number) => (await commissioner()).release(playerCode),
    };
    /** Ann's lineup in the begun gameweek, after two signings since her save and its deadline. */
    const lockedWithTwoSignings = async () => {
      await holdPlayers(t, [SECOND_SIGNING]);
      await (await as(ANN)).save(FOUR_FOUR_TWO);
      const by = await squadMoves(t, leagueId, COMMISSIONER, { minuteApart: true });
      await by.assign(FREE_AGENT, annsTeam);
      await by.assign(SECOND_SIGNING, annsTeam);
      await passNextDeadline(t);
      return lineupOf(annsTeam, NEXT);
    };

    test("the locked bench ends with them in the order they joined", async () => {
      expect(await lockedWithTwoSignings()).toEqual({
        ...saved(FOUR_FOUR_TWO, NEXT),
        bench: [...FOUR_FOUR_TWO.bench, FREE_AGENT, SECOND_SIGNING],
        joinedBench: [FREE_AGENT, SECOND_SIGNING],
      });
    });

    for (const [how, leave] of Object.entries(leaves)) {
      test(`the first ${how} after it leaves the bench as it was`, async () => {
        const locked = await lockedWithTwoSignings();
        await leave(FREE_AGENT);

        expect(await lineupOf(annsTeam, NEXT)).toEqual(locked);
      });

      test(`both ${how} after it, the later signing first, leave the bench as it was`, async () => {
        const locked = await lockedWithTwoSignings();
        await leave(SECOND_SIGNING);
        await leave(FREE_AGENT);
        expect(await lineupOf(annsTeam, NEXT)).toEqual(locked);
      });
    }

    test("both leaving, the first by trade and then the second released, leave the bench as it was", async () => {
      const locked = await lockedWithTwoSignings();
      await tradedToBob(FREE_AGENT);
      await leaves.released(SECOND_SIGNING);

      expect(await lineupOf(annsTeam, NEXT)).toEqual(locked);
    });

    test("one released and assigned back after it goes back to his place, not to the end", async () => {
      const locked = await lockedWithTwoSignings();
      const by = await commissioner();
      await by.release(FREE_AGENT);
      await by.assign(FREE_AGENT, annsTeam);

      expect(await lineupOf(annsTeam, NEXT)).toEqual(locked);
    });
  });

  test("a squad history that doesn't fit the squad throws, never a quiet guess", async () => {
    await (await as(ANN)).save(FOUR_FOUR_TWO);
    await passNextDeadline(t);
    await (await commissioner()).assign(FREE_AGENT, annsTeam);
    // His row taken away by hand, with no event saying so.
    await t.run(async (ctx) => {
      const row = await ctx.db.query("squadPlayers").filter((q) => q.eq(q.field("playerCode"), FREE_AGENT)).unique();
      if (row !== null) await ctx.db.delete("squadPlayers", row._id);
    });

    await expect(lineupOf(annsTeam, NEXT)).rejects.toThrow(`put player ${FREE_AGENT} on team ${annsTeam}, but he isn't in its squad after it`);
  });

  test("gameweeks sharing one read of the league's moves each undo only those since their own deadline (#1542)", async () => {
    await (await as(ANN)).save(FOUR_FOUR_TWO);
    await passNextDeadline(t);
    const by = await squadMoves(t, leagueId, COMMISSIONER, { minuteApart: true });
    await by.release(FIRST_SUB);
    // The gameweek after's deadline, recorded between the two moves.
    vi.setSystemTime(Date.now() + MINUTE_MS);
    const later = Date.now();
    await t.run((ctx) => ctx.db.insert("passedDeadlines", { leagueId, gameweek: NEXT + 1, deadline: later, recordedAt: later }));
    await by.assign(FREE_AGENT, annsTeam);

    const [shared, fresh] = await t.run(async (ctx) => {
      const earliest = (await passedDeadlineOf(ctx, leagueId, NEXT))!;
      const movesSinceOf = squadMovesFrom(ctx, leagueId, earliest);
      const read = (gameweek: number, sharing: boolean) =>
        lineupsInGameweek(ctx, leagueId, [annsTeam], gameweek, ...(sharing ? [movesSinceOf] : [])).then((lineups) => lineups.get(annsTeam)!);
      return [await Promise.all([read(NEXT, true), read(NEXT + 1, true)]), await Promise.all([read(NEXT, false), read(NEXT + 1, false)])];
    });
    expect(shared).toEqual(fresh);
    expect(shared[0]).toEqual(saved(FOUR_FOUR_TWO, NEXT));
    expect(shared[1]).toEqual({ ...saved(FOUR_FOUR_TWO, NEXT), bench: FOUR_FOUR_TWO.bench.filter((code) => code !== FIRST_SUB), leftSquad: [FIRST_SUB] });
  });

  test("a shared read asked for moves from before it began throws, never a short list", async () => {
    await expect(t.run(async (ctx) => (await squadMovesFrom(ctx, leagueId, 1000)(999)).length)).rejects.toThrow("were read from 1000, not from 999");
  });

  test(`more than ${SQUAD_MOVES_READ_MOST} moves of a kind since the deadline throws, never a cut`, async () => {
    await (await as(ANN)).save(FOUR_FOUR_TWO);
    await passNextDeadline(t);
    const event = { kind: "playerReleased" as const, playerCode: FREE_AGENT, playerName: nameOf(FREE_AGENT), teamId: bobsTeam, teamName: "Bob's" };
    await t.run(async (ctx) => {
      for (let n = 0; n <= SQUAD_MOVES_READ_MOST; n += 1) await ctx.db.insert("leagueEvents", { leagueId, at: Date.now(), by: COMMISSIONER, event });
    });

    await expect(lineupOf(annsTeam, NEXT)).rejects.toThrow(`more than ${SQUAD_MOVES_READ_MOST} playerReleased moves`);
  });
});
