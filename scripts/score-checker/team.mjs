// One team's gameweek: its auto-subs (spec/05, Auto-subs; spec/22, The lineup) and its total,
// importing nothing of the site's (values.mjs says why).

import { byLineupOrder, canPlay, firstRoleAt, freeSlotsNear, KEEPER_AREA, mayFillIn, onlyFillsIn, rolesHeTakes, takesRole } from "./pitch.mjs";
import { inTenths, matchPoints, outOfPositionPoints } from "./points.mjs";
import { AREA_OF_LINE, STAT } from "./values.mjs";

const BEST_MATCH = "bestMatch";
const LINE_OF_AREA = { ...Object.fromEntries(Object.entries(AREA_OF_LINE).map(([line, area]) => [area, line])), defensiveMidfield: "CM" };

/** How many men each limit is broken by. */
function shortfalls(names, limits) {
  return Object.entries(limits).map(([name, { minimum, maximum }]) => {
    const count = names.filter((each) => each === name).length;
    return Math.max(minimum - count, count - maximum, 0);
  });
}
/** Whether a sub breaks no limit. A lineup saved before the league changed its limits may break one
 *  already: he may not make it worse. */
function allowed(before, after, limits) {
  const was = shortfalls(before, limits);
  return shortfalls(after, limits).every((short, index) => short <= was[index]);
}

/** Of `roles`, each `{ slot, role }`, the one he has most stars for: a tie goes to the first. A role
 *  he has no stars for comes after any he has. */
function bestStarRole(roles, stars) {
  const starsFor = ({ slot, role }) => {
    const held = stars?.find((each) => each.area === slot.area && each.role === role)?.stars;
    return typeof held === "number" ? held : -1;
  };
  return roles.reduce((best, each) => (best === undefined || starsFor(each) > starsFor(best) ? each : best), undefined);
}

/** Whether he holds a position and none of his plays the slot (S06.20). */
const isOutOfPosition = (positions = [], slot) => positions.length > 0 && !canPlay(positions, slot, true);

/**
 * Who plays: each slot with the man in it at the end, `null` where nobody could come on.
 *
 * `slots` are the lineup's, in its order, `{ area, lane, playerCode, role? }`; `bench` the bench in the
 * manager's order; `men` each squad player's `{ positions, line? }` at the deadline, so a man missing
 * from it has left, and `leftLines` has the line of each who did, where a classic league's is known; `played` whether a man got on the pitch; `stars` each bench man's stars by role at the
 * deadline; `limits` the league's by area, or by line with `classic`; `outOfPosition` whether the
 * gameweek's deadline passed with men allowed out of position (S06.20, S06.23).
 */
