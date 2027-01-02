import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PICK_GAP_MS } from "../../../convex/draft/draftClock";
import { pickRefusals } from "../../../convex/draft/draftPicks";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { squadAt, squadMovesSince } from "../../../convex/squads/squadPlace";
import { squadRefusals } from "../../../convex/squads/squads";
import { refusals } from "../../../convex/shared/leagueAccess";
import { ARSENAL, CHELSEA, GONE, insertClubs, insertDroppedPlayer, insertPlayers, UNHELD, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { changeEveryRules, holdGameweeks, NO_AREA_MINIMUMS } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { draftSteps, FIRST_PICK_MS } from "../../support/convex/draft.harness";
import { ADMIN, COMMISSIONER, eventsIn, type TestConvex, ANN, BOB, CAT, freshLeague } from "../../support/convex/leagues.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// Making a pick (spec/04, The picks; #1090): the manager on the clock picks a legal player, who
// joins his squad; a pick out of turn or breaking the squad's rules is refused; the turn runs the
// snake, and the draft is over once the last pick is made. A drafted player who leaves the Premier
// League keeps his place, shown gone.

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];

/** A player named for his code, at `club` in `position`: a central midfielder at Arsenal unless said. */
const player = (code: number, club = ARSENAL, position: HeldPlayer["positions"][number] = "CM"): HeldPlayer => ({
  playerId: code,
  name: `Player ${code}`,
  fullName: `Player ${code}`,
  clubId: club.clubId,
  positions: [position],
});
const ARSENAL_MIDS = [101, 102, 103, 104, 105, 106].map((code) => player(code));
const CHELSEA_MID = player(201, CHELSEA);
const KEEPERS = [301, 302, 303].map((code) => player(code, CHELSEA, "GK"));
const [K1, K2, K3] = KEEPERS.map(({ playerId }) => playerId);
const [A1, A2, A3, A4, A5, A6] = ARSENAL_MIDS.map(({ playerId }) => playerId);

/** The league's squad rules become these, squads of 2 players unless said: the rules in force. */
const setSquadRules = (squad: Partial<LeagueRules["squad"]>) =>
  changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { size: { minimum: 1, maximum: 2 }, minimumByArea: null, maxPerClub: null, ...squad } }));

const { as, read, start, pass, pickFor, commissionerUndo, pickAndWait: pick } = draftSteps(() => ({ t, leagueId }));
const squadsNow = async () =>
  (await (await as(COMMISSIONER)).query(api.squads.squads.squads, { leagueId })).map(({ teamId, players }) => ({ teamId, players: players.map(({ playerId, gone }) => ({ playerId, gone })) }));

beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB, CAT], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [...ARSENAL_MIDS, CHELSEA_MID, ...KEEPERS]);
    await insertDroppedPlayer(ctx, GONE, 0);
  });
  await setSquadRules({});
});

