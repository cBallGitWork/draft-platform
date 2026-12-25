// Lineup week's clock change (#2291; #3950): a gameweek whose first match kicks off the day after the UK's
// clocks change has its deadline 15 minutes before that kickoff, as My team shows it in UK time. On a
// league of its own, as convex/e2e/clockChange.ts moves one gameweek's matches and records the
// league's gameweeks before it as passed.

import { expect, test } from "@playwright/test";
import { KICKOFF_HOUR } from "../../convex/e2e/clockChange";
import { DEFAULT_DEADLINE_RULE } from "../../convex/gameweeks/deadline";
import { LOCALE, LONDON_ZONE, twelveHourWords } from "../../convex/shared/moments";
import { MINUTE_MS, MINUTES_PER_HOUR } from "../../convex/shared/time";
import { convex } from "../../scripts/e2e.mjs";
import { MY_TEAM_PATH } from "../../src/frame/menu";
import { deadlineHead, meterListLabel } from "../../src/myTeam/header/words";
import { newDrafted, signInByCaughtEmail, WAIT_MS } from "../support/e2eSignIn";

test.use({ timezoneId: LONDON_ZONE });

/** The UK day `at` falls on, as My team's deadline writes it: "Mon 29 Mar". */
const ukDateWords = (at: number) => new Intl.DateTimeFormat(LOCALE, { timeZone: LONDON_ZONE, weekday: "short", day: "numeric", month: "short" }).format(at);

test("S03.3 S03.7: a gameweek kicking off the day after the clocks change has its deadline 15 minutes before, in UK time", async ({ page, request, baseURL }) => {
  test.slow(); // a league drafted of its own before a sign-in
  const drafted = await newDrafted();
  const { gameweek, firstKickoff } = JSON.parse(await convex(["run", "e2e/clockChange:kickOffAfterClockChange", JSON.stringify({ leagueId: drafted.leagueId })]));
  await signInByCaughtEmail(page, request, baseURL!, drafted.managers[0]);
  await page.goto(MY_TEAM_PATH);

  // 8pm UK the day after the change, so 7.45pm UK: an hour out either way if the clock were wrong.
  const { minutesBeforeFirstKickoff } = DEFAULT_DEADLINE_RULE;
  const deadline = `${ukDateWords(firstKickoff - minutesBeforeFirstKickoff * MINUTE_MS)}, ${twelveHourWords(KICKOFF_HOUR - 1, MINUTES_PER_HOUR - minutesBeforeFirstKickoff)}`;
  const meters = page.getByRole("group", { name: meterListLabel });
  await expect(meters.getByText(deadlineHead(gameweek), { exact: true })).toBeVisible({ timeout: WAIT_MS });
  await expect(meters.getByText(deadline)).toBeVisible();
});
