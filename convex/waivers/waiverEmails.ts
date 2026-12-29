import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalMutation } from "../_generated/server";
import { sendEmail } from "../outbound/email";
import { addressNow, heldEmail, holdEmail, takeTodaysEmail, waitForTomorrow } from "../outbound/emailLimit";
import { emailOn } from "../signIn/emailSwitches";
import { waiverResultsEmail } from "./waiverEmailWords";

// The waiver results email (spec/11 S11.1): one for each manager who had a bid at a run, saying what
// he won and lost, unless he has switched it off (S25.4). The run asks for them once it is made
// (waiverRun.ts), in a job of their own, so the day's email count never undoes a run. Those past the
// day's limit wait for the next day, as invites do (S11.2): `emailResults` runs again then with the
// managers not yet emailed, so none is sent twice, and sign-in links keep their share of the day
// (../outbound/emailLimit.ts).

/** What the log says when the day's limit leaves `count` of a run's emails for the next day. */
export const waitingLog = (leagueName: string, count: number) =>
  `${count} of the emails saying how bids went in ${leagueName} wait for tomorrow: today's have all been sent`;

/** Counts and sends each manager's, `lines` saying how each of his bids went. Its path is saved with
 *  each run waiting for tomorrow: renaming it is its own PR (docs/REFACTORING.md). */
export const emailResults = internalMutation({
  args: { leagueName: v.string(), managers: v.array(heldEmail.extend({ lines: v.array(v.string()) })) },
  returns: v.null(),
  handler: async (ctx, { leagueName, managers }) => {
    for (const [index, manager] of managers.entries()) {
      // One held for tomorrow goes where his account is now: none once it's deleted (#4148).
      const to = await addressNow(ctx, manager);
      if (to === null || !(await emailOn(ctx, to, "waiverResults"))) continue;
      if (!(await takeTodaysEmail(ctx))) {
        const waiting = await Promise.all(managers.slice(index).map((held) => holdEmail(ctx, held)));
        console.log(waitingLog(leagueName, waiting.length));
        await waitForTomorrow(ctx.scheduler, internal.waivers.waiverEmails.emailResults, { leagueName, managers: waiting });
        return null;
      }
      await ctx.scheduler.runAfter(0, internal.waivers.waiverEmails.sendResults, { to, leagueName, lines: manager.lines });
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
