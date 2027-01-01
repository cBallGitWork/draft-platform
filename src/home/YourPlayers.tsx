import { Fragment } from "react";
import { Link } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import type { NamedMan } from "../../convex/matchup/matchupShape";
import { PREMIER_LEAGUE_PATH } from "../frame/menu";
import { playerCardOnMatch, playerCardPath } from "../playerCard/paths";
import { matchPath } from "../competition/paths";
import { hasKickedOff, PlayedState } from "../ui/match/PlayedState";
import { ClubShort } from "../ui/ClubName";
import { goalsWords } from "../shared/match/words";
import { PanelNote } from "../ui/Panel";
import { StatusChip } from "../ui/StatusChip";
import { FoldingPanel } from "./FoldingPanel";
import { PanelLink } from "./PanelLink";
import type { LeagueHome } from "./seam";
import {
  allFixturesLink,
  leftLeagueWords,
  statusLineWords,
  listSeparator,
  matchListLabel,
  noMatchesWords,
  noSquadNewsWords,
  premierLeagueTitle,
  SQUAD_NEWS_TITLE,
  themWords,
  versusWords,
  weekdayTimeWords,
  youWords,
} from "./words";

type Yours = NonNullable<LeagueHome["yours"]>;

// League home's right-hand panels on the reader's own players (Craig, 13 Nov 2026, on #1976).

/** This gameweek's matches with one of his players or his opponent's, by kickoff, each naming
 *  them; a match opens its page, a name his card on it, All fixtures the Premier League. */
export function PremierLeaguePanel({ leagueId, gameweek, matches }: { leagueId: Id<"leagues">; gameweek: number; matches: Yours["premierLeague"] }) {
  return (
    <FoldingPanel title={premierLeagueTitle(gameweek)}>
      {matches.length === 0 ? (
        <PanelNote>{noMatchesWords}</PanelNote>
      ) : (
        <ul aria-label={matchListLabel(gameweek)}>
          {matches.map((match) => (
            <li key={match.fixtureCode} className="flex flex-col border-b border-panel-rule px-3 py-2">
              <MatchLine match={match} />

              <Side leagueId={leagueId} fixtureCode={match.fixtureCode} label={youWords} men={match.you} />
              <Side leagueId={leagueId} fixtureCode={match.fixtureCode} label={themWords} men={match.them} />
            </li>
          ))}
        </ul>
      )}
      <PanelLink to={PREMIER_LEAGUE_PATH}>{allFixturesLink}</PanelLink>
    </FoldingPanel>
  );
}

/** The match's clubs and, once it kicks off, its score and where it stands: the clock, half-time
 *  or full time (S12.23); before then "v" and its kickoff's day and time. */
function MatchLine({ match: { fixtureCode, kickoff, home, away, score } }: { match: Yours["premierLeague"][number] }) {
  const goals = goalsWords(score);
  return (
    <span className="flex justify-between gap-3">
      <Link to={matchPath(fixtureCode)} className="inline-flex min-h-tap items-center gap-1 font-semibold lg:min-h-0">
        <ClubShort club={home} /> {goals === null ? versusWords : <span className="font-bold text-figure">{goals}</span>} <ClubShort club={away} />
      </Link>
      {hasKickedOff(score) ? (
        <PlayedState score={score} long={false} />
      ) : (
        kickoff !== null && <span className="text-soft">{weekdayTimeWords(kickoff)}</span>
      )}
    </span>
  );
}

/** One side's men in the match, each name opening his player card on it (S12.37). */
function Side({ leagueId, fixtureCode, label, men }: { leagueId: Id<"leagues">; fixtureCode: number; label: string; men: readonly NamedMan[] }) {
  if (men.length === 0) return null;
  return (
    <span>
      <span className="text-soft">{label}</span>{" "}
      {men.map((man, index) => (
        <Fragment key={man.playerCode}>
          {index > 0 && listSeparator}
          <Link {...playerCardOnMatch(leagueId, man.playerCode, fixtureCode)} className="inline-flex min-h-tap min-w-tap items-center font-semibold lg:min-h-0 lg:min-w-0">
            {man.name}
          </Link>
        </Fragment>
      ))}
    </span>
  );
}

/** Each of his squad's players out or doubtful, his mark first and the feed's reason where it sends
 *  one (S12.8), then each with no game (S12.61), then each fit man one booking from a ban, with his
 *  bookings (S12.63); one who has left the Premier League has the words for it in place of his mark
 *  (S12.4, #4502); a name opens his card. The words beside it say
 *  what the mark does, so it is drawn only. */
export function SquadNewsPanel({ leagueId, news }: { leagueId: Id<"leagues">; news: Yours["squadNews"] }) {
  return (
    <FoldingPanel title={SQUAD_NEWS_TITLE}>
      {news.length === 0 ? (
        <PanelNote>{noSquadNewsWords}</PanelNote>
      ) : (
        <ul>
          {news.map((player) => (
            <li key={player.playerCode} className="grid min-h-filter grid-cols-squad-news items-center gap-2 border-b border-panel-rule px-3">
              <span aria-hidden="true" className="flex shrink-0 items-center gap-px">
                <StatusChip flag={player} className="size-3" />
              </span>
              <Link to={playerCardPath(leagueId, player.playerCode)} className="inline-flex min-h-tap min-w-0 items-center font-semibold lg:min-h-0">
                {player.name}
              </Link>
              {player.gone ? <span className="text-event">{leftLeagueWords}</span> : <span className="text-soft">{statusLineWords(player)}</span>}
            </li>
          ))}
        </ul>
      )}
    </FoldingPanel>
  );
}
