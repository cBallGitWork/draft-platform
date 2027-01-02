// Warning a manager when one of his players is losing a position (#23; spec/06, When positions
// change), as Craig answered on #23 (5 Nov 2026): a Mail letter to whoever owns him in each league,
// one when he is flagged and one when he loses it, each naming the position and the gameweek it
// counts from; the admin's removal by hand sends the same; and he stays in his slot.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { pickFirstLineupAgain, lineupInGameweek } from "../../../convex/lineup/lineups";
import { lineNow } from "../../../convex/positions/playerLines";
import { FIRST_THRESHOLDS } from "../../../convex/positions/positionChanges";
import { lineLetter, MOST_WARNINGS_A_TEAM, positionLetter } from "../../../convex/positions/positionWarnings";
import type { Start } from "../../../convex/positions/positions";
import { lostPlayerName } from "../../../convex/football/clubs/players";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DAY_MS, HOUR_MS, WEEK_MS } from "../../../convex/shared/time";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { deletes, undoes } from "../../support/convex/leagueDeletion.harness";
import { addManager, addManagers, adminCreatesLeague, COMMISSIONER, TEST_LEAGUE_TEAMS, type TestConvex, ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";
import { asAdmin, startsWaitForApproval } from "../../support/convex/positionsSync.harness";
import { CENTRE_BACK, HOLDING, movedToFullBack, played, RIGHT_BACK, startsFrom, times } from "../../support/convex/positionStarts.harness";
import { elapse, pendingJobs } from "../../support/convex/test.harness";
import { NEXT } from "../../support/convex/lineupSquad.harness";

const BARNES = { playerId: 1, name: "Barnes", fullName: "Harvey Barnes", clubId: 4 };

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ before: (t) => holdGameweeks(t, { next: NEXT }) }));
  annsTeam = await addManager(t, leagueId, ANN);
  await t.run(async (ctx) => {
    await ctx.db.insert("clubs", { clubId: BARNES.clubId, name: "Newcastle", shortName: "NEW" });
    await ctx.db.insert("players", BARNES);
  });
});

/** Barnes on `teamId`, CB and FB approved, having started `starts`. */
async function barnesOn(teamId: Id<"teams">, starts: Start[]) {
  await t.run(async (ctx) => {
    const team = (await ctx.db.get("teams", teamId))!;
    await ctx.db.insert("squadPlayers", { leagueId: team.leagueId, teamId, playerId: BARNES.playerId });
  });
  await barnesPlays(starts);
}

/** Barnes, CB and FB approved, having started `starts`, unless he has a positions row already. */
const barnesPlays = (starts: Start[]) =>
  t.run(async (ctx) => {
    const row = await ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", BARNES.playerId)).unique();
    if (row === null) await ctx.db.insert("playerPositions", { playerId: BARNES.playerId, starts, approved: ["CB", "FB"], set: [], removed: [] });
  });

const barnesStarted = (starts: Start[]) =>
  t.run(async (ctx) => {
    const row = await ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", BARNES.playerId)).unique();
    await ctx.db.patch("playerPositions", row!._id, { starts });
  });

/** A good positions sync recorded now, as the sync records one, and the warnings it schedules run:
 *  it warns of what changed. */
async function syncRecorded() {
  await recordSync();
  await elapse(t, 0);
}

/** A good positions sync recorded now, its warnings left waiting. */
const recordSync = () =>
  t.mutation(internal.football.feed.sportmonksPositionsSync.record, {
    competition: PREMIER_LEAGUE,
    trigger: "manual",
    ranAt: Date.now(),
    outcome: {
      ok: true,
      matchesRead: 0,
      matchesLeft: 0,
      startsAdded: 0,
      labelsReceived: 0,
      labelsChanged: 0,
      unknownFormations: [],
      unknownLabels: [],
    },
  });

/** Each letter to `email` about Barnes's positions, oldest first, as subject, body and league: not
 *  the league's letters of his moves. The letters name him `name`. */
