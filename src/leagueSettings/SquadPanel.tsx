import type { ReactNode } from "react";
import { STARTER_COUNT } from "../../convex/lineup/lineup";
import { AREAS, type Area } from "../../convex/lineup/pitch";
import type { LeagueSettings } from "../../convex/rules/leagueSettingsPart";
import { blankOrOff } from "../rules/blank";
import { NumberBox } from "../rules/NumberBox";
import { AREA_WORDS } from "../shared/words";
import { Panel } from "../ui/Panel";
import { TickBox } from "../ui/TickBox";
import { PLACEHOLDER_BOX, SETTING_LINE, SETTING_ROWS, SettingRow, ShownAs } from "../ui/SettingRow";
import {
  areaLimitsColumns,
  areaLimitsHint,
  areaLimitsLabel,
  areaMinimumLabel,
  carryOverLabel,
  clubLimitLabel,
  clubMaximumLabel,
  clubMaximumShown,
  clubMaximumWords,
  fewestStartingLabel,
  mostStartingLabel,
  noMaximumWords,
  noSquadSizeWords,
  squadMaximumHint,
  squadMaximumLabel,
  squadMaximumRowLabel,
  squadTitle,
} from "./words";

const AREA_LIMITS_ID = "settings-area-limits";
/** Each hint's id, which its boxes are described by (#915). */
const SQUAD_MAXIMUM_HINT_ID = "settings-squad-maximum-hint";
const AREA_LIMITS_HINT_ID = "settings-area-limits-hint";

type Edit = { draft: LeagueSettings; edit: (settings: LeagueSettings) => void };

/** The squad's make-up (spec/03, Squad make-up), League settings' Squad tab
 *  (docs/design/approved/settings/1440-squad.png), one rule to a row: its most players; each area's
 *  fewest in the squad and fewest and most on the pitch, in one table (S03.10), which count from
 *  the next gameweek (S03.11); the most from one club, off by default; and carry-over, which no rule
 *  holds yet, as a placeholder; then the Save `bar`. */
export function SquadPanel({ draft, edit, bar }: Edit & { bar: ReactNode }) {
  return (
    <Panel title={squadTitle}>
      <div className={SETTING_ROWS}>
        <SettingRow label={squadMaximumRowLabel} hint={draft.squadMaximum === null ? undefined : <p id={SQUAD_MAXIMUM_HINT_ID}>{squadMaximumHint}</p>}>
          {draft.squadMaximum === null ? (
            <p>{noSquadSizeWords}</p>
          ) : (
            <NumberBox label={squadMaximumLabel} hintId={SQUAD_MAXIMUM_HINT_ID} value={draft.squadMaximum} onChange={(squadMaximum) => edit({ ...draft, squadMaximum })} />
          )}
        </SettingRow>
        <SettingRow label={areaLimitsLabel} labelId={AREA_LIMITS_ID} hint={<p id={AREA_LIMITS_HINT_ID}>{areaLimitsHint}</p>}>
          <AreaLimits draft={draft} edit={edit} />
        </SettingRow>
        <SettingRow label={clubLimitLabel}>
          <div className={SETTING_LINE}>
            <TickBox checked={draft.maxPerClub !== null} onChange={(on) => edit({ ...draft, maxPerClub: blankOrOff(on) })}>
              <ShownAs shown={clubMaximumShown}>{clubMaximumWords}</ShownAs>
            </TickBox>
            {draft.maxPerClub !== null && <NumberBox label={clubMaximumLabel} value={draft.maxPerClub} onChange={(maxPerClub) => edit({ ...draft, maxPerClub })} />}
          </div>
        </SettingRow>
        <SettingRow label={carryOverLabel} muted>
          <input type="text" disabled aria-label={carryOverLabel} className={`${PLACEHOLDER_BOX} min-w-60`} />
        </SettingRow>
      </div>
      {bar}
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
                hintId={AREA_LIMITS_HINT_ID}
                value={draft.minimumByArea?.[area] ?? NO_MINIMUM}
                onChange={(minimum) => edit({ ...draft, minimumByArea: withMinimum(draft.minimumByArea, area, minimum) })}
              />
            </td>
            <td className={CELL}>
              <NumberBox label={fewestStartingLabel(area)} value={draft.areaLimits[area].minimum} onChange={(value) => limit(area, "minimum", value)} />
            </td>
            <td className={CELL}>
              <div className={SETTING_LINE}>
                <NumberBox label={mostStartingLabel(area)} value={draft.areaLimits[area].maximum} onChange={(value) => limit(area, "maximum", value)} />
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
