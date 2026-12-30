import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { sendEmail } from "../outbound/email";
import { logFailure } from "../shared/errors";
import { addressNow, heldEmail, holdEmail, takeTodaysEmail, waitForTomorrow } from "../outbound/emailLimit";
import { linkWithToken } from "./inviteLink";
import { joiningRefusals } from "./joining";
import { waitingRequestOf } from "./liveInvites";
import { approvedEmail } from "./joiningEmails";
import { callerEmail, getLeague, refusals, refuse, runnerOf, signedInEmail, teamOf, teamsOf } from "../shared/leagueAccess";
import { nameOf } from "../shared/displayNames";
import { recordEvent } from "../mail/letters";
import { delivery } from "../schema";
import { putOnTeam, whyNoNewTeam } from "../leagues/teams";
import { draftHasStarted } from "../draft/draftRow";
import { leagueOpens } from "../leagues/leagueOpens";
import { LEAGUES_READ_MOST, takeAllOrThrow } from "../shared/cappedRead";

// Join requests (#73; spec/13 Joining, spec/15 Joining a league): a person who opens the invite
// link asks to join. They have at most one request waiting in a league; its runners approve it,
// picking the team, a vacated one included, or refuse it, which files no Mail letter. An approved
// person gets an email.

/** The league the invite link's page names, with who runs it and how full it is, as its approved
 *  picture shows (#1497). The commissioner goes by display name, never their email, and only
 *  to a signed-in caller: a link passed around reaches people who never sign in. */
const joinPageLeague = { leagueName: v.string(), commissionerName: v.union(v.string(), v.null()), teams: v.number(), maxTeams: v.number() };

/** What the invite link's page shows: the league, and whether the person may ask, has asked and
 *  waits, or runs a team in the league already; null once the link no longer works, or while the
 *  league is being deleted (spec/13 hides it then). */
const joinPageData = v.union(
  v.null(),
  v.object({ ...joinPageLeague, standing: v.union(v.literal("mayAsk"), v.literal("waiting")) }),
  v.object({ ...joinPageLeague, standing: v.literal("inLeague"), teamName: v.string() }),
);
export type JoinPageData = Infer<typeof joinPageData>;

/** Open to anyone holding the link, signed in or not: null for a link that no longer works or a
 *  league being deleted. */
export const joinPage = query({
  args: { token: v.string() },
  returns: joinPageData,
  handler: async (ctx, { token }) => {
    const link = await linkWithToken(ctx, token);
    const league = link && (await ctx.db.get("leagues", link.leagueId));
    if (!league || !leagueOpens(league)) return null;
    const teams = await teamsOf(ctx, league._id);
    const email = await signedInEmail(ctx);
    const commissionerName = email === null || league.commissionerEmail === undefined ? null : await nameOf(ctx, league.commissionerEmail);
    const shown = { leagueName: league.name, commissionerName, teams: teams.length, maxTeams: league.maxTeams };
    if (email === null) return { ...shown, standing: "mayAsk" as const };
    const team = teams.find((each) => each.managerEmail === email);
    if (team) return { ...shown, standing: "inLeague" as const, teamName: team.name };
    const waiting = await waitingRequestOf(ctx, league._id, email);
    return { ...shown, standing: waiting ? ("waiting" as const) : ("mayAsk" as const) };
  },
});

/** The leagues the signed-in person has asked to join and waits on, by name, for "Your leagues"
 *  (spec/13: they see it waits for the commissioner). A league being deleted is hidden from them. */
const waitingRequest = v.object({ requestId: v.id("joinRequests"), leagueName: v.string() });
export type WaitingRequest = Infer<typeof waitingRequest>;

export const waitingMine = query({
  args: {},
  returns: v.array(waitingRequest),
  handler: async (ctx) => {
    const email = await signedInEmail(ctx);
    if (email === null) return [];
    const requests = await takeAllOrThrow(
      ctx.db.query("joinRequests").withIndex("by_email_and_decision", (q) => q.eq("email", email).eq("decision", undefined)),
      LEAGUES_READ_MOST,
      `${email} waits on more join requests than there can be leagues`,
    );
    const waiting = await Promise.all(
      requests.map(async ({ _id: requestId, leagueId }) => {
        const league = await ctx.db.get("leagues", leagueId);
        return league && leagueOpens(league) ? [{ requestId, leagueName: league.name }] : [];
      }),
    );
    return waiting.flat();
  },
});

