import { useMemo, useState } from "react";
import { slotsSetIn, STARTER_COUNT } from "../../../convex/lineup/lineup";
import type { LeagueSummary } from "../../../convex/leagues/myLeagues";
import { Notice, Panel, Status } from "../../ui/Panel";
import { unheldNoticeWords } from "../../shared/words";
import { markedBy } from "./focusMarks";
import { FormationWindow } from "./formationWindow/FormationWindow";
import { formationNameOf } from "./classicFormationLineup";
import { benchedAt, openingLineup, placeOf, positionsIn, presetInUse, swapped, withRole, type EditedLineup, type MoveRules, type RatingsOf } from "./lineupEdits";
import { dropOutcome, reachOf } from "./swaps";
import { changesIn, quickPick } from "./quickPick";
import { Pitch, type Moving } from "./pitch/Pitch";
import { PITCH_ROOM_STYLE } from "../../ui/pitch/pitchMarkings";
import { useFormationPicks } from "./useFormationPicks";
import { SelectionTable } from "./SelectionTable";
import { refusalBesides, standingIssue } from "./standing";
import { useLineupEdits } from "./useLineupEdits";
import { useTacticsHand } from "./useTacticsHand";
import { RunsSwitch, TacticsToolbar } from "./TacticsControls";
import { TacticsPlayerPanel } from "./widgets/PlayerPanel";
import { RoleCardWindow } from "./roleCard/RoleCard";
import { InstructionsWidget } from "./widgets/InstructionsWidget";
import type { MyTeamSeam } from "../seam";
import type { OpenTactics } from "./seam";
import { bestXiWords, joinedBenchWords, movingHintWords, pickHintWords, pitchTitle, refusalWords, SELECTION_TITLE, startingWords } from "./words";

// The Tactics tab's lineup, once it has loaded (TacticsPage.tsx): the toolbar, then the pitch, the
// Selection table beside it with the bench in order, and down the right the selected player's panel
// and the two team instructions picked. Under the toolbar opens the formation window or a starter's
// role card (#848), one at a time.

type EditorProps = { league: LeagueSummary; tactics: OpenTactics; seam: MyTeamSeam; opened: number | undefined; now: number };

