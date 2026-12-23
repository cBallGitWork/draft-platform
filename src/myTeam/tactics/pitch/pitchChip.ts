// What a starter's chip on the pitch carries (spec/05 What the pitch shows; #845): one read, so
// the pitch draws from it and tests can poke it. His slot's position picks the area's colour, the
// role he plays gives its short name, never its code (#2649), and his stars for it, and his club's
// matches in the gameweek being picked are his opponents: two in a double gameweek, none in a
// blank one.
//
// The opponents are read from the Squad tab's schedule (squadSchedule.ts), which holds every match
// of the gameweeks from the one being picked for, those with no kickoff time too. It leaves out a
// gameweek the league doesn't play.

import { positionOfSlot, slotLabelOf, type Cell, type SlotLabel, type SlotPosition } from "../../../../convex/lineup/pitch";
import { roleIn } from "../../../../convex/lineup/roles";
import { starsIn } from "../../../../convex/stars/bestRole";
import type { Stars } from "../../../../convex/stars/starsShape";
import type { SquadRow } from "../../../../convex/squads/teamSquad";
import type { SquadMember } from "../lineupEdits";

export type Opponent = SquadRow["schedule"][number];

export interface PitchChip {
  /** The position his slot stands for, whose area colours the chip. */
  position: SlotPosition;
  /** His name plate's label: SS for the support-striker role, else the position (spec/06 `S06.10`). */
  slotLabel: SlotLabel;
  /** The role's short name ("No. 10"), and its full name for the hover and screen readers. */
  shortName: string;
  roleName: string;
  stars: Stars;
  /** His club's matches in this gameweek, soonest first, any with no kickoff time last; undefined while they load. */
  opponents: readonly Opponent[] | undefined;
}

/** A starter's chip: `cell` and `role` are where he stands and the role he was given, `season` his
 *  row on the Squad tab's read (undefined while it loads, null where it holds none), `gameweek` the
 *  one his lineup is being picked for. */
export function pitchChipOf({
  cell,
  role,
  player,
  season,
  gameweek,
}: {
  cell: Cell;
  role: string | undefined;
  player: Pick<SquadMember, "stars">;
  season: Pick<SquadRow, "schedule"> | null | undefined;
  gameweek: number;
}): PitchChip {
  const played = roleIn(cell, role);
  return {
    position: positionOfSlot(cell),
    slotLabel: slotLabelOf(cell, played.key),
    shortName: played.shortName,
    roleName: played.name,
    stars: starsIn(cell, played.key, player.stars),
    opponents: season === undefined ? undefined : (season?.schedule ?? []).filter((match) => match.gameweek === gameweek),
  };
}
