import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { rulesRefusals } from "../../../convex/rules/leagueRules";
import { settingsRefusals } from "../../../convex/rules/leagueSettings";
import type { LeagueSettings } from "../../../convex/rules/leagueSettingsPart";
import { refusals } from "../../../convex/shared/leagueAccess";
import { WEEK_MS } from "../../../convex/shared/time";
import { FIRST_GAMEWEEK } from "../../../convex/gameweeks/usedGameweeks";
import { HELD_FIRST_RULES, holdGameweeks, NEXT, NO_AREA_MINIMUMS, rulesIn, rulesRevision } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { actingAs, addManagers, adminCreatesLeague, COMMISSIONER, CO_COMMISSIONER, eventsIn, lastEventAt, MANAGERS, TEST_LEAGUE_TEAMS, type TestConvex, freshLeague } from "../../support/convex/leagues.harness";
import { startingName } from "../../../convex/mail/letterWords";
import { leagueSettingsOf } from "../../support/convex/screenReads.harness";

// League settings (Craig, 22 Oct 2026): the odd team out, games a gameweek and the squad's make-up
// (spec/03; #341), read and changed as any part of the rules is: from the next gameweek, with a letter, and never over someone else's
// save.

/** Long enough ago that no gameweek had begun. */
const SEASON_SO_FAR = NEXT * WEEK_MS;

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ before: (t) => holdGameweeks(t, { next: NEXT }) }));
});

/** The first rules' settings, the squad's maximum the site's for a test league's size. */
const FIRST: LeagueSettings = {
  format: "headToHead",
  deadline: HELD_FIRST_RULES.deadline,
  doubleGameweek: "bothMatches",
  tieBreaks: HELD_FIRST_RULES.tieBreaks,
  gamesPerGameweek: 1,
  squadMaximum: HELD_FIRST_RULES.squad.size!.maximum,
  minimumByArea: HELD_FIRST_RULES.squad.minimumByArea,
  maxPerClub: null,
  areaLimits: HELD_FIRST_RULES.areaLimits,
  draft: { pickSeconds: 90, timeoutsBeforeAutoPick: 2, undrafted: "waivers" },
  trades: { review: "veto", deadline: null },
  waivers: HELD_FIRST_RULES.waivers,
};
/** The fixtures in one round of the four-team leagues the table tests make. */
const FIXTURES_A_ROUND = 2;
const read = async (email = COMMISSIONER) => leagueSettingsOf(await actingAs(t, email), leagueId);
/** A change made from the latest rules, or from the row `revision` names: the gameweek it takes
 *  effect from. */
const change = async (settings: LeagueSettings, email = COMMISSIONER, revision?: Id<"leagueRules"> | null) => {
  const saved = await (await actingAs(t, email)).mutation(api.rules.leagueSettings.changeSettings, { leagueId, settings, revision: revision === undefined ? await rulesRevision(t, leagueId) : revision });
  return saved.fromGameweek;
};

describe("reading them", () => {
  test("gives the settings the draw plays by, the row they're from and the next gameweek a change would take effect from", async () => {
    expect(await read()).toEqual({
      part: FIRST,
      revision: await rulesRevision(t, leagueId),
      changesFrom: NEXT,
      seasonGameweeks: 38,
      presetNames: HELD_FIRST_RULES.presets.map(({ name }) => name),
      draftParts: ["draft", "squad"], firstRulesFrom: FIRST_GAMEWEEK,
    });
  });

  test("S03.12: a manager who doesn't run the league reads them as the commissioner does, and can't save them", async () => {
    await addManagers(t, leagueId, [MANAGERS[0]]);
    expect(await read(MANAGERS[0])).toEqual(await read());
    await expectRefused(change({ ...FIRST, gamesPerGameweek: 2 }, MANAGERS[0]), refusals.notRunner);
  });

  test("S03.12: is refused to someone not in the league", async () => {
    await expectRefused(read(MANAGERS[0]), refusals.notInLeague);
  });
});

