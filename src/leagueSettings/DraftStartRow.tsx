import { useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { useChange } from "../shared/useChange";
import { whenWords } from "../shared/when/words";
import { notSetWords } from "../shared/words";
import { Loading, Problem } from "../ui/Panel";
import { SETTING_VALUE, useReadOnly } from "../ui/readOnly";
import type { LeagueSettingsSeam } from "./seam";
import { SETTING_LINE, SettingRow } from "../ui/SettingRow";
import { clearDraftStartWords, draftOverFixedWords, draftStartChangedWords, draftStartedFixedWords, draftStartHint, draftStartLabel, draftStartLoadingWords } from "./words";

const HINT_ID = "settings-draft-start-hint";
/** The date box's value with no date in it. */
const NO_DATE = "";

/** A moment as the date box holds it, in the viewer's own zone: "2026-08-15T19:00". */
function boxValueOf(at: number | null): string {
  if (at === null) return NO_DATE;
  const date = new Date(at);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;
}

/** The moment the date box holds, read in the viewer's own zone; null for an empty box. */
const startOf = (value: string): number | null => (value === NO_DATE ? null : new Date(value).getTime());

/** The commissioner's edit of the draft's start date (spec/04, Starting it), saved with the rest of
 *  the settings (Craig, 11 Nov 2026, on #1476): until he types, the live date as it arrives; from
 *  then his own, with the date it was typed over, so it never silently replaces one set since: he
 *  is told that one first, and saves over it next. Put back while that date still
 *  stands, it is as if never typed. Once the draft has started there is nothing to change. `save`
 *  resolves with whether it was made; `saved` says one was, until the commissioner types or drops again (#1780). */
export function useDraftStartEdit(leagueId: Id<"leagues">, seam: LeagueSettingsSeam) {
  const view = seam.useDraftStart(leagueId);
  const [typed, setTyped] = useState<{ value: string; from: number | null } | null>(null);
  const [saved, setSaved] = useState(false);
  const saving = useChange();
  const startsAt = view?.startsAt ?? null;
  const from = typed === null ? startsAt : typed.from;
  const chosen = typed === null ? startsAt : startOf(typed.value);
  const asSet = chosen === startsAt;
  // Typed and live now agree: from here his date is over this one, not the one he began from.
  if (typed !== null && asSet && typed.from !== startsAt) setTyped({ ...typed, from: startsAt });
  return {
    view,
    value: typed?.value ?? boxValueOf(startsAt),
    unchanged: view === undefined || view.started || asSet,
    busy: saving.busy,
    /** Why the last save was refused, while there is still something to save. */
    problem: asSet ? null : saving.problem,
    /** A date was just saved, and nothing typed or dropped since. */
    saved,
    type(value: string) {
      if (asSet) saving.clear();
      setTyped(from === startsAt && value === boxValueOf(from) ? null : { value, from });
      setSaved(false);
    },
    drop() {
      setTyped(null);
      setSaved(false);
      saving.clear();
    },
    async save(): Promise<boolean> {
      const made = await saving.run(async () => {
        const answer = await seam.setDraftStart(leagueId, chosen, from);
        if (answer === null || typeof answer === "string") return answer;
        setTyped((now) => now && { ...now, from: answer.setNow });
        return draftStartChangedWords(answer.setNow);
      });
      if (made) setTyped(null);
      setSaved(made);
      return made;
    },
    /** Lets a saved date go unsaid, once the settings' own save says how the bar's save went. */
    forgetSaved() {
      setSaved(false);
    },
  };
}

export type DraftStartEdit = ReturnType<typeof useDraftStartEdit>;

/** The "Starts" row: the date box and Clear while the draft waits; once it has started, words. */
export function DraftStartRow({ start }: { start: DraftStartEdit }) {
  // Its hint tells whoever sets the date how; the Rules give the date alone (S03.18).
  const readOnly = useReadOnly();
  const waiting = start.view !== undefined && !start.view.started && !readOnly;
  return (
    <SettingRow label={draftStartLabel} hint={waiting ? <p id={HINT_ID}>{draftStartHint}</p> : undefined}>
      {start.view === undefined ? <Loading>{draftStartLoadingWords}</Loading> : <DraftStart start={start} view={start.view} />}
    </SettingRow>
  );
}

function DraftStart({ start, view }: { start: DraftStartEdit; view: NonNullable<DraftStartEdit["view"]> }) {
  const readOnly = useReadOnly();
  if (readOnly && !view.started) return <span className={SETTING_VALUE}>{view.startsAt === null ? notSetWords : whenWords(view.startsAt)}</span>;
  return (
    <>
      <div className={SETTING_LINE}>
        {view.started ? (
          <span>{view.over ? draftOverFixedWords : draftStartedFixedWords}</span>
        ) : (
          <>
            <input
              type="datetime-local"
              aria-label={draftStartLabel}
              aria-describedby={HINT_ID}
              className="text-box"
              disabled={start.busy}
              value={start.value}
              onChange={(event) => start.type(event.target.value)}
            />
            {start.value !== NO_DATE && (
              <button type="button" disabled={start.busy} onClick={() => start.type(NO_DATE)} className="secondary-action">
                {clearDraftStartWords}
              </button>
            )}
          </>
        )}
      </div>
      <Problem problem={start.problem} />
    </>
  );
}
