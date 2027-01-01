import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { changeRulesTo, holdGameweeks, playUpTo, rulesRevision, rulesWith, setUsed } from "../../support/convex/leagueRules.harness";
import { actingAs, addManager, addManagers, adminCreatesLeague, TEST_LEAGUE_TEAMS, type TestConvex, ANN, BOB, CAT, COMMISSIONER, DAN, filledByHand, freshLeague, lettersTo, teamsIn } from "../../support/convex/leagues.harness";
import { leagueSettingsOf } from "../../support/convex/screenReads.harness";
import type { LeagueSettings } from "../../../convex/rules/leagueSettingsPart";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// A gameweek's fixtures are stored once it begins, and read as stored ever after (#137; spec/13,
// Gameweeks: "a change reshuffles only fixtures not yet played"; Craig, 22 Oct 2026: "A played
// gameweek's fixtures are therefore frozen and never re-drawn because a team joined").

/** The gameweeks the tests play before changing anything: 1 to PLAYED. */
const PLAYED = 5;
/** A gameweek not yet begun, which the commissioner can still tick or untick. */
const FUTURE = PLAYED + 3;
/** How long after the league is made gameweek 1 kicks off: its deadline, 15 minutes before, falls
 *  after the league is made. Each next gameweek kicks off a week on. */
const KICKS_OFF_IN = 2 * HOUR_MS;

let t: TestConvex;
let leagueId: Id<"leagues">;
let firstKickoff: number;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN, BOB, CAT] }));
  await filledByHand(t, leagueId);
  firstKickoff = Date.now() + KICKS_OFF_IN;
  await holdGameweeks(t, { next: 1, kicksOffIn: KICKS_OFF_IN });
});

const recordPassed = () => t.run((ctx) => recordPassedDeadlines(ctx));
const storedRows = () => t.run((ctx) => ctx.db.query("playedFixtures").collect());
const storedGameweeksOf = async (league: Id<"leagues">) =>
  (await storedRows()).flatMap((row) => (row.leagueId === league ? [row.gameweek] : [])).toSorted((a, b) => a - b);
/** The league's fixtures by gameweek, without their points: a gameweek begun is scored once its
 *  deadline is recorded (gameweekScores.ts), and the draw is what these tests are about. */
const readOf = async (league: Id<"leagues">) =>
  (await (await actingAs(t, ANN)).query(api.table.leagueTable.ofLeague, { leagueId: league }))!.gameweeks.map(({ fixtures, ...gameweek }) => ({
    ...gameweek,
    fixtures: fixtures.map(({ points: _points, ...fixture }) => fixture),
  }));
const read = () => readOf(leagueId);
type Gameweeks = Awaited<ReturnType<typeof read>>;
const played = (gameweeks: Gameweeks) => gameweeks.filter(({ gameweek }) => gameweek <= PLAYED);
const toCome = (gameweeks: Gameweeks) => gameweeks.filter(({ gameweek }) => gameweek > PLAYED);
const setUsedIn = (gameweek: number, used: boolean) => setUsed(t, leagueId, gameweek, used);
const upTo = (last: number) => Array.from({ length: last }, (_, index) => index + 1);

describe("storing", () => {
  test("the football sync's recorder stores each gameweek once it has begun, and none before", async () => {
    playUpTo(firstKickoff,PLAYED);
    await recordPassed();
    expect(await storedGameweeksOf(leagueId)).toEqual(upTo(PLAYED));

    playUpTo(firstKickoff,PLAYED + 1);
    await recordPassed();
    expect(await storedGameweeksOf(leagueId)).toEqual(upTo(PLAYED + 1));
  });

  test("stores what the draw gave, so the fixtures read the same before and after", async () => {
    playUpTo(firstKickoff,PLAYED);
    const drawn = await read();
    await recordPassed();
    expect(await read()).toEqual(drawn);
  });

  test("storing again stores nothing more and changes nothing", async () => {
    playUpTo(firstKickoff,PLAYED);
    await recordPassed();
    const first = await storedRows();
    await recordPassed();
    expect(await storedRows()).toEqual(first);
  });

  test("a stored gameweek is read as stored, not drawn again", async () => {
    playUpTo(firstKickoff,PLAYED);
    await recordPassed();
    const [drawn] = await read();
    // Turn gameweek 1's fixtures round, as a different draw might have had them.
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("playedFixtures").collect()).find((each) => each.gameweek === 1)!;
      await ctx.db.patch("playedFixtures", row._id, { fixtures: row.fixtures.toReversed() });
    });
    const [stored] = await read();
    expect(stored.fixtures).toEqual(drawn.fixtures.toReversed());
  });

});

