import { expect, test } from "vitest";
import { codesByOpta, fixtureCodeIn, keyedClubs, keyedMatches, keyedPlayers, matchPlayers, namedMen } from "../../../convex/football/feedIds";
import { fplStatLines } from "../../../convex/football/fpl/fplLive";
import { matchSlots, plStatLines, requireFixtureCode } from "../../../convex/football/premierLeague/plMatch";
import { MADE_UP_CODES } from "../../support/convex/test.harness";
import { recordedFpl } from "../../support/recorded/fpl.payloads";
import { fplElementsWithout, FULL_STATS, hullEvertonReads, MATCH, recordedGw6, recordedPlFixture } from "../../support/recorded/gw6.payloads";

const { fpl, pl } = recordedGw6();
const fplCodes = fpl.fixtures.map((fixture) => fixture.code);
const hullEverton = recordedPlFixture(MATCH.hullEverton.pl);
const codeByOpta = codesByOpta(fpl.bootstrap.elements);

test("every fixture of the Premier League's gameweek carries one of FPL's codes, as g + the code", () => {
  const codes = new Map(pl.round.content.map((fixture) => [fixture.id, fixtureCodeIn(fixture)]));

  expect(codes.size).toBe(10);
  expect(new Set(codes.values())).toEqual(new Set(fplCodes));
  for (const { pl: plId, code } of Object.values(MATCH)) expect(codes.get(plId)).toBe(code);
});

test("the full fixture read carries the fixture's altIds too", () => {
  expect(fixtureCodeIn(hullEverton)).toBe(MATCH.hullEverton.code);
});

test("a fixture read without altIds carries no FPL fixture code", () => {
  expect(fixtureCodeIn({ ...hullEverton, altIds: undefined })).toBeNull();
});

test("an Opta id in another form carries no FPL fixture code", () => {
  for (const opta of ["2645250", "g", "g2645250x", "t88"]) {
    expect(fixtureCodeIn({ ...hullEverton, altIds: { opta } })).toBeNull();
  }
});

test("every man named for Hull v Everton matches FPL's player with his opta_code, p + code", () => {
  const { codes, unmatched } = matchPlayers(hullEverton, codeByOpta);

  expect(unmatched).toEqual([]);
  expect(codes.size).toBe(40);
  expect(codes.get(FULL_STATS.coyle.pl)).toBe(FULL_STATS.coyle.code);
  for (const element of fpl.bootstrap.elements) expect(element.opta_code).toBe(`p${element.code}`);
});

test("a named man FPL does not list is reported with his name, not dropped", () => {
  const { codes, unmatched } = matchPlayers(hullEverton, codesByOpta(fplElementsWithout(FULL_STATS.coyle.code)));

  expect(unmatched).toEqual([{ plPlayerId: FULL_STATS.coyle.pl, name: "Lewie Coyle", opta: "p193278" }]);
  expect(codes.size).toBe(39);
});

test("a side not yet named has no men, and the other side's still match", () => {
  const halfNamed = { ...hullEverton, teamLists: [null, hullEverton.teamLists![1]] };

  expect(namedMen(halfNamed)).toHaveLength(20);
  expect(matchPlayers(halfNamed, codeByOpta).unmatched).toEqual([]);
});

test("a player FPL gives no opta_code is left out of the join", () => {
  const [first, ...rest] = fpl.bootstrap.elements;
  expect(codesByOpta([{ ...first, opta_code: null }, ...rest]).size).toBe(rest.length);
});

test("an opta_code FPL gives two players throws rather than match the wrong one", () => {
  const [first, second] = fpl.bootstrap.elements;
  expect(() => codesByOpta([first, { ...second, opta_code: first.opta_code }])).toThrow(
    `FPL gave opta_code ${first.opta_code} to two players`,
  );
});

/** Each man's made-up Sportmonks id, every man but `unlinked` linked. */
function linksBut(...unlinked: number[]): Map<number, number> {
  return new Map(fpl.bootstrap.elements.flatMap(({ code }) => (unlinked.includes(code) ? [] : [[code, MADE_UP_CODES + code] as const])));
}
const COYLE_LINKLESS = linksBut(FULL_STATS.coyle.code);

test("S20.34: with players on FPL's codes the bootstrap passes as it is, and no man is hidden", () => {
  const keyed = keyedPlayers(fpl.bootstrap, null);

  expect(keyed.bootstrap).toBe(fpl.bootstrap);
  expect(keyed.hiddenIds.size).toBe(0);
});

test("S20.34: on Sportmonks' ids a team sheet's men come out on theirs, and a man no link places is reported, never on FPL's code", () => {
  const { bootstrap, hiddenIds } = keyedPlayers(fpl.bootstrap, COYLE_LINKLESS);
  const { codes, unmatched } = matchPlayers(hullEverton, codesByOpta(bootstrap.elements));

  expect(codes.get(FULL_STATS.mcBurnie.pl)).toBe(MADE_UP_CODES + FULL_STATS.mcBurnie.code);
  expect(unmatched.map(({ plPlayerId }) => plPlayerId)).toEqual([FULL_STATS.coyle.pl]);
  expect([...codes.values()].every((code) => code > MADE_UP_CODES)).toBe(true);
  const coyleIds = fpl.bootstrap.elements.filter(({ code }) => code === FULL_STATS.coyle.code).map(({ id }) => id);
  expect(hiddenIds).toEqual(new Set(coyleIds));
});

