// A club's name opens its page (S18.6: "click the name anywhere, not the crest, like a hyperlink";
// #4163): heading the match page's team sheets and Player stats tables, and in the player card's
// next fixtures title, the mark beside it never part of the link.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { clubPath } from "../../../src/competition/paths";
import { matchTabsLabel, matchTabWords, playerStatsLabel, sheetLabel } from "../../../src/competition/words";
import { nextFixturesTitle } from "../../../src/playerCard/words";
import { ARSENAL as CARD_CLUB } from "../../support/convex/footballRows.harness";
import { ARSENAL, CHELSEA } from "../../support/src/competition.harness";
import { man, matchOf, openMatch } from "../../support/src/matchPage.harness";
import { openCard } from "../../support/src/playerCardScreen.harness";
import { league } from "../../support/src/shell.harness";

const MEN = [man(1, "Saka", "home"), man(4, "Palmer", "away")];

/** The panel holding `table`, its plate's club name a link to the club's page. */
function expectPlateLinks(table: HTMLElement, club: { code: number; name: string }) {
  const plate = within(table.closest("section")!);
  const link = plate.getByRole("link", { name: club.name });
  expect(link.getAttribute("href")).toBe(clubPath(club.code));
  expect(link.querySelector("[data-club-mark]")).toBeNull();
}

test("S18.6 the club names heading the team sheets and the Player stats tables link to their pages", async () => {
  openMatch({ match: matchOf({ men: MEN }) });
  for (const club of [ARSENAL, CHELSEA]) expectPlateLinks(await screen.findByRole("table", { name: sheetLabel(club.name) }), club);
  const tabs = await screen.findByRole("group", { name: matchTabsLabel });
  await userEvent.click(within(tabs).getByRole("button", { name: matchTabWords.playerStats }));
  for (const club of [ARSENAL, CHELSEA]) expectPlateLinks(screen.getByRole("table", { name: playerStatsLabel(club.name) }), club);
});

test("S18.6 the club's name in the player card's next fixtures title links to its page", async () => {
  openCard();
  const fixtures = await screen.findByRole("region", { name: nextFixturesTitle(CARD_CLUB.name) });
  expect(within(fixtures).getByRole("link", { name: CARD_CLUB.name }).getAttribute("href")).toBe(`${clubPath(CARD_CLUB.code)}?league=${league.leagueId}`);
});
