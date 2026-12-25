// Signing in on an e2e run (tests/e2e/): ask the sign-in page for a link, then read it from the
// emails the fake world caught instead of sending (scripts/fake-world.mjs).

import { expect, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { SIGN_IN_SUBJECT_START } from "../../convex/signIn/signInEmail";
import { convex, draftedLeague, E2E_ENV } from "../../scripts/e2e.mjs";
import { FAKE_PATH, type CaughtEmail } from "../../scripts/fake-world.mjs";
import { linkIn, newestMatch } from "../../scripts/sign-in-inbox.mjs";
import { signOutWords } from "../../src/frame/words";
import { signInWords } from "../../src/signIn/words";

/** Who a seed (`convex/e2e/seed.ts`) made. */
export type E2ESeed = { leagueId: string; leagueName: string; admin: string; commissioner: string; managers: string[] };

/** Who `convex/e2e/draftedLeague.ts` made: a drafted league's commissioner and bots. */
export type DraftedSeed = Awaited<ReturnType<typeof draftedLeague>>;

/** Who `convex/e2e/seed.ts` made for this run, and the bots of the league `convex/e2e/draftedLeague.ts` drafted. */
export const e2eSeed: E2ESeed & { drafted: DraftedSeed } = JSON.parse(process.env[E2E_ENV.seed] ?? "{}");

/** A league and people of a test's own, seeded now: its sign-ins leave the run's seed inside
 *  ASKS_PER_HOUR, and its draft can start without changing the run's league. With `bots`, its
 *  managers are seeded bots, whose auto-picks start the next clock at once (S20.49). */
export const newSeed = async ({ bots = false } = {}): Promise<E2ESeed> => JSON.parse(await convex(["run", "e2e/seed:seed", JSON.stringify({ bots })]));
/** A drafted league of a test's own, made now and drafted to its end: its trades and bids leave the
 *  run's drafted league as Tactics' test reads it. */
export const newDrafted = (): Promise<DraftedSeed> => draftedLeague();
const fakeWorld = process.env[E2E_ENV.fakeWorld];

/** How long the caught email and the signed-in app may take: an action sends it, then Convex redeems the code. */
export const WAIT_MS = 30_000;

/** Every email the fake world has caught, newest last. */
export async function caughtEmails(request: APIRequestContext): Promise<CaughtEmail[]> {
  return await (await request.get(`${fakeWorld}${FAKE_PATH}/emails`)).json();
}

/** Asks the sign-in page open on `page` for a link to `email`; says when, for `caughtLink`. */
export async function askForLink(page: Page, email: string): Promise<number> {
  await page.getByLabel(signInWords.emailLabel).fill(email);
  const since = Date.now();
  await page.getByRole("button", { name: signInWords.send }).click();
  return since;
}

/** The sign-in link emailed to `email` since `since`, once the fake world has caught it. The fake
 *  shares this machine's clock, so an earlier link, which `newestMatch`'s allowance for Resend's
 *  clock would take while the new one is on its way, is never read. */
export async function caughtLink(request: APIRequestContext, email: string, since: number, siteUrl: string): Promise<string> {
  let link: string | null = null;
  await expect(async () => {
    const sinceAsked = (await caughtEmails(request)).filter(({ created_at }) => Date.parse(created_at) >= since);
    link = linkIn(newestMatch(sinceAsked, { to: email, subject: SIGN_IN_SUBJECT_START, since })?.text, siteUrl);
    expect(link).not.toBeNull();
  }).toPass({ timeout: WAIT_MS });
  return link!;
}

/** A page in a browser of its own, signed in as nobody. */
export async function freshPage(browser: Browser, baseURL: string): Promise<Page> {
  return await (await browser.newContext({ baseURL })).newPage();
}

/** Passes once `page` shows the signed-in app. */
export const showsSignedIn = (page: Page) => expect(page.getByRole("button", { name: signOutWords })).toBeVisible({ timeout: WAIT_MS });

/** Signs `email` in through the sign-in page and the fake world's caught email. */
export async function signInByCaughtEmail(page: Page, request: APIRequestContext, siteUrl: string, email: string): Promise<void> {
  await page.goto("/");
  const since = await askForLink(page, email);
  await page.goto(await caughtLink(request, email, since, siteUrl));
  await showsSignedIn(page);
}