export function afterAutoSubs({ slots, bench, men, played, stars, limits, classic = false, leftLines = new Map(), outOfPosition = false }) {
  const canCount = (code) => {
    const man = men.get(code);
    return man !== undefined && played(code) && (classic ? Boolean(man.line) : man.positions.length > 0);
  };
  const eleven = slots.map((slot) => ({
    slot: { area: slot.area, lane: slot.lane },
    // A man out of position takes no role, so none waits there for his sub (S06.20).
    role: outOfPosition && isOutOfPosition(men.get(slot.playerCode)?.positions, slot) ? null : (slot.role ?? firstRoleAt(slot)),
    playerCode: canCount(slot.playerCode) ? slot.playerCode : null,
    // In classic a man may stand in another line's slot, so the slot says his line only when nothing else does.
    line: men.get(slot.playerCode)?.line ?? leftLines.get(slot.playerCode) ?? LINE_OF_AREA[slot.area],
    cameOn: false,
  }));
  const waiting = bench.filter(canCount);
  // One at a time in the lineup's order, the keeper's first (S05.52).
  const empty = eleven.filter(({ playerCode }) => playerCode === null).sort((one, other) => byLineupOrder(one.slot, other.slot));

  for (const place of empty) {
    const others = eleven.filter((each) => each !== place);
    const on = classic ? classicSub(place, others) : (sameSlotSub(place, others) ?? ownAreaSub(place, others) ?? outOfPositionSub(place));
    if (!on) continue;
    waiting.splice(waiting.indexOf(on.playerCode), 1);
    Object.assign(place, on, { cameOn: true });
  }
  return eleven;

  function classicSub(place, others) {
    const rest = others.map(({ line }) => line);
    const playerCode = waiting.find((code) => allowed([...rest, place.line], [...rest, men.get(code).line], limits));
    return playerCode === undefined ? null : { playerCode, line: men.get(playerCode).line };
  }

  /** Into the empty slot, on its role, or on his best there when it's one he can't play (S05.29). */
  function sameSlotSub({ slot, role }, others) {
    const playerCode = waiting.find((code) => canPlay(men.get(code).positions, slot, outOfPosition));
    if (playerCode === undefined) return null;
    const { positions } = men.get(playerCode);
    if (role !== null && takesRole(positions, role)) return { playerCode };
    return { playerCode, role: bestStarRole(rolesIn(slot, positions, others), stars.get(playerCode)).role };
  }

  /** In his own area, on the role he has most stars for there, the formation changing with him. A
   *  keeper comes on only for a keeper, and only a keeper for him (S05.5). A man who plays several areas
   *  takes the free spot nearest the empty one, as the site does: spec/05 doesn't say which. His own
   *  areas come before one he only fills in (S06.23). */
  function ownAreaSub({ slot }, others) {
    if (slot.area === KEEPER_AREA) return null;
    const taken = others.map((each) => each.slot);
    const rest = taken.map(({ area }) => area);
    const free = freeSlotsNear(slot, taken).filter(({ area }) => allowed([...rest, slot.area], [...rest, area], limits));
    for (const playerCode of waiting) {
      const { positions } = men.get(playerCode);
      const his = free.filter((each) => canPlay(positions, each, outOfPosition));
      const nearest = his.find((each) => !onlyFillsIn(positions, each, outOfPosition)) ?? his[0];
      if (nearest) return { playerCode, ...bestStarRole(rolesIn(nearest, positions, others), stars.get(playerCode)) };
    }
    return null;
  }

  /** Out of position in the empty slot, with no role, rather than leave it empty (S05.103). */
  function outOfPositionSub({ slot }) {
    const playerCode = outOfPosition ? waiting.find((code) => mayFillIn(men.get(code).positions, slot)) : undefined;
    return playerCode === undefined ? null : { playerCode, role: null };
  }

  function rolesIn(slot, positions, others) {
    return rolesHeTakes(positions, slot, others.map((each) => each.slot)).map((role) => ({ slot, role }));
  }
}

/** Both matches of a double count, or only his better one (spec/03), one he sat out being 0. */
const gameweekPoints = (matches, rule) =>
  matches.length === 0 ? 0 : rule === BEST_MATCH ? Math.max(...matches) : inTenths(matches.reduce((sum, points) => sum + points, 0));

/**
 * The team's gameweek: its total, and each man's points on the way to it.
 *
 * `team` is what `afterAutoSubs` takes, less `played`, with `instructions` (the two keys it picked)
 * and `backLine`; `records` each man's matches that weren't called off, `{ fixtureCode, played, started, stats }`;
 * `overrides` the commissioner's points for a man's match, by `fixtureCode/playerCode`; `teamOverride` his
 * total for the team.
 */
export function teamGameweek({ team, records, set, doubleGameweek, overrides = new Map(), teamOverride }) {
  const recordsOf = (code) => records.get(code) ?? [];
  const played = (code) => recordsOf(code).some((record) => record.played === true && record.stats[STAT.minutes] > 0);
  const men = afterAutoSubs({ ...team, played }).map((place) => {
    if (place.playerCode === null) return { ...place, points: 0 };
    const slot = team.classic ? { area: AREA_OF_LINE[place.line], lane: "centre" } : place.slot;
    const how = team.classic ? { slot } : { slot, role: place.role, instructions: team.instructions, backLine: team.backLine };
    const { positions } = team.men.get(place.playerCode);
    const strays = !team.classic && team.outOfPosition && isOutOfPosition(positions, slot);
    const matches = recordsOf(place.playerCode).map((record) => {
      const override = overrides.get(`${record.fixtureCode}/${place.playerCode}`);
      if (override !== undefined) return override;
      if (record.played !== true) return 0;
      return strays ? outOfPositionPoints(record, set, positions) : matchPoints(record, set, how);
    });
    return { ...place, points: gameweekPoints(matches, doubleGameweek) };
  });
  const scored = inTenths(men.reduce((sum, { points }) => sum + points, 0));
  return { total: teamOverride ?? scored, scored, men };
}
