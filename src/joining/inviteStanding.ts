// How an emailed invite stands: a word for its row, and what its panel adds to that.

import type { InvitesPageData } from "./seam";
import { couldNotJoinWords, deliveryWords, expiredWords, heldBackWords, joinedWords } from "./words";

export type Invite = InvitesPageData["invites"][number];

/** `short` is the row's word, and `more` what the panel says besides, or null when the row says it
 *  all; `needsYou` when it needs the commissioner (plate.md: event); `over` when it no longer lets
 *  anyone in, and `ended` when the person signed in, so it can't be resent or cancelled. */
export type Standing = { short: string; more: string | null; needsYou: boolean; over: boolean; ended: boolean };

export function standingOf(invite: Invite, now: number): Standing {
  if (invite.joinedTeamName !== null) return { ...joinedWords(invite.joinedTeamName), needsYou: false, over: true, ended: true };
  if (invite.couldNotJoin !== null) return { ...couldNotJoinWords(invite.couldNotJoin), needsYou: true, over: true, ended: true };
  if (invite.heldBack !== null) return { ...heldBackWords(invite.heldBack), needsYou: true, over: true, ended: true };
  if (now >= invite.expiresAt) return { ...expiredWords, needsYou: false, over: true, ended: false };
  const needsYou = invite.delivery !== "sending" && invite.delivery !== "sent";
  return { ...deliveryWords[invite.delivery], needsYou, over: false, ended: false };
}
