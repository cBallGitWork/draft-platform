// A drafted manager's Tactics (spec/20, S20.17; #3879): the run's league of bots is drafted before the
// tests start (convex/e2e/draftedLeague.ts), so a bot signed in has a full squad and eleven on the
// pitch, the lineup the switch tests (#2522) and lineup week (#2291) start from.

import { expect, test } from "@playwright/test";
import { STARTER_COUNT } from "../../convex/lineup/lineup";
import { MY_TEAM_PATH } from "../../src/frame/menu";
import { pitchLabel } from "../../src/myTeam/tactics/words";
import { e2eSeed, signInByCaughtEmail, WAIT_MS } from "../support/e2eSignIn";

test("S20.17: a manager of the drafted seeded league sees eleven starters on Tactics", async ({ page, request, baseURL }) => {
  await signInByCaughtEmail(page, request, baseURL!, e2eSeed.drafted.managers[0]);
  await page.goto(MY_TEAM_PATH);
  const pitch = page.getByRole("group", { name: pitchLabel });
  await expect(pitch.getByRole("button")).toHaveCount(STARTER_COUNT, { timeout: WAIT_MS });
});