const lettersTo = (email: string, name = BARNES.name) =>
  t.run(async (ctx) =>
    (await ctx.db.query("letters").withIndex("by_to_and_at", (q) => q.eq("to", email)).collect())
      .filter(({ subject }) => [`${name} may lose `, `${name} has lost `].some((start) => subject.startsWith(start)))
      .map(({ subject, body, leagueId: from }) => ({ subject, body, leagueId: from })),
  );

const flagged = (startsElsewhere: number, fromGameweek = NEXT, playerName = BARNES.name) =>
  positionLetter({ step: "flagged", playerName, position: "CB", fromGameweek, startsElsewhere, removeAfter: 6 });
const lost = (fromGameweek = NEXT) => positionLetter({ step: "lost", playerName: "Barnes", position: "CB", fromGameweek, removeAfter: 6 });

describe("the letters", () => {
  test("name the player, the position and the gameweek it counts from", () => {
    expect(flagged(3)).toEqual({
      subject: "Barnes may lose CB",
      body: "From gameweek 9, Barnes is flagged at CB: his last 3 starts in a row were elsewhere. After 6 in a row he loses CB; a start there keeps it.",
    });
    expect(lost()).toEqual({
      subject: "Barnes has lost CB",
      body:
        "From gameweek 9, Barnes no longer plays CB: he has started 6 matches in a row elsewhere. " + // one-home-ok: pins the letter word for word
        "He stays where he stands in your line-up until you move him, and the line-up check shows him out of position.",
    });
    expect(positionLetter({ step: "takenByAdmin", playerName: "Barnes", position: "CB", fromGameweek: 9 }).body).toBe(
      "The admin took CB away from Barnes, from gameweek 9. He stays where he stands in your line-up until you move him, and the line-up check shows him out of position.",
    );
  });
});

describe("a run elsewhere", () => {
  test("flagged after 3 sends his manager a letter, once however many syncs follow", async () => {
    await barnesOn(annsTeam, movedToFullBack(3));

    await syncRecorded();
    await syncRecorded();

    expect(await lettersTo(ANN)).toEqual([{ ...flagged(3), leagueId }]);
  });

  test("names a man the football data has lost as a letter does, never in a screen's error words (#1758)", async () => {
    await barnesOn(annsTeam, movedToFullBack(3));
    await t.run(async (ctx) => ctx.db.delete("players", (await ctx.db.query("players").first())!._id));

    await syncRecorded();

    const lostName = lostPlayerName(BARNES.playerId);
    expect(await lettersTo(ANN, lostName)).toEqual([{ ...flagged(3, NEXT, lostName), leagueId }]);
    expect(flagged(3, NEXT, lostName).subject).toBe("Player 1 may lose CB");
  });

  test("lost after 6 sends a second letter, and a start back at the position lets both be told again", async () => {
    await barnesOn(annsTeam, movedToFullBack(4));
    await syncRecorded();
    await barnesStarted(movedToFullBack(6));
    await syncRecorded();
    expect((await lettersTo(ANN)).map(({ subject }) => subject)).toEqual(["Barnes may lose CB", "Barnes has lost CB"]);

    await barnesStarted(played(...times(CENTRE_BACK, 5), ...times(RIGHT_BACK, 6), CENTRE_BACK));
    await syncRecorded();
    await barnesStarted(played(...times(CENTRE_BACK, 5), ...times(RIGHT_BACK, 6), CENTRE_BACK, ...times(RIGHT_BACK, 3)));
    await syncRecorded();

    expect((await lettersTo(ANN)).map(({ subject }) => subject)).toEqual(["Barnes may lose CB", "Barnes has lost CB", "Barnes may lose CB"]);
  });

  test("is told to whoever owns him in each league, and to nobody for a free agent or a team with no manager", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Other League");
    const [bobsTeam] = await addManagers(t, otherLeague, [BOB]);
    const thirdLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Third League");
    const managerless = await t.run((ctx) => ctx.db.insert("teams", { leagueId: thirdLeague, number: 1, name: "Vacated" }));
    await barnesOn(annsTeam, movedToFullBack(3));
    await barnesOn(bobsTeam, movedToFullBack(3));
    await barnesOn(managerless, movedToFullBack(3));

    await syncRecorded();

    expect(await lettersTo(ANN)).toEqual([{ ...flagged(3), leagueId }]);
    expect(await lettersTo(BOB)).toEqual([{ ...flagged(3), leagueId: otherLeague }]);
  });

  test("a manager who takes over a team with no manager is told what already stands", async () => {
    const managerless = await t.run((ctx) => ctx.db.insert("teams", { leagueId, number: 2, name: "Vacated" }));
    await barnesOn(managerless, movedToFullBack(3));
    await syncRecorded();
    await t.run((ctx) => ctx.db.patch("teams", managerless, { managerEmail: BOB }));

    await syncRecorded();

    expect(await lettersTo(BOB)).toEqual([{ ...flagged(3), leagueId }]);
  });

  test("the admin tuning the thresholds warns of what they flag", async () => {
    await barnesOn(annsTeam, movedToFullBack(2));
    await syncRecorded();
    expect(await lettersTo(ANN)).toEqual([]);

    await (await asAdmin(t)).mutation(api.positions.positionSettings.setChangeThresholds, { flagAfter: 2, removeAfter: 4 });
    await elapse(t, 0);

    expect(await lettersTo(ANN)).toEqual([{ ...positionLetter({ step: "flagged", playerName: "Barnes", position: "CB", fromGameweek: NEXT, startsElsewhere: 2, removeAfter: 4 }), leagueId }]);
  });
});

