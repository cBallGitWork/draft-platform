import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import { TICKER_MOST, TOP_ROWS, WHOLE_TABLE_MOST } from "../../../convex/home/glance";
import { refusals } from "../../../convex/shared/leagueAccess";
import { MINUTE_MS } from "../../../convex/shared/time";
import { changeRules, holdGameweeks, TOTAL_POINTS } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { ADMIN, actingAs, addManagers, COMMISSIONER, CO_COMMISSIONER, managersNamed, OUTSIDER, type TestConvex, ANN, BOB, CAT, freshLeague } from "../../support/convex/leagues.harness";
import { ARSENAL, RICE, SAKA, insertClubs, insertPlayerRows } from "../../support/convex/footballRows.harness";
import { squadMoves } from "../../support/convex/lineupSquad.harness";
import { leagueHomeOf } from "../../support/convex/screenReads.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// League home's first slice (#387; spec/12, League home): this gameweek's head-to-heads, the table
// (whole up to WHOLE_TABLE_MOST teams, else the top TOP_ROWS and the reader's row) with each team's
// form, the latest squad moves from the league's events, and the commissioner's latest letter.

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ maxTeams: 20 }));
});

const read = async (email = ANN) => leagueHomeOf(await actingAs(t, email), leagueId, Date.now());

describe("who may read it", () => {
  beforeEach(() => addManagers(t, leagueId, [ANN, BOB]));

  test.each([ANN, COMMISSIONER, ADMIN])("%s, with a part in the league or the admin, may", async (email) => {
    expect((await read(email))?.teams).toBe(2);
  });

  test("anyone else is refused", async () => {
    await expectRefused(read(OUTSIDER), refusals.notInLeague);
  });

  test("a league with no rules fails loudly, never shows an empty home (#147)", async () => {
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("leagueRules").collect()) await ctx.db.delete("leagueRules", row._id);
    });
    await expect(read()).rejects.toThrow("has no rules");
  });
});

describe("the glance", () => {
  test("before any gameweek has begun, it shows the first's head-to-heads, the same as the table's fixtures", async () => {
    await holdGameweeks(t, { next: 1 });
    await addManagers(t, leagueId, [ANN, BOB, CAT]);
    const home = (await read())!;
    const fixtures = (await (await actingAs(t, ANN)).query(api.table.leagueTable.ofLeague, { leagueId }))!.gameweeks[0];

    // The table's carry each opponent's id too, for the commissioner's fixture swap.
    const withoutOpponentIds = fixtures.fixtures.map(({ opponentId: _, ...fixture }) => fixture);
    expect(home.thisGameweek).toEqual({ gameweek: fixtures.gameweek, fixtures: withoutOpponentIds, byes: fixtures.byes });
    expect(home.thisGameweek?.fixtures.every((fixture) => fixture.points === null)).toBe(true);
  });

  test("once gameweeks have begun, it shows the latest begun", async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
    await holdGameweeks(t, { next: 9 });
    expect((await read())?.thisGameweek?.gameweek).toBe(8);
  });

  test(`up to ${WHOLE_TABLE_MOST} teams, the whole table, the reader's row marked, every form empty while nothing is scored`, async () => {
    const managers = managersNamed(WHOLE_TABLE_MOST);
    await addManagers(t, leagueId, managers);
    const home = (await read(managers[WHOLE_TABLE_MOST - 1]))!;

    expect(home.table.map((row) => row.position)).toEqual(Array.from({ length: WHOLE_TABLE_MOST }, (_, i) => i + 1));
    expect(home.table.filter((row) => row.mine).map((row) => row.teamName)).toEqual([teamNumbered(WHOLE_TABLE_MOST)]);
    expect(home.table.every((row) => row.form.length === 0 && row.played === 0)).toBe(true);
  });

  test(`past ${WHOLE_TABLE_MOST} teams, the top ${TOP_ROWS} and the reader's row, at its place in the whole table`, async () => {
    const managers = managersNamed(WHOLE_TABLE_MOST + 2);
    await addManagers(t, leagueId, managers);
    // All level on nothing, the first team made, first in the draft order, is bottom (S03.16).
    const home = (await read(managers[0]))!;

    expect(home.teams).toBe(WHOLE_TABLE_MOST + 2);
    expect(home.table.map((row) => row.position)).toEqual([1, 2, 3, 4, 5, WHOLE_TABLE_MOST + 2]);
    expect(home.table.at(-1)).toMatchObject({ mine: true, teamName: teamNumbered(1) });
  });

  test(`past ${WHOLE_TABLE_MOST} teams, a commissioner running no team sees the top ${TOP_ROWS} alone`, async () => {
    await addManagers(t, leagueId, managersNamed(WHOLE_TABLE_MOST + 1));
    const home = (await read(COMMISSIONER))!;
    expect(home.table).toHaveLength(TOP_ROWS);
    expect(home.table.some((row) => row.mine)).toBe(false);
  });

  test("in total points there are no head-to-heads, and no form", async () => {
    await addManagers(t, leagueId, [ANN, BOB]);
    await changeRules(t, leagueId, TOTAL_POINTS);
    // A change takes effect from the next gameweek; with none begun, that is the first.
    const home = (await read())!;
    expect(home.format).toBe("totalPoints");
    expect(home.thisGameweek).toBeNull();
    expect(home.table.map((row) => row.form)).toEqual([[], []]);
  });
});

