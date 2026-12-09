// Sportmonks' Premier League clubs, men and matches linked to FPL's codes (#1421): by name, by
// clubs and kickoff, by date of birth where both send it, and nothing guessed: what past seasons
// are matched to Sportmonks' players through (S14.16). Stored and run: fplLinksSync.test.ts.

import { expect, test } from "vitest";
import { linkAll, linkPastSeasons, linkPlayers, nameWords, type HeldLinks } from "../../../../convex/football/sportmonks/fplLinks";
import { mapFpl } from "../../../../convex/football/fpl/fpl";
import { mapSportmonks } from "../../../../convex/football/sportmonks/sportmonks";
import { CLUB_CODE, FIXTURE_CODE, PLAYER_CODE, recordedFpl } from "../../../support/recorded/fpl.payloads";
import { SM_PL, sportmonksPremierLeague } from "../../../support/recorded/sportmonks.payloads";

const NONE_HELD: HeldLinks = { club: new Map(), player: new Map(), match: new Map() };

function recordedRows() {
  const { bootstrap, fixtures } = recordedFpl();
  const fpl = mapFpl(bootstrap, fixtures);
  const sportmonks = mapSportmonks(sportmonksPremierLeague());
  return { fpl: { ...fpl, matches: fpl.fixtures }, sportmonks: { ...sportmonks, matches: sportmonks.fixtures } };
}

test("on the recorded payloads every man links but the two strangers, which stay unlinked with nothing they might be", () => {
  const { fpl, sportmonks } = recordedRows();
  const found = linkAll(sportmonks, fpl, NONE_HELD);

  const unlinked = found.player.filter(({ fplCode }) => fplCode === null);
  expect(unlinked).toEqual([
    { code: SM_PL.wrenfield, fplCode: null, candidates: [] },
    { code: SM_PL.oyelaran, fplCode: null, candidates: [] },
  ]);
  const linked = new Map(found.player.map(({ code, fplCode }) => [code, fplCode]));
  // "Bukayo Saka" by his full name; "Erling Braut Haaland" holds every word of FPL's "Erling Haaland".
  expect(linked.get(SM_PL.saka)).toBe(PLAYER_CODE.saka);
  expect(linked.get(SM_PL.haaland)).toBe(PLAYER_CODE.haaland);
  expect([...linked.values()].filter((code) => code !== null).sort()).toEqual(fpl.players.map(({ code }) => code).sort());
});

test("every club links, by name or, where FPL names it otherwise, by its three letters, and every match by its clubs and kickoff", () => {
  const { fpl, sportmonks } = recordedRows();
  const found = linkAll(sportmonks, fpl, NONE_HELD);

  expect(found.club.every(({ fplCode }) => fplCode !== null)).toBe(true);
  const clubs = new Map(found.club.map(({ code, fplCode }) => [code, fplCode]));
  expect(clubs.get(SM_PL.arsenal)).toBe(CLUB_CODE.arsenal);
  // "Manchester City" is FPL's "Man City": both MCI.
  expect(clubs.get(SM_PL.manCity)).toBe(CLUB_CODE.manCity);
  expect(found.match.every(({ fplCode }) => fplCode !== null)).toBe(true);
  expect(found.match.find(({ code }) => code === SM_PL.arsenalCoventry)?.fplCode).toBe(FIXTURE_CODE.arsenalVCoventry);
});

test("a match kicking off at another time than FPL's, or between clubs not linked, links to nothing", () => {
  const { fpl, sportmonks } = recordedRows();
  const moved = sportmonks.matches.map((match) => (match.code === SM_PL.arsenalCoventry ? { ...match, kickoff: (match.kickoff ?? 0) + 3_600_000 } : match));
  const noClubs = linkAll({ ...sportmonks, matches: moved, clubs: [] }, fpl, NONE_HELD);
  expect(noClubs.match.every(({ fplCode, candidates }) => fplCode === null && candidates.length === 0)).toBe(true);

  const found = linkAll({ ...sportmonks, matches: moved }, fpl, NONE_HELD);
  expect(found.match.find(({ code }) => code === SM_PL.arsenalCoventry)).toEqual({ code: SM_PL.arsenalCoventry, fplCode: null, candidates: [] });
});

const ARSENAL_LINK = new Map([[SM_PL.arsenal, CLUB_CODE.arsenal]]);
const smMan = (code: number, fullName: string, birthDate?: string) => ({ code, name: fullName, fullName, clubCode: SM_PL.arsenal, ...(birthDate && { birthDate }) });
const fplMan = (code: number, fullName: string, birthDate?: string) => ({ code, name: fullName, fullName, clubCode: CLUB_CODE.arsenal, ...(birthDate && { birthDate }) });

test("two FPL men of one name at his club leave him unlinked with both, unless a date of birth tells them apart", () => {
  const twins = [fplMan(1, "Ben White", "1997-10-08"), fplMan(2, "Ben White", "2006-01-01")];

  expect(linkPlayers([smMan(10, "Ben White")], twins, ARSENAL_LINK, new Map())).toEqual([{ code: 10, fplCode: null, candidates: [1, 2] }]);
  expect(linkPlayers([smMan(10, "Ben White", "2006-01-01")], twins, ARSENAL_LINK, new Map())).toEqual([{ code: 10, fplCode: 2, candidates: [] }]);
});

test("a man born on another day than FPL's man of his name is never him", () => {
  expect(linkPlayers([smMan(10, "Ben White", "1990-01-01")], [fplMan(1, "Ben White", "1997-10-08")], ARSENAL_LINK, new Map())).toEqual([{ code: 10, fplCode: null, candidates: [] }]);
});

