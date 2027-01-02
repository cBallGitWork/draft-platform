// A player's card is its own page with Back (S12.66): Back from it finds Scouting's list as the
// manager left it, its filters, stat, sort, period, name and page (#4462), while a visit from the
// menu opens it as new.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextPageWords, pageShownWords } from "../../../src/shared/controls/words";
import { SCOUTING_PATH } from "../../../src/frame/menu";
import { playerCardPath } from "../../../src/playerCard/paths";
import type { CardAction } from "../../../src/playerCard/seam";
import { whoGoesLabel } from "../../../src/playerCard/words";
import { replaceLink } from "../../../src/scouting/paths";
import { availabilityWords, closePanelLabel, columns, nameLabel, noStatWords, periodLabel, periodWords, playerCardLinkWords, positionLabel, selectPlayerLabel, statLabel } from "../../../src/scouting/words";
import { menuWords } from "../../../src/shared/words";
import { columnHeadIn } from "../../support/src/columnHeads";
import { HELD, lastAsk, namesShown, openOnAll, RICE, table } from "../../support/src/scoutingScreen.harness";
import { league, managerIn, miniBeta, openApp } from "../../support/src/shell.harness";

/** Scouting's address from Replace him, as the Squad tab links there. */
const replacePath = (code: number, position: "CDM") => {
  const { to, search } = replaceLink(code, position);
  return `${to}?${new URLSearchParams(Object.entries(search).map(([key, value]) => [key, String(value)]))}`;
};

const EVERYONE = 40;
const nameAt = (place: number) => `P${String(place).padStart(2, "0")}`;
const PLAYERS = Array.from({ length: EVERYONE }, (_, at) => ({ ...RICE, playerId: at + 1, name: nameAt(at + 1), fullName: `${nameAt(at + 1)} in full`, points: EVERYONE - at }));
const combobox = (name: string) => screen.getByRole<HTMLSelectElement>("combobox", { name });
const nameBox = () => screen.getByLabelText<HTMLInputElement>(nameLabel);

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

describe("Back from a player's card", () => {
  it("S12.66: brings Scouting back with its filters, stat, sort, period, name and page, and the menu opens it as new (#4462)", async () => {
    const app = await openOnAll({ ...HELD, players: PLAYERS });
    await userEvent.selectOptions(combobox(statLabel), "Tackles");
    await userEvent.click(within(columnHeadIn(table(), columns.name)).getByRole("button"));
    await userEvent.selectOptions(combobox(periodLabel), periodWords.last6);
    await userEvent.type(nameBox(), "P");
    await userEvent.click(screen.getByRole("button", { name: nextPageWords(17) }));
    expect(namesShown()[0]).toBe(nameAt(18));
    const asked = lastAsk(app).slice(1, 5);

    await userEvent.click(screen.getByRole("link", { name: nameAt(18) }));
    await waitFor(() => expect(screen.queryByRole("table")).toBeNull());
    app.back();

    expect((await screen.findByRole<HTMLInputElement>("radio", { name: availabilityWords.all })).checked).toBe(true);
    expect(combobox(statLabel).value).not.toBe("");
    expect(combobox(periodLabel).value).toBe("last6");
    expect(nameBox().value).toBe("P");
    expect(lastAsk(app).slice(1, 5)).toEqual(asked);
    expect(await screen.findByText(pageShownWords(18, 34, EVERYONE))).toBeTruthy();
    expect(namesShown()[0]).toBe(nameAt(18));

    await userEvent.click(screen.getByRole("link", { name: menuWords.table }));
    await waitFor(() => expect(screen.queryByLabelText(nameLabel)).toBeNull());
    await userEvent.click(screen.getByRole("link", { name: menuWords.scouting }));
    expect((await screen.findByRole<HTMLInputElement>("radio", { name: availabilityWords.freeAgents })).checked).toBe(true);
    expect(within(combobox(statLabel)).getByRole<HTMLOptionElement>("option", { name: noStatWords }).selected).toBe(true);
    expect(nameBox().value).toBe("");
  });

  it("S19.11: opens his panel again, scrolled to on a phone, with the list as it was left", async () => {
    const app = await openOnAll({ ...HELD, players: PLAYERS });
    await userEvent.click(screen.getByRole("button", { name: selectPlayerLabel(nameAt(2), "CDM") }));
    await userEvent.click(screen.getByRole("link", { name: playerCardLinkWords }));
    await waitFor(() => expect(screen.queryByRole("table")).toBeNull());
    vi.mocked(Element.prototype.scrollIntoView).mockClear();
    app.back();

    const close = await screen.findByRole("button", { name: closePanelLabel });
    expect(within(close.closest("section") ?? document.body).getByRole("heading", { name: new RegExp(nameAt(2)) })).toBeTruthy();
    expect((await screen.findByRole<HTMLInputElement>("radio", { name: availabilityWords.all })).checked).toBe(true);
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
  });
});

