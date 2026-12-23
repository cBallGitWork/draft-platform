import { useState, type FormEvent } from "react";
import { testSignInAddress } from "../../signIn/paths";
import { Notice, PANEL_BODY, Panel, PanelNote, Problem } from "../../ui/Panel";
import { useChange } from "../../shared/useChange";
import { LabelledField } from "../fields";
import { moreTestLeaguesWords, testLeagueLabel } from "../testTab/words";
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
// (../testTab/TestTab.tsx), so on staging only.

type TestLeagueProps = { seam: TestLeagueSeam };

export function TestLeaguePanel({ seam }: TestLeagueProps) {
  const change = useChange();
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
        <Problem problem={change.problem} />
        {made !== null && <Notice>{leagueSeededWords(made)}</Notice>}
      </div>
      <PanelNote edge="b">{seedLeagueHint}</PanelNote>
      {found !== undefined && (found.leagues.length === 0 ? <PanelNote edge="b">{noBotsWords}</PanelNote> : <SignInAsBot leagues={found.leagues} seam={seam} />)}
      {found?.more && <PanelNote edge="b">{moreTestLeaguesWords}</PanelNote>}
    </Panel>
  );
}

/** Picks a league and one of its bots, and asks for the link that opens him. The link is his to
 *  press, as a tab the page opened itself could be stopped as a pop-up, and it hands the new tab
 *  nothing of this one's (`noopener`), whose session is kept apart (src/app/testSignIn.tsx). It shows
 *  only while the bot it signs in as is the one picked. */
function SignInAsBot({ leagues, seam }: TestLeagueProps & { leagues: BotLeagues["leagues"] }) {
  const change = useChange();
  const [pickedLeague, setPickedLeague] = useState<string | null>(null);
  const [pickedBot, setPickedBot] = useState<string | null>(null);
  const [link, setLink] = useState<{ teamId: string; address: string } | null>(null);
  const league = leagues.find(({ leagueId }) => leagueId === pickedLeague) ?? leagues[0]!;
  const bot = league.bots.find(({ teamId }) => teamId === pickedBot) ?? league.bots[0]!;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLink(null);
    void change.run(
      () => seam.signInAs(bot.teamId),
      ({ token }) => setLink({ teamId: bot.teamId, address: testSignInAddress(token) }),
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
      <Problem problem={change.problem} />
      {link?.teamId === bot.teamId && (
        <>
          <a href={link.address} target="_blank" rel="noopener" className="flex min-h-tap items-center self-start">
            {openAsWords(bot.managerName)}
          </a>
          <span className="text-muted">{openAsHint}</span>
        </>
      )}
    </form>
  );
}
