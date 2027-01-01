import type { Id } from "../../convex/_generated/dataModel";
import { useChange } from "../shared/useChange";
import { ConfirmButton } from "../ui/ConfirmButton";
import { Problem } from "../ui/Panel";
import { useReadOnly } from "../ui/readOnly";
import { SettingRow } from "../ui/SettingRow";
import { DraftStartRow, type DraftStartEdit } from "./DraftStartRow";
import { notDraftingWords } from "./notDrafting/words";
import type { LeagueSettingsSeam, NotDrafting } from "./seam";

/** The Draft tab's Starts row, and "We're not drafting" under it (S04.54; Craig, 30 Dec 2026, on
 *  #4122): the button shows once every squad holds at least the minimum squad size, its draft not
 *  started (`state`), and asks once more before it opens trades, free agents and waivers; never on the
 *  league's Rules, where nothing is pressed (S03.18). Once
 *  pressed, the tab is `NoDraftRow` alone (DraftPanel.tsx). */
export function NotDraftingRows({
  leagueId,
  seam,
  state,
  start,
}: {
  leagueId: Id<"leagues">;
  seam: LeagueSettingsSeam;
  state: NotDrafting | undefined;
  start: DraftStartEdit;
}) {
  const pressing = useChange();
  const readOnly = useReadOnly();
  return (
    <>
      <DraftStartRow start={start} />
      {state?.canPress && !readOnly && (
        <SettingRow label={notDraftingWords.label} hint={<p>{notDraftingWords.hint}</p>}>
          <ConfirmButton
            label={notDraftingWords.button}
            asked={{ question: notDraftingWords.question, yes: notDraftingWords.yes, no: notDraftingWords.no, note: notDraftingWords.note }}
            disabled={pressing.busy}
            onYes={() => void pressing.run(() => seam.markNotDrafting(leagueId))}
          />
          <Problem problem={pressing.problem} />
        </SettingRow>
      )}
    </>
  );
}

/** The one row the Draft tab keeps after "We're not drafting" (docs/design/approved/settings/
 *  1440-draft-by-hand-done.png), nothing being left to set. */
export function NoDraftRow() {
  return (
    <SettingRow label={notDraftingWords.label}>
      <span>{notDraftingWords.fixed}</span>
    </SettingRow>
  );
}
