import { useMemo } from "react";
import type { LeagueSummary } from "../../../../convex/leagues/myLeagues";
import { LINE_NAMES } from "../../../../convex/shared/lineNames";
import { LineChip } from "../../../ui/PositionChip";
import type { MyTeamSeam } from "../../seam";
import { openingLineup, type SquadMember } from "../lineupEdits";
import type { Moving } from "../pitch/moving";
import type { OpenTactics } from "../seam";
import { ToolbarAlert, UndoButton } from "../TacticsControls";
import { SquadNotices, TacticsRoom } from "../TacticsRoom";
import { useTacticsDesk } from "../useTacticsDesk";
import { pickHintWords, pitchTitle, refusalWords } from "../words";
import { broughtOn, canComeOn, classicReach, classicSwapped, lineCounts, linesIn, swapOf, swapRefusal, type ClassicRules, type LineLimits } from "./classicMoves";
import { ClassicPitch } from "./ClassicPitch";
import { ClassicPlayerPanel } from "./ClassicPlayerPanel";
import { ClassicSelection } from "./ClassicSelection";
import { classicAlerts } from "./classicStanding";
import { leaveItLine } from "../standing";
import { classicMovingHintWords, classicRefusalWords, classicToolbarLabel, limitWords, positionsStripLabel } from "./words";

/** A classic league's lineup on the Tactics tab (spec/22, The lineup; the approved classic Tactics
 *  pictures): the regular tab's room, rows, blocks and panel, with each position's count against its
 *  limits in the strip under the tabs in place of the formations, roles and instructions, which
 *  classic has none of (S22.8). Any eleven inside the limits stand. */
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
  // Classic has no formation or instructions, so its lineup is saved with neither.
  const opening = useMemo(() => openingLineup({ lineup: tactics.lineup, classicFormations: [] }), [tactics.lineup]);
  const desk = useTacticsDesk({ league, tactics, seam, opening, opened });
  const { squad, hand, edits, change, picked, selected, nameOf } = desk;
  const { draft } = edits;
  const rules: ClassicRules = useMemo(() => ({ lineLimits, lineOf: linesIn(squad) }), [lineLimits, squad]);

  /** The player in hand swapped with `other`, or refused, saying which limit stops it. */
  const swapWith = (hisCode: number, other: number) => {
    const swap = swapOf(draft, hisCode, other);
    if (swap === null) return;
    const refusal = swapRefusal(draft, swap, rules);
    if (refusal === null) return change(classicSwapped(draft, swap), hisCode);
    edits.refuse(classicRefusalWords(refusal, nameOf(swap.on), nameOf(swap.off)));
    // He stays in hand after a refusal, so the ones he can swap with stay lit (the approved picture).
    hand.pickUp(hisCode);
  };
  const moving: Moving = {
    picked,
    reach: picked === null ? null : { players: classicReach(draft, picked.playerCode, rules) },
    selected: hand.selectedCode,
    onSelect: hand.tap,
    onGrab: hand.pickUp,
    onSwap: (other) => {
      if (picked !== null) swapWith(picked.playerCode, other);
    },
    onDrop: (target) => {
      if (target === "bench") edits.refuse(refusalWords({ kind: "offThePitch" }, nameOf));
      else if (picked !== null && "playerCode" in target) swapWith(picked.playerCode, target.playerCode);
    },
    onDragEnd: hand.putDown,
  };
  const bringOn = (player: SquadMember) => () => {
    const next = broughtOn(draft, player.playerCode);
    if (next !== null) change(next, player.playerCode);
  };

  const counts = lineCounts(draft, rules);
  const { standing, problem } = classicAlerts(draft, squad, tactics, lineLimits, edits.problem);
  const benchIndex = selected === undefined ? -1 : draft.bench.indexOf(selected.playerCode);
  return (
    <div ref={hand.root} className="mt-2 flex flex-col gap-2">
      <div className="bg-panel">
        <div role="toolbar" aria-label={classicToolbarLabel} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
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
      </div>
      <TacticsRoom
        title={pitchTitle(null)}
        hint={picked === null ? pickHintWords : classicMovingHintWords(picked.name, picked.line ?? null)}
        pitch={<ClassicPitch draft={draft} squad={squad} moving={moving} onBringOn={picked !== null && canComeOn(draft, picked.playerCode, rules) ? bringOn(picked) : null} />}
        notes={{
          problem: null,
          standing: null,
          note: edits.note,
          // A classic pitch names no slots, so a short eleven says only how many (`S05.99`).
          leaveIt: leaveItLine(desk.leaveIt, draft, squad, tactics, [], standing),
          starting: draft.starters.length,
          saved: edits.saved,
        }}
        notices={<SquadNotices tactics={tactics} squad={squad} />}
        selection={
          <ClassicSelection draft={draft} squad={squad} season={desk.season} gameweek={tactics.gameweek} lastGameweek={desk.pointsGameweek} moving={moving} onBenchAt={desk.toBenchAt} />
        }
      >
        {selected !== undefined && (
          <ClassicPlayerPanel
            leagueId={league.leagueId}
            player={selected}
            benchPlace={benchIndex === -1 ? null : { benchIndex, benchLast: draft.bench.length - 1 }}
            row={desk.season?.get(selected.playerCode)}
            gameweek={tactics.gameweek}
            lastGameweek={desk.lastGameweek}
            onClose={() => hand.showPanel(null)}
            onBenchAt={desk.toBenchAt}
          />
        )}
      </TacticsRoom>
    </div>
  );
}
