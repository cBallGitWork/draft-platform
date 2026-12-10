// The positions sync's matches on the key the `matchKey` setting names (#3163): once it says
// Sportmonks' id, each played match's starts are filed under its Sportmonks id, and a match no link
// places stays out, its sheet never read.

import { expect, test } from "vitest";
import { plFixtureUrl } from "../../../convex/football/football";
import { fixtureCodeIn } from "../../../convex/football/feedIds";
import { saveSetting } from "../../../convex/shared/platformSettingRows";
import { insertMatchLinks, sportmonksIdOf } from "../../support/convex/footballRows.harness";
import { heldStarts, syncPositionsWith } from "../../support/convex/positionsSync.harness";
import { PLAYER, recordedPositions, SHEET } from "../../support/recorded/positions.payloads";
import { freshConvex, silenceConsoleError } from "../../support/convex/test.harness";

test("S20.34: on Sportmonks' ids a played match's starts are filed under its id, and a match no link places is never read", async () => {
  const t = freshConvex();
  silenceConsoleError();
  const payloads = recordedPositions();
  const listed = Object.values(payloads.fixtureLists).flat();
  const unlinked = fixtureCodeIn(listed.find(({ id }) => id === SHEET.newcastleOct)!)!;
  const codes = listed.flatMap((fixture) => fixtureCodeIn(fixture) ?? []).filter((code) => code !== unlinked);
  await t.run(async (ctx) => {
    await insertMatchLinks(ctx, codes.map((code) => ({ code })));
    await saveSetting(ctx, "matchKey", "sportmonksId");
  });

  const { outcome, urls } = await syncPositionsWith(t, payloads);

  expect(outcome).toMatchObject({ ok: true, matchesRead: 4 });
  expect(urls).not.toContain(plFixtureUrl(SHEET.newcastleOct));
  const starts = await heldStarts(t, PLAYER.barnes);
  expect(starts.length).toBeGreaterThan(0);
  expect(starts.map(({ fixtureCode }) => fixtureCode).every((code) => codes.some((fplCode) => sportmonksIdOf({ code: fplCode }) === code))).toBe(true);
});
