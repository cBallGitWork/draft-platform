import { useMemo } from "react";
import { LINE_NAMES } from "../../../../convex/shared/lineNames";
import type { LeagueSummary } from "../../../../convex/leagues/myLeagues";
import { unheldNoticeWords } from "../../../shared/words";
import { Notice, Panel, Status } from "../../../ui/Panel";
import { PITCH_ROOM_STYLE } from "../../../ui/pitch/pitchMarkings";
import { LineChip } from "../../../ui/PositionChip";
import type { MyTeamSeam } from "../../seam";
import { markedBy } from "../focusMarks";
import { benchedAt, openingLineup, starts, type EditedLineup } from "../lineupEdits";
import type { OpenTactics } from "../seam";
import { ToolbarAlert, UndoButton } from "../TacticsControls";
import { useLineupEdits } from "../useLineupEdits";
import { useTacticsHand } from "../useTacticsHand";
import { joinedBenchWords, pickHintWords, pitchTitle, SELECTION_TITLE } from "../words";
import { broughtOn, canComeOn, classicReach, classicSwapped, lineCounts, linesIn, swapOf, swapRefusal, type ClassicRules, type LineLimits } from "./classicMoves";
import { ClassicPitch, type ClassicMoving } from "./ClassicPitch";
import { ClassicPlayerPanel } from "./ClassicPlayerPanel";
import { ClassicSelection } from "./ClassicSelection";
import { classicAlerts } from "./classicStanding";
import { classicMovingHintWords, classicRefusalWords, classicToolbarLabel, limitWords, positionsStripLabel } from "./words";

/** With nobody in hand, nobody is lit. */
const NOBODY: ReadonlySet<number> = new Set();

/** A classic league's lineup on the Tactics tab (spec/22, The lineup; the approved classic Tactics
 *  pictures): each position's count against its limits in the strip under the tabs, the pitch, the
 *  Selection table, and the player tapped. No formations, roles or instructions (S22.8): any eleven
 *  inside the limits stand. Each move saves itself and Undo takes it back, as in every league. */