describe("a full draft", () => {
  test("runs the snake, each pick joining the picker's squad, and is over after the last", async () => {
    await start();
    const picks: [string, number, Id<"teams">][] = [
      [ANN, A1, teams[0]],
      [BOB, A2, teams[1]],
      [CAT, A3, teams[2]],
      [CAT, A4, teams[2]],
      [BOB, A5, teams[1]],
      [ANN, A6, teams[0]],
    ];
    for (const [index, [email, code, teamId]] of picks.entries()) {
      expect(await read()).toMatchObject({ status: "live", picksMade: index, onTheClock: { pick: index + 1, round: index < 3 ? 1 : 2, teamId } });
      await pick(email, code);
    }

    expect(await read()).toMatchObject({ status: "over", picksMade: 6, rounds: 2 });
    expect(await squadsNow()).toEqual([
      { teamId: teams[0], players: [{ playerId: A1, gone: false }, { playerId: A6, gone: false }] },
      { teamId: teams[1], players: [{ playerId: A2, gone: false }, { playerId: A5, gone: false }] },
      { teamId: teams[2], players: [{ playerId: A3, gone: false }, { playerId: A4, gone: false }] },
    ]);
    await expectRefused(pick(ANN, CHELSEA_MID.playerId), pickRefusals.over);
  });

  test("saves each team's lineup as its picks left it once the last pick is made, so a later squad change only joins the bench (#1040)", async () => {
    const lineupRows = () => t.run((ctx) => ctx.db.query("lineups").collect());
    // A season to come, so there is a gameweek for the lineups to be saved from (#1618).
    await holdGameweeks(t, { next: 1 });
    await start();
    const picks = [[ANN, A1], [BOB, A2], [CAT, A3], [CAT, A4], [BOB, A5]] as const;
    for (const [email, code] of picks) await pick(email, code);
    // Until the end, each team's lineup is still its first, picked again with each pick.
    expect((await lineupRows()).map(({ teamId, firstLineup }) => ({ teamId, firstLineup }))).toEqual(teams.map((teamId) => ({ teamId, firstLineup: true })));
    await pick(ANN, A6);

    const saved = await lineupRows();
    expect(saved.map(({ teamId, firstLineup }) => ({ teamId, firstLineup }))).toEqual(teams.map((teamId) => ({ teamId, firstLineup: undefined })));
    const anns = saved.find((row) => row.teamId === teams[0])!;
    expect([...anns.starters.map(({ playerId }) => playerId), ...anns.bench].sort()).toEqual([A1, A6]);
    // A player assigned since joins the end of the bench: the saved lineup isn't picked again.
    await (await as(COMMISSIONER)).mutation(api.squads.squads.assign, { leagueId, playerId: CHELSEA_MID.playerId, teamId: teams[0] });
    expect((await lineupRows()).find((row) => row.teamId === teams[0])).toEqual(anns);
  });

  test("files each pick as the player joining the team, by its manager", async () => {
    await start();
    await pick(ANN, A1);

    expect((await eventsIn(t, leagueId)).filter(({ kind }) => kind === "playerDrafted")).toEqual([
      { by: ANN, kind: "playerDrafted", playerId: A1, playerName: "Player 101", teamId: teams[0], teamName: teamNumbered(1) },
    ]);
  });

  test("reads as drafted in the league's news and the team's signings, even one the commissioner made for it, and only his assignment as his", async () => {
    await start();
    await pick(ANN, A1);
    await pickFor(teams[1], A2);
    await pass(PICK_GAP_MS);
    for (const [email, code] of [[CAT, A3], [CAT, A4], [BOB, A5], [ANN, A6]] as const) await pick(email, code);
    await (await as(COMMISSIONER)).mutation(api.squads.squads.assign, { leagueId, playerId: CHELSEA_MID.playerId, teamId: teams[1] });

    const bob = await as(BOB);
    const newsOf = async (kind: "playerDrafted" | "playerAssigned") =>
      (await bob.query(api.home.leagueNews.ofLeague, { leagueId, before: null, teamId: null, kind })).moves.map((move) => move.kind !== "tradeMade" && move.joined?.playerId);
    expect(await newsOf("playerDrafted")).toEqual([A6, A5, A4, A3, A2, A1]);
    expect(await newsOf("playerAssigned")).toEqual([CHELSEA_MID.playerId]);
    const { squadMoves } = (await bob.query(api.home.leagueHome.ofLeague, { leagueId, gameweek: null }))!;
    expect(squadMoves.slice(0, 2).map(({ kind }) => kind)).toEqual(["playerAssigned", "playerDrafted"]);
    const { transactions } = await bob.query(api.squads.teamTransactions.ofMyTeam, { leagueId });
    expect(transactions.map((move) => move.kind !== "traded" && [move.kind, move.playerId])).toEqual([
      ["assigned", CHELSEA_MID.playerId],
      ["drafted", A5],
      ["drafted", A2],
    ]);
  });

  test("counts as joining in the squads' history, so a squad before its picks is read without them, an undone one too", async () => {
    await start();
    const before = Date.now();
    await pick(ANN, A1);
    await pickFor(teams[1], A2);
    await commissionerUndo();
    await pickFor(teams[1], A3);

    const squadsBefore = await t.run(async (ctx) => {
      const moves = await squadMovesSince(ctx, leagueId, before);
      return Promise.all(teams.map((teamId) => squadAt(ctx, teamId, moves)));
    });
    expect(squadsBefore).toEqual([[], [], []]);
  });
});