/** Asks to join the invite link's league. Asking again while one waits changes nothing. */
export const ask = mutation({
  args: { token: v.string() },
  returns: v.null(),
  handler: async (ctx, { token }) => {
    const email = await callerEmail(ctx);
    const link = (await linkWithToken(ctx, token)) ?? refuse(joiningRefusals.linkOff);
    await getLeague(ctx, link.leagueId);
    if (await teamOf(ctx, link.leagueId, email)) refuse(joiningRefusals.alreadyIn);
    if (await waitingRequestOf(ctx, link.leagueId, email)) return null;
    await ctx.db.insert("joinRequests", { leagueId: link.leagueId, email });
    return null;
  },
});

/** The request, if it waits and the caller may run its league. */
async function waitingRequestToDecide(ctx: QueryCtx, requestId: Id<"joinRequests">) {
  const request = (await ctx.db.get("joinRequests", requestId)) ?? refuse(joiningRefusals.noRequest);
  const { email: by, league } = await runnerOf(ctx, request.leagueId);
  if (request.decision !== undefined) refuse(joiningRefusals.requestDecided);
  return { by, league, request };
}

/** Makes `email` the manager of the vacated team `teamId`, or of a new team, and files it for Mail
 *  as a request `by` approved: approving one does, and so does a commissioner making his own team
 *  (S13.23). */
async function approveOnto(ctx: MutationCtx, league: Doc<"leagues">, by: string, email: string, teamId: Id<"teams"> | undefined) {
  const joined = await putOnTeam(ctx, league, email, teamId);
  await recordEvent(ctx, league._id, by, { kind: "joinRequestApproved", email, ...joined });
  return joined;
}

/** Approves the request, making the person the manager of the vacated team `teamId`, or of a new
 *  team, and emails them. */
export const approve = mutation({
  args: { requestId: v.id("joinRequests"), teamId: v.optional(v.id("teams")) },
  returns: v.null(),
  handler: async (ctx, { requestId, teamId }) => {
    const { by, league, request } = await waitingRequestToDecide(ctx, requestId);
    const joined = await approveOnto(ctx, league, by, request.email, teamId);
    await ctx.db.patch("joinRequests", requestId, { decision: "approved", decidedBy: by, approvedEmail: "sending" });
    await ctx.scheduler.runAfter(0, internal.joining.joinRequests.sendApprovedEmail, { requestId, teamName: joined.teamName });
    return null;
  },
});

/** For the "Make your team" button on My team (S13.23): null unless the caller is the league's
 *  commissioner and runs no team in it; otherwise why no new team can be made, `noRoom`, null
 *  when one can. */
const ownTeamRoomData = v.union(v.null(), v.object({ noRoom: v.union(v.string(), v.null()) }));
export type OwnTeamRoom = Infer<typeof ownTeamRoomData>;

export const ownTeamRoom = query({
  args: { leagueId: v.id("leagues") },
  returns: ownTeamRoomData,
  handler: async (ctx, { leagueId }) => {
    const email = await signedInEmail(ctx);
    const league = await ctx.db.get("leagues", leagueId);
    if (email === null || league === null || !leagueOpens(league) || email !== league.commissionerEmail) return null;
    const teams = await teamsOf(ctx, leagueId);
    if (teams.some((team) => team.managerEmail === email)) return null;
    return { noRoom: whyNoNewTeam(teams, league, await draftHasStarted(ctx, leagueId)) };
  },
});

/** The commissioner makes his own team in one press, as if he had asked to join and approved
 *  himself with a new team (S13.23): the same limits and letters, and no email to himself. A
 *  request of his waiting is settled; a second press makes no second team. */