test("born the same day, one shared word links him: Sportmonks' 'Gabriel Magalhães' is FPL's 'Gabriel dos Santos'", () => {
  const found = linkPlayers([smMan(10, "Gabriel Magalhães", "1997-12-19")], [fplMan(1, "Gabriel dos Santos", "1997-12-19"), fplMan(2, "Gabriel Martinelli", "2001-06-18")], ARSENAL_LINK, new Map());
  expect(found).toEqual([{ code: 10, fplCode: 1, candidates: [] }]);
});

test("an FPL man two Sportmonks men both find links neither, and one already held is taken", () => {
  const fplMen = [fplMan(1, "Ben White")];
  expect(linkPlayers([smMan(10, "Ben White"), smMan(11, "Ben White")], fplMen, ARSENAL_LINK, new Map())).toEqual([
    { code: 10, fplCode: null, candidates: [1] },
    { code: 11, fplCode: null, candidates: [1] },
  ]);
  // Man 10 holds FPL's 1 already: he isn't worked out again, and man 11 can't have it.
  expect(linkPlayers([smMan(10, "Ben White"), smMan(11, "Ben White")], fplMen, ARSENAL_LINK, new Map([[10, 1]]))).toEqual([{ code: 11, fplCode: null, candidates: [1] }]);
});

test("a name's words are lower case and unaccented, Ø and all", () => {
  expect(nameWords("Martin Ødegaard")).toEqual(["martin", "odegaard"]);
  expect(nameWords("David Raya Martín")).toEqual(["david", "raya", "martin"]);
  expect(nameWords("Brighton & Hove Albion")).toEqual(["brighton", "and", "hove", "albion"]);
});

/** A past season's man: Sportmonks' at a club by its id and name, or FPL's at a club by its name. */
const pastSm = (code: number, fullName: string, clubCode: number, club: string) => ({ code, name: fullName, fullName, clubCode, club });
const pastFpl = (code: number, fullName: string, club: string) => ({ code, name: fullName, fullName, club });

test("S14.16: a past season's man links within the FPL club his own is named as that season: by the name it is linked to now, the same name, or one within the other", () => {
  const season = {
    men: [pastSm(1, "Harry Kane", 101, "Tottenham Hotspur"), pastSm(2, "Carlton Morris", 102, "Luton Town"), pastSm(3, "Oli McBurnie", 103, "Sheffield United")],
    fplMen: [pastFpl(11, "Harry Kane", "Spurs"), pastFpl(12, "Carlton Morris", "Luton"), pastFpl(13, "Oli McBurnie", "Sheffield Utd"), pastFpl(14, "Harry Kane", "Luton")],
  };

  expect(linkPastSeasons([season], new Map([[101, "Spurs"]]), new Map())).toEqual([
    { code: 1, fplCode: 11, candidates: [] },
    { code: 2, fplCode: 12, candidates: [] },
    { code: 3, fplCode: 13, candidates: [] },
  ]);
  // With no link to "Spurs", Tottenham's name fits no FPL club that season: Kane stays unlinked.
  expect(linkPastSeasons([season], new Map(), new Map())[0]).toEqual({ code: 1, fplCode: null, candidates: [] });
});

test("S14.16: a past man linked in one season is held through the others, and one no season links keeps every candidate any found", () => {
  const latest = {
    men: [pastSm(1, "Ben White", 101, "Arsenal"), pastSm(2, "John Smith", 101, "Arsenal")],
    fplMen: [pastFpl(11, "Ben White", "Arsenal"), pastFpl(21, "John Smith", "Arsenal"), pastFpl(22, "John Smith", "Arsenal")],
  };
  const earlier = {
    men: [pastSm(1, "Ben White", 102, "Brighton"), pastSm(2, "John Smith", 102, "Brighton")],
    fplMen: [pastFpl(12, "Ben White", "Brighton"), pastFpl(23, "John Smith", "Brighton"), pastFpl(24, "John Smith", "Brighton")],
  };

  expect(linkPastSeasons([latest, earlier], new Map(), new Map())).toEqual([
    { code: 1, fplCode: 11, candidates: [] },
    { code: 2, fplCode: null, candidates: [21, 22, 23, 24] },
  ]);
  // A man held already is never worked out again, and the FPL code he holds is taken.
  expect(linkPastSeasons([latest], new Map(), new Map([[1, 11], [3, 21]]))).toEqual([{ code: 2, fplCode: null, candidates: [21, 22] }]);
});

test("S14.16: a man this season's names leave unlinked links through a past season, and a past man never takes a code this season's man holds", () => {
  const { fpl, sportmonks } = recordedRows();
  const past = {
    men: [pastSm(SM_PL.wrenfield, "Tobias Wrenfield", SM_PL.arsenal, "Arsenal"), pastSm(70, "Bukayo Saka", SM_PL.arsenal, "Arsenal")],
    fplMen: [pastFpl(990001, "Tobias Wrenfield", "Arsenal"), pastFpl(PLAYER_CODE.saka, "Bukayo Saka", "Arsenal")],
  };

  const found = new Map(linkAll(sportmonks, fpl, NONE_HELD, [past]).player.map((each) => [each.code, each]));

  expect(found.get(SM_PL.wrenfield)).toEqual({ code: SM_PL.wrenfield, fplCode: 990001, candidates: [] });
  expect(found.get(SM_PL.saka)?.fplCode).toBe(PLAYER_CODE.saka);
  expect(found.get(70)).toEqual({ code: 70, fplCode: null, candidates: [PLAYER_CODE.saka] });
});
