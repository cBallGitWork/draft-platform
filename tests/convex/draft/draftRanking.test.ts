import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { draftRanking, RANKING_LINES_MOST, rankingRefusals } from "../../../convex/draft/draftRanking";
import { rankingProblems, writePlayersFile } from "../../../convex/draft/rankingFile";
import {
  ARSENAL,
  CHELSEA,
  PALMER,
  GONE,
  insertClubs,
  insertDroppedPlayer,
  insertPlayers,
  ODEGAARD,
  RICE,
  SAKA,
  UNHELD,
} from "../../support/convex/footballRows.harness";
import { ADMIN, actingAs } from "../../support/convex/leagues.harness";
import { SCOTTISH } from "../../support/convex/sportmonks.harness";
import { signInDeployment } from "../../support/convex/signIn.harness";
import { expectRefused, type TestConvex } from "../../support/convex/test.harness";

// The admin's ranking (spec/04, The queue and the ranking; #1093): one for the whole platform,
// stored only when every line is good, each upload replacing the last; a player who has left the
// game is skipped, never a bad line (Craig, 4 Nov 2026, on #1093). The file names each player by
// his Sportmonks id, not FPL's code (S04.8).

let t: TestConvex;

beforeEach(async () => {
  t = await signInDeployment();
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [SAKA, RICE, ODEGAARD]);
    await insertDroppedPlayer(ctx, GONE, Date.now());
  });
});

const upload = async (file: string) => (await actingAs(t, ADMIN)).mutation(api.draft.draftRanking.upload, { file });
const held = () => t.run((ctx) => draftRanking(ctx));

test("a good file is stored best first, and read back as the admin uploaded it", async () => {
  expect(await upload(`player,rank\n${RICE.playerId},7\n${SAKA.playerId},2\n${ODEGAARD.playerId},30`)).toEqual({ ok: true, ranked: 3, skipped: [] });

  const view = await (await actingAs(t, ADMIN)).query(api.draft.draftRanking.view, {});
  expect(view).toEqual({
    players: [
      { playerId: SAKA.playerId, rank: 2 },
      { playerId: RICE.playerId, rank: 7 },
      { playerId: ODEGAARD.playerId, rank: 30 },
    ],
    uploadedAt: Date.now(),
  });
});

test("with none uploaded, the read is null", async () => {
  expect(await (await actingAs(t, ADMIN)).query(api.draft.draftRanking.view, {})).toBeNull();
});

test("a new upload replaces the last, so there is one ranking", async () => {
  await upload(`${SAKA.playerId},1\n${RICE.playerId},2`);
  await upload(`${ODEGAARD.playerId},1`);

  expect((await held())?.players).toEqual([{ playerId: ODEGAARD.playerId, rank: 1 }]);
  expect(await t.run((ctx) => ctx.db.query("draftRanking").collect())).toHaveLength(1);
});

describe("a bad file", () => {
  test("every bad line is reported, an unknown player among them, and nothing is stored", async () => {
    await upload(`${SAKA.playerId},1`);

    const outcome = await upload(`${UNHELD},1\n${RICE.playerId},2\n${RICE.playerId},3\n${ODEGAARD.playerId},2\n${SAKA.playerId},x`);

    expect(outcome).toEqual({
      ok: false,
      problems: [
        { line: 1, words: rankingProblems.unknownPlayer(UNHELD) },
        { line: 3, words: rankingProblems.samePlayer(RICE.playerId, 2) },
        { line: 4, words: rankingProblems.sameRank(2, 2) },
        { line: 5, words: rankingProblems.badRank("x") },
      ],
    });
    expect((await held())?.players).toEqual([{ playerId: SAKA.playerId, rank: 1 }]);
  });

  test("S04.8: a file naming players by FPL's code, not Sportmonks' id, is refused, each line listed", async () => {
    const fplCode = (player: { playerId: number }) => player.playerId + 500_000;

    expect(await upload(`${fplCode(SAKA)},1\n${fplCode(RICE)},2`)).toEqual({
      ok: false,
      problems: [
        { line: 1, words: rankingProblems.unknownPlayer(fplCode(SAKA)) },
        { line: 2, words: rankingProblems.unknownPlayer(fplCode(RICE)) },
      ],
    });
    expect(await held()).toBeNull();
  });

  test("a file ranking no one is refused, and the ranking held stays", async () => {
    await upload(`${SAKA.playerId},1`);
    await expectRefused(upload("player,rank\n\n"), rankingRefusals.empty);
    expect((await held())?.players).toEqual([{ playerId: SAKA.playerId, rank: 1 }]);
  });

  test("a file ranking more than the most is refused whole", async () => {
    const lines = Array.from({ length: RANKING_LINES_MOST + 1 }, (_, index) => `${index + 1},${index + 1}`);
    await expectRefused(upload(lines.join("\n")), rankingRefusals.tooLong);
    expect(await held()).toBeNull();
  });
});

test("a player who has left the game is skipped and listed, and the rest is stored", async () => {
  expect(await upload(`${SAKA.playerId},1\n${GONE.playerId},2\n${RICE.playerId},3`)).toEqual({ ok: true, ranked: 2, skipped: [{ line: 2, player: GONE.playerId }] });
  expect((await held())?.players).toEqual([
    { playerId: SAKA.playerId, rank: 1 },
    { playerId: RICE.playerId, rank: 3 },
  ]);
});

test("a player now at another competition's club has left the league, so he is skipped and listed (S20.39)", async () => {
  await t.run(async (ctx) => {
    const rice = await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", RICE.playerId)).unique();
    await ctx.db.patch("players", rice!._id, { competition: SCOTTISH });
  });

  expect(await upload(`${SAKA.playerId},1\n${RICE.playerId},2`)).toEqual({ ok: true, ranked: 1, skipped: [{ line: 2, player: RICE.playerId }] });
});

describe("the file of every player (S04.40)", () => {
  const playersFile = async () => (await actingAs(t, ADMIN)).query(api.draft.draftRanking.players, {});

  test("S04.40: lists every player in the league now with his name and club, by club then name, one who has left out", async () => {
    await t.run(async (ctx) => {
      await insertClubs(ctx, [CHELSEA]);
      await insertPlayers(ctx, [PALMER]);
    });

    expect(await playersFile()).toEqual([
      { player: SAKA.playerId, name: SAKA.fullName, club: ARSENAL.name },
      { player: RICE.playerId, name: RICE.fullName, club: ARSENAL.name },
      { player: ODEGAARD.playerId, name: ODEGAARD.fullName, club: ARSENAL.name },
      { player: PALMER.playerId, name: PALMER.fullName, club: CHELSEA.name },
    ]);
  });

  test("S04.40: uploads as it is with the ranks typed in, a player with none left out", async () => {
    const riceLine = `${RICE.playerId},${RICE.fullName},${ARSENAL.name},`;
    const typed = writePlayersFile(await playersFile()).replace(riceLine, `${riceLine}1`);

    expect(await upload(typed)).toEqual({ ok: true, ranked: 1, skipped: [] });
    expect((await held())?.players).toEqual([{ playerId: RICE.playerId, rank: 1 }]);
  });
});
