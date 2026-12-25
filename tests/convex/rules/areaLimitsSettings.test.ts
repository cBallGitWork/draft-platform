import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { lineLimitsOf } from "../../../convex/rules/firstRules";
import type { LeagueSettings } from "../../../convex/rules/leagueSettingsPart";
import { HELD_FIRST_RULES, holdGameweeks, NEXT, rulesIn, rulesRevision } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { actingAs, COMMISSIONER, eventsIn, type TestConvex, freshLeague } from "../../support/convex/leagues.harness";

// The Squad tab's limits on the pitch (spec/03, S03.10): each area's fewest and most starting,
// saved through League settings from the next gameweek, as its other rules are (S03.11).

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ before: (t) => holdGameweeks(t, { next: NEXT }) }));
});

const settingsNow = async () => (await (await actingAs(t, COMMISSIONER)).query(api.rules.leagueSettings.settings, { leagueId })).part;
/** The latest settings with `areaLimits`, saved. */
async function changeTo(areaLimits: LeagueSettings["areaLimits"]) {
  const settings = { ...(await settingsNow()), areaLimits };
  return (await actingAs(t, COMMISSIONER)).mutation(api.rules.leagueSettings.changeSettings, { leagueId, settings, revision: await rulesRevision(t, leagueId) });
}

const FIRST = HELD_FIRST_RULES.areaLimits;

describe("each area's fewest and most starting (S03.10)", () => {
  test("read as the league's rules have them", async () => {
    expect((await settingsNow()).areaLimits).toEqual(FIRST);
  });

  test("S03.11: save from the next gameweek, the gameweek under way keeping its own, with a letter", async () => {
    const changed = { ...FIRST, defence: { minimum: 2, maximum: 6 } };
    await changeTo(changed);

    expect((await rulesIn(t, leagueId, NEXT)).areaLimits).toEqual(changed);
    expect((await rulesIn(t, leagueId, NEXT - 1)).areaLimits).toEqual(FIRST);
    expect((await eventsIn(t, leagueId)).at(-1)).toMatchObject({ kind: "rulesChanged", changed: ["areaLimits"] });
    expect((await settingsNow()).areaLimits).toEqual(changed);
  });

  test.each([
    ["a fewest above the most", { ...FIRST, attack: { minimum: 3, maximum: 2 } }, "On the pitch, attack's minimum, 3, is above its maximum, 2."],
    ["a most a formation preset breaks", { ...FIRST, attack: { minimum: 0, maximum: 1 } }, "The preset 4-4-2 puts 2 in attack, outside its limits of 0 to 1."],
  ])("S03.10: refuse %s with the reason, and save nothing", async (_, areaLimits, reason) => {
    await expectRefused(changeTo(areaLimits), reason);
    expect(await rulesIn(t, leagueId, NEXT)).toEqual(HELD_FIRST_RULES);
  });

  test("S05.65: refuse a most of 12 with the reason, and save nothing", async () => {
    await expectRefused(changeTo({ ...FIRST, attack: { minimum: 0, maximum: 12 } }), "On the pitch, attack's maximum, 12, is above the 11 who start.");
    expect(await rulesIn(t, leagueId, NEXT)).toEqual(HELD_FIRST_RULES);
  });

  test("S05.65: save a most of 11", async () => {
    const changed = { ...FIRST, attack: { minimum: 0, maximum: 11 } };
    await changeTo(changed);
    expect((await rulesIn(t, leagueId, NEXT)).areaLimits).toEqual(changed);
  });
});

describe("a classic league's fewest and most starting, by position (S22.9)", () => {
  const FIRST_LINES = lineLimitsOf(HELD_FIRST_RULES);
  let t: TestConvex;
  let leagueId: Id<"leagues">;
  beforeEach(async () => {
    ({ t, leagueId } = await freshLeague({ classic: true, before: (t) => holdGameweeks(t, { next: NEXT }) }));
  });
  const runner = () => actingAs(t, COMMISSIONER);
  const settings = async () => (await (await runner()).query(api.rules.leagueSettings.settings, { leagueId })).part;
  const saveSettings = async (change: Partial<LeagueSettings>) =>
    (await runner()).mutation(api.rules.leagueSettings.changeSettings, { leagueId, settings: { ...(await settings()), ...change }, revision: await rulesRevision(t, leagueId) });

  test("read as the first limits until one is changed, and saved with a letter naming them alone", async () => {
    expect((await settings()).lineLimits).toEqual(FIRST_LINES);
    const lineLimits = { ...FIRST_LINES, DEF: { minimum: 4, maximum: 5 } };
    await saveSettings({ lineLimits });

    expect((await rulesIn(t, leagueId, NEXT)).lineLimits).toEqual(lineLimits);
    expect((await eventsIn(t, leagueId)).at(-1)).toMatchObject({ kind: "rulesChanged", changed: ["lineLimits"], was: { lineLimits: FIRST_LINES }, now: { lineLimits } });
  });

  test("another setting saved beside them names itself alone", async () => {
    await saveSettings({ maxPerClub: 3 });
    expect((await eventsIn(t, leagueId)).at(-1)).toMatchObject({ kind: "rulesChanged", changed: ["squad"] });
  });

  test("refuse minimums no eleven can meet, with the reason", async () => {
    const lineLimits = { ...FIRST_LINES, DEF: { minimum: 5, maximum: 5 }, CM: { minimum: 5, maximum: 5 } };
    await expectRefused(saveSettings({ lineLimits }), "The positions' minimums on the pitch add up to 12, more than the 11 who start.");
  });

  test("a league that isn't classic has none to read or save", async () => {
    const other = await freshLeague({ before: (t) => holdGameweeks(t, { next: NEXT }) });
    const { part } = await (await actingAs(other.t, COMMISSIONER)).query(api.rules.leagueSettings.settings, { leagueId: other.leagueId });
    expect(part.lineLimits).toBeUndefined();
  });
});
