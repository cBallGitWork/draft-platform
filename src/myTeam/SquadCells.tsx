import { leftLeagueWords } from "../shared/words";
import { ClubShort } from "../ui/ClubName";
import { DIFFICULTY_CELL } from "../ui/difficultyCell";
import { LoadingMark } from "../ui/LoadingMark";
import { ShortFor } from "../ui/ShortFor";
import type { TeamSquad } from "./seam";
import {
  difficultyNotRatedWords,
  figureWords,
  nextFixtureLong,
  nextFixtureShort,
  noFigureWords,
  noKickoffWords,
  noNextFixtureWords,
  notPlayingLabel,
  notPlayingWords,
  whenWords,
} from "./words";

// The cells the Squad and Tactics tabs' tables and panels both draw, written once (#1042).

type Row = TeamSquad["players"][number];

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

/** The words on a man who has left the Premier League (spec/12 `S12.4`), in the Squad and Tactics
 *  tabs alike (#4402); none for one who hasn't. */
export function GoneWords({ player, className }: { player: { gone: boolean }; className: string }) {
  if (!player.gone) return null;
  return <span className={`font-normal text-event ${className}`}>{leftLeagueWords}</span>;
}

/** His club's three letters on Tactics; none for one the football sync doesn't hold. */
export function HisClub({ player: { clubName, clubShortName }, className }: { player: { clubName: string | null; clubShortName: string | null }; className?: string }) {
  if (clubName === null || clubShortName === null) return null;
  return <ClubShort club={{ name: clubName, shortName: clubShortName }} className={className} />;
}

/** A figure in bold, a muted "—" while there is none, and the loading mark while it is undefined (`S12.112`); `words` writes
 *  it, signed for an adjustment. The Squad and Tactics player panels'. */
export function Figure({ points, words = figureWords }: { points: number | null | undefined; words?: (value: number) => string }) {
  if (points === undefined) return <LoadingMark />;
  return points === null ? <span className="text-muted">{noFigureWords}</span> : <span className="font-bold text-figure">{words(points)}</span>;
}

/** His club's next matches, each a cell filled for how hard it is, green for all until
 *  fixture difficulty is worked out (spec/12 S12.60). The loading mark
 *  while `matches` is undefined (`S12.112`). `none` says why there are none, on hover; `fills` draws each the height of its table row on the desk, its
 *  words on the left or in the middle (the approved Tactics and Squad pictures). */
export function NextMatches({ matches, none = noNextFixtureWords, fills }: { matches: readonly MarkedMatch[] | undefined; none?: string; fills?: "left" | "centre" }) {
  // As tall and as wide as one match's cell, so the row and its columns hold still when it lands.
  if (matches === undefined) return <LoadingMark className={fills ? "lg:block lg:min-w-14 lg:px-2 lg:py-1" : ""} />;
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

/** One of his club's matches: the opponent's code and where, named in full on hover and on a tap. */
export function MatchMark({ match, fills }: { match: MarkedMatch; fills?: "left" | "centre" }) {
  const short = matchMarkShort(match);
  const when = match.kickoff === null ? noKickoffWords : whenWords(match.kickoff);
  const long = `${nextFixtureLong(match.opponent.name, match.home, when)}, ${difficultyNotRatedWords}`;
  return (
    <ShortFor
      short={short}
      long={long}
      className={`grow basis-0 whitespace-nowrap ${DIFFICULTY_CELL} ${fills === "left" ? "px-1.5 text-left" : "px-1 text-center"} ${fills ? "lg:py-1" : ""}`}
    />
  );
}
