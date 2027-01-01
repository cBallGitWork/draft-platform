import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { NEWS_PAGE, type LeagueNews } from "../../../convex/home/leagueNews";
import type { LeagueEvent } from "../../../convex/schema";
import { refusals } from "../../../convex/shared/leagueAccess";
import { expectRefused } from "../../support/convex/test.harness";
import { actingAs, addManagers, COMMISSIONER, CO_COMMISSIONER, OUTSIDER, type TestConvex, ANN, BOB, CAT, freshLeague } from "../../support/convex/leagues.harness";
import { ARSENAL, insertClubs, insertPlayers, SAKA as SAKA_ROW } from "../../support/convex/footballRows.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { WEEK_MS } from "../../../convex/shared/time";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// League home's News tab (#1356; docs/design/approved/home/, The News tab): every team's completed
// moves, newest first, paged, with Team and Kind filters, from the league's squad events.

const SAKA = { playerCode: 1001, playerName: "Saka" };
const RICE = { playerCode: 1002, playerName: "Rice" };

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: { teamId: Id<"teams">; teamName: string }[];
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ maxTeams: 20 }));
  const ids = await addManagers(t, leagueId, [ANN, BOB, CAT]);
  teams = ids.map((teamId, i) => ({ teamId, teamName: teamNumbered(i + 1) }));
});

type Asked = { before?: LeagueNews["older"]; teamId?: Id<"teams"> | null; kind?: LeagueNews["moves"][number]["kind"] | null };
const read = async ({ before = null, teamId = null, kind = null }: Asked = {}, email = ANN) =>
  (await actingAs(t, email)).query(api.home.leagueNews.ofLeague, { leagueId, before, teamId, kind });

/** Files the event at `at`, as the league's squad changes file theirs. */
const file = (at: number, event: LeagueEvent, by = ANN) => t.run((ctx) => ctx.db.insert("leagueEvents", { leagueId, at, by, event }));
const onTeam = (team: number, player = SAKA) => ({ ...player, teamId: teams[team].teamId, teamName: teams[team].teamName });

/** Each move's kind, team, who joined, who left and where from; a trade's sides and other team. */
const summary = (news: LeagueNews) =>
  news.moves.map((move) =>
    move.kind === "tradeMade"
      ? { kind: move.kind, teamName: move.teamName, gets: move.gets, gives: move.gives, otherTeamName: move.otherTeamName }
      : { kind: move.kind, teamName: move.teamName, joined: move.joined?.playerName ?? null, left: move.left?.playerName ?? null, fromTeamName: move.fromTeamName },
  );

test("anyone without a part in the league is refused", async () => {
  await expectRefused(read({}, OUTSIDER), refusals.notInLeague);
});

test("the commissioner reads it too, with the league's teams for the Team filter and his letter pinned", async () => {
  await (await actingAs(t, COMMISSIONER)).mutation(api.mail.mail.writeToLeague, { leagueId, subject: "Christmas break", body: "GW17 to GW19 are off" });
  const news = await read({}, COMMISSIONER);
  expect(news.teams).toEqual(teams);
  expect(news.pinnedLetter?.subject).toBe("Christmas break");
});

test("S16.11: a manager's News holds no writer's email, from the commissioner or the co-commissioner, only the latest letter", async () => {
  const commissioner = await actingAs(t, COMMISSIONER);
  await commissioner.mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
  await commissioner.mutation(api.mail.mail.writeToLeague, { leagueId, subject: "Draft night", body: "Thursday" });
  expect(Object.keys((await read()).pinnedLetter!).sort()).toEqual(["at", "body", "subject"]);

  await (await actingAs(t, CO_COMMISSIONER)).mutation(api.mail.mail.writeToLeague, { leagueId, subject: "Kick-off", body: "Saturday" });
  const news = await read();
  expect(news.pinnedLetter).toMatchObject({ subject: "Kick-off", body: "Saturday" });
  expect(Object.keys(news.pinnedLetter!).sort()).toEqual(["at", "body", "subject"]);
  expect(JSON.stringify(news)).not.toContain(COMMISSIONER);
  expect(JSON.stringify(news)).not.toContain(CO_COMMISSIONER);
});

