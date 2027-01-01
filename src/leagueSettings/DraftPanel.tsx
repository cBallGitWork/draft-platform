import { useState, type ReactNode } from "react";
import { UNDRAFTED_GO_TO } from "../../convex/draft/draftRules";
import type { LeagueSettings } from "../../convex/rules/leagueSettingsPart";
import { clockWords } from "../../convex/rules/rulesLetterWords";
import { capitalised } from "../../convex/shared/moments";
import { blankOrOff } from "../rules/blank";
import { NumberBox } from "../rules/NumberBox";
import { Choice } from "../ui/Choice";
import { Panel } from "../ui/Panel";
import { SETTING_VALUE, useReadOnly } from "../ui/readOnly";
import { TickBox } from "../ui/TickBox";
import type { Id } from "../../convex/_generated/dataModel";
import type { DraftStartEdit } from "./DraftStartRow";
import { NoDraftRow, NotDraftingRows } from "./NotDraftingRows";
import type { LeagueSettingsSeam } from "./seam";
import { SETTINGS_DRAFT_HASH } from "./paths";
import { SETTING_LINE, SETTING_ROWS, SettingRow, ShownAs } from "../ui/SettingRow";
import { inUnit, PICK_CLOCK_UNITS, toSeconds, unitFor, type PickClockUnit } from "./pickClock";
import {
  autoPickAfterWords,
  autoPickLabel,
  autoPickWords,
  draftTitle,
  missedPicksHint,
  missedPicksLabel,
  missedPicksUnitWords,
  neverAutoPickWords,
  pickClockHint,
  pickClockLabel,
  pickClockUnitLabel,
  pickClockUnitWords,
  undraftedLabel,
  undraftedWords,
} from "./words";

const PICK_CLOCK_HINT_ID = "settings-pick-clock-hint";
const MISSED_PICKS_HINT_ID = "settings-missed-picks-hint";
const UNDRAFTED_CHOICE = "undrafted";
const PICK_CLOCK_UNIT_CHOICE = "pick-clock-unit";

type Draft = LeagueSettings["draft"];

/** How the draft runs (spec/04; #1087), one rule to a row (docs/design/approved/settings/
 *  1440-draft.png): its start date (#1476), or "We're not drafting" in a league whose squads were
 *  filled by hand (S04.54; NotDraftingRows.tsx), the pick clock, the missed picks before
 *  auto-pick, or never, and where the players nobody drafts go. Once "We're not drafting" is
 *  pressed, its No draft row alone, with no Save (1440-draft-by-hand-done.png). The draft order is TeamOrderPanel's.
 *  The draft room's "Change the start" opens the page here (SETTINGS_DRAFT_HASH). The Save `bar` is its last row. */
export function DraftPanel({
  leagueId,
  seam,
  draft,
  edit,
  start,
  bar,
}: {
  leagueId: Id<"leagues">;
  seam: LeagueSettingsSeam;
  draft: Draft;
  edit: (draft: Draft) => void;
  start: DraftStartEdit;
  bar: ReactNode;
}) {
  const readOnly = useReadOnly();
  const notDrafting = seam.useNotDrafting(leagueId);
  if (notDrafting?.notDrafting) {
    return (
      <div id={SETTINGS_DRAFT_HASH}>
        <Panel title={draftTitle}>
          <div className={SETTING_ROWS}>
            <NoDraftRow />
          </div>
        </Panel>
      </div>
    );
  }
  return (
    <div id={SETTINGS_DRAFT_HASH}>
      <Panel title={draftTitle}>
        <div className={SETTING_ROWS}>
          <NotDraftingRows leagueId={leagueId} seam={seam} state={notDrafting} start={start} />
          <SettingRow label={pickClockLabel} hint={<p id={PICK_CLOCK_HINT_ID}>{pickClockHint}</p>}>
            <PickClock seconds={draft.pickSeconds} onChange={(pickSeconds) => edit({ ...draft, pickSeconds })} />
          </SettingRow>
          <SettingRow label={autoPickLabel} hint={draft.timeoutsBeforeAutoPick === null ? (readOnly ? undefined : neverAutoPickWords) : <p id={MISSED_PICKS_HINT_ID}>{missedPicksHint}</p>}>
            <div className={SETTING_LINE}>
              <TickBox checked={draft.timeoutsBeforeAutoPick !== null} offWords={neverAutoPickWords} onChange={(on) => edit({ ...draft, timeoutsBeforeAutoPick: blankOrOff(on) })}>
                <ShownAs shown={autoPickAfterWords}>{autoPickWords}</ShownAs>
              </TickBox>
              {draft.timeoutsBeforeAutoPick !== null && (
                <>
                  <NumberBox
                    label={missedPicksLabel}
                    hintId={MISSED_PICKS_HINT_ID}
                    value={draft.timeoutsBeforeAutoPick}
                    onChange={(timeoutsBeforeAutoPick) => edit({ ...draft, timeoutsBeforeAutoPick })}
                  />
                  <span aria-hidden={!readOnly} className="text-soft">
                    {missedPicksUnitWords(draft.timeoutsBeforeAutoPick)}
                  </span>
                </>
              )}
            </div>
          </SettingRow>
          <SettingRow label={undraftedLabel}>
            <Choice
              label={undraftedLabel}
              labelShown={false}
              name={UNDRAFTED_CHOICE}
              options={UNDRAFTED_GO_TO}
              words={undraftedWords}
              chosen={draft.undrafted}
              onChoose={(undrafted) => edit({ ...draft, undrafted })}
            />
          </SettingRow>
        </div>
        {bar}
      </Panel>
    </div>
  );
}

/** The pick clock's box, in the unit chosen beside it (pickClock.ts). It opens in the largest unit
 *  the clock is a whole number of, and again when the clock changes from outside, as when the
 *  latest settings are loaded; changing the unit keeps the number, so 2 minutes becomes 2 hours. */
function PickClock({ seconds, onChange }: { seconds: number; onChange: (seconds: number) => void }) {
  const [unit, setUnit] = useState<PickClockUnit>(() => unitFor(seconds));
  const [handed, setHanded] = useState(seconds);
  if (!Object.is(handed, seconds)) {
    setHanded(seconds);
    setUnit(unitFor(seconds));
  }
  function hand(next: number, nextUnit: PickClockUnit) {
    const inSeconds = toSeconds(next, nextUnit);
    setUnit(nextUnit);
    setHanded(inSeconds);
    onChange(inSeconds);
  }
  const readOnly = useReadOnly();
  if (readOnly) return <span className={SETTING_VALUE}>{capitalised(clockWords(seconds))}</span>;
  const amount = inUnit(seconds, unit);
  return (
    <div className={SETTING_LINE}>
      <NumberBox label={pickClockLabel} hintId={PICK_CLOCK_HINT_ID} value={amount} onChange={(next) => hand(next, unit)} />
      <Choice
        label={pickClockUnitLabel}
        labelShown={false}
        name={PICK_CLOCK_UNIT_CHOICE}
        options={PICK_CLOCK_UNITS}
        words={pickClockUnitWords}
        chosen={unit}
        onChoose={(next) => hand(amount, next)}
      />
    </div>
  );
}
