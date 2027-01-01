// League settings' edits as its Save bar reads them: the settings and the draft's start date,
// and when they would take effect and did, a format change perhaps from an earlier gameweek than
// the rest (#4637). Moved from SettingsPage.tsx.

import { useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { SavedFrom } from "../../convex/rules/formatLock";
import { draftShareOf, gameweekShareOf, waitingPartsOf, type LeagueSettings } from "../../convex/rules/leagueSettingsPart";
import { useRulesEdits, type RulesEdits } from "../rules/rulesEdits";
import { useDraftStartEdit, type DraftStartEdit } from "./DraftStartRow";
import type { LeagueSettingsSeam, SettingsView } from "./seam";
import { savedWords, type SettingsTab } from "./words";

/** The settings' edits and the start date's, saved together (`withDraftStart`); what of them
 *  counts for the league's draft at once (#4450), the earlier gameweek a format change counts from
 *  (`formatFrom`), and the words for the last save, from its gameweek. A save is said on the `tab`
 *  it was made from alone, and goes once he leaves it (the second playtest, #5031): `savedHere`. */
export function useSettingsEdits(leagueId: Id<"leagues">, seam: LeagueSettingsSeam, view: SettingsView, blankRefusal: (draft: LeagueSettings) => string | null, tab: SettingsTab) {
  const [savedOn, setSavedOn] = useState<SettingsTab | null>(null);
  if (savedOn !== null && savedOn !== tab) setSavedOn(null);
  const savedHere = savedOn === tab;
  const [savedFormatFrom, setSavedFormatFrom] = useState<number | undefined>(undefined);
  const rulesEdits = useRulesEdits(
    view,
    async (settings, revision) => {
      const answer = await seam.save(leagueId, settings, revision);
      if (typeof answer === "string") return answer;
      setSavedFormatFrom(answer.formatFrom);
      return answer.fromGameweek;
    },
    blankRefusal,
  );
  const { draft } = rulesEdits;
  const start = useDraftStartEdit(leagueId, seam);
  const applies = appliesOf(view, draft);
  const forDraft = draftShareOf(view.part, draft, !start.unchanged, view.draftParts, { fromGameweek: applies.fromGameweek, firstFrom: view.firstRulesFrom });
  const waiting = waitingPartsOf(view.part, draft, view.draftParts);
  const share = gameweekShareOf(waiting, forDraft.signingsWait === true, applies);
  // What the last save changed, for its words.
  const [saved, setSaved] = useState({ forDraft, waiting });
  const bothEdits = withDraftStart({ ...rulesEdits, changesFrom: share.fromGameweek }, start, () => setSaved({ forDraft, waiting }));
  const edits: RulesEdits<LeagueSettings> = {
    ...bothEdits,
    savedFrom: savedHere ? bothEdits.savedFrom : null,
    async saveDraft() {
      setSavedOn(tab);
      await bothEdits.saveDraft();
    },
  };
  function savedFromWords(gameweek: number): string {
    const { fromGameweek, formatFrom } = gameweekShareOf(saved.waiting, saved.forDraft.signingsWait === true, { fromGameweek: gameweek, formatFrom: savedFormatFrom });
    return savedWords(fromGameweek, saved.forDraft, formatFrom);
  }
  return { rulesEdits, start, edits, forDraft, formatFrom: share.formatFrom, savedFromWords, savedHere };
}

/** When League settings' edits would take effect: under the deadline typed, once it is a whole
 *  number, and a format change at the earliest from `formatFrom` (#4637). */
function appliesOf(view: SettingsView, draft: LeagueSettings): SavedFrom {
  const minutes = draft.deadline.minutesBeforeFirstKickoff;
  const fromGameweek = view.changesFromUnder !== undefined && Number.isInteger(minutes) && minutes >= 0 ? view.changesFromUnder(draft.deadline) : view.changesFrom;
  return view.formatFrom === undefined ? { fromGameweek } : { fromGameweek, formatFrom: view.formatFrom };
}

/** The bar's edits: the settings and the draft's start date, saved together (Craig, 11 Nov 2026, on
 *  #1476). The date goes first, as its own change, not a rules row: a refused date, said beside its
 *  box, stops the save; a refused settings save, said in the bar, leaves the date saved. A date
 *  saved alone is said in the bar, not an earlier settings save's gameweek (#1780). `saving` is
 *  told as the settings' save starts. */
function withDraftStart(rulesEdits: RulesEdits<LeagueSettings>, start: DraftStartEdit, saving: () => void): RulesEdits<LeagueSettings> {
  return {
    ...rulesEdits,
    unchanged: rulesEdits.unchanged && start.unchanged,
    savedFrom: start.saved ? null : rulesEdits.savedFrom,
    busy: rulesEdits.busy || start.busy,
    drop() {
      rulesEdits.drop();
      start.drop();
    },
    async saveDraft() {
      if (!start.unchanged && !(await start.save())) return;
      if (rulesEdits.unchanged) return;
      saving();
      await rulesEdits.saveDraft();
      start.forgetSaved();
    },
  };
}
