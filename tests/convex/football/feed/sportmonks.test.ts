// Sportmonks' payloads as ours (#1391): the season read as the Football seam's records, a live
// match's lineups, stats and events, and every catalogue stat's Sportmonks decision.

import { expect, test } from "vitest";
import { mapSportmonks, shortNameOf } from "../../../../convex/football/feed/sportmonks";
import { CLUB_COLOURS } from "../../../../convex/football/clubs/clubColours";
import { mapSportmonksMatch, smScoreRead } from "../../../../convex/football/feed/sportmonksMatch";
import { FIRST_HALF, SECOND_HALF, SM_STATE } from "../../../../convex/football/feed/sportmonksIds";
import { MISSING, NOT_IN_SPORTMONKS, SPORTMONKS_STAT_IDS, SPORTMONKS_STAT_TYPES } from "../../../../convex/football/feed/sportmonksStats";
import { STAT_CATALOGUE } from "../../../../convex/scoring/statCatalogueList";
import { AUGUST, JUNE } from "../../../../convex/shared/time";
import { SM, SM_PL, sportmonksLiveRead, sportmonksPremierLeague, sportmonksSeason } from "../../../support/recorded/sportmonks.payloads";

const oldFirm = () => sportmonksLiveRead().data[0];

// S20.34: every club, player and match on Sportmonks' own id.
test("the season maps to the seam: clubs, each squad's men by Sportmonks' id, rounds as gameweeks and matches under them", () => {
  const football = mapSportmonks(sportmonksSeason());

  expect(football.clubs).toEqual([
    { code: SM.celtic, name: "Celtic", shortName: "CEL", stadium: "Celtic Park", capacity: 60411, manager: "Martin O'Neill" },
    { code: SM.rangers, name: "Rangers", shortName: "RAN", stadium: "Ibrox Stadium" },
    // Sportmonks sends no short code for Hearts: its name's first three letters stand in.
    { code: SM.hearts, name: "Heart of Midlothian", shortName: "HEA" },
  ]);
  expect(football.players).toEqual([
    { code: SM.schmeichel, name: "Kasper Schmeichel", fullName: "Kasper Schmeichel", clubCode: SM.celtic, clubNumber: 1, availability: "out", availabilityReason: "Hamstring Injury - Expected back 22 Nov" },
    // No display name: the common one stands in.
    { code: SM.kyogo, name: "Kyogo", fullName: "Kyogo Furuhashi", clubCode: SM.celtic, clubNumber: 8, availability: "available", availabilityReason: "" },
    { code: SM.tavernier, name: "James Tavernier", fullName: "James Tavernier", clubCode: SM.rangers, clubNumber: 2, availability: "out", availabilityReason: "Red Card Suspension" },
  ]);
  expect(football.gameweeks).toEqual([
    { season: 2026, number: 11, deadline: Date.parse("2026-11-01T15:00:00Z") },
    { season: 2026, number: 12, deadline: Date.parse("2026-11-08T12:00:00Z") },
  ]);
  expect(football.fixtures).toEqual([
    { code: SM.rangersHearts, gameweek: 11, homeClubCode: SM.rangers, awayClubCode: SM.hearts, kickoff: Date.parse("2026-11-01T15:00:00Z") },
    { code: SM.oldFirm, gameweek: 12, homeClubCode: SM.celtic, awayClubCode: SM.rangers, kickoff: Date.parse("2026-11-08T12:00:00Z") },
    // No timestamp: its UTC `starting_at` is read instead.
    { code: SM.heartsCeltic, gameweek: 12, homeClubCode: SM.hearts, awayClubCode: SM.celtic, kickoff: Date.parse("2026-11-09T15:00:00Z") },
  ]);
  expect(football.betweenSeasons).toBe(false);
  expect(football.scores).toEqual({
    reads: [
      { fixtureCode: SM.rangersHearts, state: "fullTime", homeGoals: 3, awayGoals: 0, minutes: null },
      { fixtureCode: SM.oldFirm, state: "live", homeGoals: 2, awayGoals: 1, minutes: null },
      { fixtureCode: SM.heartsCeltic, state: "upcoming", homeGoals: null, awayGoals: null, minutes: null },
    ],
    problems: [],
  });
});

