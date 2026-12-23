// Positions from Sportmonks' lineups (#1419, spec/06 `S06.2`-`S06.4`): where each starter lined
// up in a played match, and what Sportmonks' own label for a player means. A start is placed by
// its side's formation and the man's `formation_field`, or else his detailed position in it
// (`startPosition` in positionTables.ts). Pure: the same match always gives the same starts.

import { positionsFromStarts, type HeldPosition, type Start } from "../../positions/positions";
import { labelPositions } from "../../positions/positionTables";
import { kickoffOf } from "./sportmonks";
import { LINEUP_STARTER } from "./sportmonksIds";
import { knownMen } from "./sportmonksMatch";
import { SPORTMONKS, type RawFixture, type RawPlayer } from "./sportmonksRaw";

/** Sportmonks' label for a squad man: his detailed position, or else his broad one; null with neither. */
export function labelOf(player: RawPlayer): string | null {
  return player.detailedposition?.name ?? player.position?.name ?? null;
}

/** A formation field, "row:column" counted from 1 with the keeper's row first, as a line and a
 *  place counted from 0 (`placePosition`); null for one in another form. The two sides' columns can run opposite ways
 *  (`placesOf`, sportmonksTeamSheets.ts), but every row of `FORMATION_PLACES` reads the same from
 *  either flank, so which flank Sportmonks counts its columns from places no one differently. */
export function fieldPlace(field: string): { line: number; place: number } | null {
  const parts = /^(\d+):(\d+)$/.exec(field);
  return parts && { line: Number(parts[1]) - 1, place: Number(parts[2]) - 1 };
}

/** `fieldPlace` for a match whose places are what is read, so one in another form throws. */
export function lineAndPlace(field: string, fixtureId: number): { line: number; place: number } {
  const at = fieldPlace(field);
  if (at === null) throw new Error(`${SPORTMONKS} sent formation field ${JSON.stringify(field)} in match ${fixtureId}`);
  return at;
}

/** A played match's starts, each under the starter's Sportmonks id: a substitute's appearance is
 *  never a start. A side Sportmonks sent no formation for has its men's starts with none. */
export function matchStarts(match: RawFixture): { playerCode: number; start: Start }[] {
  const kickoff = kickoffOf(match);
  if (kickoff === null) throw new Error(`${SPORTMONKS} sent played match ${match.id} with no kickoff`);
  const formations = new Map((match.formations ?? []).map((side) => [side.participant_id, side.formation]));
  return knownMen(match)
    .filter((man) => man.type_id === LINEUP_STARTER)
    .map((man) => {
      const formation = formations.get(man.team_id) ?? null;
      const drawn = man.formation_field === null ? { line: null, place: null } : lineAndPlace(man.formation_field, match.id);
      const detailedPosition = man.detailedposition?.name ?? null;
      return { playerCode: man.player_id, start: { fixtureCode: match.id, kickoff, formation, ...drawn, detailedPosition } };
    });
}

export interface SportmonksPositions {
  /** Each unconfirmed (spec/06): from starts until the admin approves them, from his label until
   *  he confirms it. */
  positions: HeldPosition[];
  /** Formations in his window that `FORMATION_PLACES` does not know. */
  unknownFormations: string[];
  /** His label, when `labelPositions` does not know it. */
  unknownLabel: string | null;
}

/** His positions as Sportmonks alone has them, whatever the admin has said or approved (the site's
 *  are `positionsFrom`, playerPositions.ts): those his newest starts give him (positions.ts's window and count), or, with
 *  none, those Sportmonks' label for him gives (spec/06 `S06.4`: a new signing, or too few starts). */
export function sportmonksPositionsOf(starts: Start[], label: string | null): SportmonksPositions {
  const fromStarts = positionsFromStarts(starts);
  const fromLabel = label === null ? [] : labelPositions(label);
  const [source, positions] = fromStarts.positions.length > 0 ? (["starts", fromStarts.positions] as const) : (["label", fromLabel ?? []] as const);
  return {
    positions: positions.map((position) => ({ position, source, confirmed: false, flaggedElsewhere: null })),
    unknownFormations: fromStarts.unknownFormations,
    unknownLabel: fromLabel === null ? label : null,
  };
}
