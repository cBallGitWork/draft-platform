// What the after-release check (spec/20, Every release) points at and needs lives with the setup
// command, in scripts/live-site.mjs; this file adds only the check's own words and its judgements
// of the site's reply and of the main screens it opens. signIn.live.spec.ts reads it,
// tests/smoke/releaseCheck.spec.ts shows those judgements going red on the link limit and on a
// broken screen, and .github/workflows/release-check.yml passes
// CHECK_ENV's settings in by name.

import { expect, type Locator, type Page } from "@playwright/test";
import { CHECK_ENV } from "../../scripts/live-site.mjs";
import { MATCHUP_PATH, TABLE_PATH } from "../../src/frame/menu";
import { ERROR_PAGE_TITLE } from "../../src/frame/words";
import { LEAGUES_PATH } from "../../src/leagues/paths";
import { loadingWords as matchupLoadingWords, MATCHUP_TITLE } from "../../src/matchup/words";
import { replyWords } from "../../src/signIn/words";
import { loadingWords as tableLoadingWords, TABLE_PAGE_TITLE, TOTAL_POINTS_PAGE_TITLE } from "../../src/table/words";

export { CHECK_ENV, checkSecrets } from "../../scripts/live-site.mjs";

/** Why the check didn't run, said as it skips. */
export const SKIPPED_NO_SECRETS = `skipped: ${CHECK_ENV.email} or ${CHECK_ENV.resendKey} isn't set, so there's no live site to sign in to yet`;

/** What the check says when the site sent no link. */
export const NO_LINK_SENT = `the site sent no link ("${replyWords.tryLater}" is the hour's sign-in link limit)`;

/** The site's reply to the check's ask must be the one everyone gets once a link is on its way. The
 *  hour's limit on links for one address, reached by a run of releases, stops the check too, and
 *  that goes red like any other failure (Craig, 1 Nov 2026: "sure"; #908; S20.18). */
export async function expectLinkSent(reply: Locator) {
  await expect(reply).not.toBeEmpty();
  await expect(reply, NO_LINK_SENT).toHaveText(replyWords.checkYourEmail);
}

/** How long a main screen may take to load its data from the live site. */
const SCREEN_WAIT_MS = 30_000;

/** A main screen the check opens once signed in: where it is, its titles once loaded (a total
 *  points league's table is titled Table) and what it shows while it loads. */
type MainScreen = { path: string; titles: readonly string[]; loading: string };

/** The league's table and a matchup, the manager's own, opened after each release so a broken main
 *  screen turns the check red (Craig, 1 Dec 2026, #2876; S20.22). */
export const MAIN_SCREENS: readonly MainScreen[] = [
  { path: TABLE_PATH, titles: [TABLE_PAGE_TITLE, TOTAL_POINTS_PAGE_TITLE], loading: tableLoadingWords },
  { path: MATCHUP_PATH, titles: [MATCHUP_TITLE], loading: matchupLoadingWords },
];

/** What the check says when the check's account is in no league, so there's no table to open. */
export const SKIPPED_NO_LEAGUE = "the table and matchup skipped: the check's account is in no league on this site";

/** What the check says when a main screen showed the error page in its place. */
export const screenFailedWords = (path: string) => `${path} showed "${ERROR_PAGE_TITLE}"`;

/** Whether the signed-in check's account is in a league: the app sends someone in none to their
 *  leagues, and a manager on to My team (spec/12). */
export async function inALeague(page: Page) {
  await expect(page.getByRole("heading", { level: 1 }).first(), "the signed-in site was never drawn").toBeAttached();
  return new URL(page.url()).pathname !== LEAGUES_PATH;
}

/** The screen on `page` has loaded as itself: once drawn and its loading words gone, never the error
 *  page, and with one of its titles. */
export async function expectScreenShown(page: Page, { path, titles, loading }: MainScreen) {
  const pageTitle = (name: string) => page.getByRole("heading", { level: 1, name, exact: true });
  await expect(page.getByRole("heading", { level: 1 }).first(), `${path} was never drawn`).toBeAttached();
  await expect(page.getByText(loading), `${path} never loaded`).toHaveCount(0, { timeout: SCREEN_WAIT_MS });
  await expect(pageTitle(ERROR_PAGE_TITLE), screenFailedWords(path)).toHaveCount(0);
  const title = titles.map(pageTitle).reduce((either, next) => either.or(next));
  await expect(title, `${path} never showed its title`).toBeAttached();
}
