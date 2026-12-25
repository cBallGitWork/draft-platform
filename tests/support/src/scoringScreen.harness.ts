// The rules editor (the admin dashboard's Scoring tab) opened and worked as the admin would, by role and name, for its screen tests
// (scoring.harness.ts is its fake seam).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ADMIN_SCORING_PATH } from "../../../src/admin/paths";
import type { Rule, Scoring } from "../../../src/scoring/editing";
import { scoringPath } from "../../../src/scoring/paths";
import { boxLabel, categoriesLabel, draftTabWords, saveDraftWords, saveFixWords, saveLiveAsked } from "../../../src/scoring/words";
import { pressAndSayYes } from "./confirm";
import type { ScoringData } from "./scoring.harness";
import { adminSeeing, league, openApp, withNoPart } from "./shell.harness";

export const SCORING_PAGE = scoringPath(league.leagueId);

/** The editor, the dashboard's Scoring tab (S14.35), opened by the admin, who has no part in the
 *  league, on the fake server's `data`. */
export const openScoring = (data: ScoringData = {}) => openApp(ADMIN_SCORING_PATH, adminSeeing(withNoPart(league)), { scoring: data });
type App = ReturnType<typeof openScoring>;

/** The list of categories, once it has loaded. */
export const categories = () => screen.findByRole("list", { name: categoriesLabel });
/** Opens a category from the list by its full name. */
export const choose = async (name: string) => userEvent.click(within(await categories()).getByRole("button", { name: new RegExp(`^${name}`) }));
/** A box of the chosen category's values table, by its column and row. */
export const box = (column: string, row: string) => screen.getByRole("textbox", { name: boxLabel(column, row) }) as HTMLInputElement;
/** Empties a box and types `text` into it. */
export async function retype(column: string, row: string, text: string) {
  await userEvent.clear(box(column, row));
  if (text !== "") await userEvent.type(box(column, row), text);
}
/** Saves the live set, saying yes to its question. */
export const save = () => pressAndSayYes(saveFixWords, saveLiveAsked);
/** The Draft patch tab, opened once the editor has loaded. */
export async function openDraftTab() {
  await categories();
  await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${draftTabWords}`) }));
}
/** The editor opened on the changes not announced, where everything about a category changes. */
export async function openNotAnnounced(data: ScoringData = {}) {
  const app = openScoring(data);
  await openDraftTab();
  return app;
}
export const saveDraft = () => userEvent.click(screen.getByRole("button", { name: saveDraftWords }));
/** The scoring set the seam was asked to save. */
export const savedSet = (app: App): Scoring => app.scoring.save.mock.calls[0][0];
/** The scoring set the seam was asked to save as the draft patch. */
export const draftedSet = (app: App): Scoring => app.scoring.saveDraft.mock.calls[0][0];
export const draftedRule = (app: App, stat: string): Rule | undefined => draftedSet(app).rules.find((rule) => rule.stat === stat);
