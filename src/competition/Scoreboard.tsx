import type { ReactNode } from "react";
import { inkOn } from "../../convex/football/clubs/clubColours";
import { useClubColours } from "../ui/clubColours";
import { ClubMark, ClubName } from "../ui/ClubName";
import { Status, TEXT_INKS } from "../ui/Panel";
import { hasKickedOff, PlayedState } from "../ui/match/PlayedState";
import { ClubLink } from "./ClubLink";
import type { MatchPageData } from "./seam";
import { goalsWords, kickoffDayWords, livePointsDelayedWords, noDateWords, ruledAssistLine, ruledAssistsLabel, SCORE_LABEL, scorersLabel, scorersWords, versusWords } from "./words";

// The match page's scoreboard (spec/10, The match page; MatchPage.tsx): both clubs' halves, the
// score and clock between them, and each side's scorers under it.

type Club = MatchPageData["home"];

/** The clubs' halves of the scoreboard, each in its first colour, with the score, or "v" before
 *  kickoff, and the clock on the plate between them; under it each side's scorers and when it kicks
 *  off (the approved picture). `children` sits at its foot. */
export function Scoreboard({ match: { home, away, score, kickoff, pointsDelayed, scorers }, children }: { match: MatchPageData; children: ReactNode }) {
  const goals = goalsWords(score);
  return (
    <section aria-label={SCORE_LABEL}>
      <div className="grid min-h-18 grid-cols-sides items-stretch">
        <ScoreboardSide club={home} className="flex-row-reverse" />
        <div className="flex flex-col items-center justify-center bg-plate px-4 shadow-bevel-plate sm:w-44">
          {goals === null ? <p className="text-title font-bold text-soft">{versusWords}</p> : <p className="whitespace-nowrap text-title font-bold text-figure sm:text-score sm:leading-10">{goals}</p>}
          <p aria-live="polite">{hasKickedOff(score) && <PlayedState score={score} long />}</p>
        </div>
        <ScoreboardSide club={away} className="" />
      </div>
      <div className="grid grid-cols-sides items-baseline gap-3 px-3 py-1 text-soft">
        <Scorers club={home} goals={scorers.home} className="text-left" />
        <p className="text-center">{kickoff === null ? noDateWords : kickoffDayWords(kickoff)}</p>
        <Scorers club={away} goals={scorers.away} className="text-right" />
      </div>
      <Status words={pointsDelayed ? livePointsDelayedWords : null} className="alert-strip" />
      {children}
    </section>
  );
}

/** A side's scorers under its half (S10.7; the approved picture: home's left, away's right); an
 *  empty cell before its first goal, keeping the kickoff in the middle. Under them, how the assist
 *  stands of each goal sent with no assister (spec/24 S24.18). */
function Scorers({ club, goals, className }: { club: Club; goals: MatchPageData["scorers"]["home"]; className: string }) {
  const ruled = goals.flatMap(({ minute, assist }) => (assist === undefined ? [] : [{ minute, assist }]));
  return (
    <div>
      <p aria-label={scorersLabel(club.name)} className={className}>
        {scorersWords(goals)}
      </p>
      {ruled.length > 0 && (
        <ul aria-label={ruledAssistsLabel(club.name)} className={`${className} text-muted`}>
          {ruled.map(({ minute, assist }, index) => (
            <li key={index}>{ruledAssistLine(minute, assist)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One half of the scoreboard: the club's mark, beside the score, and its name on its first colour
 *  (spec/10, The match page; spec/12, Club colours), inked in whichever of the two inks reads on it.
 *  Its three letters below lg, where a side is too narrow for "Wolverhampton" (#3942). */
function ScoreboardSide({ club, className }: { club: Club; className: string }) {
  const { primary } = useClubColours()(club.clubId);
  return (
    <div data-club-side={club.shortName} className={`display-face flex items-center justify-start gap-2 px-3 text-title sm:px-5 ${TEXT_INKS[inkOn(primary)]} ${className}`} style={{ backgroundColor: primary }}>
      <ClubMark clubId={club.clubId} size="heading" />
      <ClubLink club={club} className="text-inherit">
        <ClubName club={club} fullFrom="lg" />
      </ClubLink>
    </div>
  );
}
