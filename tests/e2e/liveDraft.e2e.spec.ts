// Regression journey J3 (#2290): the live draft, four managers each in a browser of their own and
// the commissioner in a fifth, on the throwaway server. Queues set; each pick shows on every other
// screen; an undo inside its 10 seconds; a clock run out into auto-pick from the queue; a pause and
// a resume; then each manager hands his picks to auto-pick and the draft runs to its end, every
// squad full and inside the squad rules. The managers are seeded bots, so their auto-picks run back
// to back (S20.49), never 10 seconds a pick.
//
// Its edge cases: a pick after auto-pick refused, and a pick re-sent after a dropped connection
// (#2191), are droppedPick.e2e.spec.ts's; a reload on the clock (#2201) is draftReload.e2e.spec.ts's.
// The rest are below: a manager removed on the clock (S04.5), a slow laptop clock (S04.24, #2211),
// and the on-the-clock email only on clocks over 10 minutes (spec/11).

import { expect, test, type Page } from "@playwright/test";
import { UP_NEXT_EMAIL_OVER_MS } from "../../convex/draft/draftLetters";
import { upNextEmailSubject } from "../../convex/mail/draftLetterWords";
import { SEEDED_MANAGERS } from "../../convex/e2e/seed";
import { MINUTE_MS, SECOND_MS } from "../../convex/shared/time";
import {
  AUTO_PICK_TITLE,
  addToQueueWords,
  pauseWords,
  pickOfHead,
  queueListLabel,
  resumeWords,
  selectLabel,
  slotWords,
  startNowWords,
  stateWords,
  takeControlBackWords,
  turnOnAutoPickWords,
  undoMyPickWords,
} from "../../src/draft/words";
import { autoWords } from "../../src/shared/words";
import { COMMISSIONER_SQUADS_PATH, DRAFT_PATH } from "../../src/frame/menu";
import { MANAGER_TITLE, noManagerWords, removeWords, squadTableLabel, TEAMS_TITLE } from "../../src/squads/words";
import { boardOn, expectHisPick, expectOnTheClock, expectTakenToReport, inDraftRoom, pressDraft, secondsLeft, selectFirstPlayer, setPickClock, startedDraft } from "../support/e2eDraft";
import { caughtEmails, type E2ESeed, freshPage, newSeed, signInByCaughtEmail, WAIT_MS } from "../support/e2eSignIn";

/** The journey's pick clock: long enough for a pick, its undo and the pick again, short enough to run out. */
const JOURNEY_CLOCK_SECONDS = 30;
/** The man the first manager picks, undoes and picks again: Arsenal's keeper, in the recorded squads. */
const PICKED = "Raya";
/** The man the second manager queues, whom auto-pick takes when his clock runs out: Newcastle's keeper. */
const QUEUED = "Pope";
/** How long the paused clock is watched standing still. */
const PAUSE_WATCH_MS = 3 * SECOND_MS;
/** How far two screens' clocks may read apart, a second ticking between the reads. */
const CLOCK_SLACK_SECONDS = 1;
/** The slow laptop's clock, behind the server's (S04.24: "2 minutes slow"). */
const SLOW_BY_MS = 2 * MINUTE_MS;

// Each test opens browsers of its own, which outlive it unless closed: none uses the page Playwright gives.
test.afterEach(async ({ browser }) => {
  for (const context of browser.contexts()) await context.close();
});

/** The draft room's title on `page`, which carries the draft's state: "Draft Live". */
const titleOn = (page: Page) => page.getByRole("heading", { level: 1 });

/** The end of an auto-pick's cell on the board, round `round`'s pick `pick`: "MCI, 1.02, auto". */
const autoPickCell = (round: number, pick: number) => new RegExp(`, ${slotWords(round, pick).replace(".", "\\.")}, ${autoWords}$`);

/** Selects `name` in the draft room's list on `page`. */
const select = (page: Page, name: string) => page.getByRole("button", { name: selectLabel(name) }).click({ timeout: WAIT_MS });

/** Puts `name`, selected on `page`, in his queue, and passes once the queue lists him. */
async function queue(page: Page, name: string) {
  await page.getByRole("button", { name: addToQueueWords, exact: true }).click();
  await expect(page.getByRole("list", { name: queueListLabel }).getByText(name)).toBeVisible({ timeout: WAIT_MS });
}

/** How many picks the draft on `page` has, from its header: "Pick 1 of 80". */
async function picksInDraft(page: Page): Promise<number> {
  const head = page.locator("dt").filter({ hasText: new RegExp(`^${pickOfHead(0, 0).replaceAll("0", "\\d+")}$`) });
  await expect(head).toBeVisible({ timeout: WAIT_MS });
  return Number((await head.innerText()).trim().split(" ").at(-1));
}

