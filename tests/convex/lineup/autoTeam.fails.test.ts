import { beforeEach, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { LEAGUE_JOB_FAILED } from "../../../convex/football/feed/feedSchedule";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, BOB, COMMISSIONER, freshLeague, teamName, type TestConvex } from "../../support/convex/leagues.harness";
import { FIRST_SUB } from "../../support/convex/lineup.harness";
import { availabilityIs, FOUR_FOUR_TWO, FREE_AGENT, holdSquad, NEXT, passNextDeadline, sent as asSent } from "../../support/convex/lineupSquad.harness";
import { ADMIN, type SentEmail } from "../../support/convex/signIn.harness";
import { elapse, pendingJobs, silenceConsoleError } from "../../support/convex/test.harness";

// The auto team when the data is wrong (spec/09, The auto team). A man the football data has lost
// counts as out, as scoring counts him (spec/05, #810). One team whose step fails never stops the
// others', and the admin is emailed (S15.15), as he is when none could be set.

const [MIDFIELDER, OTHER_MIDFIELDER] = FOUR_FOUR_TWO.starters.filter(({ area }) => area === "midfield").map(({ playerCode }) => playerCode);

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
let bobsTeam: Id<"teams">;
let sent: SentEmail[];
let logged: ReturnType<typeof silenceConsoleError>;
beforeEach(async () => {
  ({ t, leagueId, teams: [bobsTeam, annsTeam], sent } = await freshLeague({ managers: [BOB, ANN], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  // The gameweeks begun before the league, recorded while it holds no squad.
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await elapse(t, 0);
  await holdSquad(t, leagueId, annsTeam);
  const ann = await actingAs(t, ANN);
  await ann.mutation(api.lineup.lineups.save, { leagueId, lineup: asSent(FOUR_FOUR_TWO) });
  await ann.mutation(api.lineup.autoTeam.set, { leagueId, teamId: annsTeam, on: true });
  logged = silenceConsoleError();
});

const footballDataLoses = (code: number) =>
  t.run(async (ctx) => {
    const player = await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", code)).unique();
    await ctx.db.delete("players", player!._id);
  });
/** The jobs due now run, then the emails they ask for. */
const jobsRun = async () => {
  await elapse(t, 0);
  await elapse(t, 0);
};
const annsStarters = async () => (await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, NEXT))).starters.map(({ playerCode }) => playerCode);
const failureEmails = () => sent.filter(({ to, subject }) => to === ADMIN && subject.includes(LEAGUE_JOB_FAILED.autoTeam));

test("a bench player the football data has lost doesn't stop a starter who is out being swapped (#810)", async () => {
  await availabilityIs(t, MIDFIELDER, "out");
  await footballDataLoses(FOUR_FOUR_TWO.bench.at(-1)!);
  await passNextDeadline(t);
  await jobsRun();

  expect(await annsStarters()).toEqual(FOUR_FOUR_TWO.starters.map(({ playerCode }) => (playerCode === MIDFIELDER ? FIRST_SUB : playerCode)));
  expect(logged).not.toHaveBeenCalled();
  expect(failureEmails()).toEqual([]);
});

test("a starter the football data has lost is swapped as one who is out, and a lost bench player never comes on (#810)", async () => {
  const [lostSub, nextSub] = FOUR_FOUR_TWO.bench;
  await footballDataLoses(OTHER_MIDFIELDER);
  await footballDataLoses(lostSub);
  await passNextDeadline(t);
  await jobsRun();

  expect(await annsStarters()).toEqual(FOUR_FOUR_TWO.starters.map(({ playerCode }) => (playerCode === OTHER_MIDFIELDER ? nextSub : playerCode)));
  expect(logged).not.toHaveBeenCalled();
});

test("a team whose squad history is broken doesn't stop the next team's, and the admin is emailed which failed and why (S15.15)", async () => {
  await availabilityIs(t, MIDFIELDER, "out");
  await passNextDeadline(t);
  const bobsName = await teamName(t, bobsTeam);
  // A move onto Bob's team since the deadline, of a player who isn't in his squad.
  await t.run((ctx) =>
    ctx.db.insert("leagueEvents", {
      leagueId,
      at: Date.now(),
      by: COMMISSIONER,
      event: { kind: "playerAssigned", playerCode: FREE_AGENT, playerName: "Player", teamId: bobsTeam, teamName: bobsName },
    }),
  );
  await jobsRun();

  expect(await annsStarters()).toContain(FIRST_SUB);
  expect(failureEmails()).toHaveLength(1);
  expect(failureEmails()[0].text).toContain(`Gameweek ${NEXT}, ${bobsName}: League event`);
});

test("a league whose rules can't be read has the admin emailed, and its stars and deadline letters still asked for (S15.15)", async () => {
  await passNextDeadline(t);
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("leagueRules").collect()) await ctx.db.delete("leagueRules", row._id);
  });
  await elapse(t, 0);

  expect(await pendingJobs(t, internal.stars.deadlineStars.storeLeague)).toHaveLength(1);
  expect(await pendingJobs(t, internal.mail.deadlineLetter.keepStood)).toHaveLength(1);
  await elapse(t, 0);
  expect(failureEmails()).toHaveLength(1);
  expect(failureEmails()[0].text).toContain(`Gameweek ${NEXT}: League ${leagueId} has no rules`);
});
