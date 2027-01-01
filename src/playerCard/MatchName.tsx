import { versusWords } from "../shared/match/words";
import { ClubShort } from "../ui/ClubName";
import { opponentOf } from "./gameLog";
import type { PlayedMatch } from "./seam";

/** "ARS v COV", each club's full name on hover. */
export function MatchName({ match }: { match: Pick<PlayedMatch, "home" | "away"> }) {
  return (
    <>
      <ClubShort club={match.home} />{" "}
      {versusWords}{" "}
      <ClubShort club={match.away} />
    </>
  );
}

/** The match from his club's side, "LIV (A)"; both its clubs when neither is his club now, as for a
 *  match from before he moved. */
export function OpponentName({ match, clubCode }: { match: Pick<PlayedMatch, "home" | "away">; clubCode: number }) {
  const opponent = opponentOf(match, clubCode);
  return opponent === null ? <MatchName match={match} /> : <ClubShort club={opponent} atHome={opponent === match.away} />;
}
