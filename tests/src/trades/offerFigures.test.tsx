// An offer opened on Trades shows each man's season points and his last finished gameweeks' points,
// on both sides, as New offer's squads do (spec/08 S08.53, replacing S08.41's last line there): an
// offer to him, one he sent and a trade he reviews. A pick for a pick has no figures and reads none.

import { cleanup, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TRADES_PATH } from "../../../src/frame/menu";
import { figureLoadingWords } from "../../../src/shared/words";
import type { PlayerFigures, TradesView } from "../../../src/trades/seam";
import {
  formLabel,
  noPointsWords,
  offerToYouTitle,
  squadColumns,
  teamGetsWords,
  tradeBetweenTitle,
  yourOfferToTitle,
  youGetWords,
  youGiveWords,
} from "../../../src/trades/words";
import { manager, openApp, panel } from "../../support/src/shell.harness";
import {
  JAMES,
  MY_TEAM,
  PALMER,
  quietTrades,
  RICE,
  SAKA,
  screenOffer,
  THEIR_TEAM,
  tradeToReview,
  type TradesData,
} from "../../support/src/trades.harness";

const OFFER_FIGURES: PlayerFigures[] = [
  { playerId: SAKA.playerId, seasonPoints: 88, form: [2, 11, null, 7, 4] },
  { playerId: PALMER.playerId, seasonPoints: 102, form: [9, 1, 6, 12, 3] },
  { playerId: RICE.playerId, seasonPoints: 54, form: [5, 5, 2, 0, 8] },
  { playerId: JAMES.playerId, seasonPoints: null, form: [null, 1] },
];
const openOffers = (trades: TradesData) => openApp(TRADES_PATH, manager, { trades });
const withOffers = (offers: TradesView["offers"]): TradesView => ({ ...quietTrades, offers });

/** The man's row in the side headed `label`, in the panel titled `title`. */
async function sideRowOf(title: string, label: string, name: string) {
  const side = within(await panel(title)).getByRole("table", { name: label });
  return within(side).getByRole("row", { name: new RegExp(name) });
}
const formOf = (row: HTMLElement, name: string) =>
  within(within(row).getByRole("list", { name: formLabel(name) })).getAllByRole("listitem").map(({ textContent }) => textContent);

