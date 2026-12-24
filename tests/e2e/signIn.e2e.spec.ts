// The e2e run's own check (spec/20, S20.17): on the throwaway server, a seeded manager asks for a
// sign-in link, the fake world catches its email instead of sending it, and the link signs him in.

import { test } from "@playwright/test";
import { e2eSeed, signInByCaughtEmail } from "../support/e2e/signIn";

test("S20.17: a seeded manager signs in through the fake world's caught email", async ({ page, request, baseURL }) => {
  await signInByCaughtEmail(page, request, baseURL!, e2eSeed.managers[0]);
});