describe("each league warned in a step of its own (#1545)", () => {
  test("the sync keeps its log row and schedules one warning a league, which tell once they run", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Other League");
    await barnesOn(annsTeam, movedToFullBack(3));

    await recordSync();

    expect(await t.run((ctx) => ctx.db.query("sportmonksPositionsSyncs").collect())).toHaveLength(1);
    const jobs = await pendingJobs(t, internal.positions.positionWarnings.warnLeagueSoon);
    expect(jobs.map(({ args }) => args[0])).toEqual([{ leagueId }, { leagueId: otherLeague }]);
    expect(await lettersTo(ANN)).toEqual([]);

    await elapse(t, 0);
    expect(await lettersTo(ANN)).toEqual([{ ...flagged(3), leagueId }]);
  });

  test("a league deleted before its warning runs tells nothing", async () => {
    await barnesOn(annsTeam, movedToFullBack(3));
    await recordSync();
    await t.run(async (ctx) => ctx.db.delete("leagues", leagueId));

    await elapse(t, 0);

    expect(await lettersTo(ANN)).toEqual([]);
  });

  test("in a league being deleted, which he can't see, his manager is told only once the deletion is undone", async () => {
    await barnesOn(annsTeam, movedToFullBack(3));
    await deletes(t, COMMISSIONER, leagueId);
    await syncRecorded();
    expect(await lettersTo(ANN)).toEqual([]);

    await undoes(t, COMMISSIONER, leagueId);
    await syncRecorded();
    expect(await lettersTo(ANN)).toEqual([{ ...flagged(3), leagueId }]);
  });

  test("a team holding more warnings than any squad can throws rather than tell its manager twice (#1761)", async () => {
    await barnesOn(annsTeam, movedToFullBack(3));
    await t.run(async (ctx) => {
      for (let n = 0; n <= MOST_WARNINGS_A_TEAM; n++) {
        await ctx.db.insert("positionWarnings", { teamId: annsTeam, playerId: BARNES.playerId + 1 + n, position: "ST", step: "flagged" });
      }
    });

    await expect(t.mutation(internal.positions.positionWarnings.warnLeagueSoon, { leagueId })).rejects.toThrow(
      `more than ${MOST_WARNINGS_A_TEAM} position warnings`,
    );
    expect(await lettersTo(ANN)).toEqual([]);
  });
});

