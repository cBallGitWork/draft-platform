// How the two feeds name the same match and the same man. The Premier League keys both on its own
// ids and carries Opta's alongside (`altIds.opta`); FPL carries Opta's too, so Opta's is the join:
// a fixture's is "g" + FPL's fixture `code`, and a player's is FPL's `opta_code` (checked in
// docs/pl-match-stats.md). Only FPL's season-stable codes come out, never its per-season ids, and a
// man's comes out as his Sportmonks id once players are keyed on them (`keyedPlayers`), a club's
// once clubs are (`keyedClubs`), a match's once matches are (`keyedMatches`, `fixtureCodeIn`). A man
// who matches no one is reported to the caller, never dropped.

import type { RawBootstrap, RawFixture } from "./fpl/fpl";
import type { RawPlFixture, RawPlSquadPlayer } from "./premierLeague/premierLeague";

/** FPL's bootstrap with each man on the key players are on (S20.34). `sportmonksIds`, each FPL
 *  code's Sportmonks id through the link, is null while players are on FPL's codes, and the
 *  bootstrap passes as it is. Otherwise each man comes out on his Sportmonks id, so nothing past the
 *  seam sees an FPL code, and a man no link places (a deadline-day signing) is left out, hidden until
 *  the admin links him (S20.35; Craig, 12 Nov 2026, on #1423), his per-season id in `hiddenIds`. */
export function keyedPlayers<Bootstrap extends Pick<RawBootstrap, "elements">>(
  bootstrap: Bootstrap,
  sportmonksIds: ReadonlyMap<number, number> | null,
): { bootstrap: Bootstrap; hiddenIds: Set<number> } {
  const hiddenIds = new Set<number>();
  if (sportmonksIds === null) return { bootstrap, hiddenIds };
  const elements = bootstrap.elements.flatMap((element) => {
    const code = sportmonksIds.get(element.code);
    if (code === undefined) hiddenIds.add(element.id);
    return code === undefined ? [] : [{ ...element, code }];
  });
  return { bootstrap: { ...bootstrap, elements }, hiddenIds };
}

/** FPL's bootstrap with each club on the key clubs are on (S20.34). `sportmonksIds`, each FPL club
 *  code's Sportmonks id through the link, is null while clubs are on FPL's codes, and the bootstrap
 *  passes as it is. Otherwise each club comes out on its Sportmonks id, and with it every player's
 *  club and every match's sides (`mapFpl`), so nothing past the seam sees an FPL club code. The
 *  switch waits for every club's link (Craig, 12 Nov 2026, on #1423: "Wait for every link"), so a
 *  club no link places throws rather than file its players and matches under no club. */
export function keyedClubs<Bootstrap extends Pick<RawBootstrap, "teams">>(bootstrap: Bootstrap, sportmonksIds: ReadonlyMap<number, number> | null): Bootstrap {
  if (sportmonksIds === null) return bootstrap;
  const teams = bootstrap.teams.map((team) => {
    const code = sportmonksIds.get(team.code);
    if (code === undefined) throw new Error(`FPL lists ${team.name} (club ${team.code}), which no link places on a Sportmonks id`);
    return { ...team, code };
  });
  return { ...bootstrap, teams };
}

/** A man a team sheet names whom FPL does not list (a new signing FPL has not added, say). */
export interface UnmatchedPlayer {
  plPlayerId: number;
  name: string;
  opta: string | null;
}

/** Each FPL fixture code's Sportmonks id through the link, or null while matches are on FPL's codes. */
export type MatchIds = ReadonlyMap<number, number> | null;

/** FPL's fixtures with each match on the key matches are on (S20.34): as they are while `matchIds`
 *  is null, otherwise each on its Sportmonks id, and a match no link places left out, as an unlinked
 *  signing is (`keyedPlayers`), its per-season id in `hiddenIds`. */
export function keyedMatches(fixtures: RawFixture[], matchIds: MatchIds): { fixtures: RawFixture[]; hiddenIds: Set<number> } {
  const hiddenIds = new Set<number>();
  if (matchIds === null) return { fixtures, hiddenIds };
  const keyed = fixtures.flatMap((fixture) => {
    const code = matchIds.get(fixture.code);
    if (code === undefined) hiddenIds.add(fixture.id);
    return code === undefined ? [] : [{ ...fixture, code }];
  });
  return { fixtures: keyed, hiddenIds };
}

/** A Premier League fixture's key: FPL's fixture code inside its `altIds.opta`, or that code's
 *  Sportmonks id once matches are on them (`matchIds`). Null when it carries none (a read without
 *  `altIds=true`), carries it in another form, or no link places it. */
export function fixtureCodeIn(fixture: RawPlFixture, matchIds: MatchIds = null): number | null {
  const found = /^g(\d+)$/.exec(fixture.altIds?.opta ?? "");
  if (found === null) return null;
  const code = Number(found[1]);
  return matchIds === null ? code : (matchIds.get(code) ?? null);
}

/** FPL's `opta_code` → `code`, for every player that has one. A code given to two players is a
 *  changed payload: it throws rather than match a man to the wrong player. */
export function codesByOpta(elements: RawBootstrap["elements"]): Map<string, number> {
  const codes = new Map<string, number>();
  for (const element of elements) {
    if (element.opta_code === null) continue;
    if (codes.has(element.opta_code)) throw new Error(`FPL gave opta_code ${element.opta_code} to two players`);
    codes.set(element.opta_code, element.code);
  }
  return codes;
}

/** Every man either side named, starters then substitutes; a side not yet named adds no one. */
export function namedMen(fixture: RawPlFixture): RawPlSquadPlayer[] {
  return (fixture.teamLists ?? []).flatMap((list) => (list === null ? [] : [...list.lineup, ...list.substitutes]));
}

/** Each named man's key (`keyedPlayers`), by the Premier League's player id. */
export function matchPlayers(
  fixture: RawPlFixture,
  codeByOpta: ReadonlyMap<string, number>,
): { codes: Map<number, number>; unmatched: UnmatchedPlayer[] } {
  const codes = new Map<number, number>();
  const unmatched: UnmatchedPlayer[] = [];
  for (const man of namedMen(fixture)) {
    const opta = man.altIds?.opta ?? null;
    const code = opta === null ? undefined : codeByOpta.get(opta);
    if (code !== undefined) codes.set(man.id, code);
    else unmatched.push({ plPlayerId: man.id, name: man.name.display, opta });
  }
  return { codes, unmatched };
}
