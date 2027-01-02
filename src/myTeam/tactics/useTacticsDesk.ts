import { useMemo } from "react";
import type { LeagueSummary } from "../../../convex/leagues/myLeagues";
import type { MyTeamSeam } from "../seam";
import { markedBy } from "./focusMarks";
import { benchedAt, type EditedLineup } from "./lineupEdits";
import type { OpenTactics } from "./seam";
import { useLineupEdits } from "./useLineupEdits";
import { useTacticsHand } from "./useTacticsHand";
import { leaveItWords } from "./words";

/** What both game modes' editors work with (./LineupEditor.tsx, classic/ClassicEditor.tsx): the
 *  squad and its matches and points, who is in hand, the lineup as each move leaves it, and the
 *  two moves alike in both. `opening` is the lineup it opens on, and `opened` the player whose panel
 *  the address opens. */
export function useTacticsDesk({ league, tactics, seam, opening, opened }: { league: LeagueSummary; tactics: OpenTactics; seam: MyTeamSeam; opening: EditedLineup; opened: number | undefined }) {
  const squad = useMemo(() => new Map(tactics.squad.map((member) => [member.playerId, member])), [tactics.squad]);
  // Matches and points, from the Squad tab's read.
  const teamSquad = seam.useTeamSquad(league.leagueId);
  const season = useMemo(() => (teamSquad === undefined ? undefined : new Map(teamSquad.players.map((row) => [row.playerId, row]))), [teamSquad]);
  // The player the address names has his panel open at first, unless he isn't in the squad.
  const hand = useTacticsHand(opened !== undefined && squad.has(opened) ? opened : null);
  const lastGameweek = seam.useLastGameweek(league.leagueId, hand.selectedPlayerId);
  const squadIds = useMemo(() => tactics.squad.map(({ playerId }) => playerId), [tactics.squad]);
  const nameOf = (playerId: number) => squad.get(playerId)!.name;
  const edits = useLineupEdits({ leagueId: league.leagueId, gameweek: tactics.gameweek, opening, lineupEdit: tactics.lineupEdit, squadIds, nameOf, changes: seam.useLineupChanges(), onShown: hand.putDown });

  /** Any move that changes the lineup, which Undo can take back; it puts down the player in hand. */
  const change = (next: EditedLineup, moved: number, focus: readonly string[] = [markedBy("player", moved)]) => {
    hand.putDown();
    edits.edit(next);
    hand.focusOn(focus);
  };
  /** Up, down, or a drop on a bench row: the player at that place in the bench order. Up or Down
   *  keeps the focus on the button pressed. */
  const toBenchAt = (playerId: number, index: number, pressed?: "up" | "down") => {
    const other = pressed === "up" ? "down" : "up";
    const focus = pressed && [markedBy(`bench-${pressed}`, playerId), markedBy(`bench-${other}`, playerId), markedBy("player", playerId)];
    change(benchedAt(edits.draft, playerId, index), playerId, focus || undefined);
  };
  const awayMode = seam.useMyAutoTeam(league.leagueId);
  return {
    squad,
    season,
    /** The gameweek the points column names: null before any has begun, undefined while it loads. */
    pointsGameweek: teamSquad?.lastGameweek,
    /** The selected player's last gameweek. */
    lastGameweek,
    /** What happens if he does nothing before the deadline (spec/05 `S05.91`); null while Away mode is
     *  on, which picks the team itself, or loads. */
    leaveIt: awayMode?.on === false ? leaveItWords(tactics.gameweek) : null,
    hand,
    edits,
    change,
    toBenchAt,
    picked: hand.pickedPlayerId === null ? null : (squad.get(hand.pickedPlayerId) ?? null),
    selected: hand.selectedPlayerId === null ? undefined : squad.get(hand.selectedPlayerId),
    nameOf,
  };
}