describe("a switch to another league in the top bar", () => {
  const OWN = { stat: "league:involvements", name: "Involvements", shortCode: "INV" };
  const other = { ...league, leagueId: miniBeta.leagueId, name: miniBeta.name };
  const inTwo = managerIn(league, other);
  const inOther = { ...inTwo, currentLeagueId: other.leagueId };
  const scouting = { ...HELD, ownStats: [OWN] };
  /** Scouting opens as new: on free agents, every position and no stat. */
  async function expectOpening() {
    expect((await screen.findByRole<HTMLInputElement>("radio", { name: availabilityWords.freeAgents })).checked).toBe(true);
    expect(combobox(positionLabel).value).toBe("");
    expect(within(combobox(statLabel)).getByRole<HTMLOptionElement>("option", { name: noStatWords }).selected).toBe(true);
  }

  it("S16.1: opens the other league's Scouting as new, neither the position Replace him gave nor the own stat kept (#4629)", async () => {
    const app = openApp(replacePath(RICE.playerId, "CDM"), inTwo, { scouting });
    await waitFor(() => expect(combobox(positionLabel).value).toBe("CDM"));
    await userEvent.selectOptions(combobox(statLabel), OWN.stat);

    app.becomes(inOther);

    await waitFor(() => expect(combobox(statLabel).value).not.toBe(OWN.stat));
    await expectOpening();
  });

  it("S16.1: Back from a card switched to another league opens that league's Scouting as new (#4629)", async () => {
    const app = openApp(SCOUTING_PATH, inTwo, { scouting });
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: positionLabel }), "CDM");
    await userEvent.selectOptions(combobox(statLabel), OWN.stat);
    await userEvent.click(screen.getByRole("link", { name: RICE.name }));
    await waitFor(() => expect(screen.queryByRole("table")).toBeNull());

    app.becomes(inOther);
    await waitFor(() => expect(app.path()).toBe(playerCardPath(other.leagueId, RICE.playerId)));
    app.back();

    await expectOpening();
  });

  // Collins is in both leagues' squads, so a Replace him kept from the old league would pick him.
  const SQUAD = [{ playerId: 11, playerName: "Collins" }];
  const signing = { ...scouting, actions: new Map<number, CardAction>([[RICE.playerId, { kind: "pickUp", squad: SQUAD, full: true }]]) };
  /** Rice's card from his row, then Back to Scouting, with him selected and who goes shown. */
  async function backFromRiceAndSelect(app: ReturnType<typeof openApp>) {
    await userEvent.click(await screen.findByRole("link", { name: RICE.name }));
    await waitFor(() => expect(screen.queryByRole("table")).toBeNull());
    app.back();
    await userEvent.click(await screen.findByRole("button", { name: selectPlayerLabel(RICE.name, "CDM") }));
    return screen.getByRole<HTMLSelectElement>("combobox", { name: whoGoesLabel });
  }

  it("S16.1: drops Replace him's man and position from the address, and Back from a card opened after picks nobody to go (#4761)", async () => {
    const app = openApp(replacePath(11, "CDM"), inTwo, { scouting: signing });
    await waitFor(() => expect(combobox(positionLabel).value).toBe("CDM"));

    app.becomes(inOther);

    await waitFor(() => expect(app.search()).toBe(""));
    expect(app.path()).toBe(SCOUTING_PATH);
    await expectOpening();
    expect((await backFromRiceAndSelect(app)).value).toBe("");
  });

  it("S16.1: a switch on a card opened from Replace him, then Back, drops his man and position from the address, and the next card's Back picks nobody to go (#4840)", async () => {
    const app = openApp(replacePath(11, "CDM"), inTwo, { scouting: signing });
    await waitFor(() => expect(combobox(positionLabel).value).toBe("CDM"));
    await userEvent.click(await screen.findByRole("link", { name: RICE.name }));
    await waitFor(() => expect(screen.queryByRole("table")).toBeNull());

    app.becomes(inOther);
    await waitFor(() => expect(app.path()).toBe(playerCardPath(other.leagueId, RICE.playerId)));
    app.back();

    await waitFor(() => expect(app.search()).toBe(""));
    expect(app.path()).toBe(SCOUTING_PATH);
    await expectOpening();
    expect((await backFromRiceAndSelect(app)).value).toBe("");
  });

  it("S08.45: Back from a card in the same league still keeps Replace him's man to go (#4761)", async () => {
    const app = openApp(replacePath(11, "CDM"), inTwo, { scouting: signing });
    await waitFor(() => expect(combobox(positionLabel).value).toBe("CDM"));
    expect((await backFromRiceAndSelect(app)).value).toBe("11");
  });
});
