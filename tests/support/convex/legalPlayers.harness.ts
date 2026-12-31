import { whyNotLegal, type DraftPlayer } from "../../../convex/draft/legalPlayers";
import { areasOf } from "../../../convex/lineup/pitch";
import { POSITIONS, type Position } from "../../../convex/positions/positionTables";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";

// Players and squad rules for the tests of which players a team may draft (convex/draft/legalPlayers.ts).

export const ARSENAL = 3;
export const CHELSEA = 8;
export const LIVERPOOL = 14;

/** A player at this club with these positions, filling the areas they play. */
export const player = (clubCode: number, ...positions: Position[]): DraftPlayer => ({ clubCode, areas: areasOf(positions), positions });
export const KEEPER = player(ARSENAL, "GK");
export const CENTRE_BACK = player(ARSENAL, "CB");
export const CENTRE_MID = player(ARSENAL, "CM");
export const STRIKER = player(ARSENAL, "ST");
export const WING_BACK = player(ARSENAL, "WB");

/** Undrafted players enough for any finish: every kind, at twenty clubs. */
export const PLENTY: DraftPlayer[] = Array.from({ length: 20 }, (_, club) => POSITIONS.map((position) => player(club + 1, position))).flat();

/** Whether the team may pick a player: `whyNotLegal` has no reason against him. */
export const mayPick =
  (...team: Parameters<typeof whyNotLegal>) =>
  (one: DraftPlayer): boolean =>
    whyNotLegal(...team)(one) === null;

/** Squad rules of fifteen, with no minimums and no club maximum unless `change` sets them. */
export const squadRules = (change: Partial<LeagueRules["squad"]>): LeagueRules["squad"] => ({
  size: { minimum: 15, maximum: 15 },
  minimumByArea: null,
  maxPerClub: null,
  ...change,
});
