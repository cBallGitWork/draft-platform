import { useState, type FormEvent } from "react";
import { settingRefusals, type SettingName } from "../../../convex/admin/platformSettingDefaults";
import type { ApproveMode } from "../../../convex/positions/positions";
import { FEED_NAMES, FEEDS, lateAfterSetting } from "../../../convex/football/feed/feedSchedule";
import { cancelWords } from "../../shared/controls/words";
import { useChange } from "../../shared/useChange";
import type { Change } from "../../shared/refusal";
import { Choice } from "../../ui/Choice";
import { Confirm } from "../../ui/Confirm";
import { ColumnHeads } from "../../ui/ColumnHeads";
import { Loading, PAGE_STACK, PANEL_BODY, Panel, Problem, Status } from "../../ui/Panel";
import { TickBox } from "../../ui/TickBox";
import { FieldRefusal, FieldRow, refusalIdOf } from "../fields";
import type { AdminSeam, PlatformSettings, PositionsQueue } from "../seam";
import { loadingWords } from "../words";
import { DraftRankingPanel } from "./DraftRankingPanel";
import {
  countAtOnceAsked,
  flagAfterLabel,
  lateAfterLabel,
  lateFeedColumns,
  lateFeedsHint,
  lateFeedsTitle,
  lengthWords,
  modeTitle,
  modeWords,
  removeAfterLabel,
  saveWords,
  settingsSavedWords,
  showPlayerPhotosLabel,
  siteSettingLabels,
  siteSettingsTitle,
  switchModeWords,
  thresholdsTitle,
} from "./words";

// The dashboard's Settings tab (docs/design/approved/admin/1440-settings.png): positions from starts
// and when positions change (spec/06), the draft ranking (spec/04), the site's own settings and how
// long each feed may go without data (spec/15, S15.10). Each panel saves on its own and answers beside its own button.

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
            <Thresholds queue={queue} seam={seam} />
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

/** A panel's save, and whether the last one was made. */
function useSave() {
  const change = useChange();
  const [saved, setSaved] = useState(false);
  return {
    ...change,
    saved,
    save(event: FormEvent<HTMLFormElement>, send: () => Change) {
      event.preventDefault();
      setSaved(false);
      void change.run(send).then(setSaved);
    },
  };
}

/** A panel's Save, its answer beside it: saved, or `problem`, why not. */
function SaveLine({ saving, problem = saving.problem }: { saving: ReturnType<typeof useSave>; problem?: string | null }) {
  return (
    <span className="flex flex-wrap items-center justify-end gap-3">
      <Problem problem={problem} />
      <Status words={saving.saved ? settingsSavedWords : null} className="text-soft" />
      <button type="submit" disabled={saving.busy} className="action">
        {saveWords}
      </button>
    </span>
  );
}

/** A setting's number box; `refusal` ties the reason it was refused to it. */
function NumberBox({ id, label, value, onChange, refusal = null }: { id: string; label?: string; value: string; onChange: (typed: string) => void; refusal?: string | null }) {
  return (
    <input
      id={id}
      type="number"
      required
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-invalid={refusal !== null || undefined}
      aria-describedby={refusal === null ? undefined : refusalIdOf(id)}
      className="text-box w-number-box text-right lg:min-h-0 lg:py-1"
    />
  );
}

/** The starts in a row elsewhere that flag, then remove, a position; the server says why a pair is
 *  refused. */
function Thresholds({ queue, seam }: { queue: PositionsQueue; seam: AdminSeam }) {
  const saving = useSave();
  const [flagAfter, setFlagAfter] = useState(String(queue.thresholds.flagAfter));
  const [removeAfter, setRemoveAfter] = useState(String(queue.thresholds.removeAfter));
  return (
    <Panel title={thresholdsTitle}>
      <form onSubmit={(event) => saving.save(event, () => seam.setChangeThresholds({ flagAfter: Number(flagAfter), removeAfter: Number(removeAfter) }))} className={PANEL_BODY}>
        <FieldRow label={flagAfterLabel} htmlFor="flag-after">
          <NumberBox id="flag-after" value={flagAfter} onChange={setFlagAfter} />
        </FieldRow>
        <FieldRow label={removeAfterLabel} htmlFor="remove-after">
          <NumberBox id="remove-after" value={removeAfter} onChange={setRemoveAfter} />
        </FieldRow>
        <SaveLine saving={saving} />
      </form>
    </Panel>
  );
}

/** Some of the site's numbers as typed, and which of them the last save was refused for: that one
 *  says why beside its box while it still holds the refused value (S15.14). */
function useNumbers<Name extends SettingName>(names: readonly Name[], settings: PlatformSettings, problem: string | null) {
  const [typed, setTyped] = useState(() => Object.fromEntries(names.map((name) => [name, String(settings[name])])) as Record<Name, string>);
  const refused = names.find((name) => problem === settingRefusals[name](Number(typed[name])));
  return {
    typed,
    refused,
    numbers: () => Object.fromEntries(names.map((name) => [name, Number(typed[name])])) as Record<Name, number>,
    boxOf: (name: Name) => ({
      id: name,
      value: typed[name],
      onChange: (value: string) => setTyped((now) => ({ ...now, [name]: value })),
      refusal: name === refused ? problem : null,
    }),
  };
}

/** The stat-correction window (spec/07), each team's scouts (spec/19), matchday mode's hours
 *  (spec/12) and whether cards show photos (S12.46), saved together. */
function SiteSettings({ settings, seam }: { settings: PlatformSettings; seam: AdminSeam }) {
  const saving = useSave();
  const { numbers, refused, boxOf } = useNumbers(SITE_SETTINGS, settings, saving.problem);
  const [showPlayerPhotos, setShowPhotos] = useState(settings.showPlayerPhotos);
  return (
    <Panel title={siteSettingsTitle}>
      <form onSubmit={(event) => saving.save(event, () => seam.savePlatformSettings({ ...settings, ...numbers(), showPlayerPhotos }))} className={PANEL_BODY}>
        {SITE_SETTINGS.map((name) => (
          <FieldRow key={name} label={siteSettingLabels[name]} htmlFor={name} refusal={boxOf(name).refusal}>
            <NumberBox {...boxOf(name)} />
          </FieldRow>
        ))}
        <FieldRow label={showPlayerPhotosLabel}>
          <TickBox checked={showPlayerPhotos} onChange={setShowPhotos} labelHidden inTableRow>
            {showPlayerPhotosLabel}
          </TickBox>
        </FieldRow>
        <SaveLine saving={saving} problem={refused === undefined ? saving.problem : null} />
      </form>
    </Panel>
  );
}

const LATE_AFTER = FEEDS.map((feed) => lateAfterSetting(feed));
const lateFeedClass = (column: keyof typeof lateFeedColumns) => `px-3 ${column === "minutes" ? "text-right" : "text-left"}`;

/** How long each feed may go without data before the Feeds tab says Late and he is emailed
 *  (S15.10), a row a feed. */
function LateFeeds({ settings, seam }: { settings: PlatformSettings; seam: AdminSeam }) {
  const saving = useSave();
  const { typed, numbers, refused, boxOf } = useNumbers(LATE_AFTER, settings, saving.problem);
  return (
    <Panel title={lateFeedsTitle} aside={<span className="text-soft">{lateFeedsHint}</span>}>
      <form onSubmit={(event) => saving.save(event, () => seam.savePlatformSettings({ ...settings, ...numbers() }))}>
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
                  <td className={`${lateFeedClass("source")} text-soft`}>{FEED_NAMES[feed].source}</td>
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
