// Regression case DR-070 (spec/04, The picks, S04.20; #2340), in a real browser: Ann is on the clock
// and her network drops as she presses Draft. Back within the clock, the pick her app re-sends lands
// once; back after the clock ran out and auto-pick took for her, it is refused, and she's shown what
// happened. Below the browser, tests/convex/draft/pickRaces.test.ts holds both (#2341). Each case
// seeds a league of its own, so its draft starts with every squad empty, and its first manager,
// first to join, has the first pick.

import { expect, test, type Browser } from "@playwright/test";
import { PICK_SECONDS_FEWEST } from "../../convex/draft/draftLimits";
import { pickRefusals } from "../../convex/draft/draftPicks";
import { convex } from "../../scripts/e2e.mjs";
import { draftPlayerWords, selectLabel, startNowWords, undoMyPickWords } from "../../src/draft/words";
import { autoWords } from "../../src/shared/words";
import { boardOn, inDraftRoom, setPickClock } from "../support/e2eDraft";
import { WAIT_MS } from "../support/e2eSignIn";

/** The man Ann picks: Arsenal's keeper, in the recorded season's squads. */
const PICKED = "Raya";
/** How long Ann stays cut off when she's back within the clock. */
const CUT_OFF_MS = 3_000;

/** `words` with every character a regular expression treats specially escaped. */
const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A league of the case's own: Ann, its first manager, in her draft room with PICKED open, and the
 *  commissioner's draft started, its clock `pickSeconds` long when given (League settings). Says
 *  when Ann's Draft button can be pressed. */
async function annOnTheClock(browser: Browser, baseURL: string, pickSeconds?: number) {
  const { commissioner, managers } = JSON.parse(await convex(["run", "e2e/seed:seed"])) as { commissioner: string; managers: string[] };
  const ann = await inDraftRoom(browser, baseURL, managers[0]);
  await ann.page.getByRole("button", { name: selectLabel(PICKED) }).click({ timeout: WAIT_MS });
  const runner = await inDraftRoom(browser, baseURL, commissioner);
  if (pickSeconds !== undefined) await setPickClock(runner.page, pickSeconds);
  await runner.page.getByRole("button", { name: startNowWords }).click({ timeout: WAIT_MS });
  const draft = ann.page.getByRole("button", { name: draftPlayerWords(PICKED) });
  await expect(draft).toBeEnabled({ timeout: WAIT_MS });
  return { ann, runner, draft };
}

test("DR-070, S04.20: Ann's network drops as she presses Draft and is back within the clock: the pick lands once", async ({ browser, baseURL }) => {
  const { ann, runner, draft } = await annOnTheClock(browser, baseURL!);
  await ann.context.setOffline(true);
  await draft.click();
  // Held while she's cut off: the commissioner, online, sees no pick yet.
  await runner.page.waitForTimeout(CUT_OFF_MS);
  await expect(boardOn(runner.page).getByText(PICKED)).toHaveCount(0);
  await ann.context.setOffline(false);

  await expect(ann.page.getByRole("button", { name: undoMyPickWords(PICKED) })).toBeVisible({ timeout: WAIT_MS });
  for (const { page } of [ann, runner]) await expect(boardOn(page).getByText(PICKED)).toHaveCount(1);
  await expect(ann.page.getByRole("alert")).toHaveCount(0);
});

test("DR-070, S04.20: Ann's network drops as she presses Draft and is back after her clock ran out: the re-sent pick is refused, saying auto-pick took for her", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const { ann, runner, draft } = await annOnTheClock(browser, baseURL!, PICK_SECONDS_FEWEST);
  await ann.context.setOffline(true);
  await draft.click();
  // The commissioner, online, sees auto-pick take Ann's pick once her clock runs out.
  await expect(boardOn(runner.page).getByText(new RegExp(`, ${autoWords}$`))).toBeVisible({ timeout: PICK_SECONDS_FEWEST * 1_000 + WAIT_MS });
  await ann.context.setOffline(false);

  const [before, after] = pickRefusals.tooLateAuto("\0").split("\0").map(escaped);
  await expect(ann.page.getByRole("alert")).toHaveText(new RegExp(`^${before}.+${after}$`), { timeout: WAIT_MS });
  await expect(boardOn(ann.page).getByText(PICKED)).toHaveCount(0);
});
