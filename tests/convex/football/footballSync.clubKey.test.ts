// FPL's clubs handed over on the key the `clubKey` setting names (#3159): FPL's code until the clubs
// switch, then each club's Sportmonks id through the link, and with it every player's club and every
// match's sides. The switch waits for every club's link (Craig, 12 Nov 2026, on #1423: "Wait for
// every link"). The pure translation: feedIds.test.ts.

import { expect, test } from "vitest";
import { saveSetting } from "../../../convex/shared/platformSettingRows";
import { held, syncWith } from "../../support/convex/footballSync.harness";
import { insertClubLinks, sportmonksIdOf } from "../../support/convex/footballRows.harness";
import { freshConvex, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";
import { CLUB_CODE, FIXTURE_CODE, PLAYER_CODE, recordedFpl } from "../../support/recorded/fpl.payloads";

/** Every recorded club linked but `unlinked`, and clubs keyed on `key`. */
async function linkedOn(t: TestConvex, key: "fplCode" | "sportmonksId", unlinked: readonly number[] = []) {
  await t.run(async (ctx) => {
    await insertClubLinks(ctx, recordedFpl().bootstrap.teams.filter(({ code }) => !unlinked.includes(code)));
    await saveSetting(ctx, "clubKey", key);
  });
}

/** Arsenal, Saka's club and Arsenal v Coventry's sides as held. */
async function heldArsenal(t: TestConvex) {
  const rows = await held(t);
  return {
    clubCodes: rows.clubs.map(({ code }) => code),
    sakaClub: rows.players.find(({ code }) => code === PLAYER_CODE.saka)?.clubCode,
    sides: rows.fixtures.filter(({ code }) => code === FIXTURE_CODE.arsenalVCoventry).map(({ homeClubCode, awayClubCode }) => [homeClubCode, awayClubCode]),
  };
}

test("S20.34: while the setting says FPL's code, clubs, their players and their matches stay on FPL's club codes", async () => {
  const t = freshConvex();
  await linkedOn(t, "fplCode");

  await syncWith(t, recordedFpl());

  const arsenal = await heldArsenal(t);
  expect(arsenal.clubCodes.sort()).toEqual(recordedFpl().bootstrap.teams.map(({ code }) => code).sort());
  expect(arsenal.sakaClub).toBe(CLUB_CODE.arsenal);
  expect(arsenal.sides).toEqual([[CLUB_CODE.arsenal, CLUB_CODE.coventry]]);
});

test("S20.34: once it says Sportmonks' id, a club, its players and its matches come over on the club's Sportmonks id", async () => {
  const t = freshConvex();
  await linkedOn(t, "sportmonksId");

  await syncWith(t, recordedFpl());

  const arsenal = await heldArsenal(t);
  expect(arsenal.clubCodes.sort()).toEqual(recordedFpl().bootstrap.teams.map((club) => sportmonksIdOf(club)).sort());
  expect(arsenal.sakaClub).toBe(sportmonksIdOf({ code: CLUB_CODE.arsenal }));
  expect(arsenal.sides).toEqual([[sportmonksIdOf({ code: CLUB_CODE.arsenal }), sportmonksIdOf({ code: CLUB_CODE.coventry })]]);
});

test("S20.34: a club no link places refuses the sync rather than file its players and matches under no club", async () => {
  const t = freshConvex();
  silenceConsoleError();
  await linkedOn(t, "sportmonksId", [CLUB_CODE.coventry]);

  const outcome = await syncWith(t, recordedFpl());

  expect(outcome).toMatchObject({ ok: false, error: expect.stringContaining("FPL lists Coventry City (club 9), which no link places") });
  expect((await held(t)).clubs).toEqual([]);
});
