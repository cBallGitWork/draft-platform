import { describe, expect, test } from "vitest";
import { competitionTable, type CompetitionTableRow, type TableMatch, type TableResult } from "../../../../convex/football/competitionTable/competitionTable";
import { COMPETITION_TIE_BREAKS, type CompetitionTieBreaking } from "../../../../convex/football/competitionTable/tieBreaks";

// The Premier League table (#50; spec/18): P W D L GF GA GD Pts from the results, every club in it,
// and clubs level on points split by the competition's own tie-breaking, held as data (#899). The
// Premier League's: goal difference (C.5), goals scored (C.6), a shared position (C.7), and, at the
// end of the season only, head-to-head points (C.17.1) then away goals in the head-to-head matches
// (C.17.2), skipped for clubs with a meeting never played.

const [ARS, BOU, CHE, DER] = ["Arsenal", "Bournemouth", "Chelsea", "Derby"];
const PL = COMPETITION_TIE_BREAKS.premierLeague;
const IN_SEASON = { competition: PL, seasonOver: false, unplayed: [] };
const SEASON_OVER = { competition: PL, seasonOver: true, unplayed: [] };
/** The season over, with these matches never played. */
const overWithUnplayed = (...unplayed: TableMatch<string>[]) => ({ competition: PL, seasonOver: true, unplayed });

/** A result as "home homeGoals-awayGoals away". */
const result = (home: string, homeGoals: number, awayGoals: number, away: string): TableResult<string> => ({
  home,
  away,
  homeGoals,
  awayGoals,
});

const placed = (rows: CompetitionTableRow<string>[]) => rows.map(({ club, position }) => [position, club]);
const rowOf = (rows: CompetitionTableRow<string>[], club: string) => rows.find((row) => row.club === club);