describe("only between gameweeks", () => {
  test("starts since the league's last deadline warn of nothing until the next has passed, and count from the gameweek after it", async () => {
    // Centre back and full back in turn long ago, then three more at full back since gameweek 8's
    // deadline, a day and a half ago (holdGameweeks: gameweek 9's falls in six days, less the
    // league's 15 minutes).
    const sinceLastDeadline = Date.now() - 12 * HOUR_MS;
    const inTurn = [CENTRE_BACK, RIGHT_BACK, CENTRE_BACK, RIGHT_BACK, CENTRE_BACK, RIGHT_BACK];
    await barnesOn(annsTeam, [...played(...inTurn), ...startsFrom(sinceLastDeadline / DAY_MS, ...times(RIGHT_BACK, 3))]);

    await syncRecorded();
    expect(await lettersTo(ANN)).toEqual([]);

    vi.setSystemTime(Date.now() + WEEK_MS);
    await syncRecorded();

    expect(await lettersTo(ANN)).toEqual([{ ...flagged(4, NEXT + 1), leagueId }]);
  });
});

describe("the admin removing a position by hand", () => {
  test("sends his manager the same warning, and he keeps his slot in the lineup", async () => {
    await barnesOn(annsTeam, played(...times(CENTRE_BACK, 5)));
    await t.run((ctx) => pickFirstLineupAgain(ctx, leagueId, annsTeam));
    const before = await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, NEXT));
    expect(before.starters.map(({ playerId }) => playerId)).toContain(BARNES.playerId);

    await (await asAdmin(t)).mutation(api.positions.playerPositions.removePosition, { playerId: BARNES.playerId, position: "CB" });
    await elapse(t, 0);

    expect(await lettersTo(ANN)).toEqual([{ ...positionLetter({ step: "takenByAdmin", playerName: "Barnes", position: "CB", fromGameweek: NEXT }), leagueId }]);
    expect(await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, NEXT))).toEqual(before);
  });

  test("tells nobody in a league being deleted, which they can't see", async () => {
    await barnesOn(annsTeam, played(...times(CENTRE_BACK, 5)));
    await deletes(t, COMMISSIONER, leagueId);
    await (await asAdmin(t)).mutation(api.positions.playerPositions.removePosition, { playerId: BARNES.playerId, position: "CB" });
    await elapse(t, 0);
    expect(await lettersTo(ANN)).toEqual([]);
  });

  test("tells nobody when he didn't hold it", async () => {
    await barnesOn(annsTeam, played(...times(CENTRE_BACK, 5)));

    await (await asAdmin(t)).mutation(api.positions.playerPositions.removePosition, { playerId: BARNES.playerId, position: "ST" });
    await elapse(t, 0);

    expect(await lettersTo(ANN)).toEqual([]);
  });

});

describe("the admin approving a player", () => {
  test("S06.12 tells his manager nothing of a position a run elsewhere had taken before it ever counted", async () => {
    await barnesOn(annsTeam, movedToFullBack(6));
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("playerPositions").first())!;
      await ctx.db.patch("playerPositions", row._id, { approved: [], plLabel: "Right Full Back" });
    });
    await startsWaitForApproval(t);
    const admin = await asAdmin(t);
    expect((await admin.query(api.positions.playerPositions.queue, {})).waiting.map(({ proposals }) => proposals.map((each) => each.position))).toEqual([["FB"]]);

    await admin.mutation(api.positions.playerPositions.approvePlayer, { playerId: BARNES.playerId });
    await elapse(t, 0);

    expect(await lettersTo(ANN)).toEqual([]);
    expect(await t.run(async (ctx) => (await ctx.db.query("playerPositions").first())!.approved)).toEqual(["FB"]);
  });
});