describe("the latest claims, drops and trades", () => {
  let teams: Id<"teams">[];
  beforeEach(async () => {
    teams = await addManagers(t, leagueId, [ANN, BOB]);
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL]);
      await insertPlayerRows(ctx, [SAKA, RICE]);
    });
  });

  const commissioner = () => squadMoves(t, leagueId, COMMISSIONER);

  test("lists each squad move, newest first, with the team he left on a move, and no other event", async () => {
    const commish = await commissioner();
    await commish.assign(SAKA.playerId, teams[0]);
    vi.advanceTimersByTime(MINUTE_MS);
    await commish.move(SAKA.playerId, teams[1]);
    vi.advanceTimersByTime(MINUTE_MS);
    await commish.release(SAKA.playerId);

    expect((await read())?.squadMoves).toMatchObject([
      { kind: "playerReleased", playerName: "Saka", teamName: teamNumbered(2), fromTeamName: null },
      { kind: "playerMoved", playerName: "Saka", teamName: teamNumbered(2), fromTeamName: teamNumbered(1) },
      { kind: "playerAssigned", playerName: "Saka", teamName: teamNumbered(1), fromTeamName: null },
    ]);
  });

  test("of two moves filed at the same instant, lists them in the order the Transactions tab does: the later filed first (#630)", async () => {
    const commish = await commissioner();
    await commish.assign(SAKA.playerId, teams[0]);
    await commish.release(SAKA.playerId);

    const ticker = (await read())!.squadMoves;
    const transactions = (await (await actingAs(t, ANN)).query(api.squads.teamTransactions.ofMyTeam, { leagueId })).transactions;
    expect(new Set(ticker.map((move) => move.at)).size).toBe(1);
    expect(ticker.map((move) => move.kind)).toEqual(["playerReleased", "playerAssigned"]);
    expect(transactions.map((move) => move.kind)).toEqual(["released", "assigned"]);
  });

  test(`lists the latest ${TICKER_MOST} of them, of every kind`, async () => {
    const commish = await commissioner();
    for (let round = 0; round < TICKER_MOST; round += 1) {
      await commish.assign(RICE.playerId, teams[0]);
      vi.advanceTimersByTime(MINUTE_MS);
      await commish.release(RICE.playerId);
      vi.advanceTimersByTime(MINUTE_MS);
    }
    const moves = (await read())!.squadMoves;
    expect(moves.map((move) => move.kind)).toEqual(["playerReleased", "playerAssigned", "playerReleased", "playerAssigned", "playerReleased"]);
    expect(moves.map((move) => move.at)).toEqual(moves.map((move) => move.at).toSorted((one, other) => other - one));
  });

  test("lists a trade that went through as one line with both its sides, never its players' moves (#1491)", async () => {
    const gives = { players: [{ playerId: SAKA.playerId, playerName: "Saka" }], picks: [] };
    const gets = { players: [{ playerId: RICE.playerId, playerName: "Rice" }], picks: [] };
    await t.run(async (ctx) => {
      const filed = (event: Doc<"leagueEvents">["event"]) => ctx.db.insert("leagueEvents", { leagueId, at: Date.now(), by: BOB, event });
      await filed({ kind: "tradeMade", fromTeamId: teams[0], fromTeamName: teamNumbered(1), toTeamId: teams[1], toTeamName: teamNumbered(2), gives, gets });
      await filed({ kind: "playerTraded", playerId: SAKA.playerId, playerName: "Saka", teamId: teams[1], teamName: teamNumbered(2), fromTeamId: teams[0], fromTeamName: teamNumbered(1) });
      await filed({ kind: "playerTraded", playerId: RICE.playerId, playerName: "Rice", teamId: teams[0], teamName: teamNumbered(1), fromTeamId: teams[1], fromTeamName: teamNumbered(2) });
    });

    expect((await read())!.squadMoves).toEqual([{ at: Date.now(), gameweek: null, kind: "tradeMade", fromTeamName: teamNumbered(1), toTeamName: teamNumbered(2), gives, gets }]);
  });
});

describe("the commissioner's letter", () => {
  beforeEach(() => addManagers(t, leagueId, [ANN]));
  const write = async (email: string, subject: string) =>
    (await actingAs(t, email)).mutation(api.mail.mail.writeToLeague, { leagueId, subject, body: `${subject} body` });

  test("none is pinned before the first", async () => {
    expect((await read())?.pinnedLetter).toBeNull();
  });

  test("the latest is pinned until a newer one, from the commissioner or the co-commissioner", async () => {
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    await write(COMMISSIONER, "Draft night");
    expect((await read())?.pinnedLetter).toMatchObject({ subject: "Draft night", body: "Draft night body" });

    vi.advanceTimersByTime(MINUTE_MS);
    await write(CO_COMMISSIONER, "Kick-off");
    expect((await read())?.pinnedLetter).toMatchObject({ subject: "Kick-off", at: Date.now() });
  });

  test("S16.11: a manager's Home holds no writer's email, from the commissioner or the co-commissioner", async () => {
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    await write(COMMISSIONER, "Draft night");
    expect((await read())?.pinnedLetter).toEqual({ at: Date.now(), subject: "Draft night", body: "Draft night body" });

    vi.advanceTimersByTime(MINUTE_MS);
    await write(CO_COMMISSIONER, "Kick-off");
    const home = await read();
    expect(home?.pinnedLetter).toEqual({ at: Date.now(), subject: "Kick-off", body: "Kick-off body" });
    expect(JSON.stringify(home)).not.toContain(COMMISSIONER);
    expect(JSON.stringify(home)).not.toContain(CO_COMMISSIONER);
  });
});
