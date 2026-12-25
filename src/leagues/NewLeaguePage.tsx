import { Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { FEWEST_TEAMS, MOST_TEAMS, USUAL_TEAMS } from "../../convex/leagues/leagueLimits";
import { isEmailAddress, normaliseEmail } from "../../convex/signIn/emailAddress";
import { ADMIN_PATH } from "../admin/paths";
import { ADMIN_TITLE } from "../admin/words";
import { useChange } from "../shared/useChange";
import { PREMIER_LEAGUE_TITLE, SCOTTISH_PREMIERSHIP_TITLE } from "../shared/words";
import { Choice } from "../ui/Choice";
import { PAGE_STACK, PageSection, Panel, PANEL_BODY, Problem } from "../ui/Panel";
import { PlateTabs } from "../ui/PlateTabs";
import { SETTING_ROWS, SettingRow } from "../ui/SettingRow";
import { TickBox } from "../ui/TickBox";
import type { LeaguesSeam } from "./seam";
import { BackToLeagues, SIDE_PANEL_LINK } from "./LeagueLinks";
import { LEAGUES_PATH } from "./paths";
import {
  adminWords,
  createLeagueHint,
  GAME_MODES,
  gameModeFixedWords,
  gameModeHints,
  gameModeWords,
  LEAGUES_TITLE,
  leagueNameHint,
  maxTeamsHint,
  needsWords,
  NEW_LEAGUE_TABS,
  NEW_LEAGUE_TITLE,
  newLeagueLabels,
  newLeagueTabsLabel,
  newLeagueTabWords,
  noCommissionerWords,
  type GameModeKey,
  type NewLeagueTab,
} from "./words";

const NAME_LABEL_ID = "league-name-label";
const NAME_HINT_ID = "league-name-hint";
const MAX_TEAMS_LABEL_ID = "league-max-teams-label";
const MAX_TEAMS_HINT_ID = "league-max-teams-hint";
const EMAIL_LABEL_ID = "league-commissioner-label";
const EMAIL_HINT_ID = "league-commissioner-hint";
/** The game mode keys' radio group's name. */
const GAME_MODE_NAME = "game-mode";

/** A text field in the form, at the picture's width rather than the panel's. */
const TEXT_FIELD = "text-box w-full max-w-130";
const NO_CHANGE = () => {};

/** What the form holds, as typed, whichever tab shows. */
interface Form {
  name: string;
  maxTeams: string;
  mode: GameModeKey;
  email: string;
  noCommissioner: boolean;
}
const EMPTY_FORM: Form = { name: "", maxTeams: String(USUAL_TEAMS), mode: "normal", email: "", noCommissioner: false };

/** What the league still needs before it can be made, in the tabs' order; null when nothing. A name
 *  too long is the server's to refuse, in its words. */
function needsOf({ name, maxTeams, email, noCommissioner }: Form): string | null {
  if (name.trim() === "") return needsWords.name;
  const teams = Number(maxTeams);
  if (!Number.isInteger(teams) || teams < FEWEST_TEAMS || teams > MOST_TEAMS) return needsWords.maxTeams;
  if (!isEmailAddress(normaliseEmail(email))) return noCommissioner ? needsWords.setUpEmail : needsWords.commissionerEmail;
  return null;
}

/** The admin's "Create a league" (spec/13, Creating a league), built to its approved pictures
 *  (docs/design/approved/leagues-new): a tab each for the league's name and maximum teams, its game
 *  mode (spec/22 S22.2) and competitions, and its commissioner's email (with no commissioner, its
 *  set-up manager's: spec/01 S01.1), one form kept as the tabs switch, with Create the league at the
 *  foot of each and the Admin panel beside it. Once made, it is on the admin's leagues page. */
export function NewLeaguePage({ createLeague }: { createLeague: LeaguesSeam["createLeague"] }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState<NewLeagueTab>("league");
  const [form, setForm] = useState(EMPTY_FORM);
  const { busy: creating, problem, run } = useChange();
  const needs = needsOf(form);
  const change = (changed: Partial<Form>) => setForm({ ...form, ...changed });

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { name, maxTeams, email, noCommissioner, mode } = form;
    const league = { name, maxTeams: Number(maxTeams), commissionerEmail: email, noCommissioner, classic: mode === "classic" };
    if (await run(() => createLeague(league))) void navigate({ to: LEAGUES_PATH });
  }

  return (
    <PageSection
      title={NEW_LEAGUE_TITLE}
      aside={<PlateTabs label={newLeagueTabsLabel} tabs={NEW_LEAGUE_TABS} words={newLeagueTabWords} chosen={tab} choose={setTab} />}
      className={PAGE_STACK}
    >
      <div className="grid items-start gap-2 lg:grid-cols-table">
        <Panel title={newLeagueTabWords[tab]}>
          <Problem problem={problem} />
          <form onSubmit={create} className={`${SETTING_ROWS} rule-controls`}>
            {tab === "league" && <LeagueRows form={form} change={change} />}
            {tab === "game" && <GameRows form={form} change={change} />}
            {tab === "commissioner" && <CommissionerRows form={form} change={change} />}
            <div className="flex flex-wrap items-center gap-4 px-3 py-3">
              <BackToLeagues className="mr-auto" />
              {needs !== null && <p className="text-soft">{needs}</p>}
              <button type="submit" disabled={creating || needs !== null} className={needs === null ? "action" : "action-idle"}>
                {newLeagueLabels.create}
              </button>
            </div>
          </form>
        </Panel>
        <Panel title={adminWords}>
          <div className={PANEL_BODY}>
            <Link to={ADMIN_PATH} className={SIDE_PANEL_LINK}>
              {ADMIN_TITLE}
            </Link>
            <Link to={LEAGUES_PATH} className={SIDE_PANEL_LINK}>
              {LEAGUES_TITLE}
            </Link>
          </div>
        </Panel>
      </div>
    </PageSection>
  );
}