describe("the moves", () => {
  test("lists every kind of squad move, newest first, and no other event", async () => {
    await file(1, { kind: "playerAssigned", ...onTeam(0) });
    await file(2, { kind: "playerMoved", ...onTeam(1), fromTeamId: teams[0].teamId, fromTeamName: teams[0].teamName }, COMMISSIONER);
    await file(3, { kind: "teamRenamed", teamId: teams[2].teamId, from: teamNumbered(3), to: "Team Three" });
    await file(4, { kind: "playerReleased", ...onTeam(1) }, COMMISSIONER);
    await file(5, { kind: "playerPickedUp", ...onTeam(2, RICE), dropped: null });
    await file(6, { kind: "playerDropped", ...onTeam(2, RICE), toWaivers: true });

    const news = await read();
    expect(summary(news)).toEqual([
      { kind: "playerDropped", teamName: teamNumbered(3), joined: null, left: "Rice", fromTeamName: null },
      { kind: "playerPickedUp", teamName: teamNumbered(3), joined: "Rice", left: null, fromTeamName: null },
      { kind: "playerReleased", teamName: teamNumbered(2), joined: null, left: "Saka", fromTeamName: null },
      { kind: "playerMoved", teamName: teamNumbered(2), joined: "Saka", left: null, fromTeamName: teamNumbered(1) },
      { kind: "playerAssigned", teamName: teamNumbered(1), joined: "Saka", left: null, fromTeamName: null },
    ]);
    expect(news.moves[0]).toMatchObject({ toWaivers: true });
    expect(news.older).toBeNull();
  });

  test("a claim names the player dropped for it, whose drop has no row of its own", async () => {
    // As a waiver run files them: the drop first, then the claim, at the same instant.
    await file(7, { kind: "playerDropped", ...onTeam(0, RICE), toWaivers: false });
    await file(7, { kind: "playerClaimed", ...onTeam(0), dropped: { ...RICE, toWaivers: false } });

    const news = await read();
    expect(summary(news)).toEqual([{ kind: "playerClaimed", teamName: teamNumbered(1), joined: "Saka", left: "Rice", fromTeamName: null }]);
    expect(news.moves[0]).toMatchObject({ toWaivers: false });
  });

  test("the Team filter finds a move by either team, and the Kind filter only its kind", async () => {
    await file(1, { kind: "playerAssigned", ...onTeam(0) });
    await file(2, { kind: "playerMoved", ...onTeam(1), fromTeamId: teams[0].teamId, fromTeamName: teams[0].teamName });
    await file(3, { kind: "playerAssigned", ...onTeam(2, RICE) });

    expect(summary(await read({ teamId: teams[0].teamId })).map((move) => move.kind)).toEqual(["playerMoved", "playerAssigned"]);
    expect(summary(await read({ teamId: teams[2].teamId })).map((move) => move.joined)).toEqual(["Rice"]);
    expect(summary(await read({ kind: "playerAssigned" })).map((move) => move.joined)).toEqual(["Rice", "Saka"]);
    expect((await read({ teamId: teams[1].teamId, kind: "playerAssigned" })).moves).toEqual([]);
  });

  test("S12.5: an undone draft pick is its own move, who left, found by its kind and not as a release (#4518)", async () => {
    await file(1, { kind: "playerDrafted", ...onTeam(1) });
    await file(2, { kind: "pickUndone", ...onTeam(1) });
    await file(3, { kind: "playerReleased", ...onTeam(2, RICE) }, COMMISSIONER);

    expect(summary(await read({ kind: "pickUndone" }))).toEqual([{ kind: "pickUndone", teamName: teamNumbered(2), joined: null, left: "Saka", fromTeamName: null }]);
    expect(summary(await read({ kind: "playerReleased" })).map((move) => move.left)).toEqual(["Rice"]);
  });

  test("a trade that went through is one row, never its players' moves, found by either team and by its kind (#1491)", async () => {
    const gives = { players: [SAKA], picks: [] };
    const gets = { players: [RICE], picks: [{ round: 2, teamId: teams[1].teamId, teamName: teams[1].teamName }] };
    const between = { fromTeamId: teams[0].teamId, fromTeamName: teams[0].teamName, toTeamId: teams[1].teamId, toTeamName: teams[1].teamName };
    await file(4, { kind: "tradeMade", ...between, gives, gets });
    await file(4, { kind: "playerTraded", ...onTeam(1), fromTeamId: teams[0].teamId, fromTeamName: teams[0].teamName });
    await file(4, { kind: "playerTraded", ...onTeam(0, RICE), fromTeamId: teams[1].teamId, fromTeamName: teams[1].teamName });

    // No football data is held, so neither man has a position or a club to show.
    const shown = <Side extends { players: (typeof SAKA)[] }>(side: Side) => ({ ...side, players: side.players.map((player) => ({ ...player, position: null, club: null })) });
    const row = { kind: "tradeMade", teamName: teamNumbered(1), gets: shown(gets), gives: shown(gives), otherTeamName: teamNumbered(2) };
    expect(summary(await read())).toEqual([row]);
    expect(summary(await read({ teamId: teams[1].teamId }))).toEqual([row]);
    expect(summary(await read({ kind: "tradeMade" }))).toEqual([row]);
    expect((await read({ teamId: teams[2].teamId })).moves).toEqual([]);
  });
});

