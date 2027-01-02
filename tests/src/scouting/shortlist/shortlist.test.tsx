// The shortlist on screen (#374, spec/19 The shortlist; spec/12 The player card): the manager's own
// list on Scouting, each player opening his card and taken off with a button; the card adds him or
// takes him off. Someone who runs no team has none, so neither screen shows it.

import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { SHORTLIST_MOST } from "../../../../convex/scouting/shortlist";
import { shortlistRefusals } from "../../../../convex/scouting/shortlistWords";
import { DAY_MS, MINUTE_MS } from "../../../../convex/shared/time";
import { previewGameMode } from "../../../../src/shared/preview";
import { freeAgentWords } from "../../../../src/shared/words";
import { SCOUTING_PATH } from "../../../../src/frame/menu";
import { playerCardPath } from "../../../../src/playerCard/paths";
import type { PlayerCard } from "../../../../src/playerCard/seam";
import { draftListRefusals } from "../../../../convex/draft/draftLists";
import {
  addToQueueNamedLabel,
  addToShortlistWords,
  addShortlistToQueueWords,
  shortlistAddedWords,
  queuedWords,
  emptyShortlistWords,
  goneWords,
  loadingShortlistWords,
  removeFromShortlistWords,
  removeNamedLabel,
  SHORTLIST_TITLE,
  shortlistedWords,
  shortlistListLabel,
} from "../../../../src/scouting/shortlist/words";
import { onWaiversWords } from "../../../../src/scouting/words";
import { ARSENAL } from "../../../support/convex/footballRows.harness";
import type { ShortlistData } from "../../../support/src/shortlist.harness";
import { shortlisted } from "../../../support/src/shortlist.harness";
import { commissioner, league, manager, openApp } from "../../../support/src/shell.harness";

const SAKA = shortlisted(1001, "Saka", "Saka Potatoes");
const RICE = shortlisted(1002, "Rice");
const REFUSAL = shortlistRefusals.full(SHORTLIST_MOST);

const openScouting = (shortlist: ShortlistData, session = manager) => openApp(SCOUTING_PATH, session, { scouting: { shortlist } });
const shortlistPanel = () => screen.findByRole("region", { name: SHORTLIST_TITLE });

