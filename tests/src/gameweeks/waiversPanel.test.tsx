// Run waivers now on Commissioner › Gameweeks (spec/08 `S08.31`; Craig's answers on #2865), built
// to docs/design/approved/commissioner-gameweeks: the Waivers panel's button and its line, its
// confirm in its place counting the claims a run now would decide, and greyed in the lock; above
// it, free agency's state, the next run and the claims due.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { runNowRefusals } from "../../../convex/waivers/waiverRunNow";
import { COMMISSIONER_PATH, COMMISSIONER_SETTINGS_PATH, MY_TEAM_TRANSACTIONS_PATH } from "../../../src/frame/menu";
import { CLAIMS_TITLE } from "../../../src/myTeam/claims/words";
import { runNowWords, waiversFactWords, waiversPanelTitle } from "../../../src/gameweeks/words";
import { whenWords } from "../../../src/shared/when/words";
import { noFigureWords } from "../../../src/shared/words";
import { CLAIMS_DUE, WAIVERS_NOW } from "../../support/src/gameweeks.harness";
import { coCommissioned, commissioned, commissioner, managerIn, openApp, panel } from "../../support/src/shell.harness";

const waivers = async () => within(await panel(waiversPanelTitle));
/** A fact's value on the panel, by its label. */
const fact = async (label: string) => (await waivers()).getByText(label).nextElementSibling?.textContent;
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
  app.gameweeks.useLeagueGameweeks.mockReturnValue({ ...app.gameweeks.view, waivers: { ...WAIVERS_NOW, underWay: 11, claimsDue: 0, freeAgency: "locked" } });
  app.becomes(commissioner);

  expect((await runButton()).disabled).toBe(true);
  expect((await waivers()).getByText(runNowWords.locked(11))).toBeTruthy();
  expect(await fact(waiversFactWords.freeAgency)).toBe(waiversFactWords.freeAgencyStates.locked);
});

it("S08.31 above the button, free agency's state, the next run and the claims due", async () => {
  openApp(COMMISSIONER_PATH, commissioner);
  expect(await fact(waiversFactWords.freeAgency)).toBe(waiversFactWords.freeAgencyStates.closed);
  expect(await fact(waiversFactWords.nextRun)).toBe(whenWords(WAIVERS_NOW.nextRun!));
  expect(await fact(waiversFactWords.claimsDue)).toBe(`${CLAIMS_DUE}${waiversFactWords.seeThem}`);
});

it("S08.31: says bids and settle, as the Glossary does, only the button and its confirm naming waivers", async () => {
  openApp(COMMISSIONER_PATH, commissioner);
  const shown = (await panel(waiversPanelTitle)).textContent ?? "";
  expect(shown.replace(runNowWords.button, "")).not.toMatch(/claim|waiver|next run/i);
  expect(shown).toContain("Bids settle"); // one-home-ok: pins the Glossary's word for a run

  await userEvent.click(await runButton());
  expect((await waivers()).getByText(`Run waivers now? ${CLAIMS_DUE} bids will settle and managers will be told in Mail.`)).toBeTruthy(); // one-home-ok: pins the whole line a commissioner reads
});

const seeThem = async () => (await waivers()).getByRole("link", { name: waiversFactWords.seeThem }).getAttribute("href");

it("S08.31 See them › opens My team's Transactions on every team's claims", async () => {
  openApp(COMMISSIONER_PATH, managerIn(commissioned));
  expect(await seeThem()).toBe(`${MY_TEAM_TRANSACTIONS_PATH}?claims=everyTeam`);
});

it("S08.31 for a commissioner who runs no team, See them › opens League settings' Waivers tab", async () => {
  openApp(COMMISSIONER_PATH, commissioner);
  expect(await seeThem()).toBe(`${COMMISSIONER_SETTINGS_PATH}#waivers`);

  await userEvent.click((await waivers()).getByRole("link", { name: waiversFactWords.seeThem }));
  expect(await panel(CLAIMS_TITLE)).toBeTruthy();
});

it("S08.31 free agency open, and a dash for the next run with none ahead", async () => {
  const app = openApp(COMMISSIONER_PATH, commissioner);
  app.gameweeks.useLeagueGameweeks.mockReturnValue({ ...app.gameweeks.view, waivers: { ...WAIVERS_NOW, freeAgency: "open", nextRun: null } });
  app.becomes(commissioner);

  expect(await fact(waiversFactWords.freeAgency)).toBe(waiversFactWords.freeAgencyStates.open);
  expect(await fact(waiversFactWords.nextRun)).toBe(noFigureWords);
});