describe("what each move carries", () => {
  test("its players' positions and clubs", async () => {
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL]);
      await insertPlayers(ctx, [SAKA_ROW]);
    });
    await file(1, { kind: "playerClaimed", ...onTeam(0), dropped: { ...RICE, toWaivers: false } });
    expect((await read()).moves[0]).toMatchObject({
      joined: { ...SAKA, position: "W", club: { code: ARSENAL.code, shortName: ARSENAL.shortName } },
      left: { ...RICE, position: null, club: null },
    });
  });

  test("the gameweek whose deadline was next when it was made, none with no gameweeks held", async () => {
    const now = Date.now();
    await file(now, { kind: "playerAssigned", ...onTeam(0) });
    expect((await read()).moves[0].gameweek).toBeNull();
    await holdGameweeks(t, { next: 9 });
    await file(now - WEEK_MS, { kind: "playerReleased", ...onTeam(0) });
    expect((await read()).moves.map(({ gameweek }) => gameweek)).toEqual([9, 8]);
  });

  test("S15.3: whether the man who left by a drop had left the Premier League by then", async () => {
    await file(1, { kind: "playerDropped", ...onTeam(1, RICE), toWaivers: true, gone: true });
    await file(2, { kind: "playerClaimed", ...onTeam(0), dropped: { ...RICE, toWaivers: true, gone: true } });
    await file(3, { kind: "playerPickedUp", ...onTeam(2), dropped: { ...RICE, toWaivers: true } });
    await file(4, { kind: "playerDropped", ...onTeam(2, SAKA), toWaivers: true });
    expect((await read()).moves.map((move) => move.kind !== "tradeMade" && [move.kind, move.gone])).toEqual([
      ["playerDropped", false],
      ["playerPickedUp", false],
      ["playerClaimed", true],
      ["playerDropped", true],
    ]);
  });
});

