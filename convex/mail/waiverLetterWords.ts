import type { LeagueEvent } from "../schema";
import { hoursWords } from "../shared/time";
import { WAIVER_MS } from "../waivers/waiverLimits";
import type { Words } from "./letterShape";

// What waivers' and free agency's Mail letters say (spec/08, spec/16): split from letterWords.ts,
// which writes the rest and calls these for a claim's and a pickup's letter.

/** Where a dropped player goes, as his drop's event holds it (convex/schema/squads.ts). */
export type DropWent = Pick<Extract<LeagueEvent, { kind: "playerDropped" }>, "toWaivers" | "gone">;

/** A player who has left the Premier League, as a letter and the screens (src/shared/words.ts) say it. */
export const leftLeagueWords = "He has left the Premier League.";

/** Where a dropped player goes, as a letter says it: on waivers, bids on him settling in at least 24
 *  hours; a free agent again when he was signed after the last deadline (spec/08); or, once he has
 *  left the Premier League, neither, as nobody can bid for or sign him (S15.3). */
export function afterDropWords({ toWaivers, gone }: DropWent, freeAgentWords = "He was signed after the last deadline, so he's a free agent again."): string {
  if (gone) return leftLeagueWords;
  return toWaivers ? `He's released, and bids on him settle in at least ${hoursWords(WAIVER_MS)}.` : freeAgentWords;
}

/** A successful bid as a headline: "Lions signed Saka with a bid". */
export const wonBidWords = (teamName: string, playerName: string) => `${teamName} signed ${playerName} with a bid`;

/** A commissioner's letting a player go: "Ann took Saka off Lions. He's released, and bids on him
 *  settle in at least 24 hours." (S15.21); "He's a free agent." before the draft is over, when he
 *  isn't put on waivers; or that he has left the Premier League (`gone`, S15.3). */
export const letGoBody = (who: string, playerName: string, teamName: string, { toWaivers = false, gone }: Partial<DropWent>) =>
  `${who} took ${playerName} off ${teamName}. ${afterDropWords({ toWaivers, gone }, "He's a free agent.")}`;

/** "Ann signed Saka for Lions with a bid and dropped Rice. He's released, and bids on
 *  him settle in at least 24 hours." */
export function claimedBody({ playerName, teamName, dropped }: Extract<LeagueEvent, { kind: "playerClaimed" }>, who: string): string {
  return withDropped(`${who} signed ${playerName} for ${teamName} with a bid`, dropped);
}

/** "Ann signed Saka for Lions as a free agent and dropped Rice. He's released, and
 *  bids on him settle in at least 24 hours." */
export function pickedUpBody({ playerName, teamName, dropped }: Extract<LeagueEvent, { kind: "playerPickedUp" }>, who: string): string {
  return withDropped(`${who} signed ${playerName} for ${teamName} as a free agent`, dropped);
}

/** `joined`, a sentence with no full stop, then who was dropped for him, if anyone, and where he goes. */
function withDropped(joined: string, dropped: Extract<LeagueEvent, { kind: "playerClaimed" | "playerPickedUp" }>["dropped"]): string {
  if (dropped === null) return `${joined}.`;
  return `${joined} and dropped ${dropped.playerName}. ${afterDropWords(dropped)}`;
}

/** To the whole league when `who`, who runs it, presses Run waivers now and no claim is decided:
 *  the claims' own letters tell the rest (S08.40). It never says no bids were in, as one on a
 *  player still inside his 24 hours waits for the next run (#4354). */
export function ranEarlyLetter(who: string): Words {
  return { subject: "Bids settled early", body: `${who} settled bids early. Free agency is open.` };
}

/** Why a waiver claim failed (spec/08): another team was ahead, the player claimed has left the
 *  Premier League (#1327) or has no position yet (`S08.36`), the player he named to drop was
 *  already gone or held in a trade under review (#383), or the squad's limits. */
export const CLAIM_FAILURES = ["ahead", "playerGone", "noPosition", "dropGone", "dropHeld", "limits"] as const;
export type ClaimFailure = (typeof CLAIM_FAILURES)[number];

/** To a manager alone when his pending claim is withdrawn as the player he claimed leaves the
 *  Premier League (S08.24, #2200). */
export function claimWithdrawnLetter(playerName: string): Words {
  return {
    subject: `Your bid for ${playerName} is withdrawn`,
    body: `${playerName} has left the Premier League, so your bid for him is withdrawn. Your squad hasn't changed.`,
  };
}

type FailedClaim = { playerName: string; dropName: string | null; why: ClaimFailure };

/** Why a claim failed, in a sentence, as its letter and the waiver results email say it,
 *  each just after naming the player he bid for. */
export function claimFailedWhy({ dropName, why }: Pick<FailedClaim, "dropName" | "why">): string {
  return {
    ahead: "Another team was ahead of you in the bid order.",
    playerGone: "He has left the Premier League, so he couldn't join your squad.",
    noPosition: "He has no position yet, so he couldn't join your squad.",
    dropGone: `${dropName ?? "The player you named to drop"} was no longer in your squad to drop.`,
    dropHeld: `${dropName ?? "The player you named to drop"} is in a trade under review, so he couldn't be dropped.`,
    limits: "Signing him would have broken your squad limits.",
  }[why];
}

/** To a manager alone when his claim fails at a waiver run (spec/08, spec/16), saying why. */
export function claimFailedLetter(failed: FailedClaim): Words {
  return { subject: `Your bid for ${failed.playerName} failed`, body: `${claimFailedWhy(failed)} The bid is off and your squad hasn't changed.` };
}
