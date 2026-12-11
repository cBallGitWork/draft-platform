import { STARTER_COUNT } from "../../convex/lineup/lineup";
import { AREAS, type Area } from "../../convex/lineup/pitch";
import type { LeagueSettings } from "../../convex/rules/leagueSettingsPart";
import { blankOrOff } from "../rules/blank";
import { NumberBox } from "../rules/NumberBox";
import { AREA_WORDS } from "../shared/words";
import { Panel } from "../ui/Panel";
import { TickBox } from "../ui/TickBox";
import { SETTING_LINE, SETTING_ROWS, SettingRow, ShownAs } from "../ui/SettingRow";
import {
  areaLimitsColumns,
  areaLimitsLabel,
  areaMinimumLabel,
  areaMinimumsHint,
  carryOverLabel,
  clubLimitLabel,
  clubMaximumHint,
  clubMaximumLabel,
  clubMaximumShown,
  clubMaximumWords,
  fewestStartingLabel,
  mostStartingLabel,
  noMaximumWords,
  noSquadSizeWords,
  squadMaximumHint,
  squadMaximumLabel,
  squadTitle,
  startingLimitsHint,
} from "./words";

const AREA_LIMITS_ID = "settings-area-limits";
/** Each hint's id, which its boxes are described by (#915). */
const SQUAD_MAXIMUM_HINT_ID = "settings-squad-maximum-hint";
const AREA_MINIMUMS_HINT_ID = "settings-area-minimums-hint";
const STARTING_LIMITS_HINT_ID = "settings-starting-limits-hint";
const CLUB_MAXIMUM_HINT_ID = "settings-club-maximum-hint";

type Edit = { draft: LeagueSettings; edit: (settings: LeagueSettings) => void };

/** The squad's make-up (spec/03, Squad make-up), League settings' Squad tab
 *  (docs/design/approved/settings/1440-squad.png), one rule to a row: its most players; each area's
 *  fewest in the squad and fewest and most on the pitch, in one table (S03.10), which count from
 *  the next gameweek (S03.11); the most from one club, off by default; and carry-over, which no rule
 *  holds yet, as a placeholder. */
export function SquadPanel({ draft, edit }: Edit) {
  return (
    <Panel title={squadTitle}>
      <div className={SETTING_ROWS}>
        <SettingRow label={squadMaximumLabel}>
          {draft.squadMaximum === null ? (
            <p>{noSquadSizeWords}</p>
          ) : (
            <>
              <NumberBox label={squadMaximumLabel} hintId={SQUAD_MAXIMUM_HINT_ID} value={draft.squadMaximum} onChange={(squadMaximum) => edit({ ...draft, squadMaximum })} />
              <p id={SQUAD_MAXIMUM_HINT_ID} className="text-muted">
                {squadMaximumHint}
              </p>
            </>
          )}
        </SettingRow>
        <SettingRow label={areaLimitsLabel} labelId={AREA_LIMITS_ID}>
          <AreaLimits draft={draft} edit={edit} />
          <p id={AREA_MINIMUMS_HINT_ID} className="text-muted">
            {areaMinimumsHint}
          </p>
          <p id={STARTING_LIMITS_HINT_ID} className="text-muted">
            {startingLimitsHint}
          </p>
        </SettingRow>
        <SettingRow label={clubLimitLabel}>
          <div className={SETTING_LINE}>
            <TickBox checked={draft.maxPerClub !== null} onChange={(on) => edit({ ...draft, maxPerClub: blankOrOff(on) })}>
              <ShownAs shown={clubMaximumShown}>{clubMaximumWords}</ShownAs>
            </TickBox>
            {draft.maxPerClub !== null && <NumberBox label={clubMaximumLabel} hintId={CLUB_MAXIMUM_HINT_ID} value={draft.maxPerClub} onChange={(maxPerClub) => edit({ ...draft, maxPerClub })} />}
          </div>
          {draft.maxPerClub !== null && (
            <p id={CLUB_MAXIMUM_HINT_ID} className="text-muted">
              {clubMaximumHint}
            </p>
          )}
        </SettingRow>
        <SettingRow label={carryOverLabel} muted>
          <input type="text" disabled aria-label={carryOverLabel} className="number-box" />
        </SettingRow>
      </div>
    </Panel>
  );
}

const HEAD = "px-2 pb-1 text-left font-normal text-soft";
const CELL = "px-2 py-0.5";

/** Each area's row: its fewest in the squad, then its fewest and most starting, the boxes in the
 *  order SettingsPage's `blankRefusal` checks them. */
function AreaLimits({ draft, edit }: Edit) {
  const limit = (area: Area, end: "minimum" | "maximum", value: number) =>
    edit({ ...draft, areaLimits: { ...draft.areaLimits, [area]: { ...draft.areaLimits[area], [end]: value } } });
  return (
    <table aria-labelledby={AREA_LIMITS_ID} className="border-collapse">
      <thead>
        <tr>
          <td />
          {Object.values(areaLimitsColumns).map((column) => (
            <th key={column} scope="col" className={HEAD}>
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {AREAS.map((area) => (
          <tr key={area}>
            <th scope="row" className={`${CELL} pl-0 text-left font-bold`}>
              {AREA_WORDS[area]}
            </th>
            <td className={CELL}>
              <NumberBox
                label={areaMinimumLabel(area)}
                hintId={AREA_MINIMUMS_HINT_ID}
                value={draft.minimumByArea?.[area] ?? NO_MINIMUM}
                onChange={(minimum) => edit({ ...draft, minimumByArea: withMinimum(draft.minimumByArea, area, minimum) })}
              />
            </td>
            <td className={CELL}>
              <NumberBox label={fewestStartingLabel(area)} hintId={STARTING_LIMITS_HINT_ID} value={draft.areaLimits[area].minimum} onChange={(value) => limit(area, "minimum", value)} />
            </td>
            <td className={CELL}>
              <div className={SETTING_LINE}>
                <NumberBox label={mostStartingLabel(area)} hintId={STARTING_LIMITS_HINT_ID} value={draft.areaLimits[area].maximum} onChange={(value) => limit(area, "maximum", value)} />
                {draft.areaLimits[area].maximum === STARTER_COUNT && <span className="text-muted">{noMaximumWords}</span>}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** An area with no minimum shows as 0, and minimums all 0 are saved as none, as the rules hold
 *  them (null), so putting each back to 0 leaves nothing changed. */
const NO_MINIMUM = 0;

function withMinimum(minimums: LeagueSettings["minimumByArea"], area: Area, minimum: number): LeagueSettings["minimumByArea"] {
  const next = { ...(minimums ?? noMinimums()), [area]: minimum };
  return AREAS.every((each) => next[each] === NO_MINIMUM) ? null : next;
}

const noMinimums = () => Object.fromEntries(AREAS.map((area) => [area, NO_MINIMUM])) as Record<Area, number>;
