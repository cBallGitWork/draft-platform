// The football an e2e run loads (spec/20, S20.17; #3869): the recorded Premier League, read through
// the fake world, every man with a position (S04.34), so a seeded manager's draft room lists enough
// of them for his league of four to fill its squads.

import { expect, test } from "@playwright/test";
import { SEEDED_MANAGERS } from "../../convex/e2e/seed";
import { squadMaximumFor, STARTING_SQUAD_MAXIMUMS } from "../../convex/rules/squadMaximums";
import { DRAFT_PATH } from "../../src/frame/menu";
import { selectLabel } from "../../src/draft/words";
import { e2eSeed, signInByCaughtEmail, WAIT_MS } from "../support/e2eSignIn";

/** A man in each recording: Arsenal's keeper from the season's squads, Newcastle's from the positions read's. */
const RECORDED_MEN = ["Raya", "Pope"];

test("S20.17, S04.34: a seeded manager's draft room lists the recorded players, enough for four squads", async ({ page, request, baseURL }) => {
  // The first manager: only the sign-in check also asks him a link, so the journey's asks for the
  // others (signInJourney.e2e.spec.ts) leave him inside ASKS_PER_HOUR.
  await signInByCaughtEmail(page, request, baseURL!, e2eSeed.managers[0]);
  await page.goto(DRAFT_PATH);
  for (const name of RECORDED_MEN) await expect(page.getByRole("button", { name: selectLabel(name) })).toBeVisible({ timeout: WAIT_MS });
  const listed = await page.getByRole("button", { name: new RegExp(`^${selectLabel("")}`) }).count();
  expect(listed).toBeGreaterThanOrEqual(SEEDED_MANAGERS * squadMaximumFor(STARTING_SQUAD_MAXIMUMS, SEEDED_MANAGERS));
});
