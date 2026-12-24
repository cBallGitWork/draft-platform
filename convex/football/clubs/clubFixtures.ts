import type { Result } from "../../table/standings";
import { FORM_RESULTS } from "../../table/standings";
import { byKickoff } from "../matches/fixtures";
import type { Club } from "./players";
import type { ScoreRead } from "../matches/scoreReads";

// A real club's matches as its page shows them (#1936; spec/18, Club pages, `S18.7`, `S18.9`): each
// from the club's side, its form and its next match, pure so the query (clubPage.ts) and the
// preview read them alike.

/** A match's newest score as held, without its match's code (matchScores.ts, `scoreOnly`). */
type Score = Omit<ScoreRead, "fixtureCode">;

/** A match as the Football page holds it, with its gameweek: null while a postponed one waits.
 *  `abandoned` where it is marked so and it has no new date since: its feed may read it as
 *  not kicked off again, but it is never a club's next match. */
export type HeldMatch = { fixtureCode: number; gameweek: number | null; kickoff: number | null; home: Club; away: Club; score: Score | null; abandoned?: boolean };

/** One of a club's matches from its side: whether it is at home, who it meets, and the match's
 *  newest score as held (home's goals first). */
export type ClubFixture = { fixtureCode: number; gameweek: number | null; kickoff: number | null; atHome: boolean; opponent: Club; score: Score | null };

/** Every match `clubCode` plays among `matches`, in kickoff order, any with no time yet last. */
export function fixturesOf(matches: readonly HeldMatch[], clubCode: number): ClubFixture[] {
  return byKickoff(
    matches.flatMap(({ fixtureCode, gameweek, kickoff, home, away, score }) => {
      if (home.code !== clubCode && away.code !== clubCode) return [];
      const atHome = home.code === clubCode;
      return [{ fixtureCode, gameweek, kickoff, atHome, opponent: atHome ? away : home, score }];
    }),
  );
}

/** The club's goals and the opponent's, once the match has kicked off and both are read; else null. */
export function goalsOf({ atHome, score }: ClubFixture): { scored: number; conceded: number } | null {
  if (score === null || score.state === "upcoming" || score.homeGoals === null || score.awayGoals === null) return null;
  return atHome ? { scored: score.homeGoals, conceded: score.awayGoals } : { scored: score.awayGoals, conceded: score.homeGoals };
}

/** The club's result in a match at full time; null before then. */
export function clubResultOf(fixture: ClubFixture): Result | null {
  const goals = goalsOf(fixture);
  if (fixture.score?.state !== "fullTime" || goals === null) return null;
  if (goals.scored === goals.conceded) return "drawn";
  return goals.scored > goals.conceded ? "won" : "lost";
}

/** The club's form: the results of its latest FORM_RESULTS matches at full time, oldest first. */
export function clubFormOf(fixtures: readonly ClubFixture[]): Result[] {
  return fixtures.flatMap((fixture) => {
    const result = clubResultOf(fixture);
    return result === null ? [] : [result];
  }).slice(-FORM_RESULTS);
}

/** A club's place in the table and its points there. */
type TablePlace = { position: number; points: number };

/** A club's page from `matches`, `placeOf` giving a club's place in the table and its points, null
 *  for one not in it: its place, points, form, next match with the opponent's place and form, and
 *  its matches; `club` as the header names it, its stadium, capacity and manager where held. */
export function clubPageOf<C extends Club>(club: C, matches: readonly HeldMatch[], placeOf: (code: number) => TablePlace | null) {
  const fixtures = fixturesOf(matches, club.code);
  const place = placeOf(club.code);
  const next = nextFixtureOf(fixturesOf(matches.filter(({ abandoned }) => !abandoned), club.code));
  return {
    club,
    position: place?.position ?? null,
    points: place?.points ?? null,
    form: clubFormOf(fixtures),
    next:
      next === null
        ? null
        : { ...next, opponentPosition: placeOf(next.opponent.code)?.position ?? null, opponentForm: clubFormOf(fixturesOf(matches, next.opponent.code)) },
    fixtures,
  };
}

/** The club's next match: its first with a kickoff time that hasn't kicked off; null when none is
 *  left. A match being played is under way, not next. */
export function nextFixtureOf(fixtures: readonly ClubFixture[]): (ClubFixture & { kickoff: number }) | null {
  const next = fixtures.find(({ kickoff, score }) => kickoff !== null && (score === null || score.state === "upcoming"));
  return next === undefined || next.kickoff === null ? null : { ...next, kickoff: next.kickoff };
}