describe("a gameweek begun with no head-to-head never gets fixtures (#282)", () => {
  const firstWithFixtures = async (league: Id<"leagues">) => (await readOf(league))[0].gameweek;

  test("a league made mid-season has none in the gameweeks begun before it, and starts its round robin at the next", async () => {
    playUpTo(firstKickoff,PLAYED);
    const later = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Later");
    await addManagers(t, later, [ANN, BOB, CAT, DAN]);
    await filledByHand(t, later);
    const before = await readOf(later);
    expect(before[0].gameweek).toBe(PLAYED + 1);

    await recordPassed();
    playUpTo(firstKickoff,PLAYED + 1);
    await recordPassed();
    const after = await readOf(later);
    expect(after).toEqual(before);
    // Four teams meet each other once in a round robin's three gameweeks: the first three it plays.
    const pairs = after.slice(0, 3).flatMap(({ fixtures }) => fixtures.map(({ team, opponent }) => [team, opponent].toSorted().join(" v ")));
    expect(new Set(pairs).size).toBe(6);
  });

  test("a gameweek begun with one team has none when a second joins", async () => {
    const lonely = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Lonely");
    await addManager(t, lonely, ANN);
    playUpTo(firstKickoff,PLAYED);
    await recordPassed();
    await addManager(t, lonely, BOB);
    expect(await firstWithFixtures(lonely)).toBe(PLAYED + 1);
  });

  test("a gameweek begun as total points has none once the league plays head-to-head", async () => {
    await changeRulesTo(t, leagueId, { format: "totalPoints" });
    playUpTo(firstKickoff,PLAYED);
    await recordPassed();
    // Written straight in: a commissioner can no longer change the format once the season has
    // begun (#275), but a league that did before then still holds such rules.
    await t.run((ctx) => ctx.db.insert("leagueRules", { leagueId, fromGameweek: PLAYED + 1, rules: rulesWith({ format: "headToHead" }) }));
    expect(await firstWithFixtures(leagueId)).toBe(PLAYED + 1);
  });

  describe("S03.1 head-to-head saved with a deadline already gone for gameweek 1, so the save counts from gameweek 2 (#4498)", () => {
    const DAY_BEFORE = { deadline: { minutesBeforeFirstKickoff: 24 * 60 } };

    /** Gameweek 1 keeps its 15-minute deadline and plays the fixtures shown before it, and the
     *  season after it is drawn as it was. */
    async function expectGameweekOnePlaysHeadToHead() {
      const before = await read();
      expect(before[0]).toMatchObject({ gameweek: 1 });
      expect(before[0].fixtures.length).toBeGreaterThan(0);

      vi.setSystemTime(firstKickoff - 30 * MINUTE_MS);
      await recordPassed();
      expect(await storedGameweeksOf(leagueId)).toEqual([]);

      playUpTo(firstKickoff, 1);
      await recordPassed();
      expect(await storedGameweeksOf(leagueId)).toEqual([1]);
      expect(await read()).toEqual(before);
    }

    test("S03.1 saved together, gameweek 1 plays head-to-head on its old deadline", async () => {
      await changeRulesTo(t, leagueId, { format: "totalPoints" });
      expect(await changeRulesTo(t, leagueId, DAY_BEFORE)).toBe(2);

      await expectGameweekOnePlaysHeadToHead();
    });

    test("S03.1 the deadline saved first and the format after, gameweek 1 plays head-to-head on its old deadline", async () => {
      await changeRulesTo(t, leagueId, { format: "totalPoints" });
      expect(await changeRulesTo(t, leagueId, { format: "totalPoints", ...DAY_BEFORE })).toBe(2);
      expect(await changeRulesTo(t, leagueId, DAY_BEFORE)).toBe(2);

      await expectGameweekOnePlaysHeadToHead();
    });

    // The save's answer and the letter give the format's own gameweek, and the later one for the
    // rest (#4637).
    const saveSettings = async (change: Partial<LeagueSettings>) => {
      const commissioner = await actingAs(t, COMMISSIONER);
      const settings = { ...(await leagueSettingsOf(commissioner, leagueId)).part, ...change };
      return commissioner.mutation(api.rules.leagueSettings.changeSettings, { leagueId, settings, revision: await rulesRevision(t, leagueId) });
    };
    const lastLetter = async () => (await lettersTo(t, ANN)).at(-1)!;

    test("S03.1 saved together, the save and the letter say the format counts from gameweek 1 and the deadline from gameweek 2", async () => {
      await changeRulesTo(t, leagueId, { format: "totalPoints" });
      expect(await saveSettings({ format: "headToHead", ...DAY_BEFORE })).toEqual({ fromGameweek: 2, formatFrom: 1 });

      const letter = await lastLetter();
      expect(letter.subject).toBe("Rule changes: format and deadline, from gameweeks 1 and 2"); // one-home-ok: pins the exact words a manager reads
      expect(letter.body.split("\n")[0]).toMatch(/changed the league's format, from gameweek 1, and its deadline, from gameweek 2\.$/); // one-home-ok: pins the exact words a manager reads
    });

    test("S03.1 the deadline saved first and the format after, the save and the letter say the format counts from gameweek 1", async () => {
      await changeRulesTo(t, leagueId, { format: "totalPoints" });
      expect(await saveSettings(DAY_BEFORE)).toEqual({ fromGameweek: 2 });
      expect(await saveSettings({ format: "headToHead" })).toEqual({ fromGameweek: 2, formatFrom: 1 });

      const letter = await lastLetter();
      expect(letter.subject).toBe("Rule change: format, from gameweek 1"); // one-home-ok: pins the exact words a manager reads
      expect(letter.body.split("\n")[0]).toMatch(/changed the league's format, from gameweek 1\.$/); // one-home-ok: pins the exact words a manager reads
    });
  });
});

describe("a gameweek played keeps its fixtures", () => {
  beforeEach(async () => {
    playUpTo(firstKickoff,PLAYED);
    await recordPassed();
  });

  test.each([
    ["unticking", false],
    ["ticking again", true],
  ])("%s a gameweek to come leaves gameweeks 1 to 5's pairings as they were", async (_, used) => {
    if (used) await setUsedIn(FUTURE, false);
    const before = await read();
    await setUsedIn(FUTURE, used);
    const after = await read();

    expect(played(after)).toEqual(played(before));
    expect(after.some(({ gameweek }) => gameweek === FUTURE)).toBe(used);
  });

  test("a rule change leaves the stored gameweeks as they were, and draws those to come by it", async () => {
    const before = await read();
    expect(await changeRulesTo(t, leagueId, { gamesPerGameweek: 2 })).toBe(PLAYED + 1);
    const after = await read();

    expect(played(after)).toEqual(played(before));
    expect(toCome(after)).not.toEqual(toCome(before));
  });

  test("S03.4: a league saved with a bye plays the league average from its next gameweek, and its gameweeks played keep their byes", async () => {
    // Written straight in: a bye is no longer a rule a league can choose (Craig, 15 Nov 2026), but
    // a league that chose one before still holds it, and played gameweeks with byes.
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("leagueRules").collect()) {
        if (row.leagueId === leagueId && row.rules !== undefined) await ctx.db.patch("leagueRules", row._id, { rules: { ...row.rules, oddTeamOut: "bye" } });
      }
    });
    const [one, two, three] = (await teamsIn(t, leagueId)).map(({ _id }) => _id);
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("playedFixtures").collect()) {
        if (row.leagueId === leagueId) await ctx.db.patch("playedFixtures", row._id, { fixtures: [{ team: one, opponent: two }], byes: [three] });
      }
    });
    const after = await read();

    expect(played(after).map(({ byes }) => byes)).toEqual(upTo(PLAYED).map(() => [teamNumbered(3)]));
    expect(toCome(after).length).toBeGreaterThan(0);
    for (const { byes, fixtures } of toCome(after)) {
      expect(byes).toEqual([]);
      expect(fixtures.filter(({ opponent }) => opponent === null)).toHaveLength(1);
    }
  });

  test("a team joining leaves the stored gameweeks as they were, and plays only those to come", async () => {
    const before = await read();
    await addManager(t, leagueId, DAN);
    const after = await read();

    expect(played(after)).toEqual(played(before));
    const teamsPlaying = (gameweeks: Gameweeks) => gameweeks.flatMap(({ fixtures }) => fixtures.flatMap(({ team, opponent }) => [team, opponent]));
    expect(teamsPlaying(played(after))).not.toContain(teamNumbered(4));
    expect(teamsPlaying(toCome(after))).toContain(teamNumbered(4));
  });
});

test("a team joining stores the gameweeks begun first, even before the football sync has", async () => {
  playUpTo(firstKickoff,PLAYED);
  const before = await read();
  expect(await storedRows()).toEqual([]);

  await addManager(t, leagueId, DAN);

  expect(await storedGameweeksOf(leagueId)).toEqual(upTo(PLAYED));
  expect(played(await read())).toEqual(played(before));
});
