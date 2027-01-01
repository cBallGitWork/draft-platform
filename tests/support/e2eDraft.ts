// The live draft on an e2e run (tests/e2e/): a seed of the test's own whose commissioner starts the
// draft from the draft room, and the room's header read as a manager sees it (src/draft/DraftPage.tsx).

import { expect, type APIRequestContext, type Browser, type BrowserContext, type Page, type ViewportSize } from "@playwright/test";
import { MINUTE_MS, SECOND_MS } from "../../convex/shared/time";
import { BOARD_TITLE, draftPlayerWords, onTheClockHead, pickHead, pickOfWords, selectLabel, startNowWords, yourTeamWords } from "../../src/draft/words";
import { COMMISSIONER_SETTINGS_PATH, DRAFT_PATH } from "../../src/frame/menu";
import { SETTINGS_DRAFT_HASH } from "../../src/leagueSettings/paths";
import { pickClockLabel } from "../../src/leagueSettings/words";
import { saveWords } from "../../src/rules/words";
import { tableTabLink } from "../../src/table/paths";
import { TABLE_PAGE_TITLE } from "../../src/table/words";
import { freshPage, newSeed, signInByCaughtEmail, WAIT_MS, type E2ESeed } from "./e2eSignIn";

/** A browser of its own for `email`, signed in, on the draft room; `viewport` its window, the desk's by default. */
export async function inDraftRoom(browser: Browser, baseURL: string, email: string, viewport?: ViewportSize): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ baseURL, viewport });
  const page = await context.newPage();
  await signInByCaughtEmail(page, context.request, baseURL, email);
  await page.goto(DRAFT_PATH);
  return { context, page };
}

/** The commissioner, signed in on `page`, sets the league's pick clock to `seconds` in League
 *  settings' draft panel, and goes back to the draft room. */
export async function setPickClock(page: Page, seconds: number) {
  await page.goto(`${COMMISSIONER_SETTINGS_PATH}#${SETTINGS_DRAFT_HASH}`);
  const panel = page.locator(`#${SETTINGS_DRAFT_HASH}`);
  await panel.getByLabel(pickClockLabel, { exact: true }).fill(String(seconds));
  await panel.getByRole("button", { name: saveWords, exact: true }).click();
  await expect(panel.getByText(/^Saved/)).toBeVisible({ timeout: WAIT_MS });
  await page.goto(DRAFT_PATH);
}

/** The draft room's board on `page`. */
export const boardOn = (page: Page) => page.getByRole("region", { name: BOARD_TITLE });

/** A seed of the test's own with its draft started by its commissioner, pick 1, its first
 *  manager's, on the clock (the order is the order the teams joined, spec/04). */
export async function startedDraft(browser: Browser, request: APIRequestContext, baseURL: string): Promise<E2ESeed> {
  const seed = await newSeed();
  const commissioner = await freshPage(browser, baseURL);
  await signInByCaughtEmail(commissioner, request, baseURL, seed.commissioner);
  await commissioner.goto(DRAFT_PATH);
  await commissioner.getByRole("button", { name: startNowWords }).click();
  await expect(fact(commissioner, onTheClockHead)).toBeVisible({ timeout: WAIT_MS });
  await commissioner.context().close();
  return seed;
}

/** The pick clock, beside the team on it. */
const CLOCK = /\d+:\d\d/;

/** The reading under the header's `head`, matched whole. */
const fact = (page: Page, head: string) =>
  page.locator("dt").filter({ hasText: new RegExp(`^${head}$`) }).locator("xpath=following-sibling::dd[1]");

/** Passes once the header has pick `pick` on the clock, whoever's it is. */
export const expectOnTheClock = (page: Page, pick: number) =>
  expect(fact(page, pickHead)).toHaveText(new RegExp(`^${pickOfWords(pick, 0).replace(/0$/, "\\d+")}$`), { timeout: WAIT_MS });

/** How many picks the draft on `page` has, from its header: "1 of 80". */
export async function picksInDraft(page: Page): Promise<number> {
  const reading = fact(page, pickHead);
  await expect(reading).toBeVisible({ timeout: WAIT_MS });
  return Number((await reading.innerText()).trim().split(" ").at(-1));
}

/** Passes once `page`, in the room as the last pick's 10 seconds ran out, has been taken to the draft
 *  report on the Table page's Draft tab (S04.84); `timeout` how long the draft may take to end. */
export async function expectTakenToReport(page: Page, timeout: number) {
  const { to, search } = tableTabLink("draft");
  await expect(page).toHaveURL((url) => url.pathname === to && url.searchParams.get("tab") === search.tab, { timeout });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(TABLE_PAGE_TITLE, { timeout: WAIT_MS });
}

/** Passes once the header has pick `pick` on the clock, the reader's own team's. */
export async function expectHisPick(page: Page, pick: number) {
  await expectOnTheClock(page, pick);
  await expect(fact(page, onTheClockHead)).toHaveText(new RegExp(`${yourTeamWords("").replace(/[()]/g, "\\$&")} ${CLOCK.source}$`));
}

/** The seconds the header's clock shows the pick on the clock has left. */
export async function secondsLeft(page: Page): Promise<number> {
  const [minutes, seconds] = (await fact(page, onTheClockHead).innerText()).match(CLOCK)![0].split(":").map(Number);
  return (minutes * MINUTE_MS) / SECOND_MS + seconds;
}

/** Selects the first player the room lists, and says who. */
export async function selectFirstPlayer(page: Page): Promise<string> {
  const select = page.getByRole("button", { name: new RegExp(`^${selectLabel("")}`) }).first();
  await expect(select).toBeVisible({ timeout: WAIT_MS });
  const name = (await select.getAttribute("aria-label"))?.slice(selectLabel("").length) ?? (await select.innerText());
  await select.click();
  return name;
}

/** Presses Draft on the selected player, `name`. */
export const pressDraft = (page: Page, name: string) => page.getByRole("button", { name: draftPlayerWords(name) }).click();
