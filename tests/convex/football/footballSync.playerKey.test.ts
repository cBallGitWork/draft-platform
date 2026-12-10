// FPL's players handed over on the key the `playerKey` setting names (#3017): FPL's code until the
// players switch, then each man's Sportmonks id through the link, and a man no link places hidden
// (Craig, 12 Nov 2026, on #1423: "Hidden until linked"). The pure translation: feedIds.test.ts.

import { expect, test } from "vitest";
import { saveSetting } from "../../../convex/shared/platformSettingRows";
import { held, syncWith } from "../../support/convex/footballSync.harness";
import { freshConvex, MADE_UP_CODES, type TestConvex } from "../../support/convex/test.harness";
import { PLAYER_CODE, RECORDED_COUNT, recordedFpl } from "../../support/recorded/fpl.payloads";

/** Each recorded man's made-up Sportmonks id. */
const sportmonksIdOf = (fplCode: number) => MADE_UP_CODES + fplCode;

/** Every recorded man linked but `unlinked`, and players keyed on `key`. */
async function linkedOn(t: TestConvex, key: "fplCode" | "sportmonksId", unlinked: readonly number[] = []) {
  await t.run(async (ctx) => {
    for (const { code: fplCode } of recordedFpl().bootstrap.elements) {
      if (unlinked.includes(fplCode)) continue;
      await ctx.db.insert("sportmonksFplLinks", { kind: "player", code: sportmonksIdOf(fplCode), fplCode, candidates: [], since: 0 });
    }
    await saveSetting(ctx, "playerKey", key);
  });
}

const heldCodes = async (t: TestConvex) => (await held(t)).players.map(({ code }) => code).sort();
const fplCodes = () => recordedFpl().bootstrap.elements.map(({ code }) => code);

test("S04.8: while the setting says FPL's code, players come over on FPL's codes, linked or not", async () => {
  const t = freshConvex();
  await linkedOn(t, "fplCode", [PLAYER_CODE.saka]);

  await syncWith(t, recordedFpl());

  expect(await heldCodes(t)).toEqual(fplCodes().sort());
});

test("S04.8: once it says Sportmonks' id, every linked player comes over on his Sportmonks id and none on an FPL code", async () => {
  const t = freshConvex();
  await linkedOn(t, "sportmonksId");

  await syncWith(t, recordedFpl());

  expect(await heldCodes(t)).toEqual(fplCodes().map(sportmonksIdOf).sort());
});

test("S04.8: a man FPL lists whom no link places is hidden, with no player row", async () => {
  const t = freshConvex();
  await linkedOn(t, "sportmonksId", [PLAYER_CODE.saka]);

  const outcome = await syncWith(t, recordedFpl());

  const codes = await heldCodes(t);
  expect(codes).toHaveLength(RECORDED_COUNT.players - 1);
  expect(codes).not.toContain(PLAYER_CODE.saka);
  expect(codes).not.toContain(sportmonksIdOf(PLAYER_CODE.saka));
  expect(outcome).toMatchObject({ ok: true, players: { received: RECORDED_COUNT.players - 1 } });
});
