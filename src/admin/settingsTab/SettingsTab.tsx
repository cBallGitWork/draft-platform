import { useState } from "react";
import { settingRefusals, type SettingName } from "../../../convex/admin/platformSettingDefaults";
import type { ApproveMode } from "../../../convex/positions/positions";
import { FEED_NAMES, FEEDS, lateAfterSetting } from "../../../convex/football/feed/feedSchedule";
import { capitalised } from "../../../convex/shared/moments";
import { MINUTES_PER_HOUR } from "../../../convex/shared/time";
import { cancelWords } from "../../shared/controls/words";
import { useChange } from "../../shared/useChange";
import { Choice } from "../../ui/Choice";
import { Confirm } from "../../ui/Confirm";
import { ColumnHeads, DESK_ONLY_CELL } from "../../ui/ColumnHeads";
import { Loading, PAGE_STACK, PANEL_BODY, Panel, Problem } from "../../ui/Panel";
import { TickBox } from "../../ui/TickBox";
import { FieldRefusal, FieldRow } from "../fields";
import type { AdminSeam, PlatformSettings, PositionsQueue } from "../seam";
import { loadingWords } from "../words";
import { BookingLimits } from "./BookingLimits";
import { DraftRankingPanel } from "./DraftRankingPanel";
import { NumberBox, SaveLine, useEdits, useSave } from "./controls";
import {
  countAtOnceAsked,
  feedRunsWords,
  flagAfterLabel,
  lateAfterLabel,
  lateFeedColumns,
  lateFeedsHint,
  lateFeedsTitle,
  lengthWords,
  modeTitle,
  modeWords,
  removeAfterLabel,
  showPlayerPhotosLabel,
  siteSettingLabels,
  siteSettingsTitle,
  switchModeWords,
  thresholdsTitle,
} from "./words";

// The dashboard's Settings tab (docs/design/approved/admin/1440-settings.png): positions from starts
// and when positions change (spec/06), the draft ranking (spec/04), each competition's booking limits
// (spec/05, S05.60), the site's own settings and how long each feed may go without data (spec/15,
// S15.10). Each panel saves on its own and answers beside its own button.

const APPROVE_MODES: readonly ApproveMode[] = ["proposals", "countAtOnce"];
const SITE_SETTINGS = Object.keys(siteSettingLabels) as (keyof typeof siteSettingLabels)[];

export function SettingsTab({ seam }: { seam: AdminSeam }) {
  const queue = seam.useQueue();
  const settings = seam.usePlatformSettings();
  return (
    <div className={PAGE_STACK}>
      {queue === undefined || settings === undefined ? (
        <Loading>{loadingWords}</Loading>
      ) : (
        <>
          <div className="grid items-start gap-2 lg:grid-cols-3">
            <div className={PAGE_STACK}>
              <ApproveModePanel queue={queue} seam={seam} />
              <DraftRankingPanel seam={seam} />
            </div>
            <div className={PAGE_STACK}>
              <Thresholds queue={queue} seam={seam} />
              <BookingLimits seam={seam} />
            </div>
            <SiteSettings settings={settings} seam={seam} />
          </div>
          <LateFeeds settings={settings} seam={seam} />
        </>
      )}
    </div>
  );
}

/** Both ways as butted keys, the one in use pressed in; a press saves it, straight away only on a
 *  yes, as that settles everyone waiting. */
function ApproveModePanel({ queue, seam }: { queue: PositionsQueue; seam: AdminSeam }) {
  const change = useChange();
  const [asking, setAsking] = useState(false);
  function set(mode: ApproveMode) {
    setAsking(false);
    void change.run(() => seam.setApproveMode(mode));
  }
  return (
    <Panel title={modeTitle}>
      <div className={PANEL_BODY}>
        <Choice
          label={modeTitle}
          name="approve-mode"
          options={APPROVE_MODES}
          words={switchModeWords}
          chosen={queue.approveMode}
          onChoose={(mode) => (mode === "countAtOnce" ? setAsking(true) : set(mode))}
          labelShown={false}
          disabled={change.busy}
        />
        {asking ? (
          <Confirm {...countAtOnceAsked} no={cancelWords} busy={change.busy} onYes={() => set("countAtOnce")} onNo={() => setAsking(false)} plain />
        ) : (
          <p className="text-soft">{modeWords}</p>
        )}
        <Problem problem={change.problem} />
      </div>
    </Panel>
  );
}

/** The starts in a row elsewhere that flag, then remove, a position; the server says why a pair is
 *  refused. */
function Thresholds({ queue, seam }: { queue: PositionsQueue; seam: AdminSeam }) {
  const saving = useSave();
  const { values, edit, forget } = useEdits({ flagAfter: String(queue.thresholds.flagAfter), removeAfter: String(queue.thresholds.removeAfter) });
  const send = () => seam.setChangeThresholds({ flagAfter: Number(values.flagAfter), removeAfter: Number(values.removeAfter) });
  return (
    <Panel title={thresholdsTitle}>
      <form onSubmit={(event) => saving.save(event, send, forget)} className={PANEL_BODY}>
        <FieldRow label={flagAfterLabel} htmlFor="flag-after">
          <NumberBox id="flag-after" value={values.flagAfter} onChange={(typed) => edit("flagAfter", typed)} />
        </FieldRow>
        <FieldRow label={removeAfterLabel} htmlFor="remove-after">
          <NumberBox id="remove-after" value={values.removeAfter} onChange={(typed) => edit("removeAfter", typed)} />
        </FieldRow>
        <SaveLine saving={saving} />
      </form>
    </Panel>
  );
}

