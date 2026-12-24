import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { gameweekFixtures } from "../football/matches/fixtures";
import { earliestOf } from "../gameweeks/deadline";
import { keepGameweekKickoffs } from "../gameweeks/gameweekKickoffs";
import { nextOpenGameweek } from "../gameweeks/saveGameweek";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { refuseUnlessE2E } from "../shared/e2eGate";
import { londonOffset } from "../shared/moments";
import { DAY_MS, HOUR_MS } from "../shared/time";
import { ukDayOf, ukMoment } from "../shared/ukDays";

// A gameweek kicking off the day after the clocks change, for one e2e league (spec/03 S03.3, S03.7;
// #3950). The fake world places the season by the day of the run (scripts/fake-world.mjs), so which
// gameweek sits by a clock change depends on that day. This moves one gameweek's matches so its
// first kickoff is at KICKOFF_HOUR UK time the day after the next change, and records the league's
// gameweeks before it as passed, so its My team shows that gameweek's deadline next. The gameweek
// moved is at least two after the one every league shows next, so no other league's next deadline
// moves; the passed deadlines are the league's own.

/** The UK hour the moved gameweek's first match kicks off, the day after the clocks change. */
export const KICKOFF_HOUR = 20;
/** How far ahead the next clock change is looked for: past a year there is always one. */
const LOOK_AHEAD_DAYS = 400;

/** The first UK day from `from` on whose midnight-to-midnight the clocks change, as ukDayOf gives it. */
function clockChangeDay(from: number): number {
  for (let day = ukDayOf(from); day < from + LOOK_AHEAD_DAYS * DAY_MS; day += DAY_MS) {
    if (londonOffset(ukMoment(day, 0, 0)) !== londonOffset(ukMoment(day + DAY_MS, 0, 0))) return day;
  }
  throw new Error(`The UK clocks don't change within ${LOOK_AHEAD_DAYS} days of ${new Date(from).toISOString()}`);
}

/** Moves the league's clock-change gameweek as above; says which it is and its first kickoff. */
export const kickOffAfterClockChange = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.object({ gameweek: v.number(), firstKickoff: v.number() }),
  handler: async (ctx, { leagueId }) => {
    refuseUnlessE2E();
    const now = Date.now();
    const open = await nextOpenGameweek(ctx, leagueId, now);
    const matchesOf = (gameweek: number) => gameweekFixtures(ctx, gameweek, "its first kickoff would be read from some of them");
    const firstOf = async (gameweek: number) => earliestOf((await matchesOf(gameweek)).flatMap(({ kickoff }) => (kickoff === null ? [] : [kickoff])));
    // After the next gameweek's first kickoff, so the one moved is two or more past the open one.
    const afterNext = await firstOf(open + 1);
    if (afterNext === null) throw new Error(`Gameweek ${open + 1} has no kickoff held`);
    const changeDay = clockChangeDay(afterNext);
    const firstKickoff = ukMoment(changeDay + DAY_MS, KICKOFF_HOUR, 0);
    const count = await seasonGameweekCount(ctx);
    let gameweek = open + 2;
    let first = await firstOf(gameweek);
    while (first === null || first < changeDay) {
      gameweek += 1;
      if (gameweek > count) throw new Error(`No gameweek kicks off after the clocks change on ${new Date(changeDay).toISOString()}`);
      first = await firstOf(gameweek);
    }
    const by = firstKickoff - first;
    for (const match of await matchesOf(gameweek)) {
      if (match.kickoff !== null) await ctx.db.patch("fixtures", match._id, { kickoff: match.kickoff + by });
    }
    await keepGameweekKickoffs(ctx, [gameweek]);
    for (let passed = open; passed < gameweek; passed += 1) {
      await ctx.db.insert("passedDeadlines", { leagueId, gameweek: passed, deadline: now - HOUR_MS, recordedAt: now });
    }
    return { gameweek, firstKickoff };
  },
});
