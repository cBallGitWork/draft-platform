import { useState, type FormEvent } from "react";
import { BackToLeagues } from "../../leagues/LeagueLinks";
import { testSignInAddress } from "../../signIn/paths";
import { Notice, PANEL_BODY, Panel, PanelNote } from "../../ui/Panel";
import type { Changing } from "../../shared/useChange";
import { LabelledField } from "../fields";
import { moreTestLeaguesWords, testLeagueLabel } from "../words";
import type { BotLeagues, TestLeagueMade, TestLeagueSeam } from "./seam";
import {
  botLabel,
  leagueSeededWords,
  noBotsWords,
  openAsHint,
  openAsWords,
  seedLeagueHint,
  seedLeagueWords,
  signInAsWords,
  testLeagueTitle,
} from "./words";

// Test mode's Test league panel (spec/20 S20.27, S20.28; #3087, #3088): the admin seeds a league of
// bots, and signs in as any of them in a tab of its own. Shown with test mode's other panels
// (../TestModePanel.tsx), so on staging only.

type TestLeagueProps = { seam: TestLeagueSeam; change: Changing };

export function TestLeaguePanel({ seam, change }: TestLeagueProps) {
  const [made, setMade] = useState<TestLeagueMade | null>(null);
  const found = seam.useBots();
  function seed() {
    setMade(null);
    void change.run(() => seam.seed(), setMade);
  }
  return (
    <Panel title={testLeagueTitle}>
      <div className={PANEL_BODY}>
        <button type="button" onClick={seed} disabled={change.busy} className="secondary-action self-start">
          {seedLeagueWords}
        </button>
        {made !== null && (
          <>
            <Notice>{leagueSeededWords(made)}</Notice>
            <BackToLeagues />
          </>
        )}
      </div>
      <PanelNote edge="b">{seedLeagueHint}</PanelNote>
      {found !== undefined && (found.leagues.length === 0 ? <PanelNote edge="b">{noBotsWords}</PanelNote> : <SignInAsBot leagues={found.leagues} seam={seam} change={change} />)}
      {found?.more && <PanelNote edge="b">{moreTestLeaguesWords}</PanelNote>}
    </Panel>
  );
}

/** Picks a league and one of its bots, and asks for the link that opens him. The link is his to
 *  press, as a tab the page opened itself could be stopped as a pop-up, and it hands the new tab
 *  nothing of this one's (`noopener`), whose session is kept apart (src/app/testSignIn.tsx). */
function SignInAsBot({ leagues, seam, change }: TestLeagueProps & { leagues: BotLeagues["leagues"] }) {
  const [pickedLeague, setPickedLeague] = useState<string | null>(null);
  const [pickedBot, setPickedBot] = useState<string | null>(null);
  const [link, setLink] = useState<{ managerName: string; address: string } | null>(null);
  const league = leagues.find(({ leagueId }) => leagueId === pickedLeague) ?? leagues[0]!;
  const bot = league.bots.find(({ teamId }) => teamId === pickedBot) ?? league.bots[0]!;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLink(null);
    void change.run(
      () => seam.signInAs(bot.teamId),
      ({ token }) => setLink({ managerName: bot.managerName, address: testSignInAddress(token) }),
    );
  }
  return (
    <form onSubmit={submit} className={`${PANEL_BODY} border-t border-panel-rule`}>
      <LabelledField id="bot-league" label={testLeagueLabel}>
        <select id="bot-league" value={league.leagueId} onChange={(event) => setPickedLeague(event.target.value)} className="text-box">
          {leagues.map(({ leagueId, leagueName }) => (
            <option key={leagueId} value={leagueId}>
              {leagueName}
            </option>
          ))}
        </select>
      </LabelledField>
      <LabelledField id="bot" label={botLabel}>
        <select id="bot" value={bot.teamId} onChange={(event) => setPickedBot(event.target.value)} className="text-box">
          {league.bots.map(({ teamId, teamName, managerName }) => (
            <option key={teamId} value={teamId}>
              {`${managerName} (${teamName})`}
            </option>
          ))}
        </select>
      </LabelledField>
      <button type="submit" disabled={change.busy} className="secondary-action self-start">
        {signInAsWords}
      </button>
      {link !== null && (
        <>
          <a href={link.address} target="_blank" rel="noopener" className="flex min-h-tap items-center self-start">
            {openAsWords(link.managerName)}
          </a>
          <span className="text-muted">{openAsHint}</span>
        </>
      )}
    </form>
  );
}
