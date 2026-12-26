import { describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { siteScoringRefusals } from "../../../convex/scoring/siteScoring";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { ARSENAL, CHELSEA, completeRecord, insertClubs, insertDroppedPlayer, insertPlayers, TESTS_SEASON } from "../../support/convex/footballRows.harness";
import { ADMIN, MANAGERS } from "../../support/convex/leagues.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { holdPastMatch, KEEPER, PAST_SEASON, pastKickoff, UNDRAWN } from "../../support/convex/pastStarts.harness";
import { withShotStopper } from "../../support/convex/scoring.example";
import { expectRefused } from "../../support/convex/test.harness";
import { announceAs, as, draftSavedAt, kickoffOf, saveDraftAs, t, useSiteScoringDeployment } from "../../support/convex/siteScoring.harness";

// Running the rule balance lab (spec/14; #843): the admin's button on the draft patch, which saves
// nothing, and the run by itself on Announce, kept with the patch for its notes.

useSiteScoringDeployment();

const [ANY_KEEPER, OTHER_KEEPER, SUB, SWEEPER, UNPLACED, UNSENT] = [1, 2, 3, 4, 5, 6];
/** Two matches in 2024/25, the season before the one held: each side's keeper in the first, and in the
 *  second a sub, a start in a formation the pitch can't draw, one Sportmonks gave no place, and one
 *  whose stats never came. */
const holdPastSeason = () =>
  t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [{ playerId: SWEEPER, name: "Sweeper", fullName: "Sam Sweeper", clubId: CHELSEA.clubId, positions: ["CB"] }]);
    await insertDroppedPlayer(ctx, { playerId: UNPLACED, name: "Morris", fullName: "Carlton Morris", clubId: CHELSEA.clubId }, 1);
    await holdPastMatch(ctx, 1, [
      { player: ANY_KEEPER, club: ARSENAL.clubId, at: KEEPER, stats: { saves: 2, goals_conceded: 0 } },
      { player: OTHER_KEEPER, club: CHELSEA.clubId, at: KEEPER, stats: { saves: 6, goals_conceded: 1 } },
    ]);
    await holdPastMatch(ctx, 2, [
      { player: SUB, club: ARSENAL.clubId, started: false, stats: { saves: 9, goals_conceded: 0 } },
      { player: SWEEPER, club: ARSENAL.clubId, at: UNDRAWN, stats: { saves: 9, goals_conceded: 0 } },
      { player: UNPLACED, club: CHELSEA.clubId, stats: { saves: 9 } },
      { player: UNSENT, club: ARSENAL.clubId, at: KEEPER, arrived: false, stats: {} },
    ]);
  });

/** The two starters flagged with no position, each by his name and the club he played for that day. */
const NO_POSITION = {
  count: 2,
  first: [
    { name: "Sam Sweeper", club: ARSENAL.name, kickoff: pastKickoff(2) },
    { name: "Carlton Morris", club: CHELSEA.name, kickoff: pastKickoff(2) },
  ],
};

const runAs = async (email: string, savedAt: number) => (await as(email)).action(api.balanceLab.balanceLabRun.run, { draftSavedAt: savedAt });
const everything = () =>
  t.run(async (ctx) => ({ versions: await ctx.db.query("siteScoring").collect(), draft: await ctx.db.query("siteScoringDraft").collect() }));

describe("the admin's button on the draft patch", () => {
  test("runs the lab on the saved draft over the past seasons' starts, and saves nothing", async () => {
    await holdPastSeason();
    await saveDraftAs(ADMIN, withShotStopper([2, 4, 6]));
    const before = await everything();

    const report = await runAs(ADMIN, (await draftSavedAt())!);

    // +1 and +3 over the two keepers' starts; the sub's match isn't a start. Each keeper alone makes
    // his club's XI, short of ten starters.
    expect(report).toEqual({
      seasons: [2024],
      noPosition: NO_POSITION,
      starts: 2,
      startsSkipped: 2,
      roles: [{ role: "shotStopper", slot: "GK", target: 0.9, starts: 2, average: 2, offTarget: true }],
      instructions: [],
      xis: 2,
      xisShort: 2,
    });
    expect(await everything()).toEqual(before);
  });

  test("is refused on a draft saved over since", async () => {
    await saveDraftAs(ADMIN, withShotStopper([2, 4, 6]));
    const savedAt = (await draftSavedAt())!;
    vi.setSystemTime(Date.now() + 1000);
    await saveDraftAs(ADMIN, withShotStopper([3, 4, 6]));

    await expectRefused(runAs(ADMIN, savedAt), siteScoringRefusals.draftChangedSince(savedAt + 1000, undefined));
  });

  test("is refused with no draft", async () => {
    await expectRefused(runAs(ADMIN, 0), siteScoringRefusals.noDraft);
  });
});

test("S20.40 this season's starts, and another competition's, are never tested on", async () => {
  await holdPastSeason();
  await t.run(async (ctx) => {
    const kickoff = Date.UTC(TESTS_SEASON, 8, 1);
    await ctx.db.insert("fixtures", { fixtureId: 3, gameweek: 1, homeClubId: ARSENAL.clubId, awayClubId: CHELSEA.clubId, kickoff });
    const start = { ...completeRecord(ANY_KEEPER, 3, { saves: 9 }), clubId: ARSENAL.clubId, formationPlace: KEEPER };
    await ctx.db.insert("playerMatchStats", start);
    await ctx.db.insert("playerMatchStats", { ...start, fixtureId: 4, competition: PREMIER_LEAGUE + 1, season: PAST_SEASON });
  });
  await saveDraftAs(ADMIN, withShotStopper([2, 4, 6]));
  expect(await runAs(ADMIN, (await draftSavedAt())!)).toMatchObject({ seasons: [PAST_SEASON], starts: 2 });
});

test("an announced patch's lab runs by itself on exactly its set, and its report reaches the admin's patch notes alone (S14.12, S14.32)", async () => {
  await holdGameweeks(t, { next: 9 });
  await holdPastSeason();
  await saveDraftAs(ADMIN, withShotStopper([4, 6, 8]));
  await announceAs(ADMIN, kickoffOf(10));

  vi.advanceTimersByTime(1);
  await t.finishInProgressScheduledFunctions();

  const [notes] = await (await as(ADMIN)).query(api.scoring.patchNotes.notes, {});
  // 0 and +2 over the two keepers' starts.
  expect(notes.lab).toEqual({ seasons: [2024], noPosition: NO_POSITION, starts: 2, startsSkipped: 2, roles: [{ role: "shotStopper", slot: "GK", target: 0.9, starts: 2, average: 1, offTarget: false }], instructions: [], xis: 2, xisShort: 2 });

  // A manager sees what changed and from when, never the admin's lab (S14.32).
  const [managersNotes] = await (await as(MANAGERS[0])).query(api.scoring.patchNotes.notes, {});
  expect(managersNotes).not.toHaveProperty("lab");
  expect(managersNotes.takesEffectAt).toBe(notes.takesEffectAt);
});
