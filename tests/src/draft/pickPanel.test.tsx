// The selected player's panel on the draft room (#1099; spec/04, The draft room; the approved draft
// room pictures): his ranking, his points by season in their games, whether he may miss out
// (S04.85), and what the reader's squad holds. Its Draft button's tests are draftButton.test.tsx, its lists' buttons draftPicking.test.tsx.

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { cardOpensAt } from "../../../convex/playerCard/cardPoints";
import {
  emptySquadWords,
  inGamesWords,
  lastSeasonPointsColumn,
  newcomerWords,
  pointsInSeasonColumn,
  rankHead,
  selectLabel,
  yourSquadHead,
  yourSquadWords,
} from "../../../src/draft/words";
import { flagWords, noGameWords, POSITION_NAMES, type HisFlag } from "../../../src/shared/words";
import { codeRead } from "../../support/src/clubCode";
import { ARSENAL, CHELSEA } from "../../support/convex/footballRows.harness";
import { emptyBoard, YOUR_TEAM } from "../../support/src/draft.harness";
import { draftAt, draftButton, figure, FIGURES, list, ODEGAARD, openPickingRoom, PALMER, PICKING_PLAYERS, RICE, SAKA, selectPlayer, SS_JACKSON } from "../../support/src/draftScreen.harness";

/** The panel's fact under the head `dt`, in the panel of the player `name` from `club`. */
const factOf = (name: string, club: { name: string; shortName: string }) => (dt: string) =>
  within(screen.getByRole("region", { name: `${name}${codeRead(club)}` })).getByText(dt).nextElementSibling?.textContent;

/** What his squad's line reads: "W 0, ARS 1 of 2". */
const squadCount = (position: string, atPosition: number, club: { shortName: string }, atClub: number, maximum: number) => {
  const { toClub, after } = yourSquadWords(position, atPosition, atClub, maximum);
  return `${toClub}${club.shortName}${after}`;
};

describe("the selected player's panel", () => {
  it("gives his place on the ranking, last season's points in his games, and what the reader's squad holds", async () => {
    const board = { ...emptyBoard, maxPerClub: 2, picks: [{ pick: 1, teamId: YOUR_TEAM, auto: false, player: { playerId: 99, name: "Raya", clubShortName: "ARS", clubName: "Arsenal", position: "GK" as const } }] };
    openPickingRoom({ draft: draftAt(true), board, figures: FIGURES });
    await selectPlayer(SAKA.name);
    const fact = factOf(SAKA.name, ARSENAL);
    expect(fact(rankHead)).toBe("2nd");
    expect(fact(lastSeasonPointsColumn(2025).short)).toBe(`180${inGamesWords(36)}`);
    expect(fact(yourSquadHead)).toBe(squadCount("W", 0, ARSENAL, 1, 2));
  });

  it("names an SS and ST player's main position as Scouting does, ST, on his chip and in the squad count (#1790)", async () => {
    const board = { ...emptyBoard, maxPerClub: 2, picks: [{ pick: 1, teamId: YOUR_TEAM, auto: false, player: { playerId: 99, name: "Watkins", clubShortName: "AVL", clubName: "Aston Villa", position: "ST" as const } }] };
    openPickingRoom({ draft: draftAt(true), board, figures: { ...FIGURES, players: [...FIGURES.players, figure(SS_JACKSON.playerId, 5, null)] }, players: [...PICKING_PLAYERS, SS_JACKSON] });
    expect(cardOpensAt(SS_JACKSON.positions)).toBe("ST");
    const row = within(await list()).getByRole("button", { name: selectLabel(SS_JACKSON.name) }).closest("tr")!;
    expect(within(row).getByTitle(POSITION_NAMES.ST)).toBeTruthy();
    expect(within(row).queryByTitle(POSITION_NAMES.SS)).toBeNull();
    await selectPlayer(SS_JACKSON.name);
    expect(factOf(SS_JACKSON.name, CHELSEA)(yourSquadHead)).toBe(squadCount("ST", 1, CHELSEA, 0, 2));
  });

  it("says so while the reader's squad is empty", async () => {
    openPickingRoom({ figures: FIGURES });
    await selectPlayer(SAKA.name);
    expect(screen.getByText(yourSquadHead).nextElementSibling?.textContent).toBe(emptySquadWords);
  });

  it("calls a player not in last season's data a newcomer", async () => {
    openPickingRoom({ draft: draftAt(true), figures: FIGURES });
    await selectPlayer(RICE.name);
    expect(screen.getByText(newcomerWords)).toBeTruthy();
  });
});