/** The settings typed in hours and held in minutes. */
const IN_HOURS: readonly SettingName[] = ["statCorrectionWindowMinutes"];
const shownOf = (name: SettingName, held: number) => String(IN_HOURS.includes(name) ? held / MINUTES_PER_HOUR : held);
const heldOf = (name: SettingName, typed: string) => (IN_HOURS.includes(name) ? Math.round(Number(typed) * MINUTES_PER_HOUR) : Number(typed));

/** Some of the site's numbers as typed over the live ones, and which of them the last save was
 *  refused for: that one says why beside its box while it still holds the refused value (S15.14). */
function useNumbers<Name extends SettingName>(names: readonly Name[], settings: PlatformSettings, problem: string | null) {
  const { values: typed, edit, forget } = useEdits(Object.fromEntries(names.map((name) => [name, shownOf(name, settings[name])])) as Record<Name, string>);
  const refused = names.find((name) => problem === settingRefusals[name](heldOf(name, typed[name])));
  return {
    typed,
    refused,
    forget,
    numbers: () => Object.fromEntries(names.map((name) => [name, heldOf(name, typed[name])])) as Record<Name, number>,
    boxOf: (name: Name) => ({
      id: name,
      value: typed[name],
      parts: IN_HOURS.includes(name),
      onChange: (value: string) => edit(name, value),
      refusal: name === refused ? problem : null,
    }),
  };
}

/** The stat-correction window (spec/07), each team's scouts (spec/19), matchday mode's hours
 *  (spec/12) and whether cards show photos (S12.46), saved together. */
function SiteSettings({ settings, seam }: { settings: PlatformSettings; seam: AdminSeam }) {
  const saving = useSave();
  const { numbers, refused, boxOf, forget } = useNumbers(SITE_SETTINGS, settings, saving.problem);
  const photos = useEdits({ showPlayerPhotos: settings.showPlayerPhotos });
  const { showPlayerPhotos } = photos.values;
  const saved = () => {
    forget();
    photos.forget();
  };
  return (
    <Panel title={siteSettingsTitle}>
      <form onSubmit={(event) => saving.save(event, () => seam.savePlatformSettings({ ...settings, ...numbers(), showPlayerPhotos }), saved)} className={PANEL_BODY}>
        {SITE_SETTINGS.map((name) => (
          <FieldRow key={name} label={siteSettingLabels[name]} htmlFor={name} refusal={boxOf(name).refusal}>
            <NumberBox {...boxOf(name)} />
          </FieldRow>
        ))}
        <FieldRow label={showPlayerPhotosLabel}>
          <TickBox checked={showPlayerPhotos} onChange={(ticked) => photos.edit("showPlayerPhotos", ticked)} labelHidden inTableRow>
            {showPlayerPhotosLabel}
          </TickBox>
        </FieldRow>
        <SaveLine saving={saving} problem={refused === undefined ? saving.problem : null} />
      </form>
    </Panel>
  );
}

const LATE_AFTER = FEEDS.map((feed) => lateAfterSetting(feed));
const lateFeedClass = (column: keyof typeof lateFeedColumns) => `px-3 ${column === "minutes" ? "text-right" : "text-left"}${column === "runs" ? ` ${DESK_ONLY_CELL}` : ""}`;

/** How long each feed may go without data before the Feeds tab says Late and he is emailed
 *  (S15.10), a row a feed. */
function LateFeeds({ settings, seam }: { settings: PlatformSettings; seam: AdminSeam }) {
  const saving = useSave();
  const { typed, numbers, refused, boxOf, forget } = useNumbers(LATE_AFTER, settings, saving.problem);
  return (
    <Panel title={lateFeedsTitle} aside={<span className="text-soft">{lateFeedsHint}</span>}>
      <form onSubmit={(event) => saving.save(event, () => seam.savePlatformSettings({ ...settings, ...numbers() }), forget)}>
        <table aria-label={lateFeedsTitle} className="w-full border-collapse">
          <ColumnHeads columns={lateFeedColumns} classOf={lateFeedClass} />
          <tbody>
            {FEEDS.map((feed) => {
              const box = boxOf(lateAfterSetting(feed));
              return (
                <tr key={feed} className="h-row border-t border-panel-rule">
                  <th scope="row" className={`${lateFeedClass("feed")} font-semibold`}>
                    {FEED_NAMES[feed].name}
                  </th>
                  <td className={`${lateFeedClass("source")} text-soft`}>{capitalised(FEED_NAMES[feed].source)}</td>
                  <td className={`${lateFeedClass("runs")} text-soft`}>{feedRunsWords[feed]}</td>
                  <td className={lateFeedClass("minutes")}>
                    <span className="flex flex-col items-end">
                      <NumberBox {...box} label={lateAfterLabel(feed)} />
                      <FieldRefusal id={box.id} refusal={box.refusal} />
                    </span>
                  </td>
                  <td className={`${lateFeedClass("length")} text-soft`}>{lengthWords(typed[lateAfterSetting(feed)])}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="p-3">
          <SaveLine saving={saving} problem={refused === undefined ? saving.problem : null} />
        </div>
      </form>
    </Panel>
  );
}
