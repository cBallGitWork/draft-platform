import { freeAgentWords, waiversWords } from "../shared/words";

/** Who owns a player: his team's name, or when no team does a muted "Free agent", or "Released" while
 *  he is up for bids (`onWaivers`). */
export function OwnerName({ teamName, onWaivers = false }: { teamName: string | null; onWaivers?: boolean }) {
  return <span className={teamName === null ? "text-muted" : undefined}>{teamName ?? (onWaivers ? waiversWords : freeAgentWords)}</span>;
}
