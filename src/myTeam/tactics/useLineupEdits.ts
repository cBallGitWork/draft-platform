import { useMemo, useRef, useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { useChange } from "../../shared/useChange";
import { isOwnEdit, isTabsEdit } from "../../../convex/lineup/lineupRows";
import { lineupRefusals } from "../../../convex/lineup/lineupWords";
import { STARTER_COUNT } from "../../../convex/lineup/lineup";
import { sameLineup, shownLineup, type EditedLineup } from "./lineupEdits";
import type { RememberedRoles } from "./reshape";
import type { LineupChanges } from "./seam";
import { serverNow } from "../../shared/serverClock";
import { changesIn } from "./quickPick";
import { inOutWords, reloadedWords, savedWords } from "./words";

/** The lineup the Tactics tab shows and each move to it (spec/05, Moving players): every move saves
 *  itself, with the server's refusal kept in its words; Undo goes back through every move since the
 *  tab was opened, a save not clearing it ("save doesn't mean we leave the page"). `onShown` runs
 *  each time another lineup shows, so the page can put down the player in hand. */
export function useLineupEdits({
  leagueId,
  opening,
  gameweek,
  lineupEdit,
  squadCodes,
  nameOf,
  changes,
  onShown,
}: {
  leagueId: Id<"leagues">;
  /** The gameweek the tab sets the lineup for. */
  gameweek: number;
  opening: EditedLineup;
  /** The live mark of the save the lineup was last left by (tactics.ts `lineupEdit`). */
  lineupEdit: string | undefined;
  squadCodes: readonly number[];
  /** A squad player's name. */
  nameOf(playerCode: number): string;
  changes: LineupChanges;
  onShown(): void;
}) {
  // This tab's own mark, which each save carries, so a change to the live mark that isn't one of
  // its own saves is another tab's (spec/05 `S05.55`; #2350).
  const [tab] = useState(() => crypto.randomUUID());
  const [seenEdit, setSeenEdit] = useState(lineupEdit);
  // The manager's last move; it stays after it is saved, so the pitch never shows the lineup held
  // before the server catches up with it.
  const [edited, setEdited] = useState<EditedLineup | null>(null);
  // Each lineup a move left behind, newest last, since the tab was opened, with the roles remembered
  // then: what Undo goes back to, so a role it takes back is forgotten too (`S05.85`; #4162).
  const [undoable, setUndoable] = useState<readonly { lineup: EditedLineup; remembered: RememberedRoles }[]>([]);
  // The role a manager last picked for each man while Tactics is open (`S05.85`): the formation picks
  // write it, a change of formation gives it back, and another tab's save clears it.
  const [remembered, remember] = useState<RememberedRoles>(new Map());
  // The preset last picked, whose empty slots the pitch marks; none until one is.
  const [shape, setShape] = useState<string>("");
  // When the last save landed, by the server's clock (TC-053), and past the deadline the gameweek
  // it is for: the line under the toolbar.
  const [saved, setSaved] = useState<string | null>(null);
  // The lineup the save last sent. A save sent after it forgets it, so the answer that lands after
  // one, about a lineup no longer on the pitch, says nothing (#642).
  const sent = useRef<EditedLineup | null>(null);
  const { problem, run, clear } = useChange();
  // Why the last drop was refused, said where a save's line is (spec/05; Craig, 4 Nov 2026), until
  // the next move.
  const [refused, setRefused] = useState<string | null>(null);
  // What the last move did, said under the toolbar until the next move: who came into the eleven and
  // who dropped out (`S05.88`), then the instruction a preset switched (spec/05, Team instructions:
  // "Park the bus needs 5 at the back: switched to Keep it tight early"), or what Best XI says (`S05.77`).
  const [note, setNote] = useState<string | null>(null);
  // Whether the line showing is Best XI's own, so a press straight after it that changes nothing
  // leaves it there (`S05.96`); every other line forgets it.
  const [bestXiSaid, setBestXiSaid] = useState(false);
  /** Another tab saved (spec/05 `S05.55`), or the site changed it (`S05.88`): the live lineup shows,
   *  with no move of this tab's left to undo back over it, and `words`, if any, say so where a
   *  save's line is. */
  const reload = (words: string | null) => {
    sent.current = null;
    setEdited(null);
    setUndoable([]);
    remember(new Map());
    setShape("");
    onShown();
    setSaved(null);
    setNote(null);
    setBestXiSaid(false);
    clear();
    setRefused(words);
  };
  if (lineupEdit !== seenEdit) {
    setSeenEdit(lineupEdit);
    // A change the site made says so in the In/Out line over the pitch alone, never as a tab's (#4170).
    if (!isOwnEdit(lineupEdit, tab)) reload(isTabsEdit(lineupEdit) ? reloadedWords : null);
  }
  const draft = useMemo(() => shownLineup(edited, opening, squadCodes), [edited, opening, squadCodes]);

  // A lineup that can't stand yet, ten starting say, is refused in the server's words and kept.
  const save = async (lineup: EditedLineup) => {
    sent.current = lineup;
    const movedSince = () => sent.current !== lineup;
    let changedWords: string | null = null;
    let savedFor = gameweek;
    const made = await run(async () => {
      const answer = await changes.save(leagueId, lineup, { tab, ...(lineupEdit !== undefined && { seen: lineupEdit }) });
      if (answer === lineupRefusals.changedElsewhere || answer === lineupRefusals.changedBySite) changedWords = answer;
      if (typeof answer === "number") savedFor = answer;
      // run says a refusal itself, so one of a lineup moved since is withheld here; a save, below;
      // and another tab's save, by reloading.
      return typeof answer === "string" && !movedSince() && changedWords === null ? answer : null;
    });
    if (changedWords !== null) return reload(changedWords);
    if (movedSince()) return;
    // A refusal leaves no saved line; a save says when it landed ("Line-up saved 2.02pm"; spec/05),
    // and, landing past the deadline, the next gameweek it is saved for (TC-065).
    setSaved(made ? savedWords(serverNow(), savedFor === gameweek ? undefined : savedFor) : null);
    // Saved with all eleven, the lineup stands as it is: the shape's slots are no longer asked for.
    // One saved with a slot nobody fits keeps it marked, as the server keeps it (`S05.49`; #4203).
    if (made && lineup.starters.length === STARTER_COUNT) setShape("");
  };
  /** Who a move from the lineup shown brings in and drops out, in words: null for nobody. */
  const inOut = (next: EditedLineup) => {
    const { cameIn, droppedOut } = changesIn(draft, next);
    return inOutWords({ cameIn: cameIn.map(nameOf), droppedOut: droppedOut.map(nameOf) });
  };
  /** The lineup shown from now on, saved as the pitch shows it, read against the squad as it is now,
   *  so an Undo back past a squad change never sends a player the squad no longer holds (#1562):
   *  the saved line or refusal of the one before no longer stands, so both go (#622). */
  const show = (next: EditedLineup) => {
    const shown = shownLineup(next, opening, squadCodes);
    setEdited(shown);
    onShown();
    setSaved(null);
    setRefused(null);
    setNote(inOut(shown));
    setBestXiSaid(false);
    clear();
    void save(shown);
  };
  /** A drop refused, in words: the lineup stays as it is, and the line under the toolbar says why. */
  const refuse = (words: string) => {
    onShown();
    setSaved(null);
    clear();
    setRefused(words);
  };
  /** Any move that changes the lineup, which Undo can take back. */
  const edit = (next: EditedLineup) => {
    if (sameLineup(next, draft)) return;
    setUndoable((before) => [...before, { lineup: draft, remembered }]);
    show(next);
  };
  const undo = () => {
    const last = undoable.at(-1);
    if (last === undefined) return;
    setUndoable(undoable.slice(0, -1));
    remember(last.remembered);
    setShape("");
    show(last.lineup);
  };
  /** The lineup reshaped to a preset, whose empty slots the pitch marks until it saves, with the
   *  words for any instruction it switched; `said`, a line under the toolbar about it, such as a
   *  loaded plan's roles no longer allowed (#992). */
  const reshape = (name: string, next: EditedLineup, switched: string | null, said: string | null = null) => {
    setShape(name);
    edit(next);
    const lines = [inOut(next), switched].filter((line) => line !== null);
    setNote(lines.length === 0 ? null : lines.join(" "));
    setBestXiSaid(false);
    setRefused(said);
  };
  /** Best XI's lineup, as any move, and its `words` under the toolbar; pressed again straight after
   *  with nothing to change, the line it left stays (`S05.96`). */
  const bestXi = (next: EditedLineup, words: string) => {
    if (bestXiSaid && sameLineup(next, draft)) return;
    edit(next);
    setNote(words);
    setBestXiSaid(true);
  };
  return { draft, edit, undo, reshape, remembered, remember, refuse, canUndo: undoable.length > 0, saved, note, bestXi, problem: refused ?? problem, shape };
}