describe("on Scouting", () => {
  it("lists the manager's own shortlist: each player opening his card, his club, and who owns him", async () => {
    const app = openScouting({ players: [RICE, SAKA] });
    const list = within(await shortlistPanel()).getByRole("list", { name: shortlistListLabel });
    const rows = within(list).getAllByRole("listitem");

    expect(rows.map((row) => within(row).getByRole("link").textContent)).toEqual(["Rice", "Saka"]);
    expect(rows[0].textContent).toContain(freeAgentWords);
    expect(rows[1].textContent).toContain("Saka Potatoes");
    expect(within(rows[1]).getByTitle(ARSENAL.name).previousElementSibling!.getAttribute("data-club-mark")).toBe("drawn");
    expect(app.scouting.useShortlist.mock.lastCall).toEqual([league.leagueId]);

    await userEvent.click(within(rows[1]).getByRole("link", { name: "Saka" }));
    expect(app.path()).toBe(playerCardPath(league.leagueId, SAKA.playerId));
  });

  it.each([
    { name: "still to settle, when they do", at: Date.now() + DAY_MS, closed: false },
    { name: "closed but not settled, that they have (S08.39)", at: Date.now() - 2 * MINUTE_MS, closed: true },
  ])("S08.35: a released player is said to be released as the list says it, never a free agent: his bids $name", async ({ at, closed }) => {
    const firstRun = { at, skippedIf: null };
    openScouting({ players: [{ ...RICE, onWaivers: { firstRun } }] });
    const row = within(await shortlistPanel()).getByRole("listitem");
    expect([within(row).queryByText(onWaiversWords(firstRun, closed)), within(row).queryByText(freeAgentWords)]).toEqual([expect.anything(), null]);
  });

  it("says a player who has left the Premier League has", async () => {
    openScouting({ players: [{ ...SAKA, gone: true }] });
    expect(within(await shortlistPanel()).getByText(goneWords)).toBeTruthy();
  });

  it("Take off takes him off, asking for this league", async () => {
    const app = openScouting({ players: [RICE, SAKA] });
    await userEvent.click(within(await shortlistPanel()).getByRole("button", { name: removeNamedLabel("Saka") }));
    expect(app.scouting.shortlistChanges.remove).toHaveBeenCalledWith(league.leagueId, SAKA.playerId);
  });

  it("says the server's refusal", async () => {
    openScouting({ players: [SAKA], refusal: REFUSAL });
    await userEvent.click(within(await shortlistPanel()).getByRole("button", { name: removeNamedLabel("Saka") }));
    expect((await screen.findByRole("alert")).textContent).toBe(REFUSAL);
  });

  it("Add to queue puts him in the draft queue, asking for this league, and says so", async () => {
    const app = openScouting({ players: [RICE, SAKA] });
    const panel = await shortlistPanel();
    await userEvent.click(within(panel).getByRole("button", { name: addToQueueNamedLabel("Rice") }));
    expect(app.scouting.addToQueue).toHaveBeenCalledWith(league.leagueId, RICE.playerId);
    expect(within(panel).getByRole("status").textContent).toBe(queuedWords("Rice"));
  });

  it("Add to queue says the server's refusal: he's already taken, say", async () => {
    const taken = draftListRefusals.taken("Saka", "Saka Potatoes");
    openScouting({ players: [SAKA], refusal: taken });
    await userEvent.click(within(await shortlistPanel()).getByRole("button", { name: addToQueueNamedLabel("Saka") }));
    expect((await screen.findByRole("alert")).textContent).toBe(taken);
  });

  it("S04.26 S04.32 adds the whole shortlist to the queue until the draft is over, saying how many went in and were left out", async () => {
    const app = openScouting({ players: [RICE, SAKA] });
    const panel = await shortlistPanel();
    await userEvent.click(within(panel).getByRole("button", { name: addShortlistToQueueWords }));
    expect(app.scouting.addShortlistToQueue).toHaveBeenCalledWith(league.leagueId);
    expect(within(panel).getByRole("status").textContent).toBe(shortlistAddedWords(2, 1));
  });

  it("S04.26 S04.32 offers no whole-shortlist button once the draft is over, or with nobody on the list", async () => {
    openApp(SCOUTING_PATH, manager, { scouting: { shortlist: { players: [SAKA] }, draftOver: true } });
    expect(within(await shortlistPanel()).queryByRole("button", { name: addShortlistToQueueWords })).toBeNull();
    cleanup();
    openScouting({ players: [] });
    expect(within(await shortlistPanel()).queryByRole("button", { name: addShortlistToQueueWords })).toBeNull();
  });

  it("S04.32 shows Add to queue while the draft is to come or live, asking for this league", async () => {
    const app = openScouting({ players: [SAKA] });
    expect(within(await shortlistPanel()).getByRole("button", { name: addToQueueNamedLabel("Saka") })).toBeTruthy();
    expect(app.scouting.useDraftNotOver.mock.lastCall).toEqual([league.leagueId]);
  });

  it("S04.32 hides Add to queue once the draft is over, keeping Take off", async () => {
    openApp(SCOUTING_PATH, manager, { scouting: { shortlist: { players: [SAKA] }, draftOver: true } });
    const panel = await shortlistPanel();
    expect(within(panel).queryByRole("button", { name: addToQueueNamedLabel("Saka") })).toBeNull();
    expect(within(panel).getByRole("button", { name: removeNamedLabel("Saka") })).toBeTruthy();
  });

  it("S04.32 shows no Add to queue while the draft's state loads", async () => {
    openApp(SCOUTING_PATH, manager, { scouting: { shortlist: { players: [SAKA] }, draftOver: null } });
    expect(within(await shortlistPanel()).queryByRole("button", { name: addToQueueNamedLabel("Saka") })).toBeNull();
  });

  it("says when it is empty, and how to add one", async () => {
    openScouting({ players: [] });
    expect(within(await shortlistPanel()).getByText(emptyShortlistWords)).toBeTruthy();
  });

  it("says so while it loads", async () => {
    openScouting({ loading: true });
    expect(within(await shortlistPanel()).getByRole("status").textContent).toBe(loadingShortlistWords);
  });

  it("isn't there for a commissioner running no team, who has none", async () => {
    openScouting({ players: null }, commissioner);
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("region", { name: SHORTLIST_TITLE })).toBeNull();
  });
});