export function LineupEditor({ league, tactics, seam, opened, now }: EditorProps) {
  const squad = useMemo(() => new Map(tactics.squad.map((member) => [member.playerCode, member])), [tactics.squad]);
  const opening = useMemo(() => openingLineup(tactics), [tactics]);
  // Matches and points, from the Squad tab's read.
  const teamSquad = seam.useTeamSquad(league.leagueId);
  const season = useMemo(() => (teamSquad === undefined ? undefined : new Map(teamSquad.players.map((row) => [row.code, row]))), [teamSquad]);
  const heldDescriptions = seam.useFormationDescriptions();
  // The player the address names has his panel open at first, unless he isn't in the squad.
  const hand = useTacticsHand(opened !== undefined && squad.has(opened) ? opened : null);
  const { pickedCode, selectedCode, windowOpen } = hand;
  const lastGameweek = seam.useLastGameweek(league.leagueId, selectedCode);
  // The desk's switch for the roles' runs, on until it is turned off (spec/05 Runs).
  const [runsShown, setRunsShown] = useState(true);
  const squadCodes = useMemo(() => tactics.squad.map(({ playerCode }) => playerCode), [tactics.squad]);
  const edits = useLineupEdits({ leagueId: league.leagueId, gameweek: tactics.gameweek, opening, lineupEdit: tactics.lineupEdit, squadCodes, changes: seam.useLineupChanges(), onShown: hand.putDown });
  const { draft } = edits;
  const picked = pickedCode === null ? null : (squad.get(pickedCode) ?? null);
  const rules: MoveRules = useMemo(
    () => ({ areaLimits: tactics.areaLimits, positionsOf: positionsIn(squad) }),
    [tactics.areaLimits, squad],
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

  /** Any move that changes the lineup, which Undo can take back; it puts down the player in hand. */
  const change = (next: EditedLineup, moved: number, focus: readonly string[] = [markedBy("player", moved)]) => {
    hand.putDown();
    edits.edit(next);
    hand.focusOn(focus);
  };
  const moving: Moving = {
    picked,
    reach,
    selected: selectedCode,
    onSelect: hand.tap,
    onGrab: hand.pickUp,
    onSwap: (playerCode) => {
      if (picked !== null) change(swapped(draft, picked.playerCode, playerCode, ratingsOf, rules.positionsOf), picked.playerCode);
    },
    // A refused drop says why in the toolbar's row (spec/05; Craig, 4 Nov 2026).
    onDrop: (target) => {
      if (picked === null) return;
      const outcome = dropOutcome(draft, picked.playerCode, target, rules);
      if ("swapWith" in outcome) change(swapped(draft, picked.playerCode, outcome.swapWith, ratingsOf, rules.positionsOf), picked.playerCode);
      else edits.refuse(refusalWords(outcome.refusal, (playerCode) => squad.get(playerCode)!.name));
    },
    onDragEnd: hand.putDown,
    onRoleCard: hand.openRoleCard,
  };
  const formationsOpen = windowOpen === "formations" || windowOpen === "saving";
  const roleCardFor = typeof windowOpen === "object" ? draft.starters.find(({ playerCode }) => playerCode === windowOpen?.roleCard) : undefined;
  // Benched or gone from the squad, his card closes for good, so no later move opens it again.
  if (typeof windowOpen === "object" && windowOpen !== null && roleCardFor === undefined) hand.closeWindow();
  /** His role card closed: picking a role on it gives him that role, as any move does. Either way
   *  his Role ▾ takes the focus. */
  const closeRoleCard = (playerCode: number, role?: string) => {
    hand.closeWindow();
    if (role === undefined) hand.focusOn([markedBy("role", playerCode)]);
    else change(withRole(draft, playerCode, role), playerCode, [markedBy("role", playerCode)]);
  };
  const { pickPreset, pickClassicFormation, pickInstruction, plans } = useFormationPicks({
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
  /** Up, down, or a drop on a bench row: the player at that place in the bench order. Up or Down
   *  keeps the focus on the button pressed. */
  const toBenchAt = (playerCode: number, index: number, pressed?: "up" | "down") => {
    const other = pressed === "up" ? "down" : "up";
    const focus = pressed && [markedBy(`bench-${pressed}`, playerCode), markedBy(`bench-${other}`, playerCode), markedBy("player", playerCode)];
    change(benchedAt(draft, playerCode, index), playerCode, focus || undefined);
  };

  /** Best XI, then who came in and who dropped out (`S05.77`). */
  const bestXi = () => {
    const best = quickPick(draft, shape, tactics.squad);
    const { cameIn, droppedOut, moved } = changesIn(draft, best);
    const namesOf = (codes: readonly number[]) => codes.map((code) => squad.get(code)!.name);
    edits.edit(best);
    edits.say(bestXiWords({ cameIn: namesOf(cameIn), droppedOut: namesOf(droppedOut), moved }));
  };

  const selected = selectedCode === null ? undefined : squad.get(selectedCode);
  const selectedPlace = selectedCode === null ? null : placeOf(draft, selectedCode);
  const joined = tactics.lineup.joinedBench;
  return (
    <div ref={hand.root} className="mt-2 flex flex-col gap-2">
      <TacticsToolbar
        presets={tactics.presets}
        inUse={presetKey}
        onPreset={pickPreset}
        windowOpen={formationsOpen}
        onAllFormations={() => (formationsOpen ? hand.closeWindow() : hand.openWindow("formations"))}
        plans={plans.loadable}
        onPlan={plans.load}
        onSavePreset={() => hand.openWindow("saving")}
        canUndo={edits.canUndo}
        onUndo={edits.undo}
        onQuickPick={bestXi}
        note={edits.note}
        problem={refusalBesides(edits.problem, draft, squad, tactics.areaLimits)}
        standing={standingIssue(draft, squad, tactics.areaLimits)}
        cells={shape}
        instructions={tactics.instructions}
        picked={instructions}
        points={tactics.instructionPoints}
        onInstruction={pickInstruction}
      />
      {joined.length > 0 && <Notice>{joinedBenchWords(joined.map((code) => squad.get(code)!.name))}</Notice>}
      {tactics.squad.some((member) => member.unheld) && <Notice>{unheldNoticeWords}</Notice>}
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
          key={windowOpen}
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
      {/* The pitch is the tab's centrepiece (plate.md, Decided): as tall as the window, so
          scrolled to, its whole length shows; the Selection table beside it takes the rest, and the
          widgets the right; on a phone each goes under the one before. */}
      <div style={PITCH_ROOM_STYLE} className="pitch-room flex flex-wrap items-start gap-2">
        <Panel
          title={pitchTitle(inUse)}
          aside={
            <span className="flex items-center gap-3">
              {/* When the last save landed, on the plate, so a save never moves the pitch. */}
              <Status words={edits.saved} className="text-soft" />
              <RunsSwitch shown={runsShown} onChange={setRunsShown} />
            </span>
          }
          className="min-w-0 basis-pitch-panel"
        >
          <p role="status" className="sr-only">
            {picked === null ? pickHintWords : movingHintWords(picked.name, picked.positions)}
          </p>
          <div className="p-2">
            <Pitch draft={draft} squad={squad} moving={moving} slots={shape} runs={tactics.runs} runsShown={runsShown} ratingsOf={ratingsOf} />
          </div>
        </Panel>
        <Panel
          title={SELECTION_TITLE}
          aside={draft.starters.length < STARTER_COUNT && <span className="text-event">{startingWords(draft.starters.length)}</span>}
          className="min-w-0 grow basis-squad"
        >
          <SelectionTable draft={draft} squad={squad} season={season} gameweek={tactics.gameweek} lastGameweek={teamSquad?.lastGameweek} moving={moving} onBenchAt={toBenchAt} ratingsOf={ratingsOf} />
        </Panel>
        <div className="flex min-w-0 grow basis-widgets flex-col gap-2 lg:grow-0">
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
            />
          )}
          <InstructionsWidget instructions={tactics.instructions} picked={instructions} points={tactics.instructionPoints} />
        </div>
      </div>
    </div>
  );
}
