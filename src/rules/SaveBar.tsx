import type { ReactNode } from "react";
import { ConfirmButton, type Asked } from "../ui/ConfirmButton";
import { Notice, PanelNote, Problem, Status } from "../ui/Panel";
import type { RulesEdits } from "./rulesEdits";
import type { DraftShare } from "../../convex/rules/leagueSettingsPart";
import {
  appliesFromWords,
  appliesToWords,
  discardWords,
  formatAppliesFromWords,
  formatFromWords,
  gameweekWords,
  laterFromWords,
  loadLatestWords,
  notSavedWords,
  overtakenWords,
  partsApplyToWords,
  restFromWords,
  saveWords,
  thisDraftWords,
  unchangedWords,
} from "./words";

const NONE_FOR_DRAFT: DraftShare = { which: "none", parts: [] };

/** When the edits apply: from `gameweek`, or what of them `forDraft` names to this draft at once
 *  (#4450), and a format change from `formatFrom` where that is earlier (#4637), a soft label
 *  before each bold when. */
function AppliesWhen({ gameweek, forDraft, formatFrom }: { gameweek: number; forDraft: DraftShare; formatFrom?: number }) {
  const when = (words: string) => <span className="font-semibold text-derived">{words}</span>;
  if (forDraft.which === "none") {
    return formatFrom === undefined ? (
      <span>
        <span className="text-soft">{appliesFromWords}</span> {when(gameweekWords(gameweek))}
      </span>
    ) : (
      <span>
        <span className="text-soft">{formatAppliesFromWords}</span> {when(gameweekWords(formatFrom))}
        <span className="text-soft">{restFromWords}</span> {when(gameweekWords(gameweek))}
      </span>
    );
  }
  const format = formatFrom !== undefined && (
    <>
      <span className="text-soft">{formatFromWords}</span> {when(gameweekWords(formatFrom))}
    </>
  );
  // Where signings wait for a squad change, they are named with the gameweek too (#4646).
  const later = (forDraft.which === "some" || forDraft.signingsWait) && (
    <>
      <span className="text-soft">{laterFromWords(forDraft)}</span> {when(gameweekWords(gameweek))}
    </>
  );
  return (
    <span>
      <span className="text-soft">{forDraft.which === "all" ? appliesToWords : partsApplyToWords(forDraft.parts)}</span> {when(thisDraftWords)}
      {format}
      {later}
    </span>
  );
}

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
 *  at once). `forDraft`, League settings', names what of the edits counts for the league's draft
 *  at once rather than from the gameweek (#4450), and `formatFrom` the earlier gameweek a format
 *  change counts from (#4637). */
export function SaveBar({
  draft,
  savedWords,
  saveLabel = saveWords,
  appliesFrom = true,
  savedNote = null,
  notSaved = false,
  asked,
  forDraft = NONE_FOR_DRAFT,
  formatFrom,
  children,
}: {
  draft: SaveBarEdits;
  forDraft?: DraftShare;
  formatFrom?: number;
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
        {appliesFrom && (!notSaved || changed) && <AppliesWhen gameweek={draft.changesFrom} forDraft={changed ? forDraft : NONE_FOR_DRAFT} formatFrom={changed ? formatFrom : undefined} />}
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
