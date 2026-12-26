import { beforeEach, expect, test } from "vitest";
import type { MutationCtx } from "../../../convex/_generated/server";
import { notPlayingOf } from "../../../convex/scouting/notPlaying";
import { WEEK_MS } from "../../../convex/shared/time";
import type { TestConvex } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, COVENTRY, ODEGAARD, PALMER, RICE, SAKA, completeRecord, insertClubs, insertGameweekStarts, insertLockedStatus, insertPlayers, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { scoutingLeague } from "../../support/convex/scouting.harness";

// Who isn't playing (spec/05 `S05.83`, which Best XI reads too, `S05.82`; Craig, 24 Dec 2026, on
// #3794): no minutes in his club's last three finished gameweeks, a gameweek his club didn't play in
// not counting, and nobody tagged before his club has played three.

const FIRST_KICKOFF = Date.parse("2026-08-15T14:00:00Z");
const COVENTRY_MAN: HeldPlayer = { playerId: 1005, name: "Simms", fullName: "Ellis Simms", clubId: COVENTRY.clubId, positions: ["ST"] };

/** Each gameweek's one match, home and away: Arsenal blank in gameweek 4, Coventry's only one. */
const SIDES: Record<number, [number, number]> = {
  1: [ARSENAL.clubId, CHELSEA.clubId],
  2: [ARSENAL.clubId, CHELSEA.clubId],
  3: [CHELSEA.clubId, ARSENAL.clubId],
  4: [CHELSEA.clubId, COVENTRY.clubId],
  5: [ARSENAL.clubId, CHELSEA.clubId],
};

let t: TestConvex;
beforeEach(async () => {
  ({ t } = await scoutingLeague([SAKA, RICE, ODEGAARD, PALMER]));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [COVENTRY]);
    await insertPlayers(ctx, [COVENTRY_MAN]);
  });
});

/** Gameweeks 1 to `last` played and read at full time, each man's minutes in the gameweeks given. */
const playedTo = (last: number, minutesIn: Record<number, number[]>) =>
  t.run(async (ctx: MutationCtx) => {
    for (let gameweek = 1; gameweek <= last; gameweek++) {
      const [homeClubId, awayClubId] = SIDES[gameweek];
      await ctx.db.insert("fixtures", { fixtureId: gameweek, gameweek, homeClubId, awayClubId, kickoff: FIRST_KICKOFF + (gameweek - 1) * WEEK_MS });
      await insertLockedStatus(ctx, gameweek, FIRST_KICKOFF);
    }
    await insertGameweekStarts(ctx, FIRST_KICKOFF + (last - 1) * WEEK_MS);
    for (const [code, gameweeks] of Object.entries(minutesIn)) {
      for (const gameweek of gameweeks) await ctx.db.insert("playerMatchStats", completeRecord(Number(code), gameweek, { minutes: 90 }));
    }
  });

const notPlaying = () => t.run(async (ctx) => [...(await notPlayingOf(ctx, [SAKA.playerId, RICE.playerId, ODEGAARD.playerId, PALMER.playerId, COVENTRY_MAN.playerId]))].toSorted());

test("S05.83: a man with no minutes in his club's last three finished gameweeks isn't playing, a blank gameweek of his club's not counted", async () => {
  // Arsenal's last three are 5, 3 and 2, as they didn't play in 4: Saka's 2 counts, Rice's 1 doesn't.
  await playedTo(5, { [SAKA.playerId]: [2], [RICE.playerId]: [1], [PALMER.playerId]: [5] });
  await t.run((ctx) => ctx.db.insert("playerMatchStats", completeRecord(ODEGAARD.playerId, 5, {}, { started: false, played: false })));
  expect(await notPlaying()).toEqual([RICE.playerId, ODEGAARD.playerId].toSorted());
});

test("S05.83: before his club has played three in the season, nobody is tagged", async () => {
  await playedTo(2, {});
  expect(await notPlaying()).toEqual([]);
});

test("S05.83: a man whose club has played fewer than three by now isn't tagged, while the rest are judged", async () => {
  // Coventry have played once by gameweek 5; Arsenal and Chelsea's men played nothing.
  await playedTo(5, {});
  expect(await notPlaying()).toEqual([SAKA.playerId, RICE.playerId, ODEGAARD.playerId, PALMER.playerId].toSorted());
});