describe("paging", () => {
  test(`a page holds ${NEWS_PAGE}, and Older moves reads the rest, none twice and none missed`, async () => {
    for (let at = 1; at <= NEWS_PAGE + 5; at += 1) await file(at, { kind: "playerAssigned", ...onTeam(0) });

    const first = await read();
    expect(first.moves.map((move) => move.at)).toEqual(Array.from({ length: NEWS_PAGE }, (_, i) => NEWS_PAGE + 5 - i));
    const second = await read({ before: first.older });
    expect(second.moves.map((move) => move.at)).toEqual([5, 4, 3, 2, 1]);
    expect(second.older).toBeNull();
  });

  test("moves at the same instant either side of a page's end are each shown once", async () => {
    for (let i = 0; i < NEWS_PAGE + 3; i += 1) await file(9, { kind: "playerAssigned", ...onTeam(i % 3) });

    const first = await read();
    const second = await read({ before: first.older });
    expect(first.moves).toHaveLength(NEWS_PAGE);
    expect(second.moves).toHaveLength(3);
    expect(new Set([...first.moves, ...second.moves].map((move) => move.filed)).size).toBe(NEWS_PAGE + 3);
  });

  test("a claim ending a page keeps its drop off the next", async () => {
    for (let at = 20; at < 20 + NEWS_PAGE - 1; at += 1) await file(at, { kind: "playerAssigned", ...onTeam(1) });
    await file(10, { kind: "playerDropped", ...onTeam(0, RICE), toWaivers: true });
    await file(10, { kind: "playerClaimed", ...onTeam(0), dropped: { ...RICE, toWaivers: true } });
    await file(5, { kind: "playerReleased", ...onTeam(2) });

    const first = await read();
    expect(first.moves.at(-1)?.kind).toBe("playerClaimed");
    expect(summary(await read({ before: first.older })).map((move) => move.kind)).toEqual(["playerReleased"]);
  });

  test("with Drop picked, every drop is listed once, a waiver run's too, wherever the page breaks (#4853)", async () => {
    // One waiver run of more bids won than a page holds, each with a drop, filed as a run files them
    // (the drop, then the claim, at one instant), with plain drops either side of it.
    const bids = NEWS_PAGE + 4;
    const dropped = (i: number) => ({ playerCode: 2000 + i, playerName: `Dropped ${i}` });
    await file(30, { kind: "playerDropped", ...onTeam(1, dropped(100)), toWaivers: true });
    for (let i = 0; i < bids; i += 1) {
      await file(20, { kind: "playerDropped", ...onTeam(i % 3, dropped(i)), toWaivers: true });
      await file(20, { kind: "playerClaimed", ...onTeam(i % 3, { playerCode: 3000 + i, playerName: `Claimed ${i}` }), dropped: { ...dropped(i), toWaivers: true } });
    }
    await file(10, { kind: "playerDropped", ...onTeam(0, dropped(101)), toWaivers: true });

    /** Every page's moves, from the newest, pressing Older moves until it goes. */
    const everyPage = async (asked: Asked) => {
      const moves: ReturnType<typeof summary> = [];
      let before: LeagueNews["older"] = null;
      do {
        const page = await read({ ...asked, before });
        moves.push(...summary(page));
        before = page.older;
      } while (before !== null);
      return moves;
    };
    const leftIn = (moves: ReturnType<typeof summary>) => moves.filter((move) => move.kind === "playerDropped").map((move) => ("left" in move ? move.left : null));
    const dropsOf = async (teamId: Id<"teams"> | null) => leftIn(await everyPage({ teamId, kind: "playerDropped" })).toSorted();
    const teamOf = (i: number) => (i === 100 ? 1 : i === 101 ? 0 : i % 3);
    const droppedBy = (team: number | null) =>
      [100, ...Array.from({ length: bids }, (_, i) => i), 101].filter((i) => team === null || teamOf(i) === team).map((i) => dropped(i).playerName);
    expect(await dropsOf(null)).toEqual(droppedBy(null).toSorted());
    expect(await dropsOf(teams[0].teamId)).toEqual(droppedBy(0).toSorted());

    // The unfiltered list still names each bid's drop on the bid's row only.
    const all = await everyPage({});
    expect(leftIn(all)).toEqual([dropped(100).playerName, dropped(101).playerName]);
    expect(all.filter((move) => move.kind === "playerClaimed")).toHaveLength(bids);
  });
});
