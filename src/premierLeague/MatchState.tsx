import { hasKickedOff, PlayedState } from "../shared/match/PlayedState";
import type { GameweekMatch } from "./seam";
import { kickoffWords } from "./words";

/** Where a match stands on the fixtures list: its kickoff, the clock, half-time or full time. */
export function MatchState({ kickoff, score }: Pick<GameweekMatch, "kickoff" | "score">) {
  if (hasKickedOff(score)) return <PlayedState score={score} long={false} />;
  return <span className="text-muted">{kickoff === null ? "" : kickoffWords(kickoff)}</span>;
}
