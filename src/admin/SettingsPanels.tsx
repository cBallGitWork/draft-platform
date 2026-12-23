import { useState, type FormEvent } from "react";
import { settingRefusals, type SettingName } from "../../convex/admin/platformSettingDefaults";
import type { ApproveMode } from "../../convex/positions/positions";
import { useChoiceAmong } from "../shared/useChoiceAmong";
import { Choice } from "../ui/Choice";
import { Loading, PANEL_BODY, Panel } from "../ui/Panel";
import { TickBox } from "../ui/TickBox";
import { ClubSelect, NumberField } from "./fields";
import type { PanelProps } from "./panelProps";
import type { PlatformSettings } from "./seam";
import {
  approveClubWords,
  clubLabel,
  clubTitle,
  flagAfterLabel,
  modeTitle,
  modeWords,
  removeAfterLabel,
  saveSiteSettingsWords,
  saveThresholdsWords,
  showPlayerPhotosLabel,
  siteSettingLabels,
  siteSettingsLoadingWords,
  siteSettingsTitle,
  switchModeWords,
  thresholdsTitle,
} from "./words";

const CLUB_ID = "approve-club";
const APPROVE_MODES: readonly ApproveMode[] = ["proposals", "countAtOnce"];

// Approving a club whole, positions from starts (spec/06, The admin oversees them), when positions
// change (spec/06, When positions change), and the site's own settings (spec/15).

export function ApproveClub({ queue, seam, change }: PanelProps) {
  const [clubCode, choose] = useChoiceAmong(queue.clubs.map((club) => club.code));
  return (
    <Panel title={clubTitle}>
      <div className="flex flex-wrap items-end gap-2 p-3">
        <ClubSelect id={CLUB_ID} label={clubLabel} clubs={queue.clubs} value={clubCode} choose={choose} />
        <button
          type="button"
          disabled={change.busy || clubCode === undefined}
          onClick={() => clubCode !== undefined && void change.run(() => seam.approveClub(clubCode))}
          className="secondary-action"
        >
          {approveClubWords}
        </button>
      </div>
    </Panel>
  );
}

/** Both ways as butted keys, the one the league is on pressed in (the approved settings picture). */
export function ApproveMode({ queue, seam, change }: PanelProps) {
  return (
    <Panel title={modeTitle}>
      <div className={PANEL_BODY}>
        <Choice
          label={modeTitle}
          name="approve-mode"
          options={APPROVE_MODES}
          words={switchModeWords}
          chosen={queue.approveMode}
          onChoose={(mode) => void change.run(() => seam.setApproveMode(mode))}
          labelShown={false}
          disabled={change.busy}
        />
        <p className="text-soft">{modeWords}</p>
      </div>
    </Panel>
  );
}

/** The thresholds a run of starts elsewhere flags, then removes, a position at; the server says
 *  why a pair is refused. */
export function Thresholds({ queue, seam, change }: PanelProps) {
  const [flagAfter, setFlagAfter] = useState(String(queue.thresholds.flagAfter));
  const [removeAfter, setRemoveAfter] = useState(String(queue.thresholds.removeAfter));
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void change.run(() => seam.setChangeThresholds({ flagAfter: Number(flagAfter), removeAfter: Number(removeAfter) }));
  }
  const fields = [
    { id: "flag-after", label: flagAfterLabel, value: flagAfter, set: setFlagAfter },
    { id: "remove-after", label: removeAfterLabel, value: removeAfter, set: setRemoveAfter },
  ];
  return (
    <Panel title={thresholdsTitle}>
      <form onSubmit={save} className={PANEL_BODY}>
        {fields.map((field) => (
          <NumberField key={field.id} id={field.id} label={field.label} value={field.value} onChange={field.set} />
        ))}
        <button type="submit" disabled={change.busy} className="secondary-action self-start">
          {saveThresholdsWords}
        </button>
      </form>
    </Panel>
  );
}

const SITE_SETTINGS = Object.keys(siteSettingLabels) as SettingName[];

/** The site's own settings (spec/15, #1555): the stat-correction window (spec/07), each team's
 *  scouts (spec/19), matchday mode's hours (spec/12) and whether cards show photos (S12.46), saved
 *  together; the server says why a value is refused. */
export function SiteSettings({ seam, change }: Omit<PanelProps, "queue">) {
  const settings = seam.usePlatformSettings();
  return (
    <Panel title={siteSettingsTitle}>
      {settings === undefined ? (
        <Loading className="p-3">{siteSettingsLoadingWords}</Loading>
      ) : (
        <SiteSettingsForm settings={settings} seam={seam} change={change} />
      )}
    </Panel>
  );
}

function SiteSettingsForm({ settings, seam, change }: { settings: PlatformSettings } & Omit<PanelProps, "queue">) {
  const [typed, setTyped] = useState(() => Object.fromEntries(SITE_SETTINGS.map((name) => [name, String(settings[name])])));
  const [showPhotos, setShowPhotos] = useState(settings.showPlayerPhotos);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const numbers = Object.fromEntries(SITE_SETTINGS.map((name) => [name, Number(typed[name])])) as Record<SettingName, number>;
    void change.run(() => seam.savePlatformSettings({ ...numbers, showPlayerPhotos: showPhotos }));
  }
  // The field a refusal names, while it still holds the refused value (S15.14).
  const refusalOf = (name: SettingName) => (change.problem === settingRefusals[name](Number(typed[name])) ? change.problem : null);
  return (
    <form onSubmit={save} className={PANEL_BODY}>
      {SITE_SETTINGS.map((name) => (
        <NumberField
          key={name}
          id={name}
          label={siteSettingLabels[name]}
          value={typed[name]}
          onChange={(value) => setTyped({ ...typed, [name]: value })}
          refusal={refusalOf(name)}
        />
      ))}
      <TickBox checked={showPhotos} onChange={setShowPhotos}>
        {showPlayerPhotosLabel}
      </TickBox>
      <button type="submit" disabled={change.busy} className="secondary-action self-start">
        {saveSiteSettingsWords}
      </button>
    </form>
  );
}
