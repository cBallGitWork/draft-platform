// Sportmonks' real reads of 10 Nov 2026 as ours (#1391): what Sportmonks actually sends, beside
// sportmonks.test.ts's docs-shaped cases. Read before the venue, coaches and sidelined includes
// were asked for, and in the international break, so the match is finished, never live.

import { expect, test } from "vitest";
import { mapSportmonks } from "../../../../convex/football/feed/sportmonks";
import { mapSportmonksMatch } from "../../../../convex/football/feed/sportmonksMatch";
import { SM_REAL, sportmonksRealLiveRead, sportmonksRealSeason } from "../../../support/recorded/sportmonks.payloads";

test("a real season read maps to the seam: clubs, each squad's men by Sportmonks' id, rounds as gameweeks and matches under them", () => {
  const football = mapSportmonks(sportmonksRealSeason());

  expect(football.clubs.map(({ clubId, name, shortName }) => ({ clubId, name, shortName }))).toEqual([
    { clubId: SM_REAL.kilmarnock, name: "Kilmarnock", shortName: "KIL" },
    { clubId: SM_REAL.celtic, name: "Celtic", shortName: "CEL" },
    { clubId: SM_REAL.stMirren, name: "St. Mirren", shortName: "STM" },
  ]);
  expect(football.players.map(({ playerId, name, fullName, clubId }) => ({ playerId, name, fullName, clubId }))).toEqual([
    { playerId: SM_REAL.owen, name: "Ieuan Owen", fullName: "Ieuan Gwyn Owen", clubId: SM_REAL.kilmarnock },
    { playerId: SM_REAL.trusty, name: "Auston Trusty", fullName: "Auston Trusty", clubId: SM_REAL.celtic },
    { playerId: SM_REAL.donovan, name: "Colby Donovan", fullName: "Colby Donovan", clubId: SM_REAL.celtic },
    // Sportmonks spells his display name and full name differently: the display name shows.
    { playerId: SM_REAL.ramsey, name: "Calvin Ramsay", fullName: "Calvin Ramsey", clubId: SM_REAL.stMirren },
  ]);
  expect(football.gameweeks).toEqual([
    { season: 2026, number: 13, deadline: Date.parse("2026-11-08T16:00:00Z") },
    { season: 2026, number: 14, deadline: Date.parse("2026-11-21T15:00:00Z") },
    { season: 2026, number: 15, deadline: Date.parse("2026-11-28T15:00:00Z") },
  ]);
  expect(football.fixtures).toEqual([
    { fixtureId: SM_REAL.celticKilmarnock, gameweek: 13, homeClubId: SM_REAL.celtic, awayClubId: SM_REAL.kilmarnock, kickoff: Date.parse("2026-11-08T16:00:00Z") },
    { fixtureId: SM_REAL.celticStMirren, gameweek: 14, homeClubId: SM_REAL.celtic, awayClubId: SM_REAL.stMirren, kickoff: Date.parse("2026-11-21T15:00:00Z") },
    { fixtureId: SM_REAL.stMirrenKilmarnock, gameweek: 15, homeClubId: SM_REAL.stMirren, awayClubId: SM_REAL.kilmarnock, kickoff: Date.parse("2026-11-28T15:00:00Z") },
  ]);
  expect(football.betweenSeasons).toBe(false);
  expect(football.scores).toEqual({
    reads: [
      { fixtureId: SM_REAL.celticKilmarnock, state: "fullTime", homeGoals: 1, awayGoals: 0, minutes: null },
      { fixtureId: SM_REAL.celticStMirren, state: "upcoming", homeGoals: null, awayGoals: null, minutes: null },
      { fixtureId: SM_REAL.stMirrenKilmarnock, state: "upcoming", homeGoals: null, awayGoals: null, minutes: null },
    ],
    problems: [],
  });
});

