// A player's card is its own page with Back (S12.66): Back from it finds the draft room as the
// manager left it, its position tab, Find, sort, stat and selected man (#4462). One drafted while
// the card was open still says which team took him (#1560).

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ListedPlayer } from "../../../convex/scouting/playersList";
import { NO_FIGURES } from "../../../convex/scouting/playersOrder";
import { STAT_CATALOGUE } from "../../../convex/scoring/statCatalogueList";
import { DRAFT_PATH } from "../../../src/frame/menu";
import { draftPlayerWords, findLabel, playerCardWords, PLAYERS_TITLE, positionTabsLabel, selectLabel, statsLabel, takenWords } from "../../../src/draft/words";
import { columns } from "../../../src/scouting/words";
import { columnHeadName } from "../../../src/shared/controls/words";
import { ARSENAL, CHELSEA } from "../../support/convex/footballRows.harness";
import { draftOrder, emptyBoard, liveDraft } from "../../support/src/draft.harness";
import { league, manager, managerIn, miniBeta, openApp } from "../../support/src/shell.harness";

const listed = (code: number, name: string, club: ListedPlayer["club"], positions: ListedPlayer["positions"]): ListedPlayer => ({
  playerId: code,
  name,
  fullName: name,
  club,
  positions,
  ownerTeamName: null,
  onWaivers: null,
  positioned: true,
  seasonPoints: null,
  points: null,
  figures: NO_FIGURES,
  stat: null,
});
/** The man selected, a winger the Find keeps with him, and one neither keeps. */
const CHOSEN = listed(1, "Saka", ARSENAL, ["W"]);
const ALSO_FOUND = listed(2, "Sakiri", CHELSEA, ["W"]);
const LEFT_OUT = listed(3, "Rice", ARSENAL, ["CDM"]);
const GOALS = STAT_CATALOGUE.find((each) => each.stat === "goals_scored")!;

const playersPanel = () => screen.findByRole("region", { name: PLAYERS_TITLE });
const wingers = async () => within(within(await playersPanel()).getByRole("group", { name: positionTabsLabel })).getByRole("button", { name: "W" });
const nameHead = async () => within(within(await playersPanel()).getByRole("table")).getByRole("columnheader", { name: columnHeadName(columns.name) });

describe("Back from a player's card", () => {
  it("S12.66: brings the draft room back with its tab, Find, sort, stat and selected man, one drafted since on his team (#4462, #1560)", async () => {
    // The reader's Team 2 is on the clock.
    const app = openApp(DRAFT_PATH, manager, { draft: { draft: liveDraft({ picksMade: 1 }), players: [CHOSEN, ALSO_FOUND, LEFT_OUT] } });
    await userEvent.click(await wingers());
    await userEvent.type(within(await playersPanel()).getByLabelText(findLabel), "Sak");
    await userEvent.selectOptions(within(await playersPanel()).getByLabelText(statsLabel), GOALS.stat);
    await userEvent.click(within(await nameHead()).getByRole("button"));
    await userEvent.click(within(await playersPanel()).getByRole("button", { name: selectLabel(CHOSEN.name) }));
    expect(screen.getByRole("button", { name: draftPlayerWords(CHOSEN.name) })).toHaveProperty("disabled", false);

    await userEvent.click(screen.getByRole("link", { name: new RegExp(`^${playerCardWords}`) }));
    await waitFor(() => expect(screen.queryByRole("region", { name: PLAYERS_TITLE })).toBeNull());
    // Team 1 takes Saka while the card is open.
    app.draft.useBoard.mockReturnValue({ ...emptyBoard, picks: [{ pick: 1, teamId: draftOrder[0].teamId, auto: false, player: { playerId: CHOSEN.playerId, name: CHOSEN.name, clubShortName: "ARS", clubName: "Arsenal", position: "W" } }] });
    app.back();

    expect((await wingers()).getAttribute("aria-pressed")).toBe("true");
    expect(within(await playersPanel()).getByLabelText<HTMLInputElement>(findLabel).value).toBe("Sak");
    expect(within(await playersPanel()).getByLabelText<HTMLSelectElement>(statsLabel).value).toBe(GOALS.stat);
    expect((await nameHead()).getAttribute("aria-sort")).toBe("ascending");
    // A man drafted since says whose he is, with no Draft button (S04.81).
    expect(await screen.findByText(takenWords(draftOrder[0].name))).toBeTruthy();
    expect(screen.queryByRole("button", { name: draftPlayerWords(CHOSEN.name) })).toBeNull();
  });
});

describe("a switch to another league in the top bar", () => {
  const OWN = { stat: "league:involvements", name: "Involvements", shortCode: "INV" };
  const other = { ...league, leagueId: miniBeta.leagueId, name: miniBeta.name };
  const inTwo = managerIn(league, other);
  const room = { draft: { draft: liveDraft({ picksMade: 1 }), players: [CHOSEN, ALSO_FOUND, LEFT_OUT], scouting: { ownStats: [OWN] } } };
  const stat = async () => within(await playersPanel()).getByLabelText<HTMLSelectElement>(statsLabel);

  it("S16.1: opens the other league's draft room as new, no tab, own stat or man of the last one's kept (#4629)", async () => {
    const app = openApp(DRAFT_PATH, inTwo, room);
    await userEvent.click(await wingers());
    await userEvent.selectOptions(await stat(), OWN.stat);
    await userEvent.click(within(await playersPanel()).getByRole("button", { name: selectLabel(CHOSEN.name) }));
    expect(screen.getByRole("button", { name: draftPlayerWords(CHOSEN.name) })).toBeTruthy();

    app.becomes({ ...inTwo, currentLeagueId: other.leagueId });

    await waitFor(() => expect(screen.queryByRole("button", { name: draftPlayerWords(CHOSEN.name) })).toBeNull());
    expect((await wingers()).getAttribute("aria-pressed")).toBe("false");
    expect((await stat()).value).not.toBe(OWN.stat);
  });
});
