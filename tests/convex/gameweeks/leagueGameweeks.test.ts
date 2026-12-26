import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { refusals } from "../../../convex/shared/leagueAccess";
import { gameweekRefusals } from "../../../convex/gameweeks/leagueGameweeks";
import {
  ADMIN,
  actingAs,
  COMMISSIONER,
  CO_COMMISSIONER,
  ANN,
  addManagers,
  adminCreatesLeague,
  eventsIn,
  leagueRow,
  type TestConvex,
} from "../../support/convex/leagues.harness";
import { fakeResend, signInDeployment } from "../../support/convex/signIn.harness";
import { DAY_MS, HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { giveDeadlineRule, moveFplDeadline, setUsed } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { isGameweekUsed } from "../../../convex/gameweeks/usedGameweeks";
import { insertRound, PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { LONDON_ZONE, momentIn } from "../../../convex/shared/moments";

// The gameweeks a league plays (#74; spec/13, Gameweeks), against #21's gameweeks and matches. Each
// begins at the league's own deadline, never FPL's (#138).

/** The first gameweek still to begin, an hour after the harness's clock starts: 1 to 10 have begun. */
const NEXT = 11;

let t: TestConvex;
let leagueId: Id<"leagues">;
let start: number;
/** A gameweek's deadline under the first rules, 15 minutes before its one match: a week apart,
 *  from the clock's start, however the clock moves. */
const deadlineOf = (gameweek: number) => start + (gameweek - NEXT) * WEEK_MS + HOUR_MS;
/** A deadline earlier than the first rules', in minutes before the first kickoff. */
const THREE_HOURS = 180;
const kickoffOf = (gameweek: number) => deadlineOf(gameweek) + FIRST_RULES.deadline.minutesBeforeFirstKickoff * MINUTE_MS;
beforeEach(async () => {
  t = await signInDeployment();
  start = Date.now();
  fakeResend();
  leagueId = await adminCreatesLeague(t);
});

/** FPL's gameweeks and one match each, as the football layer holds them, but for `missing`. */
async function holdGameweeks(missing: number[] = []) {
  await t.run(async (ctx) => {
    for (let number = 1; number <= PL_GAMEWEEKS; number += 1) {
      if (missing.includes(number)) continue;
      await insertRound(ctx, { number, deadline: deadlineOf(number) });
      await ctx.db.insert("fixtures", { fixtureId: number, gameweek: number, homeClubId: 1, awayClubId: 2, kickoff: kickoffOf(number) });
    }
  });
}

const setUsedBy = (email: string, gameweek: number, used: boolean) => setUsed(t, leagueId, gameweek, used, email);

const used = async (gameweek: number) => isGameweekUsed((await leagueRow(t, leagueId))!, gameweek, PL_GAMEWEEKS);
const unusedGameweeks = async () => (await leagueRow(t, leagueId))!.unusedGameweeks;
const gameweekEvents = async () => (await eventsIn(t, leagueId)).filter((event) => event.kind === "gameweekUsed");

describe("a league's gameweeks", () => {
  test("a new league plays all 38, each shown with the league's own deadline", async () => {
    await holdGameweeks();
    const shown = await (await actingAs(t, COMMISSIONER)).query(api.gameweeks.leagueGameweeks.ofLeague, { leagueId });

    expect(shown).toHaveLength(PL_GAMEWEEKS);
    expect(shown[16]).toEqual({ gameweek: 17, used: true, deadline: deadlineOf(17) });
    expect(shown.every((each) => each.used)).toBe(true);
    expect(await unusedGameweeks()).toBeUndefined();
  });

  test("unticking gameweek 17 before it begins leaves it out, and only it, and is filed for Mail", async () => {
    await holdGameweeks();
    await setUsedBy(COMMISSIONER, 17, false);

    expect(await used(17)).toBe(false);
    expect(await used(16)).toBe(true);
    expect(await used(18)).toBe(true);
    expect(await gameweekEvents()).toEqual([{ by: COMMISSIONER, kind: "gameweekUsed", gameweek: 17, used: false }]);
    const shown = await (await actingAs(t, COMMISSIONER)).query(api.gameweeks.leagueGameweeks.ofLeague, { leagueId });
    expect(shown.filter((each) => !each.used).map((each) => each.gameweek)).toEqual([17]);
  });

  test("ticking it again plays it again, and is filed", async () => {
    await holdGameweeks();
    await setUsedBy(COMMISSIONER, 17, false);
    await setUsedBy(COMMISSIONER, 17, true);

    expect(await used(17)).toBe(true);
    expect(await unusedGameweeks()).toEqual([]);
    expect((await gameweekEvents()).at(-1)).toEqual({ by: COMMISSIONER, kind: "gameweekUsed", gameweek: 17, used: true });
  });

  test("a Christmas break unticked out of order is kept in order", async () => {
    await holdGameweeks();
    for (const gameweek of [19, 17, 18]) await setUsedBy(COMMISSIONER, gameweek, false);
    expect(await unusedGameweeks()).toEqual([17, 18, 19]);
  });

  test("asking for what the league already has changes nothing and files nothing", async () => {
    await holdGameweeks();
    await setUsedBy(COMMISSIONER, 17, true);
    expect(await unusedGameweeks()).toBeUndefined();
    expect(await gameweekEvents()).toEqual([]);
  });

  test("the co-commissioner and the admin can tick them too", async () => {
    await holdGameweeks();
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    await setUsedBy(CO_COMMISSIONER, 17, false);
    await setUsedBy(ADMIN, 38, false);
    expect(await unusedGameweeks()).toEqual([17, 38]);
  });

  test("S03.12: a manager reads them as the commissioner does, and can't change them", async () => {
    await holdGameweeks();
    await addManagers(t, leagueId, [ANN]);
    await expectRefused(setUsedBy(ANN, 17, false), refusals.notRunner);
    const readBy = async (email: string) => (await actingAs(t, email)).query(api.gameweeks.leagueGameweeks.ofLeague, { leagueId });
    expect(await readBy(ANN)).toEqual(await readBy(COMMISSIONER));
  });
});

describe("once a gameweek has begun", () => {
  test("it can't be unticked or ticked, and nothing is filed", async () => {
    await holdGameweeks();
    await expectRefused(setUsedBy(COMMISSIONER, NEXT - 1, false), gameweekRefusals.begun(NEXT - 1));

    await setUsedBy(COMMISSIONER, NEXT, false);
    vi.setSystemTime(deadlineOf(NEXT));
    await expectRefused(setUsedBy(COMMISSIONER, NEXT, true), gameweekRefusals.begun(NEXT));
    expect(await unusedGameweeks()).toEqual([NEXT]);
    expect(await gameweekEvents()).toHaveLength(1);
  });

  test("it begins at its deadline, not before: the first rules' 15 minutes", async () => {
    await holdGameweeks();
    vi.setSystemTime(deadlineOf(NEXT) - 1);
    await setUsedBy(COMMISSIONER, NEXT, false);
    vi.setSystemTime(deadlineOf(NEXT));
    await expectRefused(setUsedBy(COMMISSIONER, NEXT, true), gameweekRefusals.begun(NEXT));
  });
});

describe("the league's own deadline decides, never FPL's (Craig: \"ours, we arent fpl so stop copying them\")", () => {
  const deadlineShown = async (gameweek: number) =>
    (await (await actingAs(t, COMMISSIONER)).query(api.gameweeks.leagueGameweeks.ofLeague, { leagueId }))[gameweek - 1].deadline;

  test("a league deadline earlier than FPL's: the gameweek has begun while FPL's is still ahead", async () => {
    await holdGameweeks();
    await giveDeadlineRule(t, leagueId, THREE_HOURS);

    expect(await deadlineShown(NEXT)).toBe(kickoffOf(NEXT) - THREE_HOURS * MINUTE_MS);
    expect(Date.now()).toBeLessThan(deadlineOf(NEXT));
    await expectRefused(setUsedBy(COMMISSIONER, NEXT, false), gameweekRefusals.begun(NEXT));
  });

  test("a league deadline later than FPL's: the gameweek can be changed after FPL's, until the league's", async () => {
    await holdGameweeks();
    await giveDeadlineRule(t, leagueId, 0);

    expect(await deadlineShown(NEXT)).toBe(kickoffOf(NEXT));
    vi.setSystemTime(deadlineOf(NEXT));
    await setUsedBy(COMMISSIONER, NEXT, false);
    vi.setSystemTime(kickoffOf(NEXT));
    await expectRefused(setUsedBy(COMMISSIONER, NEXT, true), gameweekRefusals.begun(NEXT));
  });

  test("FPL's deadline moving changes nothing", async () => {
    await holdGameweeks();
    await moveFplDeadline(t, NEXT, start - DAY_MS);
    await moveFplDeadline(t, NEXT + 1, start + DAY_MS);

    expect(await deadlineShown(NEXT)).toBe(deadlineOf(NEXT));
    await setUsedBy(COMMISSIONER, NEXT, false);
    expect(await used(NEXT)).toBe(false);
  });

  test("each gameweek's deadline is under the rule in force in it", async () => {
    await holdGameweeks();
    await giveDeadlineRule(t, leagueId, THREE_HOURS, 20);

    expect(await deadlineShown(19)).toBe(deadlineOf(19));
    expect(await deadlineShown(20)).toBe(kickoffOf(20) - THREE_HOURS * MINUTE_MS);
  });

  test("LG-135 S03.3: on the Sunday the clocks go back, a 14:00 GMT first kickoff's deadline is 13:45 UK time, and the gameweek can be unticked until then", async () => {
    // Sun 25 Oct 2026: the clocks went back at 01:00 UTC, so UK time is UTC by the kickoff.
    const kickoff = Date.parse("2026-10-25T14:00:00Z");
    const deadline = Date.parse("2026-10-25T13:45:00Z");
    await holdGameweeks();
    await t.run(async (ctx) => {
      const fixture = (await ctx.db.query("fixtures").collect()).find((each) => each.gameweek === NEXT + 1)!;
      await ctx.db.patch("fixtures", fixture._id, { kickoff });
    });

    expect(await deadlineShown(NEXT + 1)).toBe(deadline);
    expect(momentIn(deadline, LONDON_ZONE)).toContain("1.45pm GMT");
    vi.setSystemTime(deadline - MINUTE_MS);
    await setUsedBy(COMMISSIONER, NEXT + 1, false);
    expect(await used(NEXT + 1)).toBe(false);
    vi.setSystemTime(deadline);
    await expectRefused(setUsedBy(COMMISSIONER, NEXT + 1, true), gameweekRefusals.begun(NEXT + 1));
  });
});

describe("the last gameweek still to come", () => {
  test("S13.12: with two left, one can be unticked; the last can't, saying why, though the ticked gameweeks before it have begun", async () => {
    await holdGameweeks();
    for (let gameweek = NEXT + 2; gameweek <= PL_GAMEWEEKS; gameweek += 1) await setUsedBy(COMMISSIONER, gameweek, false);

    await setUsedBy(COMMISSIONER, NEXT + 1, false);
    expect(await used(NEXT + 1)).toBe(false);
    await expectRefused(setUsedBy(COMMISSIONER, NEXT, false), gameweekRefusals.lastToCome(NEXT));
    expect(await used(NEXT)).toBe(true);
    expect((await gameweekEvents()).at(-1)).toMatchObject({ gameweek: NEXT + 1, used: false });
  });
});

describe("what can't be ticked", () => {
  test.each([0, PL_GAMEWEEKS + 1, 1.5])("gameweek %s isn't one of the season's", async (gameweek) => {
    await holdGameweeks();
    await expectRefused(setUsedBy(COMMISSIONER, gameweek, false), gameweekRefusals.notAGameweek(gameweek, PL_GAMEWEEKS));
  });

  test("a gameweek whose deadline the app doesn't have is refused, saying why, and shown with none", async () => {
    await holdGameweeks([30]);
    await expectRefused(setUsedBy(COMMISSIONER, 30, false), gameweekRefusals.noDeadline(30));
    const shown = await (await actingAs(t, COMMISSIONER)).query(api.gameweeks.leagueGameweeks.ofLeague, { leagueId });
    expect(shown[29]).toEqual({ gameweek: 30, used: true, deadline: null });
  });
});
