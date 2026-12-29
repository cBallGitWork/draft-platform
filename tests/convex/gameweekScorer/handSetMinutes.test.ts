import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { MINUTES_STAT } from "../../../convex/stats/matchRecords";
import { ADMIN, actingAs } from "../../support/convex/leagues.harness";
import { fullTimeRecords } from "../../support/convex/gameweekScoresMatch.harness";
import { annsScoredGame, annsSquadAndEvery, GAMEWEEK, holdHullAndEverton, HULL_STRIKER, scoresLeague, slotOf } from "../../support/convex/gameweekScores.harness";
import { HULL_EVERTON, mergedHullEverton } from "../../support/convex/matchStats.harness";

// A figure the admin sets by hand counts in every league (spec/07 S07.17), auto-subs among them: a
// starter whose minutes he sets to 0 never came on, so the first sub who fits comes on for him
// (spec/05, Auto-subs; #4460). A man the sheets say came on whose minutes no feed has sent yet still
// counts as on, so a feed's delay never subs him off.

test("S07.17: a starter marked as played whose minutes the admin sets to 0 is replaced by the first sub who fits, on the matchup and the Squad tab", async () => {
  const league = await scoresLeague();
  await holdHullAndEverton(league);
  await fullTimeRecords(league);
  expect(slotOf((await annsScoredGame(league, GAMEWEEK)).team, HULL_STRIKER).autoSub?.kind).not.toBe("off");

  await (await actingAs(league.t, ADMIN)).mutation(api.admin.matchStatEdits.saveStats, { fixtureCode: HULL_EVERTON, playerCode: HULL_STRIKER, figures: [{ stat: MINUTES_STAT, value: 0 }] });

  const game = await annsScoredGame(league, GAMEWEEK);
  expect(slotOf(game.team, HULL_STRIKER)).toMatchObject({ autoSub: { kind: "off" } });
  const { squad, every } = await annsSquadAndEvery(league);
  expect(squad.starters.find((slot) => slot.playerCode === HULL_STRIKER)).toMatchObject({ counts: false });
  expect(squad).toEqual(every);
});

test("S07.17: a starter the sheets say came on whose minutes no feed has sent stays on", async () => {
  const league = await scoresLeague();
  const records = mergedHullEverton().map((record) => {
    if (record.playerCode !== HULL_STRIKER) return record;
    const { [MINUTES_STAT]: _sent, ...stats } = record.stats;
    return { ...record, played: true, stats };
  });
  await fullTimeRecords(league, records);

  expect(slotOf((await annsScoredGame(league, GAMEWEEK)).team, HULL_STRIKER).autoSub?.kind).not.toBe("off");
});
