import { useState } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { NumberBox } from "../rules/NumberBox";
import { SaveBar, type SaveBarEdits } from "../rules/SaveBar";
import { useChange } from "../shared/useChange";
import { Loading, Panel, Problem } from "../ui/Panel";
import { SETTING_LINE, SETTING_ROWS, SettingRow } from "../ui/SettingRow";
import type { LeagueSettingsSeam, Runners } from "./seam";
import {
  byEmailWords,
  coCommissionerEmailLabel,
  coCommissionerHint,
  coCommissionerLabel,
  commissionerLabel,
  leagueSavedWords,
  leagueTitle,
  managerChoiceWords,
  maxTeamsLabel,
  nobodyWords,
  runByLabel,
  runByWords,
  runnersLoadingWords,
  teamsNowWords,
} from "./words";

/** The co-commissioner picker's values beside a manager's email, which never looks like either. */
const NOBODY = "";
const BY_EMAIL = "by-email";

/** The picker's choice, and the email typed once "Someone else, by email" is picked. */
type CoPick = { pick: string; typed: string };

/** The League tab (#1975; docs/design/approved/settings/1440-league.png), for whoever runs the
 *  league: the most teams, with the teams in it now, and who runs it. The commissioner and the admin
 *  name the co-commissioner: nobody, a manager, or anyone else by email. Both save at once through
 *  their own changes, not from the next gameweek (spec/13, Who runs it), each refusal by its own
 *  box. A league with no commissioner says who runs it until its draft instead (spec/01 S01.1). */
export function LeaguePanel({ league, seam }: { league: LeagueSummary; seam: LeagueSettingsSeam }) {
  const runners = seam.useRunners(league.leagueId);
  if (runners === undefined) return <Loading>{runnersLoadingWords}</Loading>;
  return <LeagueRows league={league} seam={seam} runners={runners} />;
}

function LeagueRows({ league, seam, runners }: { league: LeagueSummary; seam: LeagueSettingsSeam; runners: Runners }) {
  const edits = useLeagueEdits(league, seam, runners);
  const { commissioner, coCommissioner, setUpBy } = runners;
  const choices = runners.managers.filter(({ email }) => email !== commissioner?.email);
  return (
    <Panel title={leagueTitle}>
      <div className={SETTING_ROWS}>
        <SettingRow label={maxTeamsLabel}>
          <div className={SETTING_LINE}>
            <NumberBox label={maxTeamsLabel} value={edits.maxTeams} onChange={edits.setMaxTeams} />
            <span className="text-soft">{teamsNowWords(league.teams)}</span>
          </div>
          <Problem problem={edits.maxTeamsProblem} />
        </SettingRow>
        {commissioner === null ? (
          <SettingRow label={runByLabel}>{setUpBy === null ? nobodyWords : runByWords(setUpBy.name)}</SettingRow>
        ) : (
          <>
            <SettingRow label={commissionerLabel}>{commissioner.name}</SettingRow>
            <SettingRow label={coCommissionerLabel} hint={league.powers.names ? coCommissionerHint : undefined}>
              {league.powers.names ? (
                <>
                  <div className={SETTING_LINE}>
                    <select aria-label={coCommissionerLabel} className="text-box" value={edits.co.pick} onChange={(event) => edits.setCo({ ...edits.co, pick: event.target.value })}>
                      <option value={NOBODY}>{nobodyWords}</option>
                      {choices.map(({ email, name, teamName }) => (
                        <option key={email} value={email}>
                          {managerChoiceWords(name, teamName)}
                        </option>
                      ))}
                      <option value={BY_EMAIL}>{byEmailWords}</option>
                    </select>
                    {edits.co.pick === BY_EMAIL && (
                      <input
                        type="email"
                        aria-label={coCommissionerEmailLabel}
                        className="text-box"
                        value={edits.co.typed}
                        onChange={(event) => edits.setCo({ ...edits.co, typed: event.target.value })}
                      />
                    )}
                  </div>
                  <Problem problem={edits.coProblem} />
                </>
              ) : (
                (coCommissioner?.name ?? nobodyWords)
              )}
            </SettingRow>
          </>
        )}
      </div>
      <SaveBar draft={edits.bar} notSaved appliesFrom={false} savedWords={() => null} savedNote={edits.saved && edits.bar.unchanged ? leagueSavedWords : null} />
    </Panel>
  );
}

/** The co-commissioner as the picker starts on him: nobody, a manager in it, or anyone else by email. */
function pickOf(runners: Runners): CoPick {
  const email = runners.coCommissioner?.email;
  if (email === undefined) return { pick: NOBODY, typed: "" };
  const isManager = runners.managers.some((manager) => manager.email === email);
  return isManager ? { pick: email, typed: "" } : { pick: BY_EMAIL, typed: email };
}

/** The email a pick names, or null for nobody. */
const emailOf = ({ pick, typed }: CoPick): string | null => (pick === NOBODY ? null : pick === BY_EMAIL ? typed.trim() : pick);

/** The tab's draft of the most teams and the co-commissioner: until edited, each as the league
 *  holds it. Save makes each change that differs, apart, and keeps one refused to try again. */
function useLeagueEdits(league: LeagueSummary, seam: LeagueSettingsSeam, runners: Runners) {
  const [maxTeams, setMaxTeams] = useState<number | null>(null);
  const [co, setCo] = useState<CoPick | null>(null);
  const [saved, setSaved] = useState(false);
  const maxSaving = useChange();
  const coSaving = useChange();
  const shownMax = maxTeams ?? league.maxTeams;
  const shownCo = co ?? pickOf(runners);
  const savedCo = runners.coCommissioner?.email ?? null;
  // NaN, a box left without a number, is a change, which the server refuses.
  const maxChanged = maxTeams !== null && maxTeams !== league.maxTeams;
  const coChanged = co !== null && emailOf(co) !== savedCo;

  function drop() {
    setMaxTeams(null);
    setCo(null);
    setSaved(false);
    maxSaving.clear();
    coSaving.clear();
  }
  async function saveDraft() {
    let made = true;
    if (maxChanged) {
      if (await maxSaving.run(() => seam.setMaxTeams(league.leagueId, shownMax))) setMaxTeams(null);
      else made = false;
    }
    if (coChanged) {
      if (await coSaving.run(() => seam.nameCoCommissioner(league.leagueId, emailOf(shownCo)))) setCo(null);
      else made = false;
    }
    setSaved(made);
  }
  const bar: SaveBarEdits = {
    unchanged: !maxChanged && !coChanged,
    overtaken: false,
    savedFrom: null,
    changesFrom: 0,
    busy: maxSaving.busy || coSaving.busy,
    problem: null,
    drop,
    saveDraft,
  };
  return {
    maxTeams: shownMax,
    co: shownCo,
    saved,
    maxTeamsProblem: maxSaving.problem,
    coProblem: coSaving.problem,
    bar,
    setMaxTeams(value: number) {
      setMaxTeams(value);
      setSaved(false);
    },
    setCo(value: CoPick) {
      setCo(value);
      setSaved(false);
    },
  };
}
