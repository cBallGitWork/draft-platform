// Run waivers now on Commissioner › Gameweeks (spec/08 `S08.31`; Craig's answers on #2865), built
// to docs/design/approved/commissioner-gameweeks: the Waivers panel's button and its line, its
// confirm in its place counting the claims a run now would decide, and greyed in the lock.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { runNowRefusals } from "../../../convex/waivers/waiverRunNow";
import { COMMISSIONER_PATH } from "../../../src/frame/menu";
import { runNowWords, waiversPanelTitle } from "../../../src/gameweeks/words";
import { CLAIMS_DUE } from "../../support/src/gameweeks.harness";
import { coCommissioned, commissioner, managerIn, openApp, panel } from "../../support/src/shell.harness";

const waivers = async () => within(await panel(waiversPanelTitle));
const runButton = async () => (await waivers()).getByRole("button", { name: runNowWords.button }) as HTMLButtonElement;

it.each([
  ["the commissioner", commissioner],
  ["the co-commissioner", managerIn(coCommissioned)],
])("S08.31 %s sees the run-now button with its line", async (_, session) => {
  openApp(COMMISSIONER_PATH, session);
  expect((await runButton()).disabled).toBe(false);
  expect((await waivers()).getByText(runNowWords.line)).toBeTruthy();
});

it("S08.31 pressing it asks first, counting the claims due, and Run them runs waivers", async () => {
  const app = openApp(COMMISSIONER_PATH, commissioner);
  await userEvent.click(await runButton());

  const panelNow = await waivers();
  expect(panelNow.getByText(runNowWords.confirm(CLAIMS_DUE))).toBeTruthy();
  expect(panelNow.queryByRole("button", { name: runNowWords.button })).toBeNull();
  expect(app.gameweeks.runWaiversNow).not.toHaveBeenCalled();

  await userEvent.click(panelNow.getByRole("button", { name: runNowWords.yes }));
  expect(app.gameweeks.runWaiversNow).toHaveBeenCalledOnce();
  expect(await runButton()).toBeTruthy();
});

it("S08.31 Cancel puts the button back and runs nothing", async () => {
  const app = openApp(COMMISSIONER_PATH, commissioner);
  await userEvent.click(await runButton());
  await userEvent.click((await waivers()).getByRole("button", { name: runNowWords.no }));

  expect(await runButton()).toBeTruthy();
  expect(app.gameweeks.runWaiversNow).not.toHaveBeenCalled();
});

it("S08.31 a run the server refuses says why, the confirm still open", async () => {
  const app = openApp(COMMISSIONER_PATH, commissioner);
  app.gameweeks.runWaiversNow.mockResolvedValue(runNowRefusals.notDrafted);
  await userEvent.click(await runButton());
  await userEvent.click((await waivers()).getByRole("button", { name: runNowWords.yes }));

  expect((await screen.findByRole("alert")).textContent).toBe(runNowRefusals.notDrafted);
  expect((await waivers()).getByText(runNowWords.confirm(CLAIMS_DUE))).toBeTruthy();
});

it("S08.31 in the lock the button is greyed, with the line naming the gameweek under way", async () => {
  const app = openApp(COMMISSIONER_PATH, commissioner);
  app.gameweeks.useLeagueGameweeks.mockReturnValue({ ...app.gameweeks.view, waivers: { underWay: 11, claimsDue: 0 } });
  app.becomes(commissioner);

  expect((await runButton()).disabled).toBe(true);
  expect((await waivers()).getByText(runNowWords.locked(11))).toBeTruthy();
});
