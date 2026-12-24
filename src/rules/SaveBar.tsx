import type { ReactNode } from "react";
import { ConfirmButton, type Asked } from "../ui/ConfirmButton";
import { Notice, PanelNote, Problem, Status } from "../ui/Panel";
import type { RulesEdits } from "./rulesEdits";
import { appliesFromWords, discardWords, gameweekWords, loadLatestWords, notSavedWords, overtakenWords, saveWords, unchangedWords } from "./words";

/** What the bar reads of a screen's edits: a rules screen's (rulesEdits.ts), or a draft of its own
 *  that saves at once, such as the League tab's. */
export type SaveBarEdits = Pick<RulesEdits<unknown>, "unchanged" | "overtaken" | "savedFrom" | "changesFrom" | "busy" | "problem" | "drop" | "saveDraft">;

/** The bar under a rules screen: the gameweek a change applies from, any of the screen's own
 *  controls (`children`), Discard and Save, then what came of the last save. Once someone else has
 *  saved the rules over the draft, it says its save will be refused, unless a refusal already says
 *  so, and offers the latest in place of Discard. `savedWords` says a save was made, from when,
 *  or null once that no longer holds;
 *  `saveLabel` names the save; a save that applies to no gameweek, such as a draft patch's, passes
 *  `appliesFrom` false. `savedNote`, when set, says a save that applies from no gameweek was made,
 *  in place of the unchanged note (League settings' draft start date alone, #1780). The `notSaved`
 *  kind (League settings, docs/design/approved/settings/1440.png) is its panel's last row, muted
 *  until something changes, with no note, then says "Not saved" before the gameweek the change
 *  applies from.
 *  `asked`, when set, is asked before the save is made (the live scoring, which every league takes
 *  at once). */
export function SaveBar({
  draft,
  savedWords,
  saveLabel = saveWords,
  appliesFrom = true,
  savedNote = null,
  notSaved = false,
  asked,
  children,
}: {
  draft: SaveBarEdits;
  savedWords: (gameweek: number) => string | null;
  saveLabel?: string;
  appliesFrom?: boolean;
  savedNote?: string | null;
  notSaved?: boolean;
  asked?: Asked;
  children?: ReactNode;
}) {
  const said = draft.savedFrom === null ? savedNote : savedWords(draft.savedFrom);
  const changed = !draft.unchanged && !draft.overtaken;
  const saveButton = { disabled: draft.unchanged || draft.busy, onClick: () => void draft.saveDraft(), className: draft.unchanged ? "action-idle" : "action" };
  return (
    <div className={notSaved ? undefined : "bg-panel"}>
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-3 ${notSaved ? "py-3" : "py-2"}`}>
        {notSaved && changed && <span className="text-event">{notSavedWords}</span>}
        {appliesFrom && (!notSaved || changed) && (
          <span>
            <span className="text-soft">{appliesFromWords}</span> <span className="font-semibold text-derived">{gameweekWords(draft.changesFrom)}</span>
          </span>
        )}
        {children}
        {/* A question takes a line of its own under these, so its buttons sit straight in the bar. */}
        {asked !== undefined && <span className="grow" />}
        <span className={asked === undefined ? "flex grow flex-wrap justify-end gap-2" : "contents"}>
          {changed && (
            <button type="button" onClick={draft.drop} className="secondary-action">
              {discardWords}
            </button>
          )}
          {asked === undefined ? (
            <button type="button" {...saveButton}>
              {saveLabel}
            </button>
          ) : (
            // Keyed, so the question goes with the edits it was asked about.
            <ConfirmButton key={String(draft.unchanged)} label={saveLabel} asked={asked} disabled={saveButton.disabled} onYes={saveButton.onClick} className={saveButton.className} plain />
          )}
        </span>
      </div>
      {draft.unchanged && said === null && !notSaved && <PanelNote edge="b">{unchangedWords}</PanelNote>}
      <Status words={said} className="px-3 pb-2" />
      <Problem problem={draft.problem} />
      {draft.overtaken && (
        <>
          {draft.problem === null && <Notice>{overtakenWords}</Notice>}
          <p className="px-3 py-2">
            <button type="button" onClick={draft.drop} className="secondary-action">
              {loadLatestWords}
            </button>
          </p>
        </>
      )}
    </div>
  );
}