export const makeOwnTeam = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const email = await callerEmail(ctx);
    const league = await getLeague(ctx, leagueId);
    if (email !== league.commissionerEmail) refuse(refusals.notTheCommissioner);
    if (await teamOf(ctx, leagueId, email)) refuse(joiningRefusals.alreadyIn);
    await approveOnto(ctx, league, email, email, undefined);
    return null;
  },
});

/** Refuses the request. It files nothing for Mail (spec/13), and the person may ask again. */
export const refuseRequest = mutation({
  args: { requestId: v.id("joinRequests") },
  returns: v.null(),
  handler: async (ctx, { requestId }) => {
    const { by } = await waitingRequestToDecide(ctx, requestId);
    await ctx.db.patch("joinRequests", requestId, { decision: "refused", decidedBy: by });
    return null;
  },
});

/** `to`, once held for tomorrow, goes where the account is then (`holdEmail`, #4351); absent, the
 *  request's own address, as jobs held from before still have. */
const approvedEmailArgs = { requestId: v.id("joinRequests"), teamName: v.string(), to: v.optional(heldEmail) };

/** Emails the approved person, unless the day's emails are all gone: then it waits for tomorrow. */
export const sendApprovedEmail = internalAction({
  args: approvedEmailArgs,
  returns: v.null(),
  handler: async (ctx, args) => {
    const to: { email: string; leagueName: string } | null = await ctx.runMutation(internal.joining.joinRequests.takeEmailFor, args);
    if (to === null) return null;
    let sendError: string | null = null;
    try {
      await sendEmail(to.email, approvedEmail({ leagueName: to.leagueName, teamName: args.teamName }, Date.now()));
    } catch (error) {
      sendError = logFailure(`The email telling ${to.email} they're in ${to.leagueName} wasn't sent`, error);
    }
    // outside the try: a failure to save the outcome fails the action, never reads as "not sent"
    await ctx.runMutation(
      internal.joining.joinRequests.recordApprovedEmail,
      sendError === null ? { requestId: args.requestId, delivery: "sent" } : { requestId: args.requestId, delivery: "notSent", sendError },
    );
    return null;
  },
});

/** Takes one of today's emails for the approved person, or, with none left or while the league is
 *  being deleted (spec/13: nobody is emailed), sets it waiting for tomorrow, held to his account;
 *  whom it goes to, or null when it waits or went with its deleted league. Once held, it goes to
 *  his account's address then, and not at all once the account is deleted or he no longer runs a
 *  team in the league, so its approvedEmail is cleared (#4351). */
export const takeEmailFor = internalMutation({
  args: approvedEmailArgs,
  returns: v.union(v.null(), v.object({ email: v.string(), leagueName: v.string() })),
  handler: async (ctx, args) => {
    const request = await ctx.db.get("joinRequests", args.requestId);
    const league = request && (await ctx.db.get("leagues", request.leagueId));
    if (!request || !league) return null;
    const email = args.to === undefined ? request.email : await addressNow(ctx, args.to);
    // Under the address held too, as a move rewrites teams a page at a time after the account.
    const runsATeam = email !== null && ((await teamOf(ctx, league._id, email)) || (args.to && (await teamOf(ctx, league._id, args.to.to))));
    if (!runsATeam) {
      await ctx.db.patch("joinRequests", args.requestId, { approvedEmail: undefined });
      return null;
    }
    if (leagueOpens(league) && (await takeTodaysEmail(ctx))) return { email, leagueName: league.name };
    await ctx.db.patch("joinRequests", args.requestId, { approvedEmail: "waiting" });
    const to = await holdEmail(ctx, args.to ?? { to: request.email });
    await waitForTomorrow(ctx.scheduler, internal.joining.joinRequests.sendApprovedEmail, { ...args, to });
    return null;
  },
});

/** Where the approved person's email stands, with what the email service said when it refused it. */
export const recordApprovedEmail = internalMutation({
  args: { requestId: v.id("joinRequests"), delivery, sendError: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { requestId, delivery, sendError }) => {
    await ctx.db.patch("joinRequests", requestId, { approvedEmail: delivery, approvedEmailError: sendError });
    return null;
  },
});