// The club page's header names its stadium, capacity and manager (spec/18 `S18.7`).
test("a club's stadium, capacity and manager come from its venue and active coach; one Sportmonks doesn't send is left out (#1938)", () => {
  const byCode = new Map(mapSportmonks(sportmonksSeason()).clubs.map((club) => [club.code, club]));

  // The active spell's coach, a caretaker, never the past manager.
  expect(byCode.get(SM.celtic)).toMatchObject({ stadium: "Celtic Park", capacity: 60411, manager: "Martin O'Neill" });
  // No capacity and no coach sent: neither is made up.
  expect(byCode.get(SM.rangers)).not.toHaveProperty("capacity");
  expect(byCode.get(SM.rangers)).not.toHaveProperty("manager");
  // No venue or coaches at all.
  expect(byCode.get(SM.hearts)).toEqual({ code: SM.hearts, name: "Heart of Midlothian", shortName: "HEA" });

  // Of two active spells, the one started last names the manager.
  const payloads = sportmonksSeason();
  const [celtic] = payloads.teams;
  const spell = (id: number, start: string, name: string) => ({ id, coach_id: id, active: true, start, coach: { id, name } });
  celtic.coaches = [spell(1, "2026-11-01", "New Man"), spell(2, "2025-10-28", "Old Man")];
  expect(mapSportmonks(payloads).clubs[0]).toMatchObject({ manager: "New Man" });
});

test("a man in two squads, moved mid-window, is filed under the club he joined last, wherever it is listed (#2043)", () => {
  const payloads = sportmonksSeason();
  const [celtic, rangers] = payloads.teams;
  const kyogo = celtic.players?.find((man) => man.player_id === SM.kyogo);
  if (!kyogo) throw new Error("the recorded season has no Kyogo at Celtic");
  // He joined Celtic in September; Rangers, listed after, still lists his old spell.
  kyogo.start = "2026-09-01";
  rangers.players = [...(rangers.players ?? []), { ...kyogo, start: "2024-07-01" }];
  const byCode = () => new Map(mapSportmonks(payloads).players.map((man) => [man.code, man]));
  expect(byCode().get(SM.kyogo)).toMatchObject({ clubCode: SM.celtic });

  // The other way round: his Rangers spell is the newer one.
  rangers.players = rangers.players.map((man) => (man.player_id === SM.kyogo ? { ...man, start: "2026-10-01" } : man));
  expect(byCode().get(SM.kyogo)).toMatchObject({ clubCode: SM.rangers });
});

test("a man's date of birth is held where Sportmonks sends one, and left out where it doesn't", () => {
  const men = new Map(mapSportmonks(sportmonksPremierLeague()).players.map((man) => [man.code, man]));
  expect(men.get(SM_PL.saka)).toMatchObject({ birthDate: "2001-09-05" });
  expect(men.get(SM_PL.oyelaran)).not.toHaveProperty("birthDate");
});

test("S05.68: a man wears the number of the club he joined last, and none until it gives him one, never his old club's", () => {
  const payloads = sportmonksSeason();
  const [celtic, rangers] = payloads.teams;
  const kyogo = celtic.players!.find((man) => man.player_id === SM.kyogo)!;
  Object.assign(kyogo, { start: "2024-07-01", jersey_number: 8 });
  const numberOf = () => mapSportmonks(payloads).players.find(({ code }) => code === SM.kyogo)?.clubNumber;
  expect(numberOf()).toBe(8);

  const atRangers = { ...kyogo, start: "2026-09-01", jersey_number: 19 as number | null };
  rangers.players!.push(atRangers);
  expect(numberOf()).toBe(19);
  atRangers.jersey_number = null;
  expect(numberOf()).toBeUndefined();
});

test("an open injury or suspension is out, with its name and expected return where sent; a finished one is not (#1420)", () => {
  const byCode = new Map(mapSportmonks(sportmonksSeason()).players.map((man) => [man.code, man]));

  // An open injury with a return date.
  expect(byCode.get(SM.schmeichel)).toMatchObject({ availability: "out", availabilityReason: "Hamstring Injury - Expected back 22 Nov" });
  // A finished injury keeps no one out.
  expect(byCode.get(SM.kyogo)).toMatchObject({ availability: "available", availabilityReason: "" });
  // An open suspension with no return date sent.
  expect(byCode.get(SM.tavernier)).toMatchObject({ availability: "out", availabilityReason: "Red Card Suspension" });
});

