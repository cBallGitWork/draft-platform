import type { Id } from "../../convex/_generated/dataModel";
import { isLocked } from "../../convex/gameweeks/deadline";
import type { ScoringStartView } from "../../convex/gameweeks/scoringStart";
import { Loading, Problem } from "../ui/Panel";
import { useReadOnly } from "../ui/readOnly";
import { useChange } from "../shared/useChange";
import { useNowEachMinute } from "../shared/useMinute";
import { gameweekShort, whenWords } from "../shared/when/words";
import type { LeagueSettingsSeam } from "./seam";
import { SETTING_LINE, SettingRow } from "../ui/SettingRow";
import {
  noScoringStartChoicesWords,
  noScoringStartHint,
  noScoringStartToDraftHint,
  noScoringStartWords,
  scoringStartFixedAfter,
  scoringStartFixedWords,
  scoringStartHint,
  scoringStartLabel,
  scoringStartLoadingWords,
  scoringStartToDraftFixedAfter,
  scoringStartToDraftPassedWords,
  seasonBegunStartHint,
} from "./words";

const HINT_ID = "settings-scoring-start-hint";
/** The picker's value while no start is set. */
const NOT_SET = "";

/** "Scoring starts in gameweek N" (spec/04, After the draft; Craig, 5 Nov 2026, on #1097; #1190):
 *  a picker offering only the ticked gameweeks not begun, saved at once, apart from the settings'
 *  Save. Once the start's deadline passes it's fixed, and shows as words, unless the league is still to draft (S04.53); so is none set once the
 *  league has scored a gameweek (Craig, 11 Nov 2026, on #1588). */
export function ScoringStartRow({ leagueId, seam }: { leagueId: Id<"leagues">; seam: LeagueSettingsSeam }) {
  const view = seam.useScoringStart(leagueId);
  const saving = useChange();
  // A gameweek that begins while the page is open leaves the picker.
  const now = useNowEachMinute();
  const readOnly = useReadOnly();
  if (view === undefined)
    return (
      <SettingRow label={scoringStartLabel}>
        <Loading>{scoringStartLoadingWords}</Loading>
      </SettingRow>
    );
  const startDeadline = view.ticked.find(({ gameweek }) => gameweek === view.start)?.deadline ?? null;
  const fixedAtNone = view.start === null && view.seasonBegun;
  const passed = view.start !== null && isLocked(startDeadline, now);
  // On the league's Rules it is only read, whether or not it can still change (S03.18).
  const fixed = (passed && !view.stillToDraft) || (readOnly && view.start !== null);
  const choices = choicesOf(view, now);
  return (
    <SettingRow label={scoringStartLabel} hint={<p id={HINT_ID}>{fixedAtNone ? seasonBegunStartHint : hintOf(view, startDeadline, passed)}</p>}>
      <div className={SETTING_LINE}>
        {fixed ? (
          <span className="font-semibold">{gameweekShort(view.start!)}</span>
        ) : fixedAtNone || readOnly ? (
          <span className="font-semibold">{noScoringStartWords}</span>
        ) : choices.length === 0 && view.start === null ? (
          <span>{noScoringStartChoicesWords}</span>
        ) : (
          <select
            aria-label={scoringStartLabel}
            aria-describedby={HINT_ID}
            className="text-box"
            disabled={saving.busy}
            value={view.start ?? NOT_SET}
            onChange={(event) => void saving.run(() => seam.setScoringStart(leagueId, Number(event.target.value)))}
          >
            {view.start === null && (
              <option value={NOT_SET} disabled>
                {noScoringStartWords}
              </option>
            )}
            {choices.map((gameweek) => (
              <option key={gameweek} value={gameweek}>
                {gameweekShort(gameweek)}
              </option>
            ))}
          </select>
        )}
      </div>
      <Problem problem={saving.problem} />
    </SettingRow>
  );
}

/** The gameweeks the start can be set to: ticked, with a known deadline still to come, and the
 *  start itself, so the picker always shows it. */
function choicesOf({ start, ticked }: ScoringStartView, now: number): number[] {
  const open = ticked.filter(({ deadline }) => deadline !== null && !isLocked(deadline, now)).map(({ gameweek }) => gameweek);
  return start === null || open.includes(start) ? open : [start, ...open].sort((a, b) => a - b);
}

/** What the start does, then until when it can change, or that its deadline has `passed`. */
function hintOf({ start, stillToDraft }: ScoringStartView, deadline: number | null, passed: boolean): string {
  if (start === null) return `${scoringStartHint} ${stillToDraft ? noScoringStartToDraftHint : noScoringStartHint}`;
  if (deadline === null) return scoringStartHint;
  const [fixedAfter, passedWords] = stillToDraft
    ? [scoringStartToDraftFixedAfter, scoringStartToDraftPassedWords]
    : [scoringStartFixedAfter, scoringStartFixedWords];
  return `${scoringStartHint} ${(passed ? passedWords : fixedAfter)(whenWords(deadline))}`;
}
