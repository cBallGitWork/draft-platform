// The note under the bid order (#4527): while a gameweek is on, the order's places and points are
// the table the last finished gameweek left, so the note names it, never the live table's.

import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { MY_TEAM_TRANSACTIONS_PATH } from "../../../../src/frame/menu";
import type { WaiversView } from "../../../../src/myTeam/claims/seam";
import { levelBidsFirstWords, WAIVER_ORDER_TITLE } from "../../../../src/myTeam/claims/words";
import { NO_WAIVERS } from "../../../support/src/myTeam.harness";
import { manager, openApp } from "../../../support/src/shell.harness";

/** The note under the order, with the manager's waivers `waivers`. */
const orderNote = async (waivers: WaiversView) => {
  openApp(MY_TEAM_TRANSACTIONS_PATH, manager, { myTeam: { claims: [], waivers } });
  return within(await screen.findByRole("region", { name: WAIVER_ORDER_TITLE })).getByText(/bid/).textContent;
};

it("S08.18 while a gameweek is on, names the table its places and points are from, under both kinds of order", async () => {
  for (const type of ["reverseStandings", "rotating"] as const) {
    expect(await orderNote({ ...NO_WAIVERS, type, locked: true, resetsAfter: 9, tableAfter: 8 })).toMatch(/^Table after GW8\. /);
  }
});

it("S08.18 while the league's first gameweek is on, says the places are from before it, never after GW0", async () => {
  const note = await orderNote({ ...NO_WAIVERS, locked: true, resetsAfter: 22, tableAfter: null });
  expect(note).toMatch(/^Table before the first gameweek\. /);
  expect(note).not.toMatch(/GW0/);
});

it("S08.18 between gameweeks, reads as before, naming no table", async () => {
  const note = await orderNote({ ...NO_WAIVERS, resetsAfter: 9, tableAfter: 8 });
  expect(note).toMatch(/^Bottom of the table bids first\. /);
  expect(note).not.toMatch(/Table/);
});

it("S08.18 with every team still on 0, says the last team in the draft order bids first, never the bottom of the table", async () => {
  const note = await orderNote({ ...NO_WAIVERS, resetsAfter: 1, tableAfter: null });
  expect(note?.startsWith(`${levelBidsFirstWords} `)).toBe(true);
  expect(note).not.toMatch(/Bottom of the table/);
});

it("S08.18 once a gameweek has ended, the bottom of the table bids first again", async () => {
  const note = await orderNote({ ...NO_WAIVERS, resetsAfter: 2, tableAfter: 1 });
  expect(note).toMatch(/^Bottom of the table bids first\. /);
  expect(note).not.toContain(levelBidsFirstWords);
});