describe("changing them", () => {
  test("applies from the next gameweek only, keeps the rest of the rules, and files one letter", async () => {
    expect(await change({ ...FIRST, doubleGameweek: "bestMatch", gamesPerGameweek: 2 })).toBe(NEXT);

    expect(await rulesIn(t, leagueId, NEXT - 1)).toEqual(HELD_FIRST_RULES);
    expect(await rulesIn(t, leagueId, NEXT)).toEqual({ ...HELD_FIRST_RULES, doubleGameweek: "bestMatch", gamesPerGameweek: 2 });
    expect((await eventsIn(t, leagueId)).filter((event) => event.kind === "rulesChanged")).toEqual([
      {
        by: COMMISSIONER,
        kind: "rulesChanged",
        fromGameweek: NEXT,
        changed: ["doubleGameweek", "gamesPerGameweek"],
        was: { doubleGameweek: FIRST.doubleGameweek, gamesPerGameweek: FIRST.gamesPerGameweek },
        now: { doubleGameweek: "bestMatch", gamesPerGameweek: 2 },
      },
    ]);
  });

  test("S03.4: hold no oddTeamOut setting, so a save naming a bye is refused and saves nothing", async () => {
    expect(Object.keys((await read()).part)).not.toContain("oddTeamOut");
    const withBye = { ...FIRST, oddTeamOut: "bye" } as LeagueSettings;
    await expect(change(withBye)).rejects.toThrow(/oddTeamOut/);
    expect(await rulesIn(t, leagueId, NEXT)).toEqual(HELD_FIRST_RULES);
  });

  test.each([0, 1.5])("refuses %s games a gameweek with the reason, and saves nothing", async (games) => {
    await expectRefused(
      change({ ...FIRST, gamesPerGameweek: games }),
      `The head-to-head games each team plays a gameweek must be a whole number, 1 or more, not ${games}.`,
    );
    expect(await rulesIn(t, leagueId, NEXT)).toEqual(HELD_FIRST_RULES);
  });

  test("more games a gameweek than the league's teams have opponents for is refused, and saves nothing", async () => {
    await expectRefused(
      change({ ...FIRST, gamesPerGameweek: 10 }),
      "With 4 teams, a team can play at most 3 games a gameweek, not 10: one against each of the other 3.",
    );
    expect(await rulesIn(t, leagueId, NEXT)).toEqual(HELD_FIRST_RULES);
  });

  test("rules saved before that refusal, with more games than rounds, play as many as the round robin has", async () => {
    await addManagers(t, leagueId, MANAGERS.slice(0, 4));
    await t.run(async (ctx) => {
      const [row] = await ctx.db.query("leagueRules").collect();
      await ctx.db.patch("leagueRules", row._id, { rules: { ...row.rules!, gamesPerGameweek: 10 } });
    });
    const table = await (await actingAs(t, COMMISSIONER)).query(api.table.leagueTable.ofLeague, { leagueId });

    // Four teams: three rounds of two fixtures, all three played each gameweek.
    expect(table?.gameweeks[0].fixtures.length).toBe(3 * FIXTURES_A_ROUND);
  });

  test("more games a gameweek reach the table from the gameweek the change applies from, never the one before it (#266)", async () => {
    // Made before the season, so the gameweeks begun have fixtures: a league made mid-season has
    // none in those (#282).
    const now = Date.now();
    vi.setSystemTime(now - SEASON_SO_FAR);
    leagueId = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Made before the season");
    await addManagers(t, leagueId, MANAGERS.slice(0, 4));
    vi.setSystemTime(now);
    const games = 3;
    const from = await change({ ...FIRST, gamesPerGameweek: games });
    const table = await (await actingAs(t, COMMISSIONER)).query(api.table.leagueTable.ofLeague, { leagueId });
    const fixturesIn = (gameweek: number) => table?.gameweeks.find((each) => each.gameweek === gameweek)?.fixtures.length;

    expect(fixturesIn(from)).toBe(games * FIXTURES_A_ROUND);
    expect(fixturesIn(from - 1)).toBe(FIRST.gamesPerGameweek * FIXTURES_A_ROUND);
  });

  test("over someone else's save is refused, naming them, and writes nothing", async () => {
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    const opened = await rulesRevision(t, leagueId);
    await change({ ...FIRST, gamesPerGameweek: 2 }, CO_COMMISSIONER, opened);
    const events = await eventsIn(t, leagueId);

    const reason = rulesRefusals.changedSince(startingName(CO_COMMISSIONER), await lastEventAt(t, leagueId), undefined);
    await expectRefused(change({ ...FIRST, gamesPerGameweek: 3 }, COMMISSIONER, opened), reason);
    expect((await rulesIn(t, leagueId, NEXT)).gamesPerGameweek).toBe(2);
    expect(await eventsIn(t, leagueId)).toEqual(events);
  });

  test("is refused to a manager", async () => {
    await addManagers(t, leagueId, [MANAGERS[0]]);
    await expectRefused(change({ ...FIRST, gamesPerGameweek: 2 }, MANAGERS[0]), refusals.notRunner);
  });
});