test("of a man's two open sidelines the one ending last names him, and one with no type falls back on its category", () => {
  const payloads = sportmonksSeason();
  const [celtic] = payloads.teams;
  const extra = (id: number, end_date: string | null, type: { id: number; name: string } | null) => ({ id, player_id: SM.kyogo, category: "injury", end_date, completed: false, type });
  celtic.sidelined = [extra(911, "2026-12-01", { id: 1, name: "Knee Injury" }), extra(912, "2026-11-20", { id: 2, name: "Illness" })];
  expect(mapSportmonks(payloads).players.find(({ code }) => code === SM.kyogo)).toMatchObject({ availability: "out", availabilityReason: "Knee Injury - Expected back 1 Dec" });

  celtic.sidelined.push(extra(913, null, null));
  expect(mapSportmonks(payloads).players.find(({ code }) => code === SM.kyogo)).toMatchObject({ availability: "out", availabilityReason: "injury" });
});

test("rounds sharing a number across stages, as after the Scottish split, are one gameweek with the earliest kickoff", () => {
  const payloads = sportmonksSeason();
  const whole = mapSportmonks(sportmonksSeason());
  // Round 12's later match moves to a second stage's own round 12.
  const [stage] = payloads.schedule;
  const round = stage.rounds!.find(({ name }) => name === "12")!;
  const later = round.fixtures!.find(({ id }) => id === SM.heartsCeltic)!;
  round.fixtures = round.fixtures!.filter((match) => match !== later);
  payloads.schedule.push({ ...stage, rounds: [{ ...round, fixtures: [later] }] });

  const split = mapSportmonks(payloads);
  expect(split.gameweeks).toEqual(whole.gameweeks);
  expect(split.fixtures).toEqual(whole.fixtures);
});

test("S20.39: a round whose matches all wait for a date is still sent, with no deadline, never taken for one dropped", () => {
  const payloads = sportmonksSeason();
  const round = payloads.schedule[0].rounds!.find(({ name }) => name === "12")!;
  for (const match of round.fixtures!) Object.assign(match, { starting_at: null, starting_at_timestamp: null });

  expect(mapSportmonks(payloads).gameweeks).toEqual([
    { season: 2026, number: 11, deadline: Date.parse("2026-11-01T15:00:00Z") },
    { season: 2026, number: 12, deadline: null },
  ]);
});

// The recorded season is 2026/2027 (#66).
const JANUARY = Date.UTC(2027, 0, 10);
const emptied = () => ({ ...sportmonksSeason(), schedule: [] });
test.each([
  ["on 31 July, before the season starts", Date.UTC(2026, AUGUST, 1) - 1],
  ["from 1 June after it", Date.UTC(2027, JUNE, 1)],
])("an empty schedule %s is a season with no matches yet: between seasons", (_when, now) => {
  expect(mapSportmonks(emptied(), now)).toMatchObject({ fixtures: [], gameweeks: [], betweenSeasons: true });
});

test.each([
  ["on 1 August, the season due", Date.UTC(2026, AUGUST, 1)],
  ["in January", JANUARY],
  ["on 31 May, the season not yet over", Date.UTC(2027, JUNE, 1) - 1],
])("an empty schedule %s is refused", (_when, now) => {
  expect(() => mapSportmonks(emptied(), now)).toThrow("Sportmonks sent no matches for 2026/2027, a season under way");
});

test("rounds sent with no matches in them are refused the same mid-season", () => {
  const bare = sportmonksSeason();
  for (const round of bare.schedule.flatMap((stage) => stage.rounds ?? [])) round.fixtures = [];
  expect(() => mapSportmonks(bare, JANUARY)).toThrow("Sportmonks sent no matches");
});

test("a changed payload throws, naming what was missing, rather than map a guess", () => {
  const noSeason = sportmonksSeason();
  noSeason.league.currentseason = null;
  expect(() => mapSportmonks(noSeason)).toThrow("Sportmonks sent no current season");
  const noAway = sportmonksSeason();
  noAway.schedule[0].rounds![0].fixtures![0].participants = [{ id: SM.rangers, meta: { location: "home" } }];
  expect(() => mapSportmonks(noAway)).toThrow(`Sportmonks sent match ${SM.rangersHearts} with no home or away club`);
});

// Both copies would be saved, and every later sync would then fail on the pair.
test("a club sent on two pages of the season's clubs throws, naming it", () => {
  const doubled = sportmonksSeason();
  doubled.teams.push({ ...doubled.teams[0] });
  expect(() => mapSportmonks(doubled)).toThrow(`Sportmonks sent club ${SM.celtic} twice`);
});