describe("an opened offer's figures (S08.53)", () => {
  it("S08.53: an offer to you shows both sides' season points and last five, under New offer's heads", async () => {
    openOffers({ view: withOffers([screenOffer()]), figures: OFFER_FIGURES });
    const title = offerToYouTitle("Team 2");
    const palmer = await sideRowOf(title, youGetWords, PALMER.name);
    expect(within(palmer).getByText("102")).toBeTruthy();
    expect(formOf(palmer, PALMER.name)).toEqual(["9", "1", "6", "12", "3"]);
    const saka = await sideRowOf(title, youGiveWords, SAKA.name);
    expect(within(saka).getByText("88")).toBeTruthy();
    expect(formOf(saka, SAKA.name)).toEqual(["2", "11", "–", "7", "4"]);
    const side = within(await panel(title)).getByRole("table", { name: youGetWords });
    expect(within(side).getByRole("columnheader", { name: new RegExp(squadColumns.points.short) })).toBeTruthy();
    expect(within(side).getByRole("columnheader", { name: new RegExp(squadColumns.form.short) })).toBeTruthy();
  });

  it("S08.53: one you sent shows them too, reading only its two teams' squads", async () => {
    const sent = screenOffer({ fromTeamId: MY_TEAM, fromTeamName: "Team 1", toTeamId: THEIR_TEAM, toTeamName: "Team 2", gives: [SAKA], gets: [PALMER] });
    const app = openOffers({ view: withOffers([sent]), figures: OFFER_FIGURES });
    const title = yourOfferToTitle("Team 2");
    expect(within(await sideRowOf(title, youGetWords, PALMER.name)).getByText("102")).toBeTruthy();
    expect(within(await sideRowOf(title, youGiveWords, SAKA.name)).getByText("88")).toBeTruthy();
    const asked = new Set(app.trades.useSquadFigures.mock.calls.map(([, teamId]) => teamId));
    expect(asked).toEqual(new Set([MY_TEAM, THEIR_TEAM]));
  });

  it("S08.53: a trade in review shows both teams' men with theirs, a man without points a dash", async () => {
    const app = openOffers({ reviews: [tradeToReview()], figures: OFFER_FIGURES });
    const title = tradeBetweenTitle("Team 3", "Team 4");
    const james = await sideRowOf(title, teamGetsWords("Team 3"), JAMES.name);
    expect(within(james).getByTitle(noPointsWords).textContent).toBe("–");
    expect(formOf(james, JAMES.name)).toEqual(["–", "1"]);
    expect(within(await sideRowOf(title, teamGetsWords("Team 4"), RICE.name)).getByText("54")).toBeTruthy();
    const asked = new Set(app.trades.useSquadFigures.mock.calls.map(([, teamId]) => teamId));
    expect(asked).toEqual(new Set([tradeToReview().fromTeamId, tradeToReview().toTeamId]));
  });

  it("S08.53: a man who has left the squad since shows a dash, not an error", async () => {
    openOffers({ view: withOffers([screenOffer()]), figures: OFFER_FIGURES.filter(({ playerId }) => playerId !== PALMER.playerId) });
    const palmer = await sideRowOf(offerToYouTitle("Team 2"), youGetWords, PALMER.name);
    expect(within(palmer).getByTitle(noPointsWords).textContent).toBe("–");
    expect(within(palmer).queryByRole("list")).toBeNull();
  });

  it("S08.53: while the figures load, the names show without them", async () => {
    openOffers({ view: withOffers([screenOffer()]) });
    const palmer = await sideRowOf(offerToYouTitle("Team 2"), youGetWords, PALMER.name);
    expect(palmer.textContent).toContain(PALMER.name);
    expect(within(palmer).queryByRole("list")).toBeNull();
    expect(within(palmer).queryByTitle(noPointsWords)).toBeNull();
  });

  it("S12.112: while one side's figures load, his points and form show the loading mark, hidden from a screen reader, and the other side its figures", async () => {
    const app = openOffers({ view: withOffers([screenOffer()]), figures: OFFER_FIGURES });
    app.trades.useSquadFigures.mockImplementation((_, teamId) => (teamId === MY_TEAM ? OFFER_FIGURES : undefined));
    const title = offerToYouTitle("Team 2");
    const palmer = await sideRowOf(title, youGetWords, PALMER.name);
    const marks = within(palmer).getAllByText(figureLoadingWords);
    expect(marks).toHaveLength(2);
    for (const mark of marks) expect(mark.getAttribute("aria-hidden")).toBe("true");
    const saka = await sideRowOf(title, youGiveWords, SAKA.name);
    expect(within(saka).getByText("88")).toBeTruthy();
    expect(within(saka).queryByText(figureLoadingWords)).toBeNull();
  });

  it.each<[string, PlayerFigures[]]>([
    ["no gameweek has finished", [{ playerId: PALMER.playerId, seasonPoints: null, form: [] }]],
    ["one gameweek has finished", [{ playerId: PALMER.playerId, seasonPoints: 9, form: [9] }]],
    ["five have", [{ playerId: PALMER.playerId, seasonPoints: 31, form: [9, 1, 6, 12, 3] }]],
    ["he has left the squad", []],
  ])("S12.112: his form takes the room it was given while loading when %s", async (_, figures) => {
    const title = offerToYouTitle("Team 2");
    const formRoom = async (landed: PlayerFigures[] | undefined) => {
      openOffers({ view: withOffers([screenOffer()]), figures: landed });
      const cells = within(await sideRowOf(title, youGetWords, PALMER.name)).getAllByRole("cell");
      const room = [...(cells.at(-1)?.firstElementChild?.classList ?? [])].filter((name) => name.startsWith("min-w-"));
      cleanup();
      return room;
    };
    const loading = await formRoom(undefined);
    expect(loading).toHaveLength(1);
    expect(await formRoom(figures)).toEqual(loading);
  });

  it("S08.53: a pick for a pick shows no figures and reads nobody's", async () => {
    const picks = screenOffer({
      gives: [],
      gets: [],
      picks: { gives: "Team 2's round 2 pick", gets: "Team 1's round 3 pick" },
      pickTerms: { gives: { round: 2, teamId: THEIR_TEAM }, gets: { round: 3, teamId: MY_TEAM } },
    });
    const app = openOffers({ view: withOffers([picks]), figures: OFFER_FIGURES });
    const selected = await panel(offerToYouTitle("Team 2"));
    expect(selected.textContent).toContain("Team 2's round 2 pick");
    expect(within(selected).queryByRole("table")).toBeNull();
    expect(app.trades.useSquadFigures.mock.calls.every(([, teamId]) => teamId === null)).toBe(true);
  });

  it("S08.53: the offers list stays names only", async () => {
    openOffers({ view: withOffers([screenOffer()]), figures: OFFER_FIGURES });
    await panel(offerToYouTitle("Team 2"));
    expect(screen.queryAllByText("102")).toHaveLength(1);
  });
});
