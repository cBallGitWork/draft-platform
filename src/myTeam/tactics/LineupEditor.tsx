import { useMemo, useState } from "react";
import { slotsSetIn } from "../../../convex/lineup/lineup";
import { isOutOfPosition } from "../../../convex/lineup/pitch";
import type { LeagueSummary } from "../../../convex/leagues/myLeagues";
import { markedBy } from "./focusMarks";
import { FormationWindow } from "./formationWindow/FormationWindow";
import { formationNameOf } from "./classicFormationLineup";
import { isOut, openingLineup, placeOf, positionsIn, presetInUse, swapped, type MoveRules, type RatingsOf } from "./lineupEdits";
import { dropOutcome, reachOf } from "./swaps";
import { changesIn, quickPick } from "./quickPick";
import { Pitch, type RoleMoving } from "./pitch/Pitch";
import { useFormationPicks } from "./useFormationPicks";
import { SelectionTable } from "./SelectionTable";
import { leaveItLine, refusalBesides, standingIssue } from "./standing";
import { SquadNotices, TacticsRoom } from "./TacticsRoom";
import { useTacticsDesk } from "./useTacticsDesk";
import { focusRole } from "./useTacticsHand";
import { PitchControls } from "./TacticsControls";
import { TacticsPlayerPanel } from "./widgets/PlayerPanel";
import { RoleCardWindow } from "./roleCard/RoleCard";
import { RoleMenu } from "./roleCard/RoleMenu";
import { InstructionsWidget } from "./widgets/InstructionsWidget";
import type { MyTeamSeam } from "../seam";
import type { OpenTactics } from "./seam";
import { bestXiWords, movingHintWords, pickHintWords, pitchTitle, refusalWords } from "./words";

// The Tactics tab's lineup, once it has loaded (TacticsPage.tsx): the pitch under its controls, the
// Selection table beside it with the bench in order, and down the right the tab's notes, the
// selected player's panel and the two team instructions. Over them opens the formation window or a starter's
// role card (#848), one at a time; a starter's role drops his role menu (`S05.45`).

type EditorProps = { league: LeagueSummary; tactics: OpenTactics; seam: MyTeamSeam; opened: number | undefined; now: number };