test("a match sent under two stages throws, naming it", () => {
  const doubled = sportmonksSeason();
  const [round] = doubled.schedule[0].rounds!;
  doubled.schedule.push({ id: 2, rounds: [{ ...round, id: 2, fixtures: [round.fixtures![0]] }] });
  expect(() => mapSportmonks(doubled)).toThrow(`Sportmonks sent match ${SM.rangersHearts} twice`);
});

test.each(["home", "away"])("a match whose %s club is not among the season's clubs throws, naming both", (location) => {
  const stranger = sportmonksSeason();
  const side = stranger.schedule[0].rounds![0].fixtures![0].participants!.find(({ meta }) => meta?.location === location)!;
  side.id = 99;
  expect(() => mapSportmonks(stranger)).toThrow(`Sportmonks sent match ${SM.rangersHearts} with club 99, not one of the season's clubs`);
});

test("an abandoned match is read as never played: not started, no score, never a problem (S05.6, #904)", () => {
  const abandoned = { ...oldFirm(), state_id: SM_STATE.abandoned };
  expect(smScoreRead(abandoned)).toEqual({ fixtureCode: SM.oldFirm, state: "upcoming", homeGoals: null, awayGoals: null, minutes: null });
});

test("a state Sportmonks hasn't been mapped for, or a live match with no running score, is a problem for the run row, never a score", () => {
  const cancelled = { ...oldFirm(), state_id: 12 };
  expect(() => smScoreRead(cancelled)).toThrow(`Sportmonks sent state 12 for match ${SM.oldFirm}`);
  const noScore = { ...oldFirm(), scores: [] };
  expect(() => smScoreRead(noScore)).toThrow(`Sportmonks sent no home score for match ${SM.oldFirm} at live`);
});

test("a live read maps to its score and clock, the lineups with each man's running totals, and the events by minute", () => {
  const { score, men, events } = mapSportmonksMatch(oldFirm());

  expect(score).toEqual({ fixtureCode: SM.oldFirm, state: "live", homeGoals: 2, awayGoals: 1, minutes: 67 });
  expect(men).toEqual([
    {
      playerId: SM.schmeichel,
      teamId: SM.celtic,
      name: "Kasper Schmeichel",
      number: 1,
      started: true,
      formationField: "1:1",
      formationPosition: 1,
      stats: [{ typeId: 119, value: 67 }, { typeId: 57, value: 3 }, { typeId: 88, value: 1 }],
    },
    {
      playerId: SM.kyogo,
      teamId: SM.celtic,
      name: "Kyogo Furuhashi",
      number: 8,
      started: true,
      formationField: "4:1",
      formationPosition: 9,
      stats: [{ typeId: 119, value: 67 }, { typeId: 52, value: 2 }, { typeId: 86, value: 3 }, { typeId: 118, value: 8.4 }],
    },
    { playerId: SM.mcCowan, teamId: SM.celtic, name: "Luke McCowan", number: 14, started: false, formationField: null, formationPosition: null, stats: [] },
    {
      playerId: SM.tavernier,
      teamId: SM.rangers,
      name: "James Tavernier",
      number: 2,
      started: true,
      formationField: "3:2",
      formationPosition: 7,
      stats: [{ typeId: 119, value: 67 }, { typeId: 111, value: 1 }, { typeId: 84, value: 1 }],
    },
  ]);
  // Goal 12', goal 45+1', yellow 45+2', VAR then the penalty it gave at 55', the substitution at 68'.
  expect(events.map(({ id, typeId, minute, extraMinute }) => [id, typeId, minute, extraMinute])).toEqual([
    [502, 14, 12, null],
    [506, 14, 45, 1],
    [503, 19, 45, 2],
    [505, 10, 55, null],
    [504, 16, 55, null],
    [501, 18, 68, null],
  ]);
  expect(events.at(-1)).toEqual({
    id: 501,
    typeId: 18,
    minute: 68,
    extraMinute: null,
    teamId: SM.celtic,
    playerId: SM.mcCowan,
    relatedPlayerId: SM.kyogo,
    result: null,
    info: null,
    addition: null,
  });
});

test("a lineup type or a stat value not seen before throws, naming it, rather than be dropped", () => {
  const coach = oldFirm();
  coach.lineups![0].type_id = 13;
  expect(() => mapSportmonksMatch(coach)).toThrow(`Sportmonks sent lineup type 13 for player ${SM.schmeichel} in match ${SM.oldFirm}`);
  const shaped = oldFirm();
  shaped.lineups![0].details![0].data = { value: { total: 67 } };
  expect(() => mapSportmonksMatch(shaped)).toThrow(`Sportmonks sent stat 119 for player ${SM.schmeichel} in match ${SM.oldFirm} as {"total":67}`);
});