test("S12.7: each man's photo is held from the real read; Sportmonks' stand-in counts as none, and so does an empty path", () => {
  const payloads = sportmonksRealSeason();
  const photos = () => mapSportmonks(payloads).players.map(({ playerId, photo }) => ({ playerId, photo }));
  expect(photos()).toEqual([
    { playerId: SM_REAL.owen, photo: undefined },
    { playerId: SM_REAL.trusty, photo: "https://cdn.sportmonks.com/images/soccer/players/8/262280.png" },
    { playerId: SM_REAL.donovan, photo: "https://cdn.sportmonks.com/images/soccer/players/29/37732189.png" },
    { playerId: SM_REAL.ramsey, photo: "https://cdn.sportmonks.com/images/soccer/players/14/37260590.png" },
  ]);

  for (const man of payloads.teams.flatMap((team) => team.players ?? [])) man.player!.image_path = "";
  expect(photos().every(({ photo }) => photo === undefined)).toBe(true);
});

test("S05.68: each man's shirt number is held from the real read of his squad", () => {
  expect(mapSportmonks(sportmonksRealSeason()).players.map(({ playerId, clubNumber }) => [playerId, clubNumber])).toEqual([
    [SM_REAL.owen, 27],
    [SM_REAL.trusty, 6],
    [SM_REAL.donovan, 51],
    [SM_REAL.ramsey, 47],
  ]);
});

test("a real read of a finished match maps its lineups, each man's totals and its events, the captaincy sent as true held as 1", () => {
  const { score, men, events } = mapSportmonksMatch(sportmonksRealLiveRead().data[0]);

  // Read after full time: no period ticks, so no minute.
  expect(score).toEqual({ fixtureId: SM_REAL.celticKilmarnock, state: "fullTime", homeGoals: 1, awayGoals: 0, minutes: null });
  expect(men).toHaveLength(40);
  expect(men.filter(({ started }) => started)).toHaveLength(22);
  expect(men.slice(0, 4).map(({ playerId, teamId, started, formationField, formationPosition }) => [playerId, teamId, started, formationField, formationPosition])).toEqual([
    [SM_REAL.sinisalo, SM_REAL.celtic, false, null, null],
    [SM_REAL.scales, SM_REAL.celtic, true, "2:3", 4],
    [SM_REAL.jota, SM_REAL.celtic, true, "4:3", 10],
    [SM_REAL.nygren, SM_REAL.celtic, true, "4:2", 9],
  ]);
  // An unused substitute carries no stats; the scorer his minutes (119), goal (52) and rating (118).
  expect(men[0].stats).toEqual([]);
  expect(men[1].stats).toEqual(expect.arrayContaining([{ typeId: 119, value: 90 }, { typeId: 52, value: 1 }, { typeId: 118, value: 8.15 }]));
  // Sportmonks sends the captaincy (40) as true: held as 1.
  const captain = men.find(({ playerId }) => playerId === SM_REAL.mcGregor)!;
  expect(captain.stats).toContainEqual({ typeId: 40, value: 1 });
  // Nineteen events by minute: yellow cards (19), substitutions (18), a disallowed goal and a
  // penalty awarded (10, VAR), the goal (14) and the penalty saved (17).
  expect(events.map(({ typeId, minute }) => [typeId, minute])).toEqual([
    [19, 9], [10, 15], [14, 26], [19, 33], [19, 40], [18, 46], [19, 50], [19, 61], [18, 64], [18, 64],
    [18, 70], [18, 71], [10, 73], [17, 76], [18, 82], [19, 82], [18, 86], [18, 86], [18, 89],
  ]);
  expect(events[2]).toEqual({
    id: 158609571,
    typeId: 14,
    minute: 26,
    extraMinute: null,
    teamId: SM_REAL.celtic,
    playerId: SM_REAL.scales,
    relatedPlayerId: 37709508,
    result: "1-0",
    info: "Left foot shot",
    addition: "1st Goal",
  });
});
