// My team > Squad's small Your XI pitch, in a real browser on the dev server's preview, its back
// line five men with Damsgaard and Latibeaudiere side by side (the preview's long names): each
// name stays whole on one line, never cut, over no other name and inside the pitch, on the grid of
// cells and on a classic league's rows, at 1440 and at 390. Fails on any console or page error
// (errorsTest.ts).

import { expect, type Page } from "@playwright/test";
import { MY_TEAM_SQUAD_PATH } from "../../src/frame/menu";
import { elevenPitchLabel } from "../../src/myTeam/squad/words";
import { surnameOf } from "../../src/ui/pitch/plateNames";
import { DESK, PHONE } from "../../scripts/viewports.mjs";
import { test } from "../support/smoke/errorsTest";
import { expectPageSound } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

/** The long one-word surnames side by side in the long-named back line (src/myTeam/tactics/preview.ts). */
const LONG_SURNAMES = ["Damsgaard", "Latibeaudiere"];
/** The men in that back line. */
const BACK_LINE = 5;

type Box = { left: number; right: number; top: number; bottom: number };

/** Each starter's name on the pitch: how many lines it takes, whether it is cut, and its box. */
async function namesOn(page: Page) {
  const pitch = page.getByLabel(elevenPitchLabel);
  await expect(pitch).toBeVisible();
  const frame = await pitch.evaluate((element): Box => element.getBoundingClientRect().toJSON());
  const tiles = pitch.getByRole("listitem", { name: /./ });
  const names = [];
  for (const tile of await tiles.all()) {
    const label = (await tile.getAttribute("aria-label"))!;
    const plate = surnameOf(label.slice(0, label.indexOf(",")));
    const shown = tile.getByText(plate, { exact: true });
    names.push({
      plate,
      // The tile's middle, as a classic row centres its men.
      row: await tile.boundingBox().then((box) => Math.round(box!.y + box!.height / 2)),
      ...(await shown.evaluate((span) => {
        const style = getComputedStyle(span);
        const lines = Math.round(span.getBoundingClientRect().height / parseFloat(style.lineHeight));
        return { lines, cut: span.scrollWidth > span.clientWidth + 1, box: span.getBoundingClientRect().toJSON() as Box };
      })),
    });
  }
  return { frame, names };
}

const overlap = (a: Box, b: Box) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

test.describe("Your XI's small pitch, on the dev server's preview", { tag: "@dev" }, () => {
  // #4544: no spec answer, a plain bug against plateNames.ts's "whole and never cut" (Craig, 23 Dec
  // 2026) and the approved team-squad picture.
  for (const classic of [false, true]) {
    for (const viewport of [DESK, PHONE]) {
      test(`keeps each name whole on one line, over no other, ${classic ? "on a classic league's rows" : "on the grid"} at ${viewport.width}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.goto(previewUrl(MY_TEAM_SQUAD_PATH, "manager", { longNames: true, classic }));
        const { frame, names } = await namesOn(page);
        const long = names.filter(({ plate }) => LONG_SURNAMES.includes(plate));
        expect(long.map(({ plate }) => plate)).toEqual(LONG_SURNAMES);
        // Five in the one line, the long two side by side in it.
        expect(long[0]!.row).toBe(long[1]!.row);
        expect(names.filter(({ row }) => row === long[0]!.row)).toHaveLength(BACK_LINE);
        for (const { plate, lines, cut, box } of names) {
          expect(lines, plate).toBe(plate.includes(" ") || plate.includes("-") ? lines : 1);
          expect(cut, plate).toBe(false);
          expect(box.left, plate).toBeGreaterThanOrEqual(frame.left);
          expect(box.right, plate).toBeLessThanOrEqual(frame.right);
        }
        for (const [index, { plate, box }] of names.entries())
          for (const other of names.slice(index + 1)) expect(overlap(box, other.box), `${plate} and ${other.plate}`).toBe(false);
        await expectPageSound(page);
      });
    }
  }
});