test("the rating split Sportmonks sends as an object (stat 172863) is left out, and the man's other stats kept", () => {
  const raw = oldFirm();
  const man = raw.lineups![0];
  const kept = man.details!.length;
  man.details!.push({ type_id: 172863, data: { value: { attacking: 0.01, passing: 0.17, defending: -0.19 } } });
  const [mapped] = mapSportmonksMatch(raw).men;
  expect(mapped.stats).toHaveLength(kept);
  expect(mapped.stats.some(({ typeId }) => typeId === 172863)).toBe(false);
});

test("the defensive, keeper and possession stats a Scottish starter carried (9 Nov 2026, #1391) are mapped, not marked missing", () => {
  // Type ids from the starters' `lineups.details` in three finished Scottish Premiership matches.
  const sent: Record<string, number> = {
    aerial_lost: 27266, backward_pass: 27272, ball_recovery: 27271, challenge_lost: 110, duel_lost: 1491,
    error_lead_to_shot: 48997, good_high_claim: 584, last_man_tackle: 583, poss_lost_all: 27273, punches: 103,
    recoveries: 27271, won_tackle: 27267,
  };
  for (const [stat, id] of Object.entries(sent)) expect(SPORTMONKS_STAT_TYPES[stat]).toBe(id);
});

test("S07.7: the stats gameweek 10's Premier League lineups sent (17 Nov 2026, #2545) are mapped; the season-only clean sheet is worked out", () => {
  const sent: Record<string, number> = { offside_provoked: 95, turnover: 121, clearance_off_line: 582 };
  for (const [stat, id] of Object.entries(sent)) expect(SPORTMONKS_STAT_TYPES[stat]).toBe(id);
  expect(SPORTMONKS_STAT_TYPES.clean_sheets).toBe(MISSING);
});

test("S07.7: PASSES_IN_FINAL_THIRD (27269) is every final-third pass, as Sportmonks' docs define it, never only the successful ones (#2961)", () => {
  expect(SPORTMONKS_STAT_TYPES.total_final_third_passes).toBe(27269);
  expect(SPORTMONKS_STAT_TYPES.successful_final_third_passes).toBe(MISSING);
});

test("every catalogue stat has its Sportmonks type id or is marked missing, in one table, and nothing else is in it", () => {
  const catalogue = STAT_CATALOGUE.map(({ stat }) => stat).sort();
  expect(Object.keys(SPORTMONKS_STAT_TYPES).sort()).toEqual(catalogue);
  // Decided once each: never both mapped and missing.
  expect(NOT_IN_SPORTMONKS.filter((stat) => stat in SPORTMONKS_STAT_IDS)).toEqual([]);
  expect(new Set(NOT_IN_SPORTMONKS).size).toBe(NOT_IN_SPORTMONKS.length);
  for (const decision of Object.values(SPORTMONKS_STAT_TYPES)) {
    expect(decision === MISSING || (Number.isInteger(decision) && decision > 0)).toBe(true);
  }
});

test("Coventry, sent as CVC, are COV, the name their first colours are held under", () => {
  const shown = shortNameOf({ id: 1, name: "Coventry City", short_code: "CVC" });
  expect(shown).toBe("COV");
  expect(Object.values(CLUB_COLOURS).map(({ shortName }) => shortName)).toContain(shown);
});

/** The recorded Old Firm match, live, with one of its halves ticking at `minutes`, as Sportmonks
 *  names its periods. No recording holds a match read in stoppage time itself. */
function ticking(description: string, minutes: number) {
  const [match] = sportmonksLiveRead().data;
  return smScoreRead({ ...match, periods: [{ description, ticking: true, minutes }] });
}

test.each([
  ["1st-half", 45, undefined],
  ["1st-half", 47, 2],
  ["2nd-half", 47, undefined],
  ["2nd-half", 90, undefined],
  ["2nd-half", 93, 3],
  ["extra-time", 93, undefined],
])("S10.21 the %s at %i minutes has %s of stoppage time", (half, minutes, stoppage) => {
  expect(ticking(half, minutes)).toMatchObject({ minutes });
  expect(ticking(half, minutes).stoppage).toBe(stoppage);
});

test("S10.21 the recorded match names its halves as the site reads them", () => {
  const [match] = sportmonksLiveRead().data;
  expect([FIRST_HALF, SECOND_HALF]).toEqual(expect.arrayContaining(match.periods!.map(({ description }) => description)));
});
