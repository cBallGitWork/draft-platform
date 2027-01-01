import { useState } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { Loading, PageSection, Panel, PanelNote } from "../ui/Panel";
import { DIFFICULTY_CELL } from "../ui/difficultyCell";
import { ShortFor } from "../ui/ShortFor";
import { nextFixtureShort } from "../shared/match/words";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useMinute } from "../shared/useMinute";
import { useRevealOnPhone } from "../shared/useRevealOnPhone";
import { gameweekShort, whenWords } from "../shared/when/words";
import { ClubLink } from "../competition/ClubLink";
import { CardHead } from "./CardHead";
import { opponentOf } from "./gameLog";
import { MatchBreakdown } from "./MatchBreakdown";
import { MatchName } from "./MatchName";
import { OverridePoints } from "./OverridePoints";
import type { PlayerCard, PlayerCardSeam } from "./seam";
import { ScoutReport } from "./ScoutReport";
import { Season, usePricedAt } from "./SeasonPanel";
import { Suits } from "./Suits";
import {
  difficultyNotRatedWords,
  loadingWords,
  flagWords,
  NEWS_TITLE,
  nextFixturesAfterWords,
  noFigureWords,
  noFixturesWords,
  noNewsWords,
  noSuchPlayerWords,
  PLAYER_TITLE,
} from "./words";

/** A player's card (spec/12, The player card), its own page, for anyone in the league, laid out to
 *  its approved picture: his head across the top; down the left, whether he can play and his Suits stars; in the
 *  middle, this season's game log and his club's next fixtures, the club captain hint hidden until
 *  it is built (S12.64);
 *  down the right, the selected match's breakdown and his team's scout reports (#375). Whoever
 *  `runs` the league overrides a match's points from the breakdown (#32). */
export function PlayerCardPage({ league, runs, playerCode, match, seam }: { league: LeagueSummary; runs: boolean; playerCode: number; match?: number; seam: PlayerCardSeam }) {
  // Held across the minute's turn, so what is picked or half typed on his card isn't lost.
  const card = useLastLoaded(seam.usePlayerCard(league.leagueId, playerCode, useMinute()), `${league.leagueId}/${playerCode}`);
  if (card === undefined || card === null) {
    return (
      <PageSection title={PLAYER_TITLE}>
        {card === undefined ? <Loading className="bg-panel px-3 py-2">{loadingWords}</Loading> : <p className="bg-panel px-3 py-2 text-muted">{noSuchPlayerWords}</p>}
      </PageSection>
    );
  }
  return <Card key={card.code} league={league} runs={runs} card={card} opensOn={match} seam={seam} />;
}

function Card({ league, runs, card, opensOn, seam }: { league: LeagueSummary; runs: boolean; card: PlayerCard; opensOn: number | undefined; seam: PlayerCardSeam }) {
  const pricedAt = usePricedAt(card);
  // The newest match is selected when the card opens (the README's interaction notes), unless the
  // link names his match, as league home's names do (S12.37).
  const [picked, setPicked] = useState<number | null>(opensOn ?? null);
  // On a phone the match's breakdown sits under his list of matches, so a tap scrolls to it.
  const [column, reveal] = useRevealOnPhone<HTMLDivElement>();
  const pick = (fixtureCode: number) => {
    setPicked(fixtureCode);
    reveal();
  };
  const selected = card.matches.find((match) => match.fixtureCode === picked) ?? card.matches[0];
  return (
    <div className="flex flex-col gap-2">
      <CardHead league={league} card={card} shown={pricedAt.shown} seam={seam} />
      <div className="grid items-start gap-2 lg:grid-cols-card">
        <div className="flex flex-col gap-2">
          <News card={card} />
          {card.mode.showsStars && <Suits leagueId={league.leagueId} playerCode={card.code} seam={seam} />}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <Season card={card} pricedAt={pricedAt} selected={selected?.fixtureCode ?? null} select={pick} />
          <NextFixtures card={card} leagueId={league.leagueId} />
        </div>
        <div ref={column} className="flex flex-col gap-2">
          {selected !== undefined && (
            <MatchBreakdown match={selected} shown={pricedAt.shown} clubCode={card.club.code} leagueId={league.leagueId} playerCode={card.code} seam={seam}>
              {/* Keyed on the match, so the form opens afresh on each match pressed (#1535). */}
              {runs && <OverridePoints key={selected.fixtureCode} leagueId={league.leagueId} card={card} selected={selected.fixtureCode} seam={seam} />}
            </MatchBreakdown>
          )}
          <ScoutReport leagueId={league.leagueId} playerCode={card.code} seam={seam} />
        </div>
      </div>
    </div>
  );
}

/** Whether he is out or doubtful, and why (S12.2). His news notes (spec/21) are hidden until the
 *  news job is built (S12.64). */
function News({ card }: { card: PlayerCard }) {
  const news = flagWords(card);
  return <Panel title={NEWS_TITLE}>{news === null ? <PanelNote>{noNewsWords}</PanelNote> : <p className="px-3 py-2 text-event">{news}</p>}</Panel>;
}

/** His club's next fixtures in a single row (Craig, 7 Nov 2026), each cell filled for how
 *  hard it is (spec/12, Fixture difficulty). The club's name in its title opens its page (`S18.6`). */
function NextFixtures({ card, leagueId }: { card: PlayerCard; leagueId: LeagueSummary["leagueId"] }) {
  return (
    <Panel
      title={
        <>
          <ClubLink club={card.club} leagueId={leagueId} className="text-inherit">
            {card.club.name}
          </ClubLink>
          {nextFixturesAfterWords}
        </>
      }
    >
      {card.nextFixtures.length === 0 ? (
        <PanelNote>{noFixturesWords}</PanelNote>
      ) : (
        <ul className="flex gap-px p-3">
          {card.nextFixtures.map((fixture) => {
            const opponent = opponentOf(fixture, card.club.code);
            return (
              <li key={fixture.fixtureCode} className="flex min-w-0 grow basis-0 flex-col gap-1">
                <span className="text-soft">{fixture.gameweek === null ? noFigureWords : gameweekShort(fixture.gameweek)}</span>
                {opponent === null ? (
                  <span role="img" aria-label={difficultyNotRatedWords} title={difficultyNotRatedWords} className={`py-1 text-center ${DIFFICULTY_CELL}`}>
                    <MatchName match={fixture} />
                  </span>
                ) : (
                  <ShortFor
                    short={nextFixtureShort(opponent.shortName, opponent === fixture.away)}
                    long={`${opponent.name}, ${difficultyNotRatedWords}`}
                    className={`py-1 text-center ${DIFFICULTY_CELL}`}
                  />
                )}
                <span className="text-muted">{fixture.kickoff === null ? noFigureWords : whenWords(fixture.kickoff)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