describe("the squad's make-up (#341)", () => {
  const SIZE = HELD_FIRST_RULES.squad.size!;
  const MINIMUMS = { ...NO_AREA_MINIMUMS, goalkeeper: 1, defence: 5 };

  test("saves the maximum, the minimums by area and the club maximum from the next gameweek, keeping the least squad size, with a letter", async () => {
    await change({ ...FIRST, squadMaximum: 25, minimumByArea: MINIMUMS, maxPerClub: 3 });

    expect((await rulesIn(t, leagueId, NEXT)).squad).toEqual({ size: { minimum: SIZE.minimum, maximum: 25 }, minimumByArea: MINIMUMS, maxPerClub: 3 });
    expect((await rulesIn(t, leagueId, NEXT - 1)).squad).toEqual(HELD_FIRST_RULES.squad);
    expect((await eventsIn(t, leagueId)).at(-1)).toMatchObject({ kind: "rulesChanged", changed: ["squad"] });
    expect((await read())?.part).toEqual({ ...FIRST, squadMaximum: 25, minimumByArea: MINIMUMS, maxPerClub: 3 });
  });

  test("turns the minimums and the club maximum off again", async () => {
    await change({ ...FIRST, minimumByArea: MINIMUMS, maxPerClub: 3 });
    await change({ ...FIRST, minimumByArea: null });

    expect((await rulesIn(t, leagueId, NEXT)).squad).toEqual({ ...HELD_FIRST_RULES.squad, minimumByArea: null });
  });

  test.each([
    ["a maximum above a Premier League squad", { squadMaximum: 26 }, "The squad's maximum, 26, is above 25, a Premier League squad."],
    ["a maximum below the least squad size", { squadMaximum: 10 }, `The squad size's minimum, ${SIZE.minimum}, is above its maximum, 10.`],
    [
      "minimums adding up to more than the maximum",
      { squadMaximum: 12, minimumByArea: { ...NO_AREA_MINIMUMS, defence: 13 } },
      "The squad's minimums by area add up to 13, more than its maximum size, 12.",
    ],
    ["a fractional minimum", { minimumByArea: { ...NO_AREA_MINIMUMS, attack: 1.5 } }, "The squad's minimum in attack must be a whole number, 0 or more, not 1.5."],
    ["a club maximum of 0", { maxPerClub: 0 }, "The most players from one club must be a whole number, 1 or more, not 0."],
  ])("refuses %s with the reason, and saves nothing", async (_, settings, reason) => {
    await expectRefused(change({ ...FIRST, ...settings }), reason);
    expect(await rulesIn(t, leagueId, NEXT)).toEqual(HELD_FIRST_RULES);
  });

  describe("for rules with no squad size limit", () => {
    beforeEach(() =>
      t.run(async (ctx) => {
        const [row] = await ctx.db.query("leagueRules").collect();
        await ctx.db.patch("leagueRules", row._id, { rules: { ...row.rules!, squad: { ...row.rules!.squad, size: null } } });
      }),
    );

    test("reads no maximum, and saves the rest keeping none", async () => {
      expect((await read())?.part.squadMaximum).toBeNull();
      await change({ ...FIRST, squadMaximum: null, maxPerClub: 2 });

      expect((await rulesIn(t, leagueId, NEXT)).squad).toEqual({ size: null, minimumByArea: FIRST.minimumByArea, maxPerClub: 2 });
    });

    test("refuses a maximum, as the screen can't add a limit", async () => {
      await expectRefused(change({ ...FIRST, squadMaximum: 20 }), settingsRefusals.squadSizeFixed);
    });
  });

  test("refuses no maximum for rules with a squad size limit, as the screen can't take one away", async () => {
    await expectRefused(change({ ...FIRST, squadMaximum: null }), settingsRefusals.squadSizeFixed);
    expect(await rulesIn(t, leagueId, NEXT)).toEqual(HELD_FIRST_RULES);
  });
});

