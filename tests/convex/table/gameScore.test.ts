import { describe, expect, test } from "vitest";
import { LEAGUE_AVERAGE, type GameweekFixtures } from "../../../convex/table/roundRobin";
import { FORM_RESULTS } from "../../../convex/table/standings";
import { formLiveOf, gameNumberAt, gameScore, gamesOf } from "../../../convex/table/teamGames";

// A fixture's score from a gameweek's team scores (#436), as the table's fixtures and My team's
// Fixtures tab both show it: pure.

const TEAMS = ["Ann", "Bob", "Cat"];
const scored = (provisional: readonly string[] = []) =>
  new Map([
    ["Ann", { points: 40.5, provisional: provisional.includes("Ann") }],
    ["Bob", { points: 30, provisional: provisional.includes("Bob") }],
    ["Cat", { points: 20, provisional: provisional.includes("Cat") }],
  ]);

describe("against a team", () => {
  test("is each side's points, the team's own first, final while neither may move", () => {
    expect(gameScore(TEAMS, scored(), 3, "Ann", "Bob")).toEqual({ team: 40.5, opponent: 30, provisional: false });
    expect(gameScore(TEAMS, scored(), 3, "Bob", "Ann")).toEqual({ team: 30, opponent: 40.5, provisional: false });
  });

  test.each([["Ann"], ["Bob"]])("is provisional while %s's points may move", (live) => {
    expect(gameScore(TEAMS, scored([live]), 3, "Ann", "Bob").provisional).toBe(true);
  });

  test("is provisional only for the two sides, not a third team's live points", () => {
    expect(gameScore(TEAMS, scored(["Cat"]), 3, "Ann", "Bob").provisional).toBe(false);
  });
});

describe("against the league's average", () => {
  test("is every team's average, in tenths", () => {
    expect(gameScore(TEAMS, scored(), 3, "Cat", LEAGUE_AVERAGE)).toEqual({ team: 20, opponent: 30.2, provisional: false });
  });

  test("is provisional while any team's points may move", () => {
    expect(gameScore(TEAMS, scored(["Bob"]), 3, "Cat", LEAGUE_AVERAGE).provisional).toBe(true);
  });
});

test("throws for a gameweek scored short of a team in it, rather than show a wrong score", () => {
  const short = scored();
  short.delete("Bob");
  expect(() => gameScore(TEAMS, short, 3, "Ann", "Bob")).toThrow("Gameweek 3 is scored, but not for team Bob");
  expect(() => gameScore(TEAMS, short, 3, "Cat", LEAGUE_AVERAGE)).toThrow("Gameweek 3 is scored, but not for team Bob");
});

// Which of a team's games in a gameweek each is (#913): the table's fixtures number theirs as the
// team's own games do, so each link opens its own matchup.
describe("a team's game numbers in a gameweek", () => {
  const drawn = {
    gameweek: 4,
    fixtures: [
      { team: "Ann", opponent: "Bob" },
      { team: "Cat", opponent: "Ann" },
      { team: "Bob", opponent: LEAGUE_AVERAGE },
      { team: "Cat", opponent: "Dan" },
    ],
    byes: ["Dan"],
  } satisfies GameweekFixtures<string>;

  test("each fixture is its team side's first, second and so on, counting the games it is the opponent in", () => {
    expect(drawn.fixtures.map((_, index) => gameNumberAt(drawn.fixtures, index))).toEqual([1, 1, 2, 2]);
  });

  test("a team's own games are numbered alike, its bye last", () => {
    const numbered = (team: string) => gamesOf([drawn], team).map(({ game, against }) => `${game} ${against.kind === "team" ? against.team : against.kind}`);
    expect(numbered("Ann")).toEqual(["1 Bob", "2 Cat"]);
    expect(numbered("Bob")).toEqual(["1 Ann", `2 ${LEAGUE_AVERAGE}`]);
    expect(numbered("Cat")).toEqual(["1 Ann", "2 Dan"]);
    expect(numbered("Dan")).toEqual(["1 Cat", "2 bye"]);
  });
});

// Whether each result of a team's form may still move (#4179, #4435): Home's table outlines each
// one while it may, as the Table page does.
describe("S12.28 a team's live results", () => {
  const schedule = [
    { gameweek: 1, fixtures: [{ team: "Ann", opponent: "Bob" }, { team: "Cat", opponent: LEAGUE_AVERAGE }], byes: [] },
    { gameweek: 2, fixtures: [{ team: "Ann", opponent: "Cat" }], byes: ["Bob"] },
  ] satisfies GameweekFixtures<string>[];
  const results = (live: readonly string[]) => new Map([[1, scored()], [2, scored(live)]]);

  test("is live while its game's gameweek isn't final, and not once it is", () => {
    expect(formLiveOf(schedule, results(["Cat"]), "Ann")).toEqual([false, true]);
    expect(formLiveOf(schedule, results([]), "Ann")).toEqual([false, false]);
  });

  test("skips a bye: it gives no result", () => {
    expect(formLiveOf(schedule, results(["Bob"]), "Bob")).toEqual([false]);
  });

  test("is none before any game is scored", () => {
    expect(formLiveOf(schedule, new Map(), "Ann")).toEqual([]);
  });

  // Three teams, two games each in gameweek 1 (#4435): Cat meets Ann, then Bob.
  const twice = [
    { gameweek: 1, fixtures: [{ team: "Ann", opponent: "Bob" }, { team: "Cat", opponent: "Ann" }, { team: "Bob", opponent: "Cat" }], byes: [] },
  ] satisfies GameweekFixtures<string>[];

  test("with two games in a live gameweek, both are live", () => {
    expect(formLiveOf(twice, new Map([[1, scored(["Ann", "Bob"])]]), "Cat")).toEqual([true, true]);
  });

  test("with two games in a gameweek, only the one still moving is live", () => {
    expect(formLiveOf(twice, new Map([[1, scored(["Ann"])]]), "Cat")).toEqual([true, false]);
    expect(formLiveOf(twice, new Map([[1, scored(["Bob"])]]), "Cat")).toEqual([false, true]);
  });

  test("keeps only the last FORM_RESULTS, as the form does", () => {
    const weeks = Array.from({ length: 4 }, (_, index) => ({ ...twice[0], gameweek: index + 1 }));
    const live = formLiveOf(weeks, new Map(weeks.map(({ gameweek }) => [gameweek, scored(gameweek === 4 ? ["Ann", "Bob"] : [])])), "Cat");
    expect(live).toEqual([false, false, false, true, true]);
    expect(live).toHaveLength(FORM_RESULTS);
  });
});
