import { expect, test } from "vitest";
import { fplClubsById, pastSeasonPlayers } from "../../../convex/pastSeasons/pastSeasonPlayers";
import { SAMPLE_BOOTSTRAP, SAMPLE_SEASON } from "../../support/convex/pastSeason.harness";

const clubs = fplClubsById(SAMPLE_BOOTSTRAP);

test("S14.16: each man in a past season's FPL list is kept with his names, his club that season and his birth date", () => {
  const players = pastSeasonPlayers(SAMPLE_SEASON, SAMPLE_BOOTSTRAP, clubs);
  expect(players[0]).toEqual({ season: SAMPLE_SEASON, playerCode: 100001, shortName: "Keeper", fullName: "Kev Keeper", club: "Arsenal", birthDate: "1995-03-04" });
  expect(players.map(({ playerCode, club }) => [playerCode, club])).toEqual([
    [100001, "Arsenal"],
    [100002, "Arsenal"],
    [100003, "Everton"],
    [100004, "Everton"],
    [100005, "Arsenal"],
    [100006, "Everton"],
  ]);
});

test("S14.16: a man the list gives no birth date is kept without one, and a manager isn't kept", () => {
  const players = pastSeasonPlayers(SAMPLE_SEASON, SAMPLE_BOOTSTRAP, clubs);
  expect(players.filter((player) => !("birthDate" in player)).map((player) => player.playerCode)).toEqual([100005, 100006]);
  expect(players.some((player) => player.shortName === "Gaffer")).toBe(false);
});

test("S14.16: an older season's list of elements alone takes its clubs from a list named apart, ids read as numbers", () => {
  const elements = [{ code: 7, element_type: 2, web_name: "Old", first_name: "Ollie", second_name: "Old", team: 3 }];
  expect(() => fplClubsById(elements)).toThrow("The FPL list names no clubs: name the season's with --teams");
  const older = fplClubsById(elements, [{ id: "3", name: "Burnley" }]);
  expect(pastSeasonPlayers(2021, elements, older)).toEqual([{ season: 2021, playerCode: 7, shortName: "Old", fullName: "Ollie Old", club: "Burnley" }]);
});

test("S14.16: a man at a club the season doesn't name, or with no name, stops the copy naming him", () => {
  const elements = [{ code: 7, element_type: 2, web_name: "Old", first_name: "Ollie", second_name: "Old", team: 9 }];
  expect(() => pastSeasonPlayers(2021, elements, clubs)).toThrow("FPL player 7 is at club 9, which the season's clubs don't name");
  expect(() => pastSeasonPlayers(2021, [{ ...elements[0], team: 1, web_name: "" }], clubs)).toThrow("FPL player 7 has no web_name");
});