describe("the Premier League table", () => {
  test("a win is 3, a draw 1 and a loss none, with played, goals for, against and the difference", () => {
    const table = competitionTable([ARS, BOU, CHE], [result(ARS, 3, 1, BOU), result(CHE, 2, 2, ARS)], IN_SEASON);

    expect(rowOf(table, ARS)).toEqual({ club: ARS, position: 1, played: 2, won: 1, drawn: 1, lost: 0, goalsFor: 5, goalsAgainst: 3, goalDifference: 2, points: 4 });
    expect(rowOf(table, CHE)).toEqual({ club: CHE, position: 2, played: 1, won: 0, drawn: 1, lost: 0, goalsFor: 2, goalsAgainst: 2, goalDifference: 0, points: 1 });
    expect(rowOf(table, BOU)).toEqual({ club: BOU, position: 3, played: 1, won: 0, drawn: 0, lost: 1, goalsFor: 1, goalsAgainst: 3, goalDifference: -2, points: 0 });
  });

  test("every club is in it, a club with no results on nothing, all sharing first in the order given", () => {
    const table = competitionTable([CHE, ARS, BOU], [], IN_SEASON);

    expect(placed(table)).toEqual([[1, CHE], [1, ARS], [1, BOU]]);
    expect(rowOf(table, ARS)).toEqual({ club: ARS, position: 1, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0 });
  });

  test("C.4: the most points first", () => {
    expect(placed(competitionTable([ARS, BOU], [result(ARS, 0, 1, BOU)], IN_SEASON))).toEqual([[1, BOU], [2, ARS]]);
  });

  test("C.5: level on points, the higher goal difference first", () => {
    const table = competitionTable([BOU, ARS, CHE], [result(ARS, 2, 0, CHE), result(BOU, 1, 0, CHE)], IN_SEASON);
    expect(placed(table)).toEqual([[1, ARS], [2, BOU], [3, CHE]]);
  });

  test("C.6: level on points and goal difference, the most goals first", () => {
    const table = competitionTable([BOU, ARS, CHE], [result(ARS, 3, 1, CHE), result(BOU, 2, 0, CHE)], IN_SEASON);
    expect(placed(table)).toEqual([[1, ARS], [2, BOU], [3, CHE]]);
  });

  // Arsenal beat Bournemouth; both end on 3 points, 3 scored and 3 conceded. Derby top, Chelsea last.
  const levelAfterGoals = [
    result(ARS, 2, 1, BOU),
    result(BOU, 2, 1, CHE),
    result(DER, 2, 1, ARS),
    result(DER, 0, 0, CHE),
  ];

  test("C.7: in the season, clubs level after goals scored share a position, and head-to-head doesn't count", () => {
    const table = competitionTable([BOU, ARS, CHE, DER], levelAfterGoals, IN_SEASON);
    expect(placed(table)).toEqual([[1, DER], [2, BOU], [2, ARS], [4, CHE]]);
  });

  test("C.17.1: at the end of the season, the most points in the matches between the clubs level first", () => {
    const table = competitionTable([BOU, ARS, CHE, DER], levelAfterGoals, SEASON_OVER);
    expect(placed(table)).toEqual([[1, DER], [2, ARS], [3, BOU], [4, CHE]]);
  });

  test("at the end of the season, a meeting between them never played skips head-to-head: they share a position", () => {
    const table = competitionTable([BOU, ARS, CHE, DER], levelAfterGoals, overWithUnplayed({ home: BOU, away: ARS }));
    expect(placed(table)).toEqual([[1, DER], [2, BOU], [2, ARS], [4, CHE]]);
  });

  test("C.17.2: level on head-to-head points, the most goals scored away in those matches first", () => {
    const drawnTwice = [result(ARS, 1, 1, BOU), result(BOU, 0, 0, ARS)];

    expect(placed(competitionTable([ARS, BOU], drawnTwice, IN_SEASON))).toEqual([[1, ARS], [1, BOU]]);
    expect(placed(competitionTable([ARS, BOU], drawnTwice, SEASON_OVER))).toEqual([[1, BOU], [2, ARS]]);
  });

  test("C.17.3: still level after away goals, the clubs share a position: a play-off isn't in the results", () => {
    const table = competitionTable([ARS, BOU], [result(ARS, 1, 1, BOU), result(BOU, 1, 1, ARS)], SEASON_OVER);
    expect(placed(table)).toEqual([[1, ARS], [1, BOU]]);
  });

  describe("three clubs level", () => {
    // Between themselves Arsenal take 4 points, Bournemouth 3, Chelsea 1; their games with Derby
    // bring each to 7 points, 3 scored and 1 conceded.
    const results = [
      result(ARS, 1, 0, BOU),
      result(BOU, 1, 0, CHE),
      result(CHE, 0, 0, ARS),
      result(DER, 1, 2, ARS),
      result(DER, 0, 2, BOU),
      result(DER, 0, 0, BOU),
      result(DER, 0, 2, CHE),
      result(DER, 0, 1, CHE),
    ];
    const clubs = [CHE, BOU, ARS, DER];

    test("C.17.1 with three clubs level counts only the matches among the three", () => {
      expect(placed(competitionTable(clubs, results, IN_SEASON))).toEqual([[1, CHE], [1, BOU], [1, ARS], [4, DER]]);
      expect(placed(competitionTable(clubs, results, SEASON_OVER))).toEqual([[1, ARS], [2, BOU], [3, CHE], [4, DER]]);
    });

    test("one match among the three never played, all three stay level", () => {
      expect(placed(competitionTable(clubs, results, overWithUnplayed({ home: BOU, away: ARS })))).toEqual([[1, CHE], [1, BOU], [1, ARS], [4, DER]]);
    });

    test("a match never played between one of them and a club not level doesn't hold the three back", () => {
      expect(placed(competitionTable(clubs, results, overWithUnplayed({ home: ARS, away: DER })))).toEqual([[1, ARS], [2, BOU], [3, CHE], [4, DER]]);
    });
  });

  test("the order is the competition's data: another competition's order sorts the same results differently", () => {
    // Arsenal, Bournemouth and Derby on 3 points. By goal difference Arsenal (+3), Derby (+1),
    // Bournemouth (0); by head-to-head points first, Bournemouth and Derby (3 each, from beating
    // Arsenal and Bournemouth) ahead of Arsenal (0), then goal difference between those two.
    const otherCompetition: CompetitionTieBreaking = { order: ["headToHeadPoints", "goalDifference"], headToHead: "seasonOver" };
    const results = [result(ARS, 0, 1, BOU), result(ARS, 4, 0, CHE), result(DER, 1, 0, BOU)];
    const clubs = [ARS, BOU, CHE, DER];

    expect(placed(competitionTable(clubs, results, SEASON_OVER))).toEqual([[1, ARS], [2, DER], [3, BOU], [4, CHE]]);
    expect(placed(competitionTable(clubs, results, { competition: otherCompetition, seasonOver: true, unplayed: [] }))).toEqual([[1, DER], [2, BOU], [3, ARS], [4, CHE]]);
  });

  test("when head-to-head applies is the competition's data: a competition with it all season splits the tie in the season", () => {
    const allSeason: CompetitionTieBreaking = { ...PL, headToHead: "allSeason" };
    const table = competitionTable([BOU, ARS, CHE, DER], levelAfterGoals, { competition: allSeason, seasonOver: false, unplayed: [] });
    expect(placed(table)).toEqual([[1, DER], [2, ARS], [3, BOU], [4, CHE]]);
  });

  test("a head-to-head step skipped for a match never played, the competition's next step still applies", () => {
    const headToHeadFirst: CompetitionTieBreaking = { order: ["headToHeadPoints", "goalDifference"], headToHead: "seasonOver" };
    const table = competitionTable([BOU, ARS, CHE], [result(ARS, 2, 0, CHE), result(BOU, 1, 0, CHE)], {
      competition: headToHeadFirst,
      seasonOver: true,
      unplayed: [{ home: ARS, away: BOU }],
    });
    expect(placed(table)).toEqual([[1, ARS], [2, BOU], [3, CHE]]);
  });

  test("a club's total the admin set (a points deduction) stands in place of its results' and places it (#898)", () => {
    // Arsenal beat Chelsea, who draw with Bournemouth, but Arsenal are set to 0 after a deduction.
    const table = competitionTable([ARS, BOU, CHE], [result(ARS, 1, 0, CHE), result(BOU, 2, 2, CHE)], IN_SEASON, new Map([[ARS, 0]]));

    expect(placed(table)).toEqual([[1, BOU], [2, CHE], [3, ARS]]);
    expect(rowOf(table, ARS)).toEqual({ club: ARS, position: 3, played: 1, won: 1, drawn: 0, lost: 0, goalsFor: 1, goalsAgainst: 0, goalDifference: 1, points: 0 });
  });

  test("a total set below nothing stands, the club placed under one on nothing", () => {
    expect(placed(competitionTable([ARS, BOU], [], IN_SEASON, new Map([[ARS, -4]])))).toEqual([[1, BOU], [2, ARS]]);
  });

  test("a total set for a club not in the table, or not a whole number, throws", () => {
    expect(() => competitionTable([ARS], [], IN_SEASON, new Map([[BOU, 1]]))).toThrow(/Bournemouth, which isn't one of the clubs/);
    expect(() => competitionTable([ARS], [], IN_SEASON, new Map([[ARS, 1.5]]))).toThrow(/Arsenal's points are set to 1.5/);
  });

  test("a club listed twice throws", () => {
    expect(() => competitionTable([ARS, BOU, ARS], [], IN_SEASON)).toThrow(/listed twice in Arsenal, Bournemouth, Arsenal/);
  });

  test("a result it can't count throws, naming the clubs", () => {
    expect(() => competitionTable([ARS], [result(ARS, 1, 0, BOU)], IN_SEASON)).toThrow(/Bournemouth/);
    expect(() => competitionTable([ARS], [result(ARS, 1, 0, ARS)], IN_SEASON)).toThrow(/Arsenal playing itself/);
    expect(() => competitionTable([ARS, BOU], [result(ARS, -1, 0, BOU)], IN_SEASON)).toThrow(/Arsenal v Bournemouth has -1 goals/);
    expect(() => competitionTable([ARS, BOU], [result(ARS, 1, 0.5, BOU)], IN_SEASON)).toThrow(/0.5 goals/);
  });

  test("an unplayed match naming a club not in the table, or one playing itself, throws", () => {
    expect(() => competitionTable([ARS], [], overWithUnplayed({ home: ARS, away: BOU }))).toThrow(/Bournemouth, which isn't one of the clubs/);
    expect(() => competitionTable([ARS], [], overWithUnplayed({ home: ARS, away: ARS }))).toThrow(/Arsenal playing itself/);
  });
});