describe("a pick is refused", () => {
  test("before the draft starts", async () => {
    await expectRefused(pick(ANN, A1), pickRefusals.notStarted);
  });

  test("out of turn, naming the team on the clock, and nothing is written", async () => {
    await start();
    await expectRefused(pick(BOB, A1), pickRefusals.notYourTurn(teamNumbered(1)));
    expect(await read()).toMatchObject({ picksMade: 0 });
    expect((await squadsNow()).flatMap(({ players }) => players)).toEqual([]);
  });

  test("to anyone who runs no team in the league", async () => {
    await start();
    await expectRefused(pick(COMMISSIONER, A1), refusals.runsNoTeam);
  });

  test("for a player already drafted", async () => {
    await start();
    await pick(ANN, A1);
    await expectRefused(pick(BOB, A1), pickRefusals.taken("Player 101", teamNumbered(1)));
  });

  test("for a player who has left the Premier League, or none at all", async () => {
    await start();
    await expectRefused(pick(ANN, GONE.playerId), squadRefusals.playerGone(GONE.name));
    await expectRefused(pick(ANN, UNHELD), refusals.noPlayer);
  });

  test("past the league's most players from one club", async () => {
    await setSquadRules({ maxPerClub: 1 });
    await start();
    for (const [email, code] of [[ANN, A1], [BOB, A2], [CAT, A3], [CAT, CHELSEA_MID.playerId]] as const) await pick(email, code);
    await pick(BOB, K1);

    await expectRefused(pick(ANN, A4), pickRefusals.breaksSquadRules("Player 104"));
  });

  test("when it would leave too few picks to reach an area's minimum, while the area itself is open", async () => {
    await setSquadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } });
    await start();
    for (const [email, code] of [[ANN, A1], [BOB, A2], [CAT, K1], [CAT, A3], [BOB, K2]] as const) await pick(email, code);

    await expectRefused(pick(ANN, A6), pickRefusals.breaksSquadRules("Player 106"));
    await pick(ANN, K3);
    expect(await read()).toMatchObject({ status: "over" });
  });

  test("by the picks the team holds, not the round: a team with two picks in round 1 makes its last there, and the other its first in round 2", async () => {
    await setSquadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } });
    // Ann's round-2 pick is Cat's, and Cat's round-1 pick is Ann's: Ann picks 1st and 3rd, Cat 4th and 6th.
    await start();
    await t.run(async (ctx) => {
      const draft = (await ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId)).unique())!;
      await ctx.db.patch("drafts", draft._id, {
        tradedPicks: [
          { round: 2, teamId: teams[0], ownerId: teams[2] },
          { round: 1, teamId: teams[2], ownerId: teams[0] },
        ],
      });
    });
    await pick(ANN, A1);
    await pick(BOB, A2);

    await expectRefused(pick(ANN, A3), pickRefusals.breaksSquadRules("Player 103"));
    await pick(ANN, K1);
    await pick(CAT, A3);
    await pick(BOB, K2);
    await pick(CAT, K3);
    expect(await read()).toMatchObject({ status: "over" });
  });

  test("when it would leave no legal finish from the players still undrafted", async () => {
    // Every keeper left plays for Chelsea: Ann at Chelsea's maximum could never pick one.
    await setSquadRules({ maxPerClub: 1, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } });
    await start();

    await expectRefused(pick(ANN, CHELSEA_MID.playerId), pickRefusals.breaksSquadRules("Player 201"));
    await pick(ANN, A1);
  });
});

describe("a player another team needs (S04.35)", () => {
  /** Squads of 3, a keeper each, and three keepers for the three teams. */
  const spareKeeperTaken = async () => {
    await setSquadRules({ size: { minimum: 1, maximum: 3 }, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } });
    await start();
    for (const [email, code] of [[ANN, K1], [BOB, A1], [CAT, A2], [CAT, A3], [BOB, A4]] as const) await pick(email, code);
  };

  test("S04.35: is refused to a manager and to the commissioner picking for him, saying why", async () => {
    await spareKeeperTaken();
    await expectRefused(pick(ANN, K2), pickRefusals.leavesOthersShort(`Player ${K2}`));
    await expectRefused(pickFor(teams[0], K2), pickRefusals.leavesOthersShort(`Player ${K2}`));
    for (const [email, code] of [[ANN, A5], [ANN, A6], [BOB, K2], [CAT, K3]] as const) await pick(email, code);
    expect(await read()).toMatchObject({ status: "over" });
  });

  test("S04.35: is refused to a manager still short somewhere else himself, whose own need is counted once", async () => {
    const [D1, D2, D3] = [401, 402, 403];
    await t.run((ctx) => insertPlayers(ctx, [D1, D2, D3].map((code) => player(code, ARSENAL, "CB"))));
    await setSquadRules({ size: { minimum: 1, maximum: 4 }, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1, defence: 1 } });
    await start();
    for (const [email, code] of [[ANN, D1], [BOB, A1], [CAT, A2], [CAT, A3], [BOB, A4]] as const) await pick(email, code);

    // Three keepers for three teams and two defenders for Bob and Cat: Ann can take her keeper, never a second defender.
    await expectRefused(pick(ANN, D2), pickRefusals.leavesOthersShort(`Player ${D2}`));
    await pick(ANN, K1);
  });

  test("S04.35: is passed over by auto-pick, though he tops the queue", async () => {
    await spareKeeperTaken();
    await t.run((ctx) => ctx.db.insert("draftLists", { leagueId, teamId: teams[0], queue: [K2, A5], doNotDraft: [] }));
    await pass(FIRST_PICK_MS);
    expect((await squadsNow())[0].players.map(({ playerId }) => playerId).sort()).toEqual([A5, K1]);
  });
});

