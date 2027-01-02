import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { FIRST_GAMEWEEK } from "../../convex/gameweeks/usedGameweeks";
import { GameweekStepper } from "../ui/GameweekStepper";
import { Loading, PAGE_STACK, PageSection, Panel, PanelNote } from "../ui/Panel";
import { ClubMark } from "../ui/ClubName";
import { PageNotice } from "../ui/pageNotice";
import { PlateTabs } from "../ui/PlateTabs";
import { ClubLink } from "./ClubLink";
import { openingGameweek } from "../shared/openingGameweek";
import { matchPath } from "./paths";
import { TablePanel } from "./TablePanel";
import type { GameweekMatch, CompetitionSeam } from "./seam";
import { MatchState } from "./MatchState";
import { KEYED_PLATE } from "./tallPlate";
import {
  COMPETITIONS,
  competitionsLabel,
  competitionWords,
  dayWords,
  fixturesTitle,
  FOOTBALL_TITLE,
  goalsWords,
  liveWords,
  loadingGameweekWords,
  loadingWords,
  matchesListLabel,
  matchLinkLabel,
  noDateWords,
  noMatchesWords,
  versusWords,
  type Competition,
} from "./words";

/** The Football section (spec/18), the real competitions: a tab for each the league plays on the
 *  title plate, which is the tabs only, and no plate while there is one (Craig, 1 Jan 2027), then the competition's fixtures and results, a gameweek at
 *  a time, beside its table (docs/design/approved/premier-league/). No fixture difficulty and no
 *  count of owned players here (spec/18). Its fixtures open on the gameweek the address `asked` for,
 *  as the match page's Back does, while the season has it; else on the current one by the deadlines
 *  of the league the app is in, `leagueId`, or the default rule's with none. */
export function CompetitionPage({ seam, asked, leagueId }: { seam: CompetitionSeam; asked?: number; leagueId: Id<"leagues"> | null }) {
  const gameweeks = seam.useGameweeks();
  const deadlines = seam.useLeagueDeadlines(leagueId);
  const [competition, choose] = useState<Competition>(COMPETITIONS[0]);
  return (
    <PageSection title={FOOTBALL_TITLE} plate={false} className={PAGE_STACK}>
      {COMPETITIONS.length > 1 && (
        <div className="flex min-h-13 bg-plate text-lead shadow-bevel-plate">
          <PlateTabs label={competitionsLabel} tabs={COMPETITIONS} words={competitionWords} chosen={competition} choose={choose} alone />
        </div>
      )}
      {/* With no title plate the scoring notice stands on the Table's (TablePanel.tsx), which on a
          phone is a screen down, so there it opens the page. */}
      <PageNotice className="self-start lg:hidden" />
      <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-football">
        {gameweeks === undefined || deadlines === undefined ? (
          <Panel title={fixturesTitle(competition)}>
            <Loading className="px-3 py-2">{loadingWords}</Loading>
          </Panel>
        ) : (
          <GameweekMatches
            seam={seam}
            competition={competition}
            opening={asked !== undefined && asked >= FIRST_GAMEWEEK && asked <= gameweeks.seasonGameweeks ? asked : openingGameweek(gameweeks.firstKickoffs, Date.now(), deadlines)}
            last={gameweeks.seasonGameweeks}
          />
        )}
        <TablePanel seam={seam} competition={competition} />
      </div>
    </PageSection>
  );
}

/** One gameweek's matches under the ◄ GW ► stepper on the panel's plate, over the season's
 *  gameweeks to its `last`, opening on `opening`; live, so a score moves as the feeds read it, and
 *  Live after the title while one of them is being played. */
function GameweekMatches({ seam, competition, opening, last }: { seam: CompetitionSeam; competition: Competition; opening: number; last: number }) {
  const [gameweek, choose] = useState(opening);
  const matches = seam.useGameweekMatches(gameweek);
  // Being played, as matchScores.ts's isPlaying says on the server, which the browser can't import.
  const live = matches?.some(({ score }) => score?.state === "live" || score?.state === "halfTime") ?? false;
  const title = (
    <>
      {fixturesTitle(competition)}
      {live && <span className="ml-3 text-data font-semibold text-event">{liveWords}</span>}
    </>
  );
  const stepper = (
    <GameweekStepper
      gameweek={gameweek}
      hasPrevious={gameweek > FIRST_GAMEWEEK}
      hasNext={gameweek < last}
      onPrevious={() => choose(gameweek - 1)}
      onNext={() => choose(gameweek + 1)}
    />
  );
  return (
    <Panel title={title} aside={stepper} className={KEYED_PLATE}>
      {matches === undefined ? (
        <Loading className="px-3 py-2">{loadingGameweekWords(gameweek)}</Loading>
      ) : matches.length === 0 ? (
        <PanelNote>{noMatchesWords(gameweek)}</PanelNote>
      ) : (
        <div role="group" aria-label={matchesListLabel(gameweek)}>
          {byDay(matches).map(({ day, dayMatches }) => (
            <section key={day} aria-label={day}>
              <h4 className="bg-plate px-3 py-0.5 font-semibold shadow-bevel-plate">{day}</h4>
              <ul>
                {dayMatches.map((match) => (
                  <MatchRow key={match.fixtureId} match={match} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Panel>
  );
}

/** The matches grouped by the day they kick off, in the order given (kickoff order, those with no
 *  time last). */
function byDay(matches: readonly GameweekMatch[]): { day: string; dayMatches: GameweekMatch[] }[] {
  const days: { day: string; dayMatches: GameweekMatch[] }[] = [];
  for (const match of matches) {
    const day = match.kickoff === null ? noDateWords : dayWords(match.kickoff);
    const last = days.at(-1);
    if (last?.day === day) last.dayMatches.push(match);
    else days.push({ day, dayMatches: [match] });
  }
  return days;
}

/** A match: where it stands (its kickoff, the clock, half-time or full time), the home club, the
 *  score or "v" before kickoff as a link to its match page (spec/18), and the away club, each
 *  club's mark on the score's side. */
function MatchRow({ match: { fixtureId, kickoff, home, away, score } }: { match: GameweekMatch }) {
  const goals = goalsWords(score);
  return (
    <li className="grid grid-cols-match-row items-center gap-3 border-b border-panel-rule px-3 pt-1 pb-0.75">
      <MatchState kickoff={kickoff} score={score} />
      <span className="flex items-center justify-end gap-1 font-semibold">
        <ClubLink club={home} />
        <ClubMark clubId={home.clubId} />
      </span>
      <Link
        to={matchPath(fixtureId)}
        aria-label={matchLinkLabel(home.name, away.name, goals)}
        className={`flex min-h-tap items-center justify-center lg:min-h-0 ${goals === null ? "text-muted" : "whitespace-nowrap font-bold text-figure"}`}
      >
        {goals ?? versusWords}
      </Link>
      <span className="flex items-center font-semibold">
        <ClubMark clubId={away.clubId} />
        <ClubLink club={away} />
      </span>
    </li>
  );
}
