// The matchup built to its approved picture (#1026), in a real browser on the dev server's preview,
// held at minute 60 of its replay: both sides' pitches with all eleven on each, a tile opening its
// man's breakdown at the top of the centre column and its cross closing it, and the ◄ GW ► stepper
// moving to the next gameweek; and, at full time, the Every stat table's short-code heads (SC-028).
// Fails on any console or page error (errorsTest.ts).

import { expect } from "@playwright/test";
import { categoryName } from "../../convex/scoring/categories";
import { STARTER_COUNT } from "../../convex/lineup/lineup";
import { ASSISTS, GOALS, KEY_PASSES, TACKLES_WON } from "../../convex/scoring/statKeys";
import { ADMIN_SCORING_PATH } from "../../src/admin/paths";
import { MATCHUP_PATH } from "../../src/frame/menu";
import { closeBreakdownLabel, everyStatWords, gameweekWords, nextLabel, openBreakdownLabel, VIDIPRINTER_TITLE } from "../../src/matchup/words";
import { DESK, PHONE } from "../../scripts/viewports.mjs";
import { previewGameweek } from "../../src/shared/preview";
import { addCategoryLabel, draftTabWords } from "../../src/scoring/words";
import { matchEventWords } from "../../src/shared/words";
import { test } from "../support/smoke/errorsTest";
import { expectPageSound } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

/** A starter of the preview opponent's. */
const OPPONENTS_STRIKER = "Mateta";
/** The long one-word surnames on the preview's bench at the limits (src/myTeam/tactics/preview.ts). */
const LONG_SURNAMES = ["Donnarumma", "Herrington", "Latibeaudiere"];
/** Dense tables' short codes and the full name each gives on hover, as spec/14 (On screen) names them;
 *  "Clean sheet" stays singular so "Clean sheets" matches it too. */
const SHORT_CODES = {
  G: categoryName(GOALS),
  A: categoryName(ASSISTS),
  CS: matchEventWords.cleanSheet,
  KP: categoryName(KEY_PASSES),
  Tkl: categoryName(TACKLES_WON),
};
/** The codes the preview's matchup has a column for at full time: none of its men scores a clean
 *  sheet, a key pass or a tackle won, so those get no column (S10.18) and CS, KP and Tkl are
 *  tests/src/matchup/stats.test.tsx's. */
const SHOWN_IN_PREVIEW = ["G", "A"] as const;

