import { Fragment } from "react";
import type { MatchBreakdown } from "../../../convex/matchup/matchupShape";
import { breakdownMatchParts } from "../../shared/match/words";
import { ClubShort } from "../ClubName";

type PartKind = ReturnType<typeof breakdownMatchParts>[number]["kind"];

/** One of a man's matches as his breakdown names it, "NFO 1–0 BRE 67'" (spec/12 S12.44, S12.113), on
 *  the matchup and My team alike; `inks` colours its parts. */
export function MatchParts({ match, inks = {} }: { match: MatchBreakdown; inks?: Partial<Record<PartKind, string>> }) {
  return (
    <span>
      {breakdownMatchParts(match).map((part, index) => (
        <Fragment key={index}>
          {index > 0 && " "}
          {part.kind === "club" ? <ClubShort club={part.club} /> : <span className={inks[part.kind]}>{part.words}</span>}
        </Fragment>
      ))}
    </span>
  );
}
