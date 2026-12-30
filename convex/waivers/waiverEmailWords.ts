import { claimFailedWhy, type ClaimFailure } from "../mail/waiverLetterWords";
import { datedSubject, siteUrl } from "../outbound/email";

// What the waiver results email says (spec/11 S11.1). waiverEmails.ts sends it.

/** How one bid went: won, with the player dropped for him, if any, or lost and why. */
export type BidResult = { playerName: string; dropName: string | null; why: ClaimFailure | null };

/** "You signed Saka and dropped Rice.", or "You missed out on Saka. Another team was ahead of you in
 *  the bid order." */
export function bidLine({ playerName, dropName, why }: BidResult): string {
  if (why !== null) return `You missed out on ${playerName}. ${claimFailedWhy({ dropName, why })}`;
  return dropName === null ? `You signed ${playerName}.` : `You signed ${playerName} and dropped ${dropName}.`;
}

/** A manager's bids at a run, a line each in the order they were tried. Its subject ends with
 *  `sentAt` (datedSubject). */
export const waiverResultsEmail = (leagueName: string, lines: readonly string[], sentAt: number) => ({
  subject: datedSubject(`Your bids in ${leagueName}`, sentAt),
  text: [...lines, "", siteUrl()].join("\n"),
});
