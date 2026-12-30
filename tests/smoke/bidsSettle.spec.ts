// Bids settle in a real browser, on My team's Transactions tab and League settings' Waivers tab, in a
// gameweek's lock, where its Free agents words run longest: a row grows to hold words that wrap and
// never runs over the row above, and a one-line row is the picture's 28px on the desk (#4525;
// docs/design/approved/team-transactions/1440.png, docs/design/approved/waivers/1440-settings.png).

import { expect, type Page } from "@playwright/test";
import { DESK, PHONE } from "../../scripts/viewports.mjs";
import { COMMISSIONER_SETTINGS_PATH, MY_TEAM_TRANSACTIONS_PATH } from "../../src/frame/menu";
import { waiversTitle } from "../../src/leagueSettings/words";
import { freeAgentsWords, WAIVER_ORDER_TITLE } from "../../src/myTeam/claims/words";
import { BIDS_SETTLE_TITLE } from "../../src/shared/words";
import { test } from "../support/smoke/errorsTest";
import { expectPageSound } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

/** The desk's row height (src/styles.css, --spacing-row). */
const ROW_PX = 28;

const PAGES = [
  { name: "My team's Transactions tab", url: previewUrl(MY_TEAM_TRANSACTIONS_PATH, "manager", { locked: true }), tab: null },
  { name: "League settings' Waivers tab", url: previewUrl(COMMISSIONER_SETTINGS_PATH, "commish", { locked: true }), tab: waiversTitle },
];

/** Each row of the panel titled `title` with its box and its words' boxes. */
const rowsOf = (page: Page, title: string) =>
  page
    .getByRole("main")
    .getByRole("region", { name: title, exact: true })
    .locator("li")
    .evaluateAll((rows) =>
      rows.map((row) => {
        const { top, bottom } = row.getBoundingClientRect();
        const words = [...row.children].map((child) => {
          const box = child.getBoundingClientRect();
          return { text: child.textContent ?? "", top: box.top, bottom: box.bottom, height: box.height };
        });
        return { top, bottom, height: bottom - top, words };
      }),
    );

test.describe("dev server, signed out of Convex", { tag: "@dev" }, () => {
  for (const viewport of [PHONE, DESK]) {
    for (const { name, url, tab } of PAGES) {
      test(`#4525: Bids settle's rows hold their words in a gameweek's lock, on ${name} at ${viewport.width} wide`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.goto(url);
        if (tab !== null) await page.getByRole("main").getByRole("button", { name: tab, exact: true }).click();
        await expect(page.getByRole("main").getByRole("region", { name: BIDS_SETTLE_TITLE })).toContainText(freeAgentsWords);
        const rows = await rowsOf(page, BIDS_SETTLE_TITLE);
        for (const row of rows) {
          for (const words of row.words) {
            expect(words.top, `"${words.text}" starts inside its row`).toBeGreaterThanOrEqual(row.top - 0.5);
            expect(words.bottom, `"${words.text}" ends inside its row`).toBeLessThanOrEqual(row.bottom + 0.5);
          }
        }
        const freeAgents = rows.at(-1)!;
        const [label, note] = freeAgents.words;
        expect(label!.text).toBe(freeAgentsWords);
        const [run] = rows;
        expect(label!.height, "Free agents on one line").toBeLessThanOrEqual(run!.words[0]!.height + 0.5);
        if (viewport === DESK) {
          expect(run!.height, "a one-line row").toBe(ROW_PX);
          expect(note!.height, "the mid-gameweek note wraps here, so the row must grow").toBeGreaterThan(label!.height);
          // Bid order shares the row: its one-line rows stay the picture's 28px.
          const orderRows = await rowsOf(page, WAIVER_ORDER_TITLE);
          expect(orderRows.length).toBeGreaterThan(0);
          for (const row of orderRows) expect(row.height, "a Bid order row").toBe(ROW_PX);
        }
        await expectPageSound(page);
      });
    }
  }
});
