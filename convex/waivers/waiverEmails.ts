import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalMutation } from "../_generated/server";
import { sendEmail } from "../outbound/email";
import { takeSwitchedEmail } from "../signIn/emailSwitches";
import { waiverResultsEmail } from "./waiverEmailWords";

// The waiver results email (spec/11 S11.1): one for each manager who had a bid at a run, saying what
// he won and lost, unless he has switched it off (S25.4). The run asks for them once it is made
// (waiverRun.ts), in a job of their own, so the day's email count never undoes a run.

/** Counts and sends each manager's, `lines` saying how each of his bids went. */
export const emailResults = internalMutation({
  args: { leagueName: v.string(), managers: v.array(v.object({ to: v.string(), lines: v.array(v.string()) })) },
  returns: v.null(),
  handler: async (ctx, { leagueName, managers }) => {
    for (const { to, lines } of managers) {
      if (!(await takeSwitchedEmail(ctx, to, "waiverResults", `how their bids went in ${leagueName}`))) continue;
      await ctx.scheduler.runAfter(0, internal.waivers.waiverEmails.sendResults, { to, leagueName, lines });
    }
    return null;
  },
});

/** Sends one, already counted. One that fails is logged and not sent again: his letters say the same. */
export const sendResults = internalAction({
  args: { to: v.string(), leagueName: v.string(), lines: v.array(v.string()) },
  returns: v.null(),
  handler: async (_ctx, { to, leagueName, lines }) => {
    try {
      await sendEmail(to, waiverResultsEmail(leagueName, lines, Date.now()));
    } catch (error) {
      console.error(`The email telling ${to} how their bids went in ${leagueName} wasn't sent`, error);
    }
    return null;
  },
});