describe("a player joining a team (#1615; Craig, 11 Nov 2026: no letter for what stood before he joined)", () => {
  test("tells his new manager nothing of a position he had already lost", async () => {
    await barnesPlays(movedToFullBack(6));

    await (await asAdmin(t)).mutation(api.squads.squads.assign, { leagueId, playerId: BARNES.playerId, teamId: annsTeam });
    await syncRecorded();

    expect(await lettersTo(ANN)).toEqual([]);
  });

  test("moved to another team, tells its manager nothing his last owner was told", async () => {
    const bobsTeam = await addManager(t, leagueId, BOB);
    await barnesOn(annsTeam, movedToFullBack(3));
    await syncRecorded();

    await (await asAdmin(t)).mutation(api.squads.squads.move, { leagueId, playerId: BARNES.playerId, teamId: bobsTeam });
    await syncRecorded();

    expect(await lettersTo(BOB)).toEqual([]);
  });

  test("tells his new manager of a step that comes after he joined", async () => {
    await barnesPlays(movedToFullBack(3));
    await (await asAdmin(t)).mutation(api.squads.squads.assign, { leagueId, playerId: BARNES.playerId, teamId: annsTeam });
    await syncRecorded();
    expect(await lettersTo(ANN)).toEqual([]);

    await barnesStarted(movedToFullBack(6));
    await syncRecorded();

    expect(await lettersTo(ANN)).toEqual([{ ...lost(), leagueId }]);
  });
});