export function LineupEditor({ league, tactics, seam, opened, now }: EditorProps) {
  const opening = useMemo(() => openingLineup(tactics), [tactics]);
  const { squad, season, pointsGameweek, lastGameweek, leaveIt, hand, edits, change, toBenchAt, picked, selected, nameOf } = useTacticsDesk({ league, tactics, seam, opening, opened });
  const { draft } = edits;
  const { windowOpen } = hand;
  const heldDescriptions = seam.useFormationDescriptions();
  // The desk's switch for the roles' runs, on until it is turned off (spec/05 Runs).
  const [runsShown, setRunsShown] = useState(true);
  const rules: MoveRules = useMemo(
    () => ({
      areaLimits: tactics.areaLimits,
      positionsOf: positionsIn(squad),
      isOut: (playerCode) => {
        const member = squad.get(playerCode);
        return member !== undefined && isOut(member);
      },
      seasonPointsOf: (playerCode) => season?.get(playerCode)?.seasonPoints,
    }),
    [tactics.areaLimits, squad, season],
  );
  /** Each squad player's stars, which pick the role he starts on when dropped into a slot, and show on a lit player (#11). */
  const ratingsOf: RatingsOf = (playerCode) => squad.get(playerCode)?.stars ?? [];
  const reach = useMemo(() => (picked === null ? null : reachOf(draft, picked.playerCode, rules)), [draft, picked, rules]);
  const instructions = draft.instructions ?? tactics.picked;
  // The formation in use, by name: a classic formation's, or the preset's the eleven stand in (#991).
  const inUse = formationNameOf({ ...draft, instructions }, tactics.presets, tactics.classicFormations);
  // The Formation key pressed, and the preset a saved plan is matched to: none while on a classic
  // formation, which no key is.
  const presetKey = draft.classicFormation === undefined ? (presetInUse(draft, tactics.presets)?.name ?? null) : null;
  // The preset or classic formation last picked, until the lineup saves in it, else the slots the
  // lineup was set in: its empty slots are marked, and its cells decide the instructions offered.
  const shapePicked = [...tactics.presets, ...tactics.classicFormations].find(({ name }) => name === edits.shape)?.cells;
  const shape = shapePicked ?? slotsSetIn(draft);
  const standing = standingIssue(draft, squad, tactics);

  const moving: RoleMoving = {
    picked,
    reach,
    selected: hand.selectedCode,
    onSelect: hand.tap,
    onGrab: hand.pickUp,
    onSwap: (playerCode) => {
      if (picked !== null) change(swapped(draft, picked.playerCode, playerCode, ratingsOf, rules.positionsOf), picked.playerCode);
    },
    // A refused drop says why in the tab's notes (spec/05; Craig, 4 Nov 2026).
    onDrop: (target) => {
      if (picked === null) return;
      const outcome = dropOutcome(draft, picked.playerCode, target, rules);
      if ("swapWith" in outcome) change(swapped(draft, picked.playerCode, outcome.swapWith, ratingsOf, rules.positionsOf), picked.playerCode);
      else edits.refuse(refusalWords(outcome.refusal, nameOf));
    },
    onDragEnd: hand.putDown,
    roleMenu: hand.roleMenu?.playerCode ?? null,
    onRoleMenu: hand.toggleRoleMenu,
  };
  const formationsOpen = windowOpen === "formations" || windowOpen === "saving";
  /** The starter who plays a role: one out of position takes none to open (spec/06 `S06.20`). */
  const inARole = (playerCode: number | undefined) =>
    draft.starters.find((starter) => starter.playerCode === playerCode && !isOutOfPosition(rules.positionsOf(starter.playerCode), starter));
  const roleCardFor = typeof windowOpen === "object" ? inARole(windowOpen?.roleCard) : undefined;
  // Benched, out of position or gone from the squad, his card closes for good, so no later move opens it again.
  if (typeof windowOpen === "object" && windowOpen !== null && roleCardFor === undefined) hand.closeWindow();
  const { roleMenu } = hand;
  const roleMenuFor = roleMenu === null ? undefined : inARole(roleMenu.playerCode);
  if (roleMenu !== null && roleMenuFor === undefined) hand.closeRoleMenu();
  const { pickPreset, pickClassicFormation, pickInstruction, pickRole, lineupIn, plans } = useFormationPicks({
    leagueId: league.leagueId,
    seam,
    tactics,
    edits,
    instructions,
    inUse: presetKey,
    rules,
    ratingsOf,
    putDown: hand.putDown,
  });
  /** His role card closed: picking a role on it gives him that role, as any move does. Either way
   *  his Role ▾ takes the focus. */
  const closeRoleCard = (playerCode: number, role?: string) => {
    hand.closeWindow();
    if (role === undefined) hand.focusOn([markedBy("role", playerCode)]);
    else change(pickRole(playerCode, role), playerCode, [markedBy("role", playerCode)]);
  };

  /** A role given with one press, from his role menu or his panel (`S05.45`). */
  const giveRole = (playerCode: number, role: string) => {
    hand.putDown();
    edits.edit(pickRole(playerCode, role));
  };

  /** Best XI, then who came in and who dropped out (`S05.77`), a line a press with nothing left to
   *  change leaves as it is (`S05.96`). */
  const bestXi = () => {
    const best = quickPick(draft, shape, tactics.squad);
    const { cameIn, droppedOut, moved } = changesIn(draft, best);
    edits.bestXi(best, bestXiWords({ cameIn: cameIn.map(nameOf), droppedOut: droppedOut.map(nameOf), moved }));
  };

  const selectedPlace = selected === undefined ? null : placeOf(draft, selected.playerCode);
  return (
    <div ref={hand.root} className="relative mt-2 flex flex-col gap-2">
      {roleCardFor !== undefined && (
        <RoleCardWindow
          key={roleCardFor.playerCode}
          seam={seam}
          leagueId={league.leagueId}
          now={now}
          player={squad.get(roleCardFor.playerCode)!}
          starter={roleCardFor}
          runs={tactics.runs}
          formation={slotsSetIn(draft)}
          onPlay={(role) => closeRoleCard(roleCardFor.playerCode, role)}
          onClose={() => closeRoleCard(roleCardFor.playerCode)}
        />
      )}
      {formationsOpen && (
        <FormationWindow
          key={hand.windowOpenings}
          saving={windowOpen === "saving"}
          plans={plans.read}
          planInUse={plans.inUse}
          onLoadPlan={(name) => {
            hand.closeWindow();
            plans.load(name);
          }}
          onSavePlan={plans.save}
          onDeletePlan={plans.remove}
          presets={tactics.presets}
          classicFormations={tactics.classicFormations}
          heldDescriptions={heldDescriptions}
          instructions={tactics.instructions}
          inForce={instructions}
          inUse={inUse}
          draft={draft}
          lineupIn={lineupIn}
          rules={rules}
          ratingsOf={ratingsOf}
          onUse={(name) => {
            hand.closeWindow();
            pickPreset(name);
          }}
          onUseClassicFormation={(name) => {
            hand.closeWindow();
            pickClassicFormation(name);
          }}
          onClose={hand.closeWindow}
        />
      )}
      <TacticsRoom
        title={pitchTitle(inUse)}
        controls={
          <PitchControls
            formations={{
              presets: tactics.presets,
              inUse: presetKey,
              otherInUse: inUse,
              onPreset: pickPreset,
              plans: plans.loadable,
              onPlan: plans.load,
              onAllFormations: () => hand.openWindow("formations"),
              onSavePreset: () => hand.openWindow("saving"),
            }}
            canUndo={edits.canUndo}
            onUndo={edits.undo}
            onQuickPick={bestXi}
            runsShown={runsShown}
            onRunsShown={setRunsShown}
          />
        }
        hint={picked === null ? pickHintWords : movingHintWords(picked.name, picked.positions)}
        pitch={
          <Pitch
            draft={draft}
            squad={squad}
            moving={moving}
            slots={shape}
            runs={tactics.runs}
            runsShown={runsShown}
            ratingsOf={ratingsOf}
            season={season}
            gameweek={tactics.gameweek}
          />
        }
        notes={{
          problem: refusalBesides(edits.problem, draft, squad, tactics),
          standing,
          note: edits.note,
          leaveIt: leaveItLine(leaveIt, draft, squad, tactics, shape, standing),
          starting: draft.starters.length,
          saved: edits.saved,
        }}
        notices={<SquadNotices tactics={tactics} squad={squad} />}
        selection={<SelectionTable draft={draft} squad={squad} season={season} gameweek={tactics.gameweek} lastGameweek={pointsGameweek} moving={moving} onBenchAt={toBenchAt} ratingsOf={ratingsOf} />}
      >
        {selected !== undefined && selectedPlace !== null && (
          <TacticsPlayerPanel
            leagueId={league.leagueId}
            player={selected}
            place={selectedPlace}
            gameweek={tactics.gameweek}
            season={season}
            lastGameweek={lastGameweek}
            onClose={() => hand.showPanel(null)}
            onBenchAt={toBenchAt}
            onRole={(role) => giveRole(selected.playerCode, role)}
            onRoleCard={hand.openRoleCard}
          />
        )}
        <InstructionsWidget instructions={tactics.instructions} cells={shape} picked={instructions} onPick={pickInstruction} points={tactics.instructionPoints} />
      </TacticsRoom>
      {roleMenu !== null && roleMenuFor !== undefined && (
        <RoleMenu
          key={`role-menu-${roleMenuFor.playerCode}`}
          player={squad.get(roleMenuFor.playerCode)!}
          starter={roleMenuFor}
          formation={slotsSetIn(draft)}
          anchor={roleMenu.anchor}
          within={hand.root}
          onRole={(role) => {
            giveRole(roleMenuFor.playerCode, role);
            hand.closeRoleMenu();
            focusRole(roleMenu.anchor);
          }}
          onMore={() => {
            focusRole(roleMenu.anchor);
            hand.openRoleCard(roleMenuFor.playerCode);
          }}
          onClose={hand.closeRoleMenu}
        />
      )}
    </div>
  );
}
