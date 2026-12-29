// A squad changed on an e2e run (tests/e2e/) as people change it on screen: the first starter's name
// read off a manager's Tactics, and the commissioner's release on Squads (spec/15, Assigning players).

import { expect, type Page } from "@playwright/test";
import { STARTER_COUNT } from "../../convex/lineup/lineup";
import { KEEPER_POSITION } from "../../convex/lineup/pitch";
import { COMMISSIONER_SQUADS_PATH, MY_TEAM_PATH } from "../../src/frame/menu";
import { releaseWords, TEAMS_TITLE } from "../../src/squads/words";
import { pitchLabel, selectionTableLabel, whoseRoleWords } from "../../src/myTeam/tactics/words";
import { WAIT_MS } from "./e2eSignIn";

/** A starter's Role ▾, its name ending in whose role it is (`roleLabel`). */
export const ROLE_BUTTON = new RegExp(`, .+${whoseRoleWords("")}$`);

export const squadTable = (page: Page) => page.getByRole("table", { name: selectionTableLabel });
export const pitchStarters = (page: Page) => page.getByRole("group", { name: pitchLabel }).getByRole("button");

/** My team's Tactics open, its squad table and its eleven on the pitch shown. */
export async function onTactics(page: Page) {
  await page.goto(MY_TEAM_PATH);
  await expect(squadTable(page)).toBeVisible({ timeout: WAIT_MS });
  await expect(pitchStarters(page)).toHaveCount(STARTER_COUNT, { timeout: WAIT_MS });
}

/** The name of the `nth` starter in the squad table, from 0, the keeper, read off his Role ▾. */
export async function starterName(page: Page, nth: number): Promise<string> {
  const label = (await squadTable(page).getByRole("button", { name: ROLE_BUTTON }).nth(nth).getAttribute("aria-label"))!;
  return label.replace(/^[^,]+, /, "").slice(0, -whoseRoleWords("").length);
}

/** The names of the men on the bench in the squad table who aren't keepers, by the chip each row
 *  shows: released first, they leave no sub for an outfield slot (`S05.92`). */
export async function benchOutfieldNames(page: Page): Promise<string[]> {
  // Past the Bench heading's row, each bench row's name is a button in its row header.
  const rows = squadTable(page).locator("tbody").nth(1).getByRole("row").filter({ has: page.getByRole("rowheader").getByRole("button") });
  const names: string[] = [];
  for (const row of await rows.all()) {
    if ((await row.getByRole("cell").first().textContent())!.includes(KEEPER_POSITION)) continue;
    names.push((await row.getByRole("rowheader").getByRole("button").first().textContent())!.trim());
  }
  return names;
}

/** The commissioner, signed in on a page of their own, releases `name` from whichever team holds him
 *  (spec/15, Assigning players), on Squads. */
export async function commissionerReleases(page: Page, name: string) {
  await page.goto(COMMISSIONER_SQUADS_PATH);
  const teams = page.getByRole("table", { name: TEAMS_TITLE }).getByRole("button");
  await expect(teams.first()).toBeVisible({ timeout: WAIT_MS });
  // His row's button reads his name, then his club.
  const him = page.getByRole("button", { name });
  for (const team of await teams.all()) {
    await team.click();
    const holds = await him.waitFor({ timeout: WAIT_MS / 2 }).then(() => true, () => false);
    if (holds) break;
  }
  await him.click();
  await page.getByRole("button", { name: releaseWords.button, exact: true }).click();
  await page.getByRole("button", { name: releaseWords.yes, exact: true }).click();
  await expect(him).toHaveCount(0, { timeout: WAIT_MS });
}
