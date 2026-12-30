import type { Id } from "../../convex/_generated/dataModel";
import { useChange } from "../shared/useChange";
import { ConfirmButton } from "../ui/ConfirmButton";
import { Problem } from "../ui/Panel";
import { SettingRow } from "../ui/SettingRow";
import { DraftStartRow, type DraftStartEdit } from "./DraftStartRow";
import { notDraftingWords } from "./notDrafting/words";
import type { LeagueSettingsSeam } from "./seam";
import { draftStartLabel } from "./words";

/** The Draft tab's Starts row, and "We're not drafting" under it (S04.54; Craig, 30 Dec 2026, on
 *  #4122): the button shows once every squad holds at least the minimum squad size, its draft not started, and asks once more
 *  before it opens trades, free agents and waivers. Once pressed, Starts says there's no draft. */
export function NotDraftingRows({ leagueId, seam, start }: { leagueId: Id<"leagues">; seam: LeagueSettingsSeam; start: DraftStartEdit }) {
  const state = seam.useNotDrafting(leagueId);
  const pressing = useChange();
  if (state?.notDrafting) {
    return (
      <SettingRow label={draftStartLabel}>
        <span>{notDraftingWords.fixed}</span>
      </SettingRow>
    );
  }
  return (
    <>
      <DraftStartRow start={start} />
      {state?.canPress && (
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