test("picks follow the squad rules the draft started under, not a change made since", async () => {
  await start();
  await setSquadRules({ maxPerClub: 1 });
  for (const [email, code] of [[ANN, A1], [BOB, A2], [CAT, A3], [CAT, A4]] as const) await pick(email, code);

  expect((await squadsNow())[2]).toEqual({ teamId: teams[2], players: [{ playerId: A3, gone: false }, { playerId: A4, gone: false }] });
});

describe("a drafted player who loses a position mid-draft (#1484)", () => {
  /** A defender who also plays central midfield, at Arsenal, and two who only defend, at Chelsea. */
  const DEFENDER: HeldPlayer = { ...player(401), positions: ["CB", "CM"] };
  const [D2, D3] = [402, 403].map((code) => player(code, CHELSEA, "CB"));
  const removeCentreBack = async () =>
    (await as(ADMIN)).mutation(api.positions.playerPositions.removePosition, { playerId: DEFENDER.playerId, position: "CB" });

  beforeEach(async () => {
    await t.run((ctx) => insertPlayers(ctx, [DEFENDER, D2, D3]));
    await setSquadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1, defence: 1 } });
    await start();
  });

  test("still counts at the positions he had when drafted, so his team's last pick is never left with none legal", async () => {
    await pick(ANN, DEFENDER.playerId);
    await removeCentreBack();
    for (const [email, code] of [[BOB, K1], [CAT, K2], [CAT, D2.playerId], [BOB, D3.playerId]] as const) await pick(email, code);

    await expectRefused(pick(ANN, A3), pickRefusals.breaksSquadRules("Player 103"));
    await pick(ANN, K3);
    expect(await read()).toMatchObject({ status: "over" });
  });

  test("keeps them on his pick", async () => {
    await pick(ANN, DEFENDER.playerId);
    await removeCentreBack();

    const held = await t.run(async (ctx) => (await ctx.db.query("draftPicks").collect()).map(({ playerId, positions }) => ({ playerId, positions })));
    expect(held).toEqual([{ playerId: DEFENDER.playerId, positions: ["CB", "CM"] }]);
  });
});

describe("the commissioner's assign, move and release", () => {
  const commissioner = () => as(COMMISSIONER);
  const assign = async (playerId: number, teamId: Id<"teams">) => (await commissioner()).mutation(api.squads.squads.assign, { leagueId, playerId, teamId });
  const move = async (playerId: number, teamId: Id<"teams">) => (await commissioner()).mutation(api.squads.squads.move, { leagueId, playerId, teamId });
  const release = async (playerId: number) => (await commissioner()).mutation(api.squads.squads.release, { leagueId, playerId });

  test("are refused while the draft is live, and nothing is written", async () => {
    await start();
    await pick(ANN, A1);

    await expectRefused(assign(A2, teams[1]), squadRefusals.draftLive);
    await expectRefused(move(A1, teams[1]), squadRefusals.draftLive);
    await expectRefused(release(A1), squadRefusals.draftLive);
    expect((await squadsNow()).flatMap(({ players }) => players)).toEqual([{ playerId: A1, gone: false }]);
  });

  test("work again once the draft is over", async () => {
    await start();
    for (const [email, code] of [[ANN, A1], [BOB, A2], [CAT, A3], [CAT, A4], [BOB, A5], [ANN, A6]] as const) await pick(email, code);

    await release(A1);
    await move(A2, teams[0]);
    await assign(A1, teams[1]);
    expect((await squadsNow()).map(({ players }) => players.map(({ playerId }) => playerId).sort())).toEqual([[A2, A6], [A1, A5], [A3, A4]]);
  });
});

test("a drafted player who leaves the Premier League keeps his place, shown gone", async () => {
  await start();
  await pick(ANN, A1);
  await t.run(async (ctx) => {
    const row = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", A1)).unique())!;
    await ctx.db.patch("players", row._id, { droppedAt: Date.now() });
  });

  expect((await squadsNow())[0]).toEqual({ teamId: teams[0], players: [{ playerId: A1, gone: true }] });
});