test("J3, S04.29, S04.28, S04.19: four managers draft live: a pick shows on every screen, an undo, a clock run out into auto-pick from the queue, a pause, and every finished squad full and legal", async ({ browser, baseURL }) => {
  test.setTimeout(6 * MINUTE_MS); // five sign-ins, a run-out clock and a draft run to its end
  const seed = await newSeed({ bots: true });
  const runner = await inDraftRoom(browser, baseURL!, seed.commissioner);
  await setPickClock(runner.page, JOURNEY_CLOCK_SECONDS);
  const managers = [];
  for (const email of seed.managers) managers.push((await inDraftRoom(browser, baseURL!, email)).page);
  const [first, second, third] = managers;
  const everyone = [runner.page, ...managers];

  // Queues set before the start: the second manager's is the one auto-pick will read.
  await select(first, PICKED);
  await queue(first, PICKED);
  await select(second, QUEUED);
  await queue(second, QUEUED);
  for (const page of managers.slice(2)) await queue(page, await selectFirstPlayer(page));

  await runner.page.getByRole("button", { name: startNowWords }).click({ timeout: WAIT_MS });
  await expectHisPick(first, 1);
  const picks = await picksInDraft(first);
  expect(picks % SEEDED_MANAGERS).toBe(0);

  // The first pick shows on every screen; undone inside its 10 seconds, it goes from every one.
  await select(first, PICKED);
  await pressDraft(first, PICKED);
  for (const page of everyone) await expect(boardOn(page).getByText(PICKED)).toHaveCount(1, { timeout: WAIT_MS });
  // The Draft button is Undo, naming him, for those 10 seconds, its time left under it.
  await first.getByRole("button", { name: undoMyPickWords(PICKED) }).click();
  for (const page of everyone) await expect(boardOn(page).getByText(PICKED)).toHaveCount(0, { timeout: WAIT_MS });
  await expectHisPick(first, 1);
  await select(first, PICKED);
  await pressDraft(first, PICKED);
  for (const page of everyone) await expect(boardOn(page).getByText(PICKED)).toHaveCount(1, { timeout: WAIT_MS });

  // The second manager lets his clock run out: auto-pick takes his queue's man, "auto" for everyone.
  await expectHisPick(second, 2);
  for (const page of everyone) {
    await expect(boardOn(page).getByText(autoPickCell(1, 2))).toBeVisible({ timeout: (JOURNEY_CLOCK_SECONDS * SECOND_MS) + WAIT_MS });
    await expect(boardOn(page).getByText(QUEUED)).toHaveCount(1);
  }

  // The commissioner pauses on the third pick: everyone sees it, and its clock stands still until he resumes.
  await expectHisPick(third, 3);
  await runner.page.getByRole("button", { name: pauseWords }).click();
  for (const page of everyone) await expect(titleOn(page)).toContainText(stateWords.paused, { timeout: WAIT_MS });
  const pausedAt = await secondsLeft(third);
  await third.waitForTimeout(PAUSE_WATCH_MS);
  expect(await secondsLeft(third)).toBe(pausedAt);
  await runner.page.getByRole("button", { name: resumeWords }).click();
  for (const page of everyone) await expect(titleOn(page)).toContainText(stateWords.live, { timeout: WAIT_MS });

  // On auto-pick the panel gives way to the notice under the title bar, whose Take control back
  // brings it back (S04.29), while the others still hold the clock.
  const autoPickPanelOn = (page: Page) => page.getByRole("region", { name: AUTO_PICK_TITLE });
  await autoPickPanelOn(first).getByRole("button", { name: turnOnAutoPickWords }).click();
  await expect(autoPickPanelOn(first)).toHaveCount(0, { timeout: WAIT_MS });
  await first.getByRole("button", { name: takeControlBackWords }).click({ timeout: WAIT_MS });
  await expect(autoPickPanelOn(first)).toBeVisible({ timeout: WAIT_MS });

  // Each hands the rest to auto-pick, and the draft runs to its end: everyone in the room is taken to its report (S04.84).
  for (const page of managers) await page.getByRole("region", { name: AUTO_PICK_TITLE }).getByRole("button", { name: turnOnAutoPickWords }).click();
  for (const page of everyone) await expectTakenToReport(page, 2 * MINUTE_MS);

  // The Draft check: every squad holds a pick a round, and Squads warns of no squad rule broken.
  await runner.page.goto(COMMISSIONER_SQUADS_PATH);
  const teams = runner.page.getByRole("table", { name: TEAMS_TITLE }).getByRole("button");
  await expect(teams).toHaveCount(SEEDED_MANAGERS, { timeout: WAIT_MS });
  for (const team of await teams.all()) {
    await team.click();
    const squad = runner.page.getByRole("table", { name: new RegExp(`${squadTableLabel("")}$`) });
    await expect(squad.locator("tbody tr")).toHaveCount(picks / SEEDED_MANAGERS, { timeout: WAIT_MS });
    await expect(squad.locator("xpath=ancestor::section[1]").getByRole("status")).toHaveCount(0);
  }
});

