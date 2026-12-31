import type { RoleStars } from "../shared/starsShape";
import { autoSubs, type GameweekPlay } from "./autoSubs";
import { standingProblems } from "./standing";
import { firstLineup, withDroppedRoles, type FirstLineup, type FirstLineupRules } from "./firstLineup";
import { namedCodes, type Lineup, type LineupProblem, type Placement, type PlayerPositions, type RulesInMode } from "./lineup";
import { classicGapsFilled, onlyEmptySlots } from "./emptySlots";
import type { HeldLineup } from "./lineups";
import { heldCell } from "./pitch";

// The auto team's pure lineup step (spec/09, The auto team): the lineup it sets for one team at a
// deadline, worked out from what was saved, who is out and the squad. The deadline job that reads
// and writes around it is autoTeam.ts.

/** The auto team's lineup, with the slots still empty for who left the squad. */
export type AutoTeamLineup = FirstLineup & Pick<HeldLineup, "vacated">;

/** The auto team's lineup for the gameweek: `held` with each starter who is out, and each slot
 *  `vacated` by one who left the squad, filled as auto-subs fill them, a slot no one fits left
 *  empty; only when the lineup as saved couldn't stand either, and the subs don't make it, the
 *  squad's first lineup with anyone out kept on the bench. Pure. */
export function autoTeamLineup(
  held: Pick<HeldLineup, "starters" | "bench" | "vacated">,
  positions: PlayerPositions,
  isOut: (playerCode: number) => boolean,
  rules: FirstLineupRules,
  ratingsOf: (playerCode: number) => readonly RoleStars[],
): AutoTeamLineup {
  const squad = namedCodes(held);
  const plays = new Map<number, GameweekPlay>(squad.map((playerCode) => [playerCode, isOut(playerCode) ? "didNotPlay" : "played"]));
  const { lineup: afterSubs, unfilled } = autoSubs(held, positions, plays, rules, held.vacated, ratingsOf);
  const vacated = held.vacated.filter(({ playerCode }) => unfilled.includes(playerCode));
  // In a classic league, a man who isn't out and fits goes into a slot the subs left empty (`S22.30`).
  const filling = classicGapsFilled(withGaps({ ...afterSubs, vacated, bench: afterSubs.bench.filter((code) => !isOut(code)) }), positions, rules);
  const subbed = { starters: [...afterSubs.starters, ...filling], bench: afterSubs.bench.filter((code) => !filling.some((each) => each.playerCode === code)) };
  const kept = { starters: subbed.starters.map(onThePitch), bench: [...subbed.bench], vacated };
  const saved = problemsAsSaved(held, positions, rules);
  // A slot no bench player can fill is left empty, as auto-subs leave it, and the rest of the
  // lineup stays (spec/05, Auto-subs; Craig, 12 Nov 2026, on #1437: "Leave the slot empty").
  if (saved.length === 0 || standingProblems(subbed, positions, rules).length === 0) return kept;
  const outs = new Set(squad.filter(isOut));
  const picked = firstLineup(squad, positions, rules, outs);
  // With only a slot already empty against it, it stood: picked again only to field more men.
  if (onlyEmptySlots(saved) && picked.starters.length <= kept.starters.length) return kept;
  return { ...withDroppedRoles(picked, ratingsOf, positions, held.starters), vacated: [] };
}

/** `held` with each slot `vacated` by one who left among its starters, as still held. */
export const withGaps = ({ starters, bench, vacated }: Lineup & Pick<HeldLineup, "vacated">): Lineup => ({ starters: [...starters, ...vacated], bench });

/** What keeps the lineup as saved from standing, each who left the squad back in the slot he left,
 *  as auto-subs weigh it: with nothing, only a gap no bench player fits keeps it from standing now. */
function problemsAsSaved(held: Pick<HeldLineup, "starters" | "bench" | "vacated">, positions: PlayerPositions, rules: RulesInMode): LineupProblem[] {
  const asSaved = { starters: [...held.starters, ...held.vacated], bench: held.bench };
  const weighed: PlayerPositions = new Map([...positions, ...held.vacated.map(({ playerCode }) => [playerCode, []] as const)]);
  return standingProblems(asSaved, weighed, rules);
}

/** A starter auto-subs placed: every cell they hand back is on the pitch (lineupProblems refused
 *  any other before a sub). One left in place keeps the line he was set on (`S22.6`). */
const onThePitch = ({ playerCode, area, lane, role, line }: Placement) => ({
  playerCode,
  ...heldCell({ area, lane }),
  ...(role === undefined ? {} : { role }),
  ...(line === undefined ? {} : { line }),
});

/** Whether two lineups field the same starters in the same cells and roles, and the same bench. */
export const sameLineup = (one: FirstLineup, other: Pick<HeldLineup, "starters" | "bench">) =>
  JSON.stringify([one.starters.map(onThePitch), one.bench]) === JSON.stringify([other.starters.map(onThePitch), other.bench]);