export function ClassicEditor({
  league,
  tactics,
  lineLimits,
  seam,
  opened,
}: {
  league: LeagueSummary;
  tactics: OpenTactics;
  lineLimits: LineLimits;
  seam: MyTeamSeam;
  opened: number | undefined;
}) {
  const squad = useMemo(() => new Map(tactics.squad.map((member) => [member.playerCode, member])), [tactics.squad]);
  // Classic has no formation or instructions, so its lineup is saved with neither.
  const opening = useMemo(() => openingLineup({ lineup: tactics.lineup, classicFormations: [] }), [tactics.lineup]);
  const teamSquad = seam.useTeamSquad(league.leagueId);
  const season = useMemo(() => (teamSquad === undefined ? undefined : new Map(teamSquad.players.map((row) => [row.code, row]))), [teamSquad]);
  const hand = useTacticsHand(opened !== undefined && squad.has(opened) ? opened : null);
  const { pickedCode, selectedCode } = hand;
  const squadCodes = useMemo(() => tactics.squad.map(({ playerCode }) => playerCode), [tactics.squad]);
  const edits = useLineupEdits({ leagueId: league.leagueId, gameweek: tactics.gameweek, opening, lineupEdit: tactics.lineupEdit, squadCodes, changes: seam.useLineupChanges(), onShown: hand.putDown });
  const { draft } = edits;
  const rules: ClassicRules = useMemo(() => ({ lineLimits, lineOf: linesIn(squad) }), [lineLimits, squad]);
  const nameOf = (playerCode: number) => squad.get(playerCode)!.name;
  const picked = pickedCode === null ? null : (squad.get(pickedCode) ?? null);

  /** Any move that changes the lineup, which Undo can take back; it puts down the player in hand. */
  const change = (next: EditedLineup, moved: number, focus: readonly string[] = [markedBy("player", moved)]) => {
    hand.putDown();
    edits.edit(next);
    hand.focusOn(focus);
  };
  const moving: ClassicMoving = {
    picked,
    pickedOnBench: picked !== null && !starts(draft, picked.playerCode),
    reach: picked === null ? NOBODY : classicReach(draft, picked.playerCode, rules),
    comesOn: picked !== null && canComeOn(draft, picked.playerCode, rules),
    selected: selectedCode,
    onSelect: hand.tap,
    onGrab: hand.pickUp,
    onSwap: (other) => {
      const swap = picked === null ? null : swapOf(draft, picked.playerCode, other);
      if (picked === null || swap === null) return;
      const refusal = swapRefusal(draft, swap, rules);
      if (refusal === null) return change(classicSwapped(draft, swap), picked.playerCode);
      edits.refuse(classicRefusalWords(refusal, nameOf(swap.on), nameOf(swap.off)));
      // He stays in hand after a refusal, so the ones he can swap with stay lit (the approved picture).
      hand.pickUp(picked.playerCode);
    },
    onBringOn: () => {
      const next = picked === null ? null : broughtOn(draft, picked.playerCode);
      if (picked !== null && next !== null) change(next, picked.playerCode);
    },
    onDragEnd: hand.putDown,
  };
  /** Up, down, or a drop on a bench row: the player at that place in the auto-sub order. Up or Down
   *  keeps the focus on the button pressed. */
  const toBenchAt = (playerCode: number, index: number, pressed?: "up" | "down") => {
    const other = pressed === "up" ? "down" : "up";
    const focus = pressed && [markedBy(`bench-${pressed}`, playerCode), markedBy(`bench-${other}`, playerCode), markedBy("player", playerCode)];
    change(benchedAt(draft, playerCode, index), playerCode, focus || undefined);
  };

  const counts = lineCounts(draft, rules);
  const { standing, problem } = classicAlerts(draft, squad, tactics, lineLimits, edits.problem);
  const selected = selectedCode === null ? undefined : squad.get(selectedCode);
  const benchIndex = selectedCode === null ? -1 : draft.bench.indexOf(selectedCode);
  const joined = tactics.lineup.joinedBench;
  return (
    <div ref={hand.root} className="mt-2 flex flex-col gap-2">
      <div role="toolbar" aria-label={classicToolbarLabel} className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-panel px-3 py-2">
        <span className="text-soft">{positionsStripLabel}</span>
        <ul aria-label={positionsStripLabel} className="flex flex-wrap gap-px">
          {LINE_NAMES.map((line) => {
            const { starterCount, above, below } = counts[line];
            return (
              <li key={line} className="flex min-h-8 items-center gap-1.5 bg-name-plate px-2.5">
                <LineChip line={line} />
                <span className={`text-lead font-bold ${above + below > 0 ? "text-event" : ""}`}>{starterCount}</span>
                <span className="text-muted">{limitWords(lineLimits[line])}</span>
              </li>
            );
          })}
        </ul>
        <ToolbarAlert problem={problem} standing={standing} />
        <span className="ml-auto">
          <UndoButton canUndo={edits.canUndo} onUndo={edits.undo} />
        </span>
      </div>
      {joined.length > 0 && <Notice>{joinedBenchWords(joined.map(nameOf))}</Notice>}
      {tactics.squad.some((member) => member.unheld) && <Notice>{unheldNoticeWords}</Notice>}
      <div style={PITCH_ROOM_STYLE} className="pitch-room flex flex-wrap items-start gap-2">
        <Panel title={pitchTitle(null)} aside={<Status words={edits.saved} className="text-soft" />} className="min-w-0 basis-pitch-panel">
          <p role="status" className="sr-only">
            {picked === null ? pickHintWords : classicMovingHintWords(picked.name, picked.line ?? null)}
          </p>
          <div className="p-2">
            <ClassicPitch draft={draft} squad={squad} moving={moving} />
          </div>
        </Panel>
        <Panel title={SELECTION_TITLE} className="min-w-0 grow basis-squad">
          <ClassicSelection draft={draft} squad={squad} season={season} gameweek={tactics.gameweek} lastGameweek={teamSquad?.lastGameweek} moving={moving} onBenchAt={toBenchAt} />
        </Panel>
        {/* Empty until a man is tapped: it is where his panel opens (the approved picture). */}
        <div className="min-w-0 grow basis-widgets lg:grow-0">
          {selected !== undefined && (
            <ClassicPlayerPanel
              leagueId={league.leagueId}
              player={selected}
              benchPlace={benchIndex === -1 ? null : { benchIndex, benchLast: draft.bench.length - 1 }}
              row={season?.get(selected.playerCode)}
              gameweek={tactics.gameweek}
              onClose={() => hand.showPanel(null)}
              onBenchAt={toBenchAt}
            />
          )}
        </div>
      </div>
    </div>
  );
}