test("S04.5: the commissioner removes the manager on the clock, and his team's pick is made at once, not at the clock's end", async ({ browser, request, baseURL }) => {
  test.setTimeout(3 * MINUTE_MS);
  const seed = await newSeed();
  const runner = await freshPage(browser, baseURL!);
  await signInByCaughtEmail(runner, request, baseURL!, seed.commissioner);
  await runner.goto(DRAFT_PATH);
  await runner.getByRole("button", { name: startNowWords }).click({ timeout: WAIT_MS });
  await expectOnTheClock(runner, 1);
  const clockLeft = await secondsLeft(runner);

  // His team, found on Squads by his email, the first to join and so on the clock.
  await runner.goto(COMMISSIONER_SQUADS_PATH);
  const teams = runner.getByRole("table", { name: TEAMS_TITLE }).getByRole("button");
  await expect(teams.first()).toBeVisible({ timeout: WAIT_MS });
  const his = runner.getByText(seed.managers[0], { exact: true });
  for (const team of await teams.all()) {
    await team.click();
    if (await his.waitFor({ timeout: WAIT_MS / 2 }).then(() => true, () => false)) break;
  }
  const removedAt = Date.now();
  await runner.getByRole("button", { name: new RegExp(`^${removeWords.button("")}`) }).click();
  await runner.getByRole("button", { name: removeWords.yes, exact: true }).click();
  await expect(runner.getByRole("region", { name: MANAGER_TITLE }).getByText(noManagerWords, { exact: true })).toBeVisible({ timeout: WAIT_MS });

  await runner.goto(DRAFT_PATH);
  await expect(boardOn(runner).getByText(autoPickCell(1, 1))).toBeVisible({ timeout: WAIT_MS });
  expect(Date.now() - removedAt).toBeLessThan(clockLeft * SECOND_MS);
});

test("S04.24: a manager whose laptop clock is 2 minutes slow sees the same time left as everyone else", async ({ browser, request, baseURL }) => {
  test.setTimeout(3 * MINUTE_MS); // three sign-ins
  const seed = await startedDraft(browser, request, baseURL!);
  const onTime = await inDraftRoom(browser, baseURL!, seed.managers[0]);
  const slowContext = await browser.newContext({ baseURL });
  // Every read of the time on this laptop is SLOW_BY_MS behind, as a slow clock's is.
  await slowContext.addInitScript((slowBy) => {
    const RealDate = Date;
    class SlowDate extends RealDate {
      constructor(...args: unknown[]) {
        super(...((args.length === 0 ? [RealDate.now() - slowBy] : args) as [number]));
      }
      static now = () => RealDate.now() - slowBy;
    }
    globalThis.Date = SlowDate as DateConstructor;
  }, SLOW_BY_MS);
  const slow = await slowContext.newPage();
  await signInByCaughtEmail(slow, slowContext.request, baseURL!, seed.managers[1]);
  await slow.goto(DRAFT_PATH);
  await expectOnTheClock(slow, 1);
  await expectOnTheClock(onTime.page, 1);

  await expect
    .poll(async () => Math.abs((await secondsLeft(slow)) - (await secondsLeft(onTime.page))), { timeout: WAIT_MS })
    .toBeLessThanOrEqual(CLOCK_SLACK_SECONDS);
});

test("spec/11: \"you're up next\" goes by email on a clock over 10 minutes, and never on one of 10 minutes", async ({ browser, request, baseURL }) => {
  test.setTimeout(3 * MINUTE_MS); // two leagues, each its commissioner's sign-in
  const tenMinutes = UP_NEXT_EMAIL_OVER_MS / SECOND_MS;
  const startedOn = async (pickSeconds: number) => {
    const seed = await newSeed();
    const runner = await freshPage(browser, baseURL!);
    await signInByCaughtEmail(runner, request, baseURL!, seed.commissioner);
    await setPickClock(runner, pickSeconds);
    await runner.getByRole("button", { name: startNowWords }).click({ timeout: WAIT_MS });
    await expectOnTheClock(runner, 1);
    return seed;
  };
  // The subject names the league and ends in the time it was sent.
  const upNextTo = async ({ managers: [email], leagueName }: E2ESeed) =>
    (await caughtEmails(request)).filter(({ to, subject }) => [to].flat().includes(email) && subject.startsWith(upNextEmailSubject(leagueName)));

  const onTen = await startedOn(tenMinutes);
  const overTen = await startedOn(tenMinutes + 1);
  // The longer clock's email, sent after the 10-minute one's would have been, says both had their turn.
  await expect.poll(async () => (await upNextTo(overTen)).length, { timeout: WAIT_MS }).toBe(1);
  expect(await upNextTo(onTen)).toHaveLength(0);
});
