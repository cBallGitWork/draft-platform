import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { takeAllOrThrow } from "../shared/cappedRead";
import { ERASED_EMAIL } from "../shared/siteMark";
import type { Doc } from "../_generated/dataModel";
import { hasEnded } from "../joining/liveInvites";
import type { Row } from "../football/sportmonks/playerSwitchRows";
import { EMAIL_TABLES, rewritePage, rowOnEmail, type EmailTable } from "./emailMove";

// Erasing a deleted account's email (spec/25 S25.11, first half; #3374, part of #3040): every place
// `EMAIL_PLACES` lists holding it holds `ERASED_EMAIL` instead, a page at a time as the email move
// goes, and a row that only mattered to him is deleted. Letters naming him read "Caretaker" (#3375).

/** The tables whose rows, held under his email in the field named, were only his: his name, zone,
 *  switches, last league, dismissed banners and his own copies of letters. Deleted, not erased. */
export const ONLY_HIS = {
  displayNames: "email",
  timeZones: "email",
  emailsOff: "email",
  lastLeagues: "email",
  patchBannerDismissals: "email",
  letters: "to",
} as const satisfies Partial<Record<EmailTable, string>>;

/** The most link asks one address keeps: the hourly limit refuses past a handful. */
const SIGN_IN_ASKS_MOST = 200;

/** What erasing `email` does to `row` of `table`: deletes it, or the row with each place holding
 *  him holding `ERASED_EMAIL`. An invite to him that hasn't ended is cancelled too, expired or not, as
 *  it could be resent; his join request still waiting is deleted, as nobody is left to let in. */
export function erasedRow<R extends Row>(table: EmailTable, row: R, email: string): R | "delete" {
  const field: string | undefined = ONLY_HIS[table as keyof typeof ONLY_HIS];
  if (field !== undefined && row[field] === email) return "delete";
  if (table === "joinRequests" && row.email === email && row.decision === undefined) return "delete";
  const now = Date.now();
  const erased = rowOnEmail(table, row, email, ERASED_EMAIL, now);
  const cancels = table === "invites" && row.email === email && !hasEnded(row as Row as Doc<"invites">);
  return cancels ? { ...erased, cancelledAt: now } : erased;
}

/** Erases `email` (normalised) from saved data: his sign-in and change-email link asks now, every
 *  place `EMAIL_PLACES` lists after. */
export async function eraseEmail(ctx: MutationCtx, email: string): Promise<void> {
  const asks = await takeAllOrThrow(
    ctx.db.query("signInAsks").withIndex("by_email_and_askedAt", (q) => q.eq("email", email)),
    SIGN_IN_ASKS_MOST,
    `${email} has more than ${SIGN_IN_ASKS_MOST} link asks`,
  );
  for (const ask of asks) await ctx.db.delete("signInAsks", ask._id);
  const changeAsks = await takeAllOrThrow(
    ctx.db.query("emailChanges").withIndex("by_from_and_askedAt", (q) => q.eq("from", email)),
    SIGN_IN_ASKS_MOST,
    `${email} has more than ${SIGN_IN_ASKS_MOST} change-email asks`,
  );
  for (const ask of changeAsks) await ctx.db.delete("emailChanges", ask._id);
  await ctx.scheduler.runAfter(0, internal.signIn.emailErase.erasePage, { email, table: EMAIL_TABLES[0]!, cursor: null });
}

/** One page of `table` with `email` erased, then the next page, or the next table's first. */
export const erasePage = internalMutation({
  args: { email: v.string(), table: v.string(), cursor: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { email, table, cursor }) => {
    const next = await rewritePage(ctx, table, cursor, (emailTable, row) => erasedRow(emailTable, row, email));
    if (next !== null) await ctx.scheduler.runAfter(0, internal.signIn.emailErase.erasePage, { email, ...next });
    return null;
  },
});
