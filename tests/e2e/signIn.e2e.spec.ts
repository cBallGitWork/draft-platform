// The e2e run's own check (spec/20, S20.17): on the throwaway server, a seeded manager asks for a
// sign-in link, the fake world catches its email instead of sending it, and the link signs him in.

import { expect, test } from "@playwright/test";
import { signOutWords } from "../../src/frame/words";
import { askForLink, caughtLink, e2eSeed, WAIT_MS } from "../support/e2eSignIn";

test("S20.17: a seeded manager signs in through the fake world's caught email", async ({ page, request, baseURL }) => {
  const [email] = e2eSeed.managers;
  await page.goto("/");
  const since = await askForLink(page, email);
  await page.goto(await caughtLink(request, email, since, baseURL!));
  await expect(page.getByRole("button", { name: signOutWords })).toBeVisible({ timeout: WAIT_MS });
});
