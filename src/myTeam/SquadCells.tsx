import type { HisFlag } from "../shared/words";
import { StatusChip } from "../ui/StatusChip";
import type { TeamSquad } from "./seam";
import {
  bookingsWords,
  difficultyNotRatedWords,
  chipWords,
  figureWords,
  nextFixtureLong,
  nextFixtureShort,
  noFigureWords,
  noKickoffWords,
  noNextFixtureWords,
  notPlayingLabel,
  notPlayingWords,
  shortThenLongName,
  whenWords,
} from "./words";

// The cells the Squad and Tactics tabs' tables and panels both draw, written once (#1042).

type Row = TeamSquad["players"][number];

/** A player panel's line on a man out, doubtful or with no game, his chips and his mark's words, or
 *  his bookings' where the yellow card is his only chip (S12.8, S05.58, S05.60); none for one with
 *  no chip. */
export function StatusLine({ player }: { player: HisFlag }) {
  const oneAway = player.oneBookingAway ?? null;
  const words = chipWords(player) ?? (oneAway === null ? null : bookingsWords(oneAway));
  if (words === null) return null;
  return (
    <p className="flex items-center gap-2 px-3 py-1">
      {/* A doubt's chip is a word, so it needs the room; a cross or a card is square. */}
      <StatusChip flag={player} className={`h-5 shrink-0 ${player.availability === "doubtful" ? "w-10" : "w-5"}`} />
      <span>{words}</span>
    </p>
  );
}

/** The tag after the name of a man with no recent minutes (spec/05 `S05.83`): a square solid chip
 *  in the no-game grey, its long words on hover and for screen readers; none for one playing. */
export function NotPlayingTag({ player }: { player: { notPlaying: boolean } }) {
  if (!player.notPlaying) return null;
  return (
    <span title={notPlayingLabel} className="ml-1 inline-block bg-form-drawn px-1 font-bold whitespace-nowrap text-ground">
      <span aria-hidden="true">{notPlayingWords}</span>
      <span className="sr-only">{notPlayingLabel}</span>
    </span>
  );
}

/** A figure in bold, a muted "—" while there is none, and nothing while it loads; `words` writes
 *  it, signed for an adjustment. The Squad and Tactics player panels'. */
export function Figure({ points, words = figureWords }: { points: number | null | undefined; words?: (value: number) => string }) {
  if (points === undefined) return null;
  return points === null ? <span className="text-muted">{noFigureWords}</span> : <span className="font-bold text-figure">{words(points)}</span>;
}

/** His club's next matches, each a cell whose fill waits for fixture difficulty (the README's
 *  placeholders), so it is the placeholder's outline round the match. `none` says why there are
 *  none, on hover; `fills` draws each the height of its table row on the desk (the approved Tactics
 *  picture). */
export function NextMatches({ matches, none = noNextFixtureWords, fills = false }: { matches: readonly MarkedMatch[]; none?: string; fills?: boolean }) {
  if (matches.length === 0) {
    return (
      <span title={none} className={`text-muted ${fills ? "lg:px-2" : ""}`}>
        {noFigureWords}
      </span>
    );
  }
  return (
    <span className="flex gap-px">
      {/* By place, as neither match of a double gameweek may have a kickoff yet. */}
      {matches.map((match, index) => (
        <MatchMark key={index} match={match} fills={fills} />
      ))}
    </span>
  );
}

type MarkedMatch = { opponent: Row["club"]; home: boolean; kickoff: number | null };
/** The words a match mark shows: "IPS (A)". */
const matchMarkShort = (match: Pick<MarkedMatch, "opponent" | "home">) => nextFixtureShort(match.opponent.shortName, match.home);

/** One of his club's matches: the opponent's code and where, named in full in its hover. */
export function MatchMark({ match, fills = false }: { match: MarkedMatch; fills?: boolean }) {
  const short = matchMarkShort(match);
  const when = match.kickoff === null ? noKickoffWords : whenWords(match.kickoff);
  const long = `${nextFixtureLong(match.opponent.name, match.home, when)}, ${difficultyNotRatedWords}`;
  return (
    <abbr title={long} aria-label={shortThenLongName({ short, long })} className={`grow basis-0 border border-muted whitespace-nowrap no-underline ${fills ? "px-1.5 text-left font-semibold lg:py-0.5" : "px-1 text-center"}`}>
      {short}
    </abbr>
  );
}
