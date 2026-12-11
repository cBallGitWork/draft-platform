// The players switch's list of every saved place holding a player code, and the rewrite of a row
// onto Sportmonks' ids (#3156): one player list keyed on Sportmonks' id, every saved row converted
// once at the switch (Craig, 12 Nov 2026, on #1423), a man no link places on his stand-in (S20.37). The
// unlinked search that reads the same list: savedPlayerCodes.test.ts.

import { expect, test } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { playerCodesOf, rowOnSportmonksIds } from "../../../../convex/football/sportmonks/playerSwitchRows";
import { freshConvex, MADE_UP_CODES } from "../../../support/convex/test.harness";

/** FPL codes and the Sportmonks ids they link to. */
const [SAKA, RICE, SALAH, HAALAND] = [MADE_UP_CODES + 1, MADE_UP_CODES + 2, MADE_UP_CODES + 3, MADE_UP_CODES + 4];
const SPORTMONKS_IDS = new Map([
  [SAKA, 9001],
  [RICE, 9002],
  [SALAH, 9003],
  [HAALAND, 9004],
]);
const TEAM = "team" as Id<"teams">;
const OTHER_TEAM = "other" as Id<"teams">;

test("S14.16: a lineup's starters, bench and men kept out of position move onto Sportmonks' ids, the rest as it was", () => {
  const lineup = {
    fromGameweek: 3,
    starters: [{ row: 0, column: 2, playerCode: SAKA, role: "Winger" }],
    bench: [RICE, SALAH],
    keptOutOfPosition: [SAKA],
  };

  expect(rowOnSportmonksIds("lineups", lineup, SPORTMONKS_IDS)).toEqual({
    fromGameweek: 3,
    starters: [{ row: 0, column: 2, playerCode: 9001, role: "Winger" }],
    bench: [9002, 9003],
    keptOutOfPosition: [9001],
  });
});

test("S14.16: a waiver claim moves its player and its drop, and a claim dropping nobody keeps its null", () => {
  expect(rowOnSportmonksIds("waiverClaims", { playerCode: SAKA, dropCode: RICE, rank: 1 }, SPORTMONKS_IDS)).toEqual({ playerCode: 9001, dropCode: 9002, rank: 1 });
  expect(rowOnSportmonksIds("waiverClaims", { playerCode: SAKA, dropCode: null, rank: 2 }, SPORTMONKS_IDS)).toEqual({ playerCode: 9001, dropCode: null, rank: 2 });
});

test("S14.16: a trade moves the players each side gives, never its draft picks' rounds", () => {
  const players = { gives: [SAKA, RICE], gets: [SALAH], madeAt: 1 };
  const pickTrade = { gives: [], gets: [], picks: { gives: { round: 3, teamId: TEAM }, gets: { round: 4, teamId: OTHER_TEAM } } };

  expect(rowOnSportmonksIds("tradeOffers", players, SPORTMONKS_IDS)).toEqual({ gives: [9001, 9002], gets: [9003], madeAt: 1 });
  expect(rowOnSportmonksIds("closedTradeOffers", pickTrade, SPORTMONKS_IDS)).toEqual(pickTrade);
});

test("S20.34: a draft queue, do-not-draft list and the admin's ranking move onto Sportmonks' ids, ranks as they were", () => {
  expect(rowOnSportmonksIds("draftLists", { queue: [SALAH, SAKA], doNotDraft: [HAALAND] }, SPORTMONKS_IDS)).toEqual({ queue: [9003, 9001], doNotDraft: [9004] });
  expect(rowOnSportmonksIds("draftRanking", { players: [{ code: RICE, rank: 1 }], uploadedAt: 5 }, SPORTMONKS_IDS)).toEqual({
    players: [{ code: 9002, rank: 1 }],
    uploadedAt: 5,
  });
});

test("S14.16: a trade's league event moves each player nested in both sides, never a draft pick's team", () => {
  const side = (playerCode: number) => ({ players: [{ playerCode, playerName: "A. Man" }], picks: [{ round: 2, teamId: TEAM, teamName: "Ann's" }] });
  const event = { by: "ann@example.com", event: { kind: "tradeMade", fromTeamId: TEAM, toTeamId: OTHER_TEAM, gives: side(SAKA), gets: side(HAALAND) } };

  expect(rowOnSportmonksIds("leagueEvents", event, SPORTMONKS_IDS)).toEqual({ ...event, event: { ...event.event, gives: side(9001), gets: side(9004) } });
});

test("S14.16: commentary moves each line's men, a man FPL didn't list staying null", () => {
  const chunk = { fixtureCode: 77, lines: [{ sourceId: 1, text: "Goal", playerCodes: [SAKA, null] }, { sourceId: 2, text: "Kick-off" }] };

  expect(rowOnSportmonksIds("commentaryChunks", chunk, SPORTMONKS_IDS)).toEqual({
    fixtureCode: 77,
    lines: [{ sourceId: 1, text: "Goal", playerCodes: [9001, null] }, { sourceId: 2, text: "Kick-off" }],
  });
});

test("S20.37: a code with no Sportmonks link moves onto the stand-in given it, and one with neither stops the rewrite rather than passing through", () => {
  const unplaced = MADE_UP_CODES + 99;
  const keys = new Map([...SPORTMONKS_IDS, [unplaced, -1]]);
  expect(rowOnSportmonksIds("draftLists", { queue: [SAKA, unplaced], doNotDraft: [] }, keys)).toEqual({ queue: [9001, -1], doNotDraft: [] });
  expect(() => rowOnSportmonksIds("draftLists", { queue: [SAKA, unplaced], doNotDraft: [] }, SPORTMONKS_IDS)).toThrow(
    `FPL player code ${unplaced} in draftLists has no Sportmonks link or stand-in`,
  );
});

test("S14.16: the codes a row holds are the ones its rewrite moves", () => {
  expect(playerCodesOf("lineups", { starters: [{ playerCode: SAKA }], bench: [RICE] })).toEqual([SAKA, RICE]);
  expect(playerCodesOf("waiverClaims", { playerCode: SALAH, dropCode: null })).toEqual([SALAH]);
});

test("S14.16: the unlinked search finds a code held only where the old search never looked, the admin's availability", async () => {
  const t = freshConvex();
  await t.run((ctx) => ctx.db.insert("availabilitySettings", { code: HAALAND, availability: "out" }));

  await t.action(internal.football.sportmonks.savedPlayerCodes.findUnlinked, { ranAt: 1 });

  expect((await t.query(internal.football.sportmonks.savedPlayerCodes.unlinkedSaved, {})).map(({ fplCode }) => fplCode)).toEqual([HAALAND]);
});
