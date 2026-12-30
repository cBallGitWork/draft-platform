import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { adminByline, matchWords } from "../../../convex/mail/letterWords";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { GAMEWEEK, holdHullAndEverton, scoresLeague, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { storedLeague } from "../../support/convex/gameweekScoresMatch.harness";
import { ANN, BOB, COMMISSIONER, filledByHand, lettersTo } from "../../support/convex/leagues.harness";
import { EVERTON_CLUB, HULL_CITY, HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { fakeClaude } from "../../support/convex/scouts.harness";
import { elapse } from "../../support/convex/test.harness";

// A played match the admin moves takes its points with it, so each league it touches is told by Mail
// (spec/15: his actions file a letter in a league when they change a score). Hull v Everton, played
// in gameweek 6: Ann fields Hull's men and Bob Everton's.

const PLAYED = matchWords(HULL_CITY.name, EVERTON_CLUB.name);
const MOVED_TO = GAMEWEEK + 1;

const move = async (league: ScoresLeague, fixtureCode: number, gameweek: number | null) => {
  const admin = await asAdmin(league.t);
  // A gameweek stored final asks Claude for its recap.
  fakeClaude();
  await admin.mutation(api.gameweeks.matchMoves.move, { fixtureCode, gameweek });
  await elapse(league.t, 0);
};
const movesTold = async ({ t }: ScoresLeague, email: string) => (await lettersTo(t, email)).filter(({ subject }) => subject.startsWith(PLAYED));

test("S07.9: a played match moved tells the whole league where its points now count, once", async () => {
  const league = await storedLeague();
  await move(league, HULL_EVERTON, MOVED_TO);
  // Moved there again, nothing changes.
  await move(league, HULL_EVERTON, MOVED_TO);

  const letter = {
    subject: `${PLAYED} now counts in gameweek ${MOVED_TO}`, // one-home-ok: pins the exact words a manager reads
    body: `${adminByline} moved it from gameweek ${GAMEWEEK}, and its players' points moved with it.`, // one-home-ok: pins the exact words a manager reads
  };
  for (const email of [ANN, BOB, COMMISSIONER]) expect(await movesTold(league, email)).toEqual([letter]);

  // His move cleared, the points go back, and that is told too.
  await move(league, HULL_EVERTON, null);
  expect((await movesTold(league, ANN)).map(({ subject }) => subject)).toEqual([letter.subject, `${PLAYED} now counts in gameweek ${GAMEWEEK}`]); // one-home-ok: pins the exact words a manager reads
});

test("S07.9: a match not yet played, or with nobody from it in a lineup, moves no points and tells no one", async () => {
  const unplayed = await scoresLeague();
  await holdHullAndEverton(unplayed);
  await move(unplayed, HULL_EVERTON, MOVED_TO);
  expect(await movesTold(unplayed, ANN)).toEqual([]);

  const league = await storedLeague();
  await league.t.run(async (ctx) => {
    for (const row of await ctx.db.query("squadPlayers").collect()) await ctx.db.delete("squadPlayers", row._id);
    for (const row of await ctx.db.query("lineups").collect()) await ctx.db.patch("lineups", row._id, { starters: [], bench: [] });
  });
  // Filled by hand still, with nobody from the match, so it isn't a league still to draft (S04.53).
  await filledByHand(league.t, league.leagueId);
  await move(league, HULL_EVERTON, MOVED_TO);
  expect(await movesTold(league, ANN)).toEqual([]);
});

/** The league with Hull v Everton left in no gameweek: the feed has it in no round now, so clearing
 *  his move leaves it nowhere. */
const leftInNoGameweek = async () => {
  const league = await storedLeague();
  await league.t.run((ctx) => ctx.db.insert("matchMoves", { competition: PREMIER_LEAGUE, fixtureCode: HULL_EVERTON, gameweek: GAMEWEEK, unmoved: null, movedAt: Date.now() }));
  await move(league, HULL_EVERTON, null);
  return league;
};

test("S07.9: a played match left in no gameweek says its points don't count until it has one", async () => {
  const league = await leftInNoGameweek();
  expect(await movesTold(league, ANN)).toEqual([
    {
      subject: `${PLAYED} no longer counts in gameweek ${GAMEWEEK}`, // one-home-ok: pins the exact words a manager reads
      body: `${adminByline} took it out of gameweek ${GAMEWEEK}. Its players' points don't count until it has a new gameweek.`, // one-home-ok: pins the exact words a manager reads
    },
  ]);
});

test("S07.9: a played match moved out of no gameweek says its points now count there (#3703)", async () => {
  const league = await leftInNoGameweek();
  await move(league, HULL_EVERTON, GAMEWEEK);
  expect((await movesTold(league, ANN)).slice(1)).toEqual([
    {
      subject: `${PLAYED} now counts in gameweek ${GAMEWEEK}`, // one-home-ok: pins the exact words a manager reads
      body: `${adminByline} moved it there, so its players' points now count.`, // one-home-ok: pins the exact words a manager reads
    },
  ]);
});
