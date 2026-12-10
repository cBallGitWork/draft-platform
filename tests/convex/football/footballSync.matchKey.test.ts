// FPL's matches handed over on the key the `matchKey` setting names (#3163): FPL's code until the
// matches switch, then each match's Sportmonks id through the link, and a match no link places left
// out, as an unlinked signing is. The pure translation: feedIds.test.ts.

import { expect, test } from "vitest";
import { saveSetting } from "../../../convex/shared/platformSettingRows";
import { held, syncWith } from "../../support/convex/footballSync.harness";
import { insertMatchLinks, sportmonksIdOf } from "../../support/convex/footballRows.harness";
import { freshConvex, type TestConvex } from "../../support/convex/test.harness";
import { FIXTURE_CODE, recordedFpl } from "../../support/recorded/fpl.payloads";

/** Every recorded match linked but `unlinked`, and matches keyed on `key`. */
async function linkedOn(t: TestConvex, key: "fplCode" | "sportmonksId", unlinked: readonly number[] = []) {
  await t.run(async (ctx) => {
    await insertMatchLinks(ctx, recordedFpl().fixtures.filter(({ code }) => !unlinked.includes(code)));
    await saveSetting(ctx, "matchKey", key);
  });
}

const heldCodes = async (t: TestConvex) => (await held(t)).fixtures.map(({ code }) => code).sort();

test("S20.34: while the setting says FPL's code, matches stay on FPL's fixture codes", async () => {
  const t = freshConvex();
  await linkedOn(t, "fplCode");

  await syncWith(t, recordedFpl());

  expect(await heldCodes(t)).toEqual(recordedFpl().fixtures.map(({ code }) => code).sort());
});

test("S20.34: once it says Sportmonks' id, each match comes over on its Sportmonks id", async () => {
  const t = freshConvex();
  await linkedOn(t, "sportmonksId");

  await syncWith(t, recordedFpl());

  expect(await heldCodes(t)).toEqual(recordedFpl().fixtures.map((match) => sportmonksIdOf(match)).sort());
});

test("S20.34: a match no link places stays out, on neither key", async () => {
  const t = freshConvex();
  await linkedOn(t, "sportmonksId", [FIXTURE_CODE.arsenalVCoventry]);

  await syncWith(t, recordedFpl());

  const codes = await heldCodes(t);
  expect(codes).toHaveLength(recordedFpl().fixtures.length - 1);
  expect(codes).not.toContain(FIXTURE_CODE.arsenalVCoventry);
  expect(codes).not.toContain(sportmonksIdOf({ code: FIXTURE_CODE.arsenalVCoventry }));
});