describe("the draft (#1087)", () => {
  const DRAFT = FIRST.draft;

  test("a new league starts on a 90-second clock, auto-pick after 2 timeouts and waivers (Craig, 4 Nov 2026)", async () => {
    expect((await read())?.part.draft).toEqual({ pickSeconds: 90, timeoutsBeforeAutoPick: 2, undrafted: "waivers" });
  });

  test("saves each draft setting from the next gameweek, with a letter, and reads it back", async () => {
    const draft = { pickSeconds: 8 * 60 * 60, timeoutsBeforeAutoPick: null, undrafted: "freeAgents" } as const;
    await change({ ...FIRST, draft });

    expect((await rulesIn(t, leagueId, NEXT)).draft).toEqual(draft);
    expect((await rulesIn(t, leagueId, NEXT - 1)).draft).toEqual(DRAFT);
    expect((await eventsIn(t, leagueId)).at(-1)).toMatchObject({ kind: "rulesChanged", changed: ["draft"] });
    expect((await read())?.part.draft).toEqual(draft);
  });

  test.each([
    ["15 seconds, the shortest", { pickSeconds: 15 }],
    ["24 hours, the longest", { pickSeconds: 86_400 }],
    ["1 timeout, the fewest", { timeoutsBeforeAutoPick: 1 }],
    ["15 timeouts, the most", { timeoutsBeforeAutoPick: 15 }],
  ])("saves a pick clock or timeouts at the edge: %s", async (_, setting) => {
    await change({ ...FIRST, draft: { ...DRAFT, ...setting } });

    expect((await rulesIn(t, leagueId, NEXT)).draft).toEqual({ ...DRAFT, ...setting });
  });

  test.each([
    ["a pick clock under 15 seconds", { pickSeconds: 14 }, "The pick clock must be from 15 seconds to 24 hours, in whole seconds, not 14 seconds."],
    ["a pick clock over 24 hours", { pickSeconds: 86_401 }, "The pick clock must be from 15 seconds to 24 hours, in whole seconds, not 86401 seconds."],
    ["a pick clock of 25 hours", { pickSeconds: 90_000 }, "The pick clock must be from 15 seconds to 24 hours, in whole seconds, not 25 hours."],
    ["a fractional pick clock", { pickSeconds: 90.5 }, "The pick clock must be from 15 seconds to 24 hours, in whole seconds, not 90.5 seconds."],
    ["0 missed picks (S04.38)", { timeoutsBeforeAutoPick: 0 }, "The missed picks before auto-pick must be a whole number from 1 to 15, not 0."],
    ["16 missed picks (S04.38)", { timeoutsBeforeAutoPick: 16 }, "The missed picks before auto-pick must be a whole number from 1 to 15, not 16."],
    ["a fractional count of missed picks (S04.38)", { timeoutsBeforeAutoPick: 2.5 }, "The missed picks before auto-pick must be a whole number from 1 to 15, not 2.5."],
  ])("refuses %s with the reason, and saves nothing", async (_, setting, reason) => {
    await expectRefused(change({ ...FIRST, draft: { ...DRAFT, ...setting } }), reason);
    expect(await rulesIn(t, leagueId, NEXT)).toEqual(HELD_FIRST_RULES);
  });

  test("is refused to a manager", async () => {
    await addManagers(t, leagueId, [MANAGERS[0]]);
    await expectRefused(change({ ...FIRST, draft: { ...DRAFT, pickSeconds: 60 } }, MANAGERS[0]), refusals.notRunner);
  });

  describe("on rules saved before the draft and the trades were rules", () => {
    beforeEach(() =>
      t.run(async (ctx) => {
        for (const row of await ctx.db.query("leagueRules").collect()) {
          const { draft: _draft, trades: _trades, ...older } = row.rules!;
          await ctx.db.patch("leagueRules", row._id, { rules: older });
        }
      }),
    );

    test("reads the first rules' draft settings", async () => {
      expect((await read())?.part.draft).toEqual(DRAFT);
    });

    test("a change to another setting writes no draft or trades settings and names neither in its letter", async () => {
      await change({ ...FIRST, gamesPerGameweek: 2 });

      expect((await rulesIn(t, leagueId, NEXT)).draft).toBeUndefined();
      expect((await rulesIn(t, leagueId, NEXT)).trades).toBeUndefined();
      expect((await eventsIn(t, leagueId)).at(-1)).toMatchObject({ kind: "rulesChanged", changed: ["gamesPerGameweek"] });
    });

    test("a change to the draft writes it", async () => {
      await change({ ...FIRST, draft: { ...DRAFT, pickSeconds: 30 } });

      expect((await rulesIn(t, leagueId, NEXT)).draft).toEqual({ ...DRAFT, pickSeconds: 30 });
    });
  });
});
