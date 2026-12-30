import { v, type Infer } from "convex/values";
import { mutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { takeTodaysEmail } from "../outbound/emailLimit";
import { SWITCHABLE_EMAILS, switchableEmail } from "../schema";
import { callerEmail } from "../shared/leagueAccess";

// The two emails a manager can switch off on the Account page, both on to start; every other
// email (spec/11) is always sent (spec/25 S25.4). A row in `emailsOff` is one he switched off.

export type SwitchableEmail = Infer<typeof switchableEmail>;

const offRowOf = (ctx: QueryCtx, email: string, kind: SwitchableEmail) =>
  ctx.db
    .query("emailsOff")
    .withIndex("by_email_and_kind", (q) => q.eq("email", email).eq("kind", kind))
    .unique();

/** Whether `email` gets the `kind` email: yes, until he switches it off (S25.4). */
export const emailOn = async (ctx: QueryCtx, email: string, kind: SwitchableEmail): Promise<boolean> =>
  (await offRowOf(ctx, email, kind)) === null;

/** Whether a switchable email is to be sent: "taken", counted; "off", as he switched it off; or
 *  "noneLeft", as the day's are all gone. */
export type SwitchedEmail = "taken" | "off" | "noneLeft";

/** Counts one of today's emails for the `kind` email to `to`, unless he has switched it off, or the
 *  day's are all gone, which is logged as `news` he wasn't emailed (../outbound/emailLimit.ts). */
export async function takeSwitchedEmail(ctx: MutationCtx, to: string, kind: SwitchableEmail, news: string): Promise<SwitchedEmail> {
  if (!(await emailOn(ctx, to, kind))) return "off";
  if (await takeTodaysEmail(ctx)) return "taken";
  console.warn(`${to} wasn't emailed ${news}: the day's emails are all gone`);
  return "noneLeft";
}

/** The emails `email` has switched off. */
export async function emailsOffOf(ctx: QueryCtx, email: string): Promise<SwitchableEmail[]> {
  const on = await Promise.all(SWITCHABLE_EMAILS.map((kind) => emailOn(ctx, email, kind)));
  return SWITCHABLE_EMAILS.filter((_, index) => !on[index]);
}

/** The signed-in person switches the `kind` email on or off (S25.4). */
export const switchEmail = mutation({
  args: { kind: switchableEmail, on: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { kind, on }) => {
    const email = await callerEmail(ctx);
    const row = await offRowOf(ctx, email, kind);
    if (on && row) await ctx.db.delete("emailsOff", row._id);
    else if (!on && !row) await ctx.db.insert("emailsOff", { email, kind });
    return null;
  },
});