test.describe("the matchup, on the dev server's preview", { tag: "@dev" }, () => {
  test.use({ viewport: DESK });

  test("shows both pitches, opens a man's breakdown from his tile, and steps the gameweek", async ({ page }) => {
    await page.goto(previewUrl(`${MATCHUP_PATH}?minute=60`, "manager"));

    const pitches = page.getByRole("list", { name: /'s pitch$/ });
    await expect(pitches).toHaveCount(2);
    for (const pitch of await pitches.all()) await expect(pitch.getByRole("listitem", { name: /./ })).toHaveCount(STARTER_COUNT);

    await page.getByRole("button", { name: openBreakdownLabel(OPPONENTS_STRIKER) }).click();
    const breakdown = page.getByRole("region", { name: new RegExp(OPPONENTS_STRIKER) });
    await expect(breakdown).toBeVisible();
    // At the top of the centre column, over the vidiprinter.
    const vidiprinter = (await page.getByRole("region", { name: VIDIPRINTER_TITLE }).boundingBox())!;
    expect((await breakdown.boundingBox())!.y).toBeLessThan(vidiprinter.y);
    await breakdown.getByRole("button", { name: closeBreakdownLabel }).click();
    await expect(breakdown).toHaveCount(0);

    // On a gameweek not yet begun the keys stay together at the top left, as on a scored one
    // (#4528): the forward arrow keeps its place, give or take "GW10" being a digit wider.
    const forward = page.getByRole("navigation", { name: gameweekWords(previewGameweek) }).getByRole("link", { name: nextLabel });
    const before = (await forward.boundingBox())!;
    await forward.click();
    const next = page.getByRole("navigation", { name: gameweekWords(previewGameweek + 1) });
    await expect(next).toBeVisible();
    const after = (await next.getByRole("link", { name: nextLabel }).boundingBox())!;
    expect(Math.abs(after.x - before.x)).toBeLessThan(20);
    expect(Math.abs(after.y - before.y)).toBeLessThan(3);
  });

  // #4529: no spec answer, a plain bug against plateNames.ts's "whole and never cut" (Craig, 23 Dec
  // 2026) and the approved picture, which draws every bench name on one line, five tiles to a row.
  // The preview's limits bench holds the long names.
  for (const viewport of [DESK, PHONE]) {
    test(`keeps each bench name whole on one line at ${viewport.width}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(previewUrl(`${MATCHUP_PATH}?minute=60`, "manager", { atLimits: true }));
      const bench = page.getByRole("list", { name: /'s bench$/ }).first();
      const tiles = bench.getByRole("listitem", { name: /./ });
      await expect(tiles.first()).toBeVisible();
      expect(await tiles.count()).toBeGreaterThanOrEqual(9);
      for (const name of LONG_SURNAMES) {
        const plate = bench.getByText(name, { exact: true });
        await expect(plate).toBeVisible();
        const { lines, cut } = await plate.evaluate((span) => {
          const style = getComputedStyle(span);
          const inside = span.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
          return { lines: Math.round(inside / parseFloat(style.lineHeight)), cut: span.scrollWidth > span.clientWidth };
        });
        expect(lines, name).toBe(1);
        expect(cut, name).toBe(false);
      }
      // Five tiles at most to a row, so the rest run onto the next.
      const tops = await tiles.evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().top)));
      const perRow = [...new Set(tops)].map((top) => tops.filter((each) => each === top).length);
      expect(Math.max(...perRow)).toBeLessThanOrEqual(5);
      await expectPageSound(page);
    });
  }

  // jsdom lays nothing out, so where the marks sit is checked here.
  for (const viewport of [DESK, PHONE]) {
    test(`S10.35: a shirt's goal marks cover neither his number, his points, his match's badge nor his name at ${viewport.width}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(previewUrl(`${MATCHUP_PATH}?minute=final`, "manager"));
      const marks = page.locator("[data-marks]");
      await expect(marks.first()).toBeVisible();
      const covered = await marks.evaluateAll((corners) =>
        corners.flatMap((corner) => {
          const shirt = corner.parentElement!;
          const mark = corner.getBoundingClientRect();
          const beside = [...shirt.querySelectorAll(":scope > span.absolute:not([data-marks]), text"), ...[...shirt.parentElement!.children].filter((part) => part !== shirt)];
          return beside
            .filter((part) => {
              const box = part.getBoundingClientRect();
              // Half a pixel's touch is two edges meeting.
              return Math.min(mark.right, box.right) - Math.max(mark.left, box.left) > 0.5 && Math.min(mark.bottom, box.bottom) - Math.max(mark.top, box.top) > 0.5;
            })
            .map((part) => part.textContent);
        }),
      );
      expect(covered).toEqual([]);
      await expectPageSound(page);
    });
  }

  // Regression catalogue, 15 Nov 2026 (#2303), built on the Stats view's Every stat table (#2334).
  test("SC-028 S14.30 spec/14 On screen: the Every stat table's short-code heads each give the full name on hover", async ({ page }) => {
    // At full time, where the Stats view opens on its own (S10.15).
    await page.goto(previewUrl(`${MATCHUP_PATH}?minute=final`, "manager"));
    await page.getByRole("checkbox", { name: everyStatWords }).check();
    const table = page.getByRole("table", { name: /'s stats$/ }).first();
    for (const code of SHOWN_IN_PREVIEW) {
      // Spoken as "G, Goals" (columnHeadName), seen as the code alone.
      const head = table.getByRole("columnheader", { name: new RegExp(`^${code}, `) });
      // Seen first, so a missing head fails here rather than timing the test out on the hover.
      await expect(head).toHaveText(code);
      await head.hover();
      await expect(head).toHaveAttribute("title", new RegExp(`^${SHORT_CODES[code]}`, "i"));
    }
  });

  test("SC-028 spec/14 On screen: the rules editor uses full names, never the short codes", async ({ page }) => {
    await page.goto(previewUrl(ADMIN_SCORING_PATH, "admin"));
    await page.getByRole("button", { name: new RegExp(`^${draftTabWords}`) }).click();
    // The set prices some of the five; the admin's box to add a category names the rest.
    const priced = page.getByRole("button", { name: new RegExp(`^(${Object.values(SHORT_CODES).join("|")})`, "i") });
    await expect(priced.first()).toBeVisible();
    const offered = await page.getByRole("combobox", { name: addCategoryLabel }).getByRole("option").allTextContents();
    const names = [...(await priced.allTextContents()), ...offered];
    for (const [code, name] of Object.entries(SHORT_CODES)) {
      await expect(page.getByRole("columnheader", { name: code, exact: true })).toHaveCount(0);
      expect(names.filter((each) => each.startsWith(name)), name).not.toEqual([]);
      expect(names, code).not.toContain(code);
    }
  });
});