describe("S22.6 a classic league's lines", () => {
  /** Every letter to `email` about Barnes, of his line or his positions, oldest first, by subject. */
  const barnesLettersTo = (email: string) =>
    t.run(async (ctx) =>
      (await ctx.db.query("letters").withIndex("by_to_and_at", (q) => q.eq("to", email)).collect())
        .map(({ subject }) => subject)
        .filter((subject) => subject.startsWith(BARNES.name)),
    );
  const fromDefence = (count: number) => played(...times(CENTRE_BACK, 10), ...times(HOLDING, count));

  let bobsTeam: Id<"teams">;
  beforeEach(async () => {
    const classicLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Classic League", true);
    bobsTeam = await addManager(t, classicLeague, BOB);
  });

  test("S22.6 a run of 3 in another line warns a classic league's manager, 6 tells him he has moved, each once; no other league's", async () => {
    await barnesOn(annsTeam, fromDefence(3));
    await barnesOn(bobsTeam, fromDefence(3));
    await syncRecorded();
    await syncRecorded();
    expect(await barnesLettersTo(BOB)).toEqual(["Barnes may move to CM"]);

    await barnesStarted(fromDefence(6));
    await syncRecorded();

    expect(await barnesLettersTo(BOB)).toEqual(["Barnes may move to CM", "Barnes has moved to CM"]);
    expect(await barnesLettersTo(ANN)).toEqual(["Barnes may lose CB", "Barnes has lost CB"]);
  });

  test("S22.22 a DEF who moves from CB to FB is DEF throughout, so his manager hears nothing", async () => {
    await barnesOn(bobsTeam, movedToFullBack(3));
    await syncRecorded();
    await barnesStarted(movedToFullBack(6));
    await syncRecorded();

    expect(await barnesLettersTo(BOB)).toEqual([]);
  });

  test("S22.22 the admin taking a position from him tells a classic manager nothing, and any other's as ever", async () => {
    await barnesOn(annsTeam, played(...times(CENTRE_BACK, 5)));
    await barnesOn(bobsTeam, played(...times(CENTRE_BACK, 5)));

    await (await asAdmin(t)).mutation(api.positions.playerPositions.removePosition, { playerId: BARNES.playerId, position: "CB" });
    await elapse(t, 0);

    expect(await barnesLettersTo(BOB)).toEqual([]);
    expect(await barnesLettersTo(ANN)).toEqual(["Barnes has lost CB"]);
  });

  test("S22.6 the letters name the lines, the gameweek and the thresholds", () => {
    const news = { playerName: "Barnes", line: "CM", from: "DEF", fromGameweek: 9, removeAfter: 6 } as const;
    expect(lineLetter({ ...news, step: "lineFlagged", startsThere: 3 })).toEqual({
      subject: "Barnes may move to CM",
      body: "From gameweek 9, Barnes is flagged to move from DEF to CM: his last 3 starts in a row were at CM. After 6 in a row he moves there; a start at DEF keeps him at DEF.",
    });
    expect(lineLetter({ ...news, step: "lineMoved" })).toEqual({
      subject: "Barnes has moved to CM",
      body: "From gameweek 9, Barnes plays CM, not DEF: he has started 6 matches in a row there. He stays where he stands in your line-up until you move him.",
    });
  });

  test("S22.7 the admin's line stands over his starts, so no run warns of a move, and clearing it hands him back to them", async () => {
    const admin = await asAdmin(t);
    await barnesOn(bobsTeam, fromDefence(3));
    await syncRecorded();
    await admin.mutation(api.positions.playerLines.setLine, { playerId: BARNES.playerId, line: "FWD" });
    await elapse(t, 0);
    const how = { thresholds: FIRST_THRESHOLDS, judgedBefore: null, approveMode: "proposals" } as const;
    expect(await t.run((ctx) => lineNow(ctx, BARNES.playerId, how))).toMatchObject({ line: "FWD", source: "admin" });
    await syncRecorded();
    expect(await barnesLettersTo(BOB)).toEqual(["Barnes may move to CM", "Barnes has moved to FWD"]);

    await admin.mutation(api.positions.playerLines.setLine, { playerId: BARNES.playerId, line: null });
    await elapse(t, 0);

    expect(await barnesLettersTo(BOB)).toEqual(["Barnes may move to CM", "Barnes has moved to FWD", "Barnes has moved to DEF", "Barnes may move to CM"]);
  });

  test("S22.29 the admin moving his line sends the same warning, once, naming the admin", async () => {
    await barnesOn(bobsTeam, played(...times(CENTRE_BACK, 5)));
    await syncRecorded();
    await (await asAdmin(t)).mutation(api.positions.playerLines.setLine, { playerId: BARNES.playerId, line: "CM" });
    await elapse(t, 0);
    await syncRecorded();

    expect(await barnesLettersTo(BOB)).toEqual(["Barnes has moved to CM"]);
    expect(lineLetter({ step: "lineChanged", byAdmin: true, playerName: "Barnes", line: "CM", from: "DEF", fromGameweek: 9, removeAfter: 6 }).body).toBe(
      "The admin moved Barnes from DEF to CM, from gameweek 9. He stays where he stands in your line-up until you move him.",
    );
  });

  test("S22.29 his first three starts taking over his line from Sportmonks' label send the same warning; a run sends one letter, not two", async () => {
    await t.run(async (ctx) => {
      const team = (await ctx.db.get("teams", bobsTeam))!;
      await ctx.db.insert("squadPlayers", { leagueId: team.leagueId, teamId: bobsTeam, playerId: BARNES.playerId });
      await ctx.db.insert("playerPositions", { playerId: BARNES.playerId, starts: [], approved: [], set: [], removed: [], plLabel: "Midfielder" });
    });
    await syncRecorded();
    await barnesStarted(played(...times(CENTRE_BACK, 3)));
    await syncRecorded();
    expect(await barnesLettersTo(BOB)).toEqual(["Barnes has moved to DEF"]);
    expect(lineLetter({ step: "lineChanged", byAdmin: false, playerName: "Barnes", line: "DEF", from: "CM", fromGameweek: 9, removeAfter: 6 }).body).toBe(
      "From gameweek 9, Barnes plays DEF, not CM: his starts now put him there. He stays where he stands in your line-up until you move him.",
    );

    await barnesStarted(played(...times(CENTRE_BACK, 3), ...times(HOLDING, 6)));
    await syncRecorded();

    expect(await barnesLettersTo(BOB)).toEqual(["Barnes has moved to DEF", "Barnes has moved to CM"]);
  });
});