test("S20.34: on Sportmonks' ids FPL's live stats come out on them, and a man no link places gives no line", () => {
  const { bootstrap, hiddenIds } = keyedPlayers(fpl.bootstrap, COYLE_LINKLESS);
  const lines = fplStatLines(fpl.live, bootstrap.elements, fpl.fixtures, hiddenIds);
  const unkeyed = fplStatLines(fpl.live, fpl.bootstrap.elements, fpl.fixtures);
  const codes = lines.map(({ playerCode }) => playerCode);

  expect(codes).not.toContain(MADE_UP_CODES + FULL_STATS.coyle.code);
  expect(codes).not.toContain(FULL_STATS.coyle.code);
  expect(codes).toContain(MADE_UP_CODES + FULL_STATS.mcBurnie.code);
  expect(lines).toHaveLength(unkeyed.filter(({ playerCode }) => playerCode !== FULL_STATS.coyle.code).length);
});

/** Each match's made-up Sportmonks id, every match but `unlinked` linked. */
function matchLinksBut(...unlinked: number[]): Map<number, number> {
  return new Map(fplCodes.flatMap((code) => (unlinked.includes(code) ? [] : [[code, MADE_UP_CODES + code] as const])));
}

test("S20.34: with matches on FPL's codes the fixtures pass as they are, and no match is hidden", () => {
  const keyed = keyedMatches(fpl.fixtures, null);

  expect(keyed.fixtures).toBe(fpl.fixtures);
  expect(keyed.hiddenIds.size).toBe(0);
  expect(fixtureCodeIn(hullEverton, null)).toBe(MATCH.hullEverton.code);
});

test("S20.34: on Sportmonks' ids FPL's and the Premier League's matches come out on theirs, and a match no link places stays out", () => {
  const links = matchLinksBut(MATCH.hullEverton.code);
  const { fixtures, hiddenIds } = keyedMatches(fpl.fixtures, links);

  expect(fixtures.map(({ code }) => code).sort()).toEqual(fplCodes.filter((code) => code !== MATCH.hullEverton.code).map((code) => MADE_UP_CODES + code).sort());
  expect(hiddenIds).toEqual(new Set(fpl.fixtures.filter(({ code }) => code === MATCH.hullEverton.code).map(({ id }) => id)));
  const other = pl.round.content.find((fixture) => fixtureCodeIn(fixture) !== MATCH.hullEverton.code)!;
  expect(fixtureCodeIn(other, links)).toBe(MADE_UP_CODES + fixtureCodeIn(other)!);
  expect(fixtureCodeIn(hullEverton, links)).toBeNull();
});

test("S20.34: on Sportmonks' ids FPL's live stats come out on the match's, and a match no link places gives no line", () => {
  const linesBut = (...unlinked: number[]) => {
    const { fixtures, hiddenIds } = keyedMatches(fpl.fixtures, matchLinksBut(...unlinked));
    return fplStatLines(fpl.live, fpl.bootstrap.elements, fixtures, new Set(), hiddenIds);
  };
  const unkeyed = fplStatLines(fpl.live, fpl.bootstrap.elements, fpl.fixtures);
  const otherMatch = fplCodes.find((code) => code !== MATCH.hullEverton.code)!;

  expect(linesBut(otherMatch)).toEqual(unkeyed.map((line) => ({ ...line, fixtureCode: MADE_UP_CODES + line.fixtureCode })));
  expect(unkeyed.length).toBeGreaterThan(0);
  expect(linesBut(MATCH.hullEverton.code)).toEqual(unkeyed.filter(({ fixtureCode }) => fixtureCode !== MATCH.hullEverton.code));
});

test("S20.34: on Sportmonks' ids a team sheet's slots and stat lines come out on the match's, and a match no link places throws", () => {
  const links = matchLinksBut();
  const keyed = MADE_UP_CODES + MATCH.hullEverton.code;

  expect(new Set(matchSlots(hullEverton, codeByOpta, { matchIds: links }).slots.map(({ fixtureCode }) => fixtureCode))).toEqual(new Set([keyed]));
  expect(new Set(plStatLines(hullEverton, hullEvertonReads(recordedGw6()), codeByOpta, links).lines.map(({ fixtureCode }) => fixtureCode))).toEqual(new Set([keyed]));
  expect(requireFixtureCode(hullEverton, links)).toBe(keyed);
  expect(() => requireFixtureCode(hullEverton, matchLinksBut(MATCH.hullEverton.code))).toThrow(
    `PL fixture ${MATCH.hullEverton.pl} is FPL's match ${MATCH.hullEverton.code}, which no link places on a Sportmonks id`,
  );
});

test("S20.34: with clubs on FPL's codes the bootstrap passes as it is", () => {
  const { bootstrap } = recordedFpl();
  expect(keyedClubs(bootstrap, null)).toBe(bootstrap);
});

test("S20.34: on Sportmonks' ids every club comes out on its link, and a club no link places throws", () => {
  const { bootstrap } = recordedFpl();
  const links = new Map(bootstrap.teams.map(({ code }) => [code, MADE_UP_CODES + code]));
  expect(keyedClubs(bootstrap, links).teams.map(({ code }) => code)).toEqual(bootstrap.teams.map(({ code }) => MADE_UP_CODES + code));

  const [first] = bootstrap.teams;
  links.delete(first.code);
  expect(() => keyedClubs(bootstrap, links)).toThrow(`FPL lists ${first.name} (club ${first.code}), which no link places on a Sportmonks id`);
});