const card = (code: number, name: string, gone = false): PlayerCard => ({
  playerId: code,
  name,
  fullName: name,
  club: ARSENAL,
  clubNumber: null,
  photo: null,
  gone,
  bookings: null,
  positions: ["W"],
  pricedAt: ["W"],
  ownerTeamName: null,
  ownerTeamId: null,
  availability: "available",
  availabilityReason: null,
  sidelineKind: null,
  noGame: false,
  oneBookingAway: null,
  matches: [],
  postponed: [],
  noMatch: [],
  categories: [],
  lastSeason: null,
  nextFixtures: [],
  mode: previewGameMode,
});

const openCard = (cardShown: PlayerCard, shortlist: ShortlistData, session = manager) =>
  openApp(playerCardPath(league.leagueId, cardShown.playerId), session, { playerCard: { cards: [cardShown], shortlist } });

describe("on the player card", () => {
  it("adds a player not on it, asking for this league", async () => {
    const app = openCard(card(SAKA.playerId, "Saka"), { players: [RICE] });
    await userEvent.click(await screen.findByRole("button", { name: addToShortlistWords }));
    expect(app.playerCard.shortlistChanges.add).toHaveBeenCalledWith(league.leagueId, SAKA.playerId);
    expect(screen.queryByRole("button", { name: removeFromShortlistWords })).toBeNull();
  });

  it("says a player is on it, and takes him off", async () => {
    const app = openCard(card(SAKA.playerId, "Saka"), { players: [SAKA] });
    const button = await screen.findByRole("button", { name: removeFromShortlistWords });
    expect(button.textContent).toContain(shortlistedWords);
    await userEvent.click(button);
    expect(app.playerCard.shortlistChanges.remove).toHaveBeenCalledWith(league.leagueId, SAKA.playerId);
  });

  it("says the server's refusal", async () => {
    openCard(card(SAKA.playerId, "Saka"), { players: [], refusal: REFUSAL });
    await userEvent.click(await screen.findByRole("button", { name: addToShortlistWords }));
    expect((await screen.findByRole("alert")).textContent).toBe(REFUSAL);
  });

  it("offers no adding a player who has left the Premier League", async () => {
    openCard(card(SAKA.playerId, "Saka", true), { players: [] });
    await screen.findByRole("heading", { level: 1, name: "Saka" });
    expect(screen.queryByRole("button", { name: addToShortlistWords })).toBeNull();
  });

  it("takes off a player on it who has since left the Premier League", async () => {
    openCard(card(SAKA.playerId, "Saka", true), { players: [{ ...SAKA, gone: true }] });
    expect(await screen.findByRole("button", { name: removeFromShortlistWords })).toBeTruthy();
  });

  it.each([
    ["for a commissioner running no team", { players: null }],
    ["while the shortlist loads", { loading: true }],
  ])("offers nothing %s", async (_what, shortlist: ShortlistData) => {
    openCard(card(SAKA.playerId, "Saka"), shortlist, commissioner);
    await screen.findByRole("heading", { level: 1, name: "Saka" });
    expect(screen.queryByRole("button", { name: addToShortlistWords })).toBeNull();
    expect(screen.queryByRole("button", { name: removeFromShortlistWords })).toBeNull();
  });
});
