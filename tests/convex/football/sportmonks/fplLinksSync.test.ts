// The links to FPL's codes stored (#1421): the link run after the Premier League's read, its counts,
// the admin's list of what is unlinked (a man only once he has played; Craig, 12 Nov 2026: "Once
// he plays", or once a past season's squad holds him, S14.38) and the admin's link by hand, which stands (S14.16). The linking itself:
// fplLinks.test.ts.

import { expect, test } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { SPORTMONKS_STAT_IDS } from "../../../../convex/football/sportmonks/sportmonksStats";
import { bothFeedsHeld, pastMatchesHeld } from "../../../support/convex/sportmonks.harness";
import { freshConvex, type TestConvex } from "../../../support/convex/test.harness";
import { CLUB_CODE, PLAYER_CODE } from "../../../support/recorded/fpl.payloads";
import { SM_PL } from "../../../support/recorded/sportmonks.payloads";

const RAN_AT = Date.parse("2026-11-12T06:00:00Z");
const links = internal.football.sportmonks.fplLinksSync;

/** A live read of the Arsenal v Coventry match in which `playerId` has played `minutes`. */
async function livePlays(t: TestConvex, playerId: number, minutes: number, readAt: number) {
  const man = { playerId, teamId: SM_PL.arsenal, started: false, formationField: null, formationPosition: null, stats: [{ typeId: SPORTMONKS_STAT_IDS.minutes, value: minutes }] };
  const score = { fixtureCode: SM_PL.arsenalCoventry, state: "live" as const, homeGoals: 0, awayGoals: 0, minutes: 80, clockLabel: null };
  await t.mutation(internal.football.sportmonks.sportmonksLive.writeMatch, { score, men: [man], events: [], ruledAssists: [], readAt });
}

test("the link run links every club and match and every man but the two strangers, and counts them", async () => {
  const t = freshConvex();
  await bothFeedsHeld(t, RAN_AT);

  expect(await t.mutation(links.link, { ranAt: RAN_AT })).toEqual({
    club: { linked: 7, unlinked: 0 },
    player: { linked: 7, unlinked: 2 },
    match: { linked: 3, unlinked: 0 },
  });
  const saka = await t.run((ctx) => ctx.db.query("sportmonksFplLinks").withIndex("by_kind_and_code", (q) => q.eq("kind", "player").eq("code", SM_PL.saka)).unique());
  expect(saka).toMatchObject({ fplCode: PLAYER_CODE.saka, candidates: [], since: RAN_AT });
});

