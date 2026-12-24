import { andListWords } from "../shared/moments";
import type { Words } from "../mail/letterShape";
import { afterDropWords, letGoBody, type DropWent } from "../mail/waiverLetterWords";

// What the letters to a manager about a player on his shortlist say (spec/16, spec/19 The
// shortlist; #374), in one place for Craig to change: released, dropped, or clearing waivers; and
// its refusals.

export const shortlistRefusals = {
  playerGone: (name: string) => `${name} has left the Premier League, so he can't be shortlisted.`,
  /** With `most`, SHORTLIST_MOST (shortlist.ts), passed in so this file needn't import it back. */
  full: (most: number) => `A shortlist holds at most ${most} players. Take one off first.`,
};

/** To a manager whose shortlist holds a player just released by `who`: onto waivers (S15.21), or
 *  to free agency before the draft is over; `gone` once he has left the Premier League (S15.3). */
export function shortlistedReleasedLetter(playerName: string, teamName: string, who: string, went: Partial<DropWent> = {}): Words {
  const freeAgent = !went.toWaivers && !went.gone;
  return {
    subject: freeAgent ? `${playerName}, on your shortlist, is a free agent` : `${playerName}, on your shortlist, was removed from ${teamName}`,
    body: letGoBody(who, playerName, teamName, went),
  };
}

/** To a manager whose shortlist holds a player just dropped from `teamName` by `who`: onto
 *  waivers, or, under the churn rule (spec/08), back to the free agents; `gone` once he has left the
 *  Premier League (S15.3). */
export function shortlistedDroppedLetter(
  { playerName, teamName, ...went }: { playerName: string; teamName: string } & DropWent,
  who: string,
): Words {
  return {
    subject: `${playerName}, on your shortlist, was dropped`,
    body: `${who} dropped ${playerName} from ${teamName}. ${afterDropWords(went, "He's a free agent again.")}`,
  };
}

/** To a manager whose shortlist holds players nobody claimed at a waiver run, one letter a run
 *  naming them all: each is a free agent straight after (spec/08). */
export function shortlistedClearedLetter(playerNames: readonly string[]): Words {
  const one = playerNames.length === 1;
  return {
    subject: one ? `${playerNames[0]}, on your shortlist, is a free agent` : `${playerNames.length} players on your shortlist are free agents`,
    body: `Nobody bid for ${andListWords(playerNames)} when bids settled. ${one ? "He's a free agent" : "They're free agents"}, first come first served.`,
  };
}
