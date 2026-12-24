// The e2e run's own check (spec/20, S20.17): on the throwaway server, a seeded manager asks for a
// sign-in link, the fake world catches its email instead of sending it, and the link signs him in.

import { expect, test } from "@playwright/test";
import { SIGN_IN_SUBJECT_START } from "../../convex/signIn/signInEmail";
import { E2E_ENV } from "../../scripts/e2e.mjs";
import { FAKE_PATH, type CaughtEmail } from "../../scripts/fake-world.mjs";
import { linkIn, newestMatch } from "../../scripts/sign-in-inbox.mjs";
import { signOutWords } from "../../src/frame/words";
import { signInWords } from "../../src/signIn/words";

const seed: { managers: string[] } = JSON.parse(process.env[E2E_ENV.seed] ?? "{}");
const fakeWorld = process.env[E2E_ENV.fakeWorld];

/** How long the caught email and the signed-in app may take: an action sends it, then Convex redeems the code. */
const WAIT_MS = 30_000;

test("S20.17: a seeded manager signs in through the fake world's caught email", async ({ page, request, baseURL }) => {
  const [email] = seed.managers;
  await page.goto("/");
  await page.getByLabel(signInWords.emailLabel).fill(email);
  const since = Date.now();
  await page.getByRole("button", { name: signInWords.send }).click();

  let link: string | null = null;
  await expect(async () => {
    const caught: CaughtEmail[] = await (await request.get(`${fakeWorld}${FAKE_PATH}/emails`)).json();
    link = linkIn(newestMatch(caught, { to: email, subject: SIGN_IN_SUBJECT_START, since })?.text, baseURL!);
    expect(link).not.toBeNull();
  }).toPass({ timeout: WAIT_MS });

  await page.goto(link!);
  await expect(page.getByRole("button", { name: signOutWords })).toBeVisible({ timeout: WAIT_MS });
});
