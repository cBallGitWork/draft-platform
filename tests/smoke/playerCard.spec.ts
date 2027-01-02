// The player card in a real browser on the dev server's preview: opened from Scouting, its game
// log's Scoring | All stats switch and a match row's breakdown (#1027); and its claim or drop
// (#1200): the preview manager drops his own Saka, whose card keeps Arsenal's postponed match, claims James off waivers naming Saka to go, and
// picks up Raya; the preview saves nothing and says so. Fails on any console or page error (errorsTest.ts).

import { expect } from "@playwright/test";
import { PHONE } from "../../scripts/viewports.mjs";
import { previewSaid, proLeague } from "../../src/shared/preview";
import { playerCardPath } from "../../src/playerCard/paths";
import { previewPlayerCard, previewWaiverOutcomes } from "../../src/playerCard/preview";
import { SCOUTING_PATH } from "../../src/frame/menu";
import { previewPlayers } from "../../src/scouting/preview";
import { availabilityWords, nameLabel, PLAYERS_TITLE } from "../../src/scouting/words";
import { breakdownLabel, claimWords, confirmDropWords, confirmSignWords, dropWords, logViews, pickUpWords, postponedWords, SEASON_TITLE, seasonTotalWords, whoGoesLabel } from "../../src/playerCard/words";
import { test } from "../support/smoke/errorsTest";
import { expectNothingUnderASecondPress } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";
import { meetingRead } from "../support/src/clubCode";

/** A Scouting preview player's code, by his name: the preview manager's own Saka, Raya a free agent
 *  and James on waivers. */
const codeOf = (name: string) => previewPlayers.find((player) => player.name === name)!.playerId;
const codeOfClub = (name: string) => previewPlayers.find((player) => player.name === name)!.club.clubId;
const SAKA = codeOf("Saka");
const RAYA = codeOf("Raya");
const JAMES = codeOf("James");

test.describe("the player card, on the dev server's preview", { tag: "@dev" }, () => {
  test("opens from Scouting, switches its game log to every stat and shows a match's breakdown (#1027)", async ({ page }) => {
    await page.goto(previewUrl(SCOUTING_PATH, "manager"));
    // Scouting opens on free agents (#1028); Palmer is owned, and found by name whatever page he is on.
    await page.getByText(availabilityWords.all, { exact: true }).click();
    await page.getByLabel(nameLabel).fill("Palmer");
    await page.getByRole("region", { name: PLAYERS_TITLE }).getByRole("link", { name: "Palmer" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Palmer", exact: true })).toBeVisible();

    // Scoring shows the categories that score at CAM; All stats every stat held, big chances among them.
    const season = page.getByRole("region", { name: SEASON_TITLE });
    await expect(season.getByRole("columnheader", { name: /Big chances created/ })).toHaveCount(0);
    await season.getByText(logViews.all, { exact: true }).click();
    await expect(season.getByRole("columnheader", { name: /Big chances created/ })).toHaveCount(1);

    // The newest match is selected; pressing the one before it shows its breakdown instead. His
    // matches are his club's in Football's preview (#2455).
    const { gameweek, home, away, score } = previewPlayerCard.usePlayerCard(proLeague.leagueId, codeOf("Palmer"), Date.now())!.matches[1];
    const atHome = home.clubId === codeOfClub("Palmer");
    const against = meetingRead(atHome ? away : home, atHome);
    await expect(season.getByRole("rowheader", { name: seasonTotalWords })).toBeVisible();
    await season.getByRole("button", { name: against }).first().click();
    await expect(page.getByRole("region", { name: `GW${gameweek}, ${against} ${score!.home}–${score!.away}` })).toBeVisible();
    await expect(page.getByLabel(breakdownLabel(gameweek)).getByText(/^Minutes/)).toBeVisible();
  });

  test("drops, claims and picks up", async ({ page }) => {
    const card = (code: number) => page.goto(previewUrl(playerCardPath(proLeague.leagueId, code), "manager"));
    const said = (outcome: string) => expect(page.getByRole("alert")).toHaveText(previewSaid(outcome));

    await card(SAKA);
    // Arsenal's match Football's preview postponed keeps its row in his game log (#2466).
    await expect(page.getByRole("region", { name: SEASON_TITLE }).getByText(postponedWords)).toBeVisible();
    await page.getByRole("button", { name: dropWords }).click();
    await expect(page.getByText(confirmDropWords("Saka"))).toBeVisible();
    await page.getByRole("button", { name: dropWords }).click();
    await said(previewWaiverOutcomes.drop);

    await card(JAMES);
    // Beside Bid, when bids on him settle and who bids first (#2648).
    await expect(page.getByText(/^Bids settle .+\. Bottom of the table bids first\.$/)).toBeVisible();
    await page.getByLabel(whoGoesLabel).selectOption({ label: "Saka" });
    await page.getByRole("button", { name: claimWords }).click();
    await said(previewWaiverOutcomes.claim);

    await card(RAYA);
    await page.getByRole("button", { name: pickUpWords, exact: true }).click();
    await said(previewWaiverOutcomes.pickUp);
    // Naming a man to go, he is asked first (S08.59).
    await page.getByLabel(whoGoesLabel).selectOption({ label: "Saka" });
    await page.getByRole("button", { name: pickUpWords, exact: true }).click();
    await expect(page.getByText(confirmSignWords("Raya", "Saka"))).toBeVisible();
    await page.getByRole("button", { name: pickUpWords, exact: true }).click();
    await said(previewWaiverOutcomes.pickUp);
  });

  test("S08.59: pressing Sign twice on a phone asks, and signs nobody", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto(previewUrl(playerCardPath(proLeague.leagueId, RAYA), "manager"));
    await page.getByLabel(whoGoesLabel).selectOption({ label: "Saka" });
    await expectNothingUnderASecondPress(page, page.getByRole("button", { name: pickUpWords, exact: true }), page.getByText(confirmSignWords("Raya", "Saka")));
  });

  // The desk's tight controls kept a list's padding at 8px, so its arrow sat on its words (#4536).
  test("keeps room for the arrow at the end of a free agent's Drop list on the desk (#4536)", async ({ page }) => {
    await page.goto(previewUrl(playerCardPath(proLeague.leagueId, RAYA), "manager"));
    await expect(page.getByLabel(whoGoesLabel)).toHaveCSS("padding-right", "24px");
  });
});
