import { useId, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { TEAM_NAME_MAX } from "../../convex/leagues/leagueLimits";
import { inkOn } from "../../convex/football/clubs/clubColours";
import { TEAM_COLOURS, TEAM_COLOUR_VALUES, teamPaintOf, type TeamColour } from "../../convex/shared/teamColours";
import { firstCharacters, nameKey, unmarked } from "../../convex/shared/typedText";
import { SETTING_LINE, SETTING_ROWS, SettingRow } from "../ui/SettingRow";
import { useChange } from "../shared/useChange";
import { AwayModePanel } from "./AwayModePanel";
import { NoTeamYet } from "./NoTeamYet";
import { Loading, PAGE_STACK, PageSection, Panel, Problem, Status, TEXT_INKS } from "../ui/Panel";
import { TickMark } from "../ui/TickBox";
import type { LeagueTable } from "../table/seam";
import { TeamPage } from "./header/TeamHeader";
import type { MyTeamSeam, TeamSettings, TeamSettingsChanges } from "./seam";
import { SettingsPreview } from "./SettingsPreview";
import {
  adminEditingWords,
  colourSlotLabels,
  discardSettingsWords,
  nameTakenWords,
  noColourWords,
  randomColoursWords,
  saveSettingsWords,
  secondFirstWords,
  teamColourNames,
  teamNameLabel,
  teamNameLimitWords,
  TEAM_SETTINGS_TITLE,
  teamSettingsLoadingWords,
  teamSettingsSavedWords,
} from "./words";

/** The three colour slots, first to third: the first required, the other two None (null) or a colour. */
type Slots = [TeamColour | null, TeamColour | null, TeamColour | null];

const slotsOf = (colours: readonly TeamColour[]): Slots => [colours[0] ?? null, colours[1] ?? null, colours[2] ?? null];
/** The colours as saved: the first, then the second and third while set; a third waits on a second. */
const coloursOf = ([first, second, third]: Slots): TeamColour[] =>
  [first, second, second === null ? null : third].filter((colour): colour is TeamColour => colour !== null);

/** Save and Discard's height on the desk (the approved picture). */
const DESK_ACTION = "lg:min-h-8";

/** My team's Settings tab (spec/12 S12.32, S12.33; docs/design/approved/team/, README "Settings"):
 *  the team's name and its three colours, saved together by one Save, beside a Preview of them, and
 *  under them its Away mode switch (`S12.85`). */
export function TeamSettingsPage({ league, seam }: { league: LeagueSummary; seam: MyTeamSeam }) {
  if (league.teamName === null) return <NoTeamYet title={TEAM_SETTINGS_TITLE} league={league} seam={seam} />;
  return (
    <TeamPage league={league} teamName={league.teamName} seam={seam}>
      <MySettings league={league} seam={seam} />
    </TeamPage>
  );
}

function MySettings({ league, seam }: { league: LeagueSummary; seam: MyTeamSeam }) {
  const settings = seam.useTeamSettings(league.leagueId);
  const table = seam.useLeagueTable(league.leagueId);
  const changes = seam.useTeamSettingsChanges();
  return (
    <div className={`mt-2 ${PAGE_STACK}`}>
      {settings === undefined ? <SettingsLoading /> : <SettingsForm settings={settings} changes={changes} table={table} />}
      <div className="lg:grid lg:grid-cols-team-settings lg:gap-2">
        <AwayModePanel league={league} seam={seam} />
      </div>
    </div>
  );
}

/** The same settings of a team the admin doesn't manage (spec/15, The admin; the approved
 *  1440-settings-admin.png), opened from that team's page. My team's tabs and readings are the
 *  caller's own team's, so neither shows. */
export function OtherTeamSettingsPage({ league, teamId, seam }: { league: LeagueSummary; teamId: Id<"teams">; seam: MyTeamSeam }) {
  const settings = seam.useOtherTeamSettings(league.leagueId, teamId);
  const table = seam.useLeagueTable(league.leagueId);
  const changes = seam.useTeamSettingsChanges();
  if (settings === undefined) return <SettingsLoading />;
  return (
    <div className={PAGE_STACK}>
      <PageSection title={settings.name} paint={teamPaintOf(settings.colours)}>
        <div className="mt-2">
          <SettingsForm settings={settings} changes={changes} table={table} asAdmin />
        </div>
      </PageSection>
    </div>
  );
}

const SettingsLoading = () => <Loading className="bg-panel px-3 py-2">{teamSettingsLoadingWords}</Loading>;

function SettingsForm({ settings, changes, table, asAdmin = false }: { settings: TeamSettings; changes: TeamSettingsChanges; table: LeagueTable | undefined; asAdmin?: boolean }) {
  // Only what he has changed and not saved: null follows the server, so another team's rename, or his
  // own name saved while its colours were refused, never throws away the rest of his edits.
  const [typed, setTyped] = useState<string | null>(null);
  const [picked, setPicked] = useState<Slots | null>(null);
  const [taken, setTaken] = useState(false);
  // "Saved" beside Save from a save that went through until the next change (S12.78).
  const [saved, setSaved] = useState(false);
  const change = useChange();
  const nameId = useId();
  const takenId = useId();

  const name = typed ?? settings.name;
  const slots = picked ?? slotsOf(settings.colours);
  const newName = unmarked(name);
  const colours = coloursOf(slots);
  const renamed = newName !== settings.name;
  const recoloured = colours.join() !== settings.colours.join();
  // Saving the random colours counts as choosing them (S12.33), so Save is live until he does. The
  // admin can't choose them for him, so has nothing to save until something changes.
  const chosen = asAdmin || settings.coloursChosen;
  const saveLive = (renamed || recoloured || !chosen) && slots[0] !== null && newName !== "" && !taken;

  function pick(slot: number, colour: TeamColour | null) {
    const [first, second, third] = slots;
    setSaved(false);
    // A third already set clears when the second goes back to None.
    setPicked(slot === 0 ? [colour, second, third] : slot === 1 ? [first, colour, colour === null ? null : third] : [first, second, colour]);
  }

  function forgetEdits() {
    setTyped(null);
    setPicked(null);
    setTaken(false);
  }

  async function save() {
    setSaved(false);
    // The name is checked on Save; a taken one is said on its edge, and Save waits (spec/13, Teams).
    if (renamed && settings.others.some((other) => nameKey(other.name) === nameKey(newName))) {
      setTaken(true);
      return;
    }
    const made = await change.run(async () => {
      const refused = renamed ? await changes.rename(settings.teamId, newName) : null;
      if (refused !== null || (!recoloured && chosen)) return refused;
      return changes.setColours(settings.teamId, colours);
    });
    if (made) {
      forgetEdits();
      setSaved(true);
    }
  }

  function discard() {
    forgetEdits();
    change.clear();
  }

  return (
    <div className="grid items-start gap-2 lg:grid-cols-team-settings">
      <Panel title={TEAM_SETTINGS_TITLE}>
        <div className={SETTING_ROWS}>
          {asAdmin && <p className="border-b border-panel-rule px-3 py-2 text-soft">{adminEditingWords}</p>}
          <SettingRow label={teamNameLabel} labelId={nameId} tight>
            <div className={SETTING_LINE}>
              <input
                type="text"
                aria-labelledby={nameId}
                aria-invalid={taken || undefined}
                aria-describedby={taken ? takenId : undefined}
                value={name}
                onChange={(event) => {
                  setTyped(firstCharacters(event.target.value, TEAM_NAME_MAX));
                  setTaken(false);
                  setSaved(false);
                }}
                size={TEAM_NAME_MAX}
                className="text-box max-w-full aria-invalid:border-event lg:min-h-8.5 lg:w-95"
              />
              {taken ? (
                <span id={takenId} className="text-event">
                  {nameTakenWords}
                </span>
              ) : (
                <span className="text-soft">{teamNameLimitWords}</span>
              )}
            </div>
          </SettingRow>
          {colourSlotLabels.map((label, slot) => (
            <ColourRow
              key={label}
              label={label}
              chosen={slots[slot] ?? null}
              optional={slot > 0}
              waiting={slot === 2 && slots[1] === null}
              onPick={(colour) => pick(slot, colour)}
            />
          ))}
          <div className="flex flex-wrap items-center gap-3 px-3 py-3">
            <button type="button" disabled={!saveLive || change.busy} onClick={() => void save()} className={`${saveLive ? "action" : "action-idle"} ${DESK_ACTION}`}>
              {saveSettingsWords}
            </button>
            {(renamed || recoloured) && (
              <button type="button" onClick={discard} className={`secondary-action ${DESK_ACTION}`}>
                {discardSettingsWords}
              </button>
            )}
            {!chosen && <span className="text-soft">{randomColoursWords}</span>}
            <Status words={saved ? teamSettingsSavedWords : null} className="text-soft" />
          </div>
          <Problem problem={change.problem} />
        </div>
      </Panel>
      {/* A name that can't be saved, blank or taken, leaves the saved one showing (the approved picture). */}
      <SettingsPreview name={newName === "" || taken ? settings.name : newName} saved={settings.name} colours={colours} others={settings.others} table={table} />
    </div>
  );
}

const NONE_SHAPE = "min-w-tap border border-soft px-2 lg:min-h-chip";

/** One colour slot's row: the 16 swatches, None on the second and third, and the chosen one's
 *  name. The third waits, greyed, until a second is picked. */
function ColourRow({
  label,
  chosen,
  optional,
  waiting,
  onPick,
}: {
  label: string;
  chosen: TeamColour | null;
  optional: boolean;
  waiting: boolean;
  onPick: (colour: TeamColour | null) => void;
}) {
  const labelId = useId();
  return (
    <SettingRow label={label} labelId={labelId} tight>
      <div role="group" aria-labelledby={labelId} className={SETTING_LINE}>
        <span className={`flex flex-wrap gap-2 ${waiting ? "opacity-50" : ""}`}>
          {TEAM_COLOURS.map((colour) => (
            <Swatch key={colour} colour={colour} chosen={colour === chosen} disabled={waiting} onPick={() => onPick(colour)} />
          ))}
        </span>
        {optional ? (
          <button
            type="button"
            aria-pressed={chosen === null}
            disabled={waiting}
            onClick={() => onPick(null)}
            className={`${NONE_SHAPE} min-h-tap ${chosen === null ? "outline-2 outline-offset-1 outline-fact outline-solid" : ""}`}
          >
            {noColourWords}
          </button>
        ) : (
          // None's room, kept on the desk so the three rows' colour names line up (the approved picture).
          <span aria-hidden className={`${NONE_SHAPE} invisible hidden lg:block`}>
            {noColourWords}
          </span>
        )}
        <span className={waiting ? "text-muted" : undefined}>{waiting ? secondFirstWords : chosen === null ? noColourWords : teamColourNames[chosen]}</span>
      </div>
    </SettingRow>
  );
}

/** One palette colour, with its rim; the chosen one ringed and ticked in the ink that reads on it. */
function Swatch({ colour, chosen, disabled, onPick }: { colour: TeamColour; chosen: boolean; disabled: boolean; onPick: () => void }) {
  const value = TEAM_COLOUR_VALUES[colour];
  return (
    <button
      type="button"
      aria-label={teamColourNames[colour]}
      aria-pressed={chosen}
      disabled={disabled}
      onClick={onPick}
      style={{ backgroundColor: value }}
      className={`grid size-tap place-items-center border border-muted lg:size-chip ${TEXT_INKS[inkOn(value)]} ${chosen ? "outline-2 outline-offset-1 outline-fact outline-solid" : ""}`}
    >
      {chosen && <TickMark className="size-tick-mark stroke-current" />}
    </button>
  );
}