const playerRow = (t: TestConvex, code: number) => t.run((ctx) => ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", code)).first());

test("S14.16: each linked man's player row carries FPL's code, an unlinked one none", async () => {
  const t = freshConvex();
  await bothFeedsHeld(t, RAN_AT);
  const fplCode = 990001;
  await t.mutation(internal.football.footballSync.upsertPlayers, { rows: [{ code: fplCode, name: "Wrenfield", fullName: "Toby Wren-Field", clubCode: CLUB_CODE.arsenal }] });

  await t.mutation(links.link, { ranAt: RAN_AT });
  expect((await playerRow(t, PLAYER_CODE.saka))?.fplCode).toBe(PLAYER_CODE.saka);
  expect((await playerRow(t, fplCode))?.fplCode).toBeUndefined();

  await t.mutation(links.linkByHand, { kind: "player", code: SM_PL.wrenfield, fplCode });
  expect((await playerRow(t, fplCode))?.fplCode).toBe(fplCode);
});

test("an unlinked man is listed for the admin only from his first Premier League minute; a man who sits the match out is not", async () => {
  const t = freshConvex();
  await bothFeedsHeld(t, RAN_AT);
  await t.mutation(links.link, { ranAt: RAN_AT });
  expect(await t.query(links.unlinked, {})).toEqual([]);

  const firstMinute = RAN_AT + 60_000;
  await livePlays(t, SM_PL.wrenfield, 0, RAN_AT);
  expect(await t.query(links.unlinked, {})).toEqual([]);
  await livePlays(t, SM_PL.wrenfield, 1, firstMinute);
  await livePlays(t, SM_PL.wrenfield, 2, firstMinute + 60_000);

  expect(await t.query(links.unlinked, {})).toEqual([{ kind: "player", code: SM_PL.wrenfield, candidates: [], since: RAN_AT, firstPlayedAt: firstMinute }]);
});

test("the admin's link by hand stands through the next link run, and an FPL code another man holds is refused", async () => {
  const t = freshConvex();
  await bothFeedsHeld(t, RAN_AT);
  // FPL lists him late, under a name the link can't tie to Sportmonks'.
  const fplCode = 990001;
  await t.mutation(internal.football.footballSync.upsertPlayers, { rows: [{ code: fplCode, name: "Wrenfield", fullName: "Toby Wren-Field", clubCode: CLUB_CODE.arsenal }] });
  await t.mutation(links.link, { ranAt: RAN_AT });

  await t.mutation(links.linkByHand, { kind: "player", code: SM_PL.wrenfield, fplCode });
  await t.mutation(links.link, { ranAt: RAN_AT + 1 });
  const wrenfield = await t.run((ctx) => ctx.db.query("sportmonksFplLinks").withIndex("by_kind_and_code", (q) => q.eq("kind", "player").eq("code", SM_PL.wrenfield)).unique());
  expect(wrenfield).toMatchObject({ fplCode, candidates: [], byHand: true });

  await expect(t.mutation(links.linkByHand, { kind: "player", code: SM_PL.wrenfield, fplCode: PLAYER_CODE.saka })).rejects.toThrow(
    `FPL's player ${PLAYER_CODE.saka} is already Sportmonks' ${SM_PL.saka}`,
  );
  await expect(t.mutation(links.linkByHand, { kind: "player", code: SM_PL.wrenfield, fplCode: 1 })).rejects.toThrow("FPL holds no player with code 1");
});

/** Luton's 2024 squad as both feeds held it: Morris in each, and a man FPL's list doesn't name. */
const [MORRIS, STRANGER, FPL_MORRIS, FPL_ONLY] = [70001, 70002, 80001, 80002];

async function pastSeasonHeld(t: TestConvex) {
  await t.run(async (ctx) => {
    const luton = { season: 2024, clubCode: 102, club: "Luton Town" };
    await ctx.db.insert("sportmonksPastSquadMen", { ...luton, playerCode: MORRIS, shortName: "C. Morris", fullName: "Carlton Morris" });
    await ctx.db.insert("sportmonksPastSquadMen", { ...luton, playerCode: STRANGER, shortName: "A. Stranger", fullName: "Alan Stranger" });
    await ctx.db.insert("pastSeasonPlayers", { season: 2024, playerCode: FPL_MORRIS, shortName: "Morris", fullName: "Carlton Morris", club: "Luton" });
    await ctx.db.insert("pastSeasonPlayers", { season: 2023, playerCode: FPL_ONLY, shortName: "Someone", fullName: "Some One", club: "Luton" });
  });
}

const linkRow = (t: TestConvex, code: number) =>
  t.run((ctx) => ctx.db.query("sportmonksFplLinks").withIndex("by_kind_and_code", (q) => q.eq("kind", "player").eq("code", code)).unique());

test("S14.16: the link run links each past season's man to that season's FPL man by name, within the club his own is named as, and holds the rest unlinked", async () => {
  const t = freshConvex();
  await bothFeedsHeld(t, RAN_AT);
  await pastSeasonHeld(t);

  expect((await t.mutation(links.link, { ranAt: RAN_AT })).player).toEqual({ linked: 8, unlinked: 3 });
  expect(await linkRow(t, MORRIS)).toMatchObject({ fplCode: FPL_MORRIS, candidates: [], since: RAN_AT });
  expect(await linkRow(t, STRANGER)).toMatchObject({ fplCode: null, candidates: [] });
});

test("S14.38: an unlinked man a past season's squad holds is on the admin's list, with his candidates, though he never played a minute", async () => {
  const t = freshConvex();
  await bothFeedsHeld(t, RAN_AT);
  await pastSeasonHeld(t);
  await t.mutation(links.link, { ranAt: RAN_AT });

  expect(await t.query(links.unlinked, {})).toEqual([{ kind: "player", code: STRANGER, candidates: [], since: RAN_AT, pastSeason: 2024 }]);
  await t.mutation(links.linkByHand, { kind: "player", code: STRANGER, fplCode: FPL_ONLY });
  expect(await t.query(links.unlinked, {})).toEqual([]);
});

test("S14.16: the link run links a past season's match, which neither feed sends now, to FPL's by its clubs and kickoff", async () => {
  const t = freshConvex();
  await bothFeedsHeld(t, RAN_AT);
  await pastMatchesHeld(t, { fplCode: 9001, sportmonksCode: 8001 });

  expect((await t.mutation(links.link, { ranAt: RAN_AT })).match).toEqual({ linked: 4, unlinked: 0 });
  const past = await t.run((ctx) => ctx.db.query("sportmonksFplLinks").withIndex("by_kind_and_code", (q) => q.eq("kind", "match").eq("code", 8001)).unique());
  expect(past).toMatchObject({ fplCode: 9001, candidates: [] });
});

test("S14.16: the admin links a past squad's man by hand to a code only a past season's FPL list holds, before the link run has held him, and it stands", async () => {
  const t = freshConvex();
  await bothFeedsHeld(t, RAN_AT);
  await pastSeasonHeld(t);

  await t.mutation(links.linkByHand, { kind: "player", code: STRANGER, fplCode: FPL_ONLY });
  await t.mutation(links.link, { ranAt: RAN_AT });

  expect(await linkRow(t, STRANGER)).toMatchObject({ fplCode: FPL_ONLY, candidates: [], byHand: true });
  await expect(t.mutation(links.linkByHand, { kind: "player", code: 1, fplCode: FPL_ONLY })).rejects.toThrow("No Sportmonks player 1 is held for linking");
});
