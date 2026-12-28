import { useState, type ReactNode } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { NumberBox } from "../rules/NumberBox";
import { SaveBar, type SaveBarEdits } from "../rules/SaveBar";
import { useChange } from "../shared/useChange";
import { Loading, PAGE_STACK, Panel, Problem } from "../ui/Panel";
import { SETTING_LINE, SETTING_ROWS, SettingRow } from "../ui/SettingRow";
import { HandOnPanel } from "./HandOnPanel";
import { emailOf, pickOf, PersonPicker, type PersonPick } from "./PersonPicker";
import type { LeagueSettingsSeam, Runners } from "./seam";
import { StepDownPanel } from "./StepDownPanel";
import {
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

const LEFT_COLUMN = `${PAGE_STACK} min-w-0`;
const RIGHT_COLUMN = PAGE_STACK;

/** The League tab (#1975; docs/design/approved/settings/1440-league.png), for whoever runs the
 *  league: the League panel on the left, and Hand the league on (HandOnPanel.tsx), or the
 *  co-commissioner's Step down (StepDownPanel.tsx), with `foot` (Delete league) on the right,
 *  Hand it on waiting while the panel has a change not saved. */
export function LeagueTab({ league, seam, draft, foot }: { league: LeagueSummary; seam: LeagueSettingsSeam; draft: LeagueDraft; foot: ReactNode }) {
  const runners = seam.useRunners(league.leagueId);
  return (
    <div className="grid items-start gap-2 lg:grid-cols-table">
      {runners === undefined ? (
        <>
          <Loading>{runnersLoadingWords}</Loading>
          <div className={RIGHT_COLUMN}>{foot}</div>
        </>
      ) : (
        <LeagueColumns league={league} seam={seam} runners={runners} draft={draft} foot={foot} />
      )}
    </div>
  );
}

function LeagueColumns({ league, seam, runners, draft, foot }: { league: LeagueSummary; seam: LeagueSettingsSeam; runners: Runners; draft: LeagueDraft; foot: ReactNode }) {
  const edits = useLeagueEdits(league, seam, runners, draft);
  return (
    <>
      <div className={LEFT_COLUMN}>
        <LeaguePanel league={league} runners={runners} edits={edits} />
      </div>
      <div className={RIGHT_COLUMN}>
        <HandOnPanel league={league} seam={seam} runners={runners} unsaved={!edits.bar.unchanged} />
        <StepDownPanel league={league} seam={seam} />
        {foot}
      </div>
    </>
  );
}

/** The most teams, with the teams in it now, and who runs it. The commissioner and the admin name
 *  the co-commissioner: nobody, a manager, or anyone else by email. Both save at once through their
 *  own changes, not from the next gameweek (spec/13, Who runs it), each refusal by its own box. A
 *  league with no commissioner says who runs it until its draft instead (spec/01 S01.1). */
function LeaguePanel({ league, runners, edits }: { league: LeagueSummary; runners: Runners; edits: LeagueEdits }) {
  const { commissioner, coCommissioner, setUpBy } = runners;
  const choices = runners.managers
    .filter(({ email }) => email !== commissioner?.email)
    .map(({ email, name, teamName }) => ({ email, label: managerChoiceWords(name, teamName) }));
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
                  <PersonPicker
                    label={coCommissionerLabel}
                    emailLabel={coCommissionerEmailLabel}
                    noOne={nobodyWords}
                    people={choices}
                    value={edits.co}
                    onChange={edits.setCo}
                    className={SETTING_LINE}
                    boxes="w-person-picker max-w-full"
                  />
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

type LeagueEdits = ReturnType<typeof useLeagueEdits>;
export type LeagueDraft = ReturnType<typeof useLeagueDraft>;

/** The tab's draft of the most teams and the co-commissioner, null until edited. Held above the
 *  tabs, as the rules edits are, so opening another tab part-way loses nothing (#4168). */
export function useLeagueDraft() {
  const [maxTeams, setMaxTeams] = useState<number | null>(null);
  const [co, setCo] = useState<PersonPick | null>(null);
  return { maxTeams, setMaxTeams, co, setCo };
}

/** The tab's edits of its `draft`: until edited, each as the league holds it. Save makes each
 *  change that differs, apart, and keeps one refused to try again. */
function useLeagueEdits(league: LeagueSummary, seam: LeagueSettingsSeam, runners: Runners, { maxTeams, setMaxTeams, co, setCo }: LeagueDraft) {
  const [saved, setSaved] = useState(false);
  const maxSaving = useChange();
  const coSaving = useChange();
  const shownMax = maxTeams ?? league.maxTeams;
  const shownCo = co ?? pickOf(runners.coCommissioner?.email, runners.managers);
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
    setCo(value: PersonPick) {
      setCo(value);
      setSaved(false);
    },
  };
}