type RowsProps = { form: Form; change(changed: Partial<Form>): void };

function LeagueRows({ form, change }: RowsProps) {
  return (
    <>
      <SettingRow label={newLeagueLabels.name} labelId={NAME_LABEL_ID} hint={<p id={NAME_HINT_ID}>{leagueNameHint}</p>}>
        <input
          aria-labelledby={NAME_LABEL_ID}
          aria-describedby={NAME_HINT_ID}
          required
          value={form.name}
          onChange={(event) => change({ name: event.target.value })}
          className={TEXT_FIELD}
        />
      </SettingRow>
      <SettingRow label={newLeagueLabels.maxTeams} labelId={MAX_TEAMS_LABEL_ID} hint={<p id={MAX_TEAMS_HINT_ID}>{maxTeamsHint}</p>}>
        <input
          aria-labelledby={MAX_TEAMS_LABEL_ID}
          aria-describedby={MAX_TEAMS_HINT_ID}
          type="number"
          required
          min={FEWEST_TEAMS}
          max={MOST_TEAMS}
          step={1}
          value={form.maxTeams}
          onChange={(event) => change({ maxTeams: event.target.value })}
          className="text-box w-wide-number-box"
        />
      </SettingRow>
    </>
  );
}

/** The game mode, and the competitions, a placeholder until a league can choose them (spec/04
 *  S04.10, S04.41; #1429): every league plays the Premier League. */
function GameRows({ form, change }: RowsProps) {
  return (
    <>
      <SettingRow
        label={newLeagueLabels.gameMode}
        hint={
          <>
            <p role="status">{gameModeHints[form.mode]}</p>
            <p className="mt-1 text-muted">{gameModeFixedWords}</p>
          </>
        }
      >
        <Choice
          label={newLeagueLabels.gameMode}
          labelShown={false}
          name={GAME_MODE_NAME}
          options={GAME_MODES}
          words={gameModeWords}
          chosen={form.mode}
          onChoose={(mode) => change({ mode })}
        />
      </SettingRow>
      <SettingRow label={newLeagueLabels.competitions} muted>
        <TickBox checked disabled onChange={NO_CHANGE}>
          {PREMIER_LEAGUE_TITLE}
        </TickBox>
        <TickBox checked={false} disabled onChange={NO_CHANGE}>
          <span className="text-muted">{SCOTTISH_PREMIERSHIP_TITLE}</span>
        </TickBox>
      </SettingRow>
    </>
  );
}

function CommissionerRows({ form, change }: RowsProps) {
  return (
    <>
      <SettingRow
        label={form.noCommissioner ? newLeagueLabels.setUpEmail : newLeagueLabels.commissionerEmail}
        labelId={EMAIL_LABEL_ID}
        hint={<p id={EMAIL_HINT_ID}>{createLeagueHint}</p>}
      >
        <input
          aria-labelledby={EMAIL_LABEL_ID}
          aria-describedby={EMAIL_HINT_ID}
          type="email"
          required
          value={form.email}
          onChange={(event) => change({ email: event.target.value })}
          className={TEXT_FIELD}
        />
      </SettingRow>
      <SettingRow label={noCommissionerWords}>
        <TickBox checked={form.noCommissioner} onChange={(noCommissioner) => change({ noCommissioner })}>
          <span>
            <span className="sr-only">{noCommissionerWords}.</span> {newLeagueLabels.noCommissioner}
          </span>
        </TickBox>
      </SettingRow>
    </>
  );
}