describe("the selected player's panel on a man who may miss out (S04.85)", () => {
  const panel = () => within(screen.getByRole("region", { name: `${SAKA.name}${codeRead(ARSENAL)}` }));
  const openOn = async (flag: HisFlag) => {
    openPickingRoom({ draft: draftAt(true), figures: FIGURES, flags: new Map([[SAKA.playerId, flag]]) });
    await selectPlayer(SAKA.name);
  };

  it.each<[string, HisFlag, string]>([
    ["injured", { availability: "out", availabilityReason: "Knee Injury - Expected back 22 Nov", sidelineKind: "injury" }, "Out: Knee Injury - Expected back 22 Nov"],
    ["suspended", { availability: "out", availabilityReason: "Red Card Suspension", sidelineKind: "suspension" }, "Out: Red Card Suspension"],
    ["doubtful", { availability: "doubtful", availabilityReason: null }, "Doubtful"],
  ])("S04.85: says he is %s by the Draft button, his mark beside it, and still lets him be drafted", async (_, flag, words) => {
    await openOn(flag);
    expect(panel().getByText(words)).toBeTruthy();
    expect(panel().getByRole("img", { name: flagWords(flag)! })).toBeTruthy();
    expect(draftButton(SAKA.name)).toHaveProperty("disabled", false);
  });

  it("S04.85: says nothing of a man who can play, one with no game included", async () => {
    await openOn({ availability: "available", availabilityReason: null, noGame: true });
    expect(panel().queryByText(noGameWords)).toBeNull();
    expect(panel().queryByRole("img")).toBeNull();
  });
});

describe("the selected player's panel mid-season (S04.58)", () => {
  /** 26/27 priced and its overview shown, last season's games read beside it: Saka 164 in 36 games
   *  last season and 11 games this, Rice a newcomer with 4. */
  const midSeason = (players = PICKING_PLAYERS) =>
    openPickingRoom({
      draft: draftAt(true),
      players,
      figures: { ...FIGURES, players: [figure(SAKA.playerId, 2, 164, 11, 36), figure(RICE.playerId, 3, null, 4, 0), figure(PALMER.playerId, 1, 220, 11, 37)], thisSeason: 2026, statsSeason: 2026 },
    });

  it("S04.58: gives both seasons' points, last season's first, each in its games", async () => {
    midSeason([{ ...SAKA, seasonPoints: 52 }, RICE, ODEGAARD, PALMER]);
    await selectPlayer(SAKA.name);
    const terms = within(screen.getByRole("region", { name: `${SAKA.name}${codeRead(ARSENAL)}` })).getAllByRole("term");
    const points = terms.map((term) => [term.textContent, term.nextElementSibling?.textContent]).filter(([term]) => term?.startsWith("Pts"));
    expect(points).toEqual([
      [lastSeasonPointsColumn(2025).short, `164${inGamesWords(36)}`],
      [pointsInSeasonColumn(2026).short, `52${inGamesWords(11)}`],
    ]);
  });

  it("S04.58: still calls a player not in last season's data a newcomer, his points this season beside it", async () => {
    midSeason([SAKA, { ...RICE, seasonPoints: 18 }, ODEGAARD, PALMER]);
    await selectPlayer(RICE.name);
    const fact = factOf(RICE.name, ARSENAL);
    expect(fact(lastSeasonPointsColumn(2025).short)).toBe(newcomerWords);
    expect(fact(pointsInSeasonColumn(2026).short)).toBe(`18${inGamesWords(4)}`);
  });
});
