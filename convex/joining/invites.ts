import { ConvexError, v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, mutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { admitEmail } from "../signIn/allowedEmails";
import { INVITE_LIFETIME_MS, invitedPath } from "./joiningShared";
import { deliveryOf, joiningRefusals } from "./joining";
import { waitForTomorrow } from "../outbound/emailLimit";
import { inviteEmail } from "./joiningEmails";
import { getLeague, namedEmail, refuse, refusals, runnerOf, teamsOf } from "../shared/leagueAccess";
import { recordEvent } from "../mail/letters";
import { bylineNow } from "../shared/displayNames";
import { askForLink } from "../signIn/signInLinks";
import { signInReply } from "../signIn/signInReplies";
import { leagueOpens } from "../leagues/leagueOpens";
import { makeCurrent } from "../leagues/lastLeague";
import { checkCanJoin, putOnTeam } from "../leagues/teams";
import { hasEnded, liveInvitesTo } from "./liveInvites";
import { draftHasStarted } from "../draft/draftRow";
import { logFailure } from "../shared/errors";
import { MINUTE_MS } from "../shared/time";

// Emailed invites (#73, spec/13 Joining): an invite names a vacated team or a new one, carries a
// sign-in link, and the person joins on signing in, with no approval, while it lasts (an invite's lifetime).
// Each change the league's runners make files an event for Mail (#26).

/** How long an invite's email counts as still going: the longest Convex lets its job run. Past it,
 *  still "sending", the job was lost, as Convex runs an action at most once. */
const SENDING_MOST_MS = 10 * MINUTE_MS;

/** The name of the vacated team the invite names, or null for a new team. */
async function teamNameOf(ctx: QueryCtx, invite: Doc<"invites">): Promise<string | null> {
  return invite.teamId === undefined ? null : ((await ctx.db.get("teams", invite.teamId))?.name ?? null);
}

/** The invite while it can be resent or cancelled, the runner asking, and whom it's for, as an
 *  event says. */
async function inviteToRun(ctx: QueryCtx, inviteId: Id<"invites">) {
  const invite = (await ctx.db.get("invites", inviteId)) ?? refuse(joiningRefusals.noInvite);
  const { email: by, league } = await runnerOf(ctx, invite.leagueId);
  if (hasEnded(invite)) refuse(joiningRefusals.inviteEnded);
  const invitedTo = { email: invite.email, teamId: invite.teamId ?? null, teamName: await teamNameOf(ctx, invite) };
  return { by, league, invite, invitedTo };
}

/** Refuses a second live invite to this email for this league, besides `except`. */
async function refuseIfInvited(ctx: QueryCtx, leagueId: Id<"leagues">, email: string, now: number, except?: Id<"invites">) {
  const live = await liveInvitesTo(ctx, email, now);
  if (live.some((invite) => invite.leagueId === leagueId && invite._id !== except)) refuse(joiningRefusals.alreadyInvited(email));
}

/** An invite sent by the league's runner `by`: refuses someone already managing a team in it, a new
 *  team once the draft has started, a full league or a team not vacated, and a second live invite
 *  to the same email. `send`'s body, shared with the e2e seed (convex/e2e/seed.ts), which has no
 *  one signed in. */
export async function sendInvite(
  ctx: MutationCtx,
  by: string,
  league: Doc<"leagues">,
  args: { email: string; teamId?: Id<"teams"> },
): Promise<Id<"invites">> {
  const email = namedEmail(args.email);
  const teamName = checkCanJoin(await teamsOf(ctx, league._id), league, email, args.teamId, await draftHasStarted(ctx, league._id))?.name ?? null;
  const now = Date.now();
  await refuseIfInvited(ctx, league._id, email, now);

  await admitEmail(ctx, email);
  const inviteId = await ctx.db.insert("invites", {
    leagueId: league._id,
    email,
    teamId: args.teamId,
    invitedBy: by,
    expiresAt: now + INVITE_LIFETIME_MS,
    delivery: "sending",
  });
  await recordEvent(ctx, league._id, by, { kind: "invited", email, teamId: args.teamId ?? null, teamName });
  await ctx.scheduler.runAfter(0, internal.joining.invites.deliver, { inviteId });
  return inviteId;
}

/** For the league's commissioners and the admin, refusing as `sendInvite` says. */
export const send = mutation({
  args: { leagueId: v.id("leagues"), email: v.string(), teamId: v.optional(v.id("teams")) },
  returns: v.id("invites"),
  handler: async (ctx, args) => {
    const { email: by, league } = await runnerOf(ctx, args.leagueId);
    return sendInvite(ctx, by, league, { email: args.email, teamId: args.teamId });
  },
});

/** For the league's commissioners and the admin: sends an invite that hasn't ended again, but not
 *  while it waits for tomorrow's emails, not one that sending would refuse, such as for a new team
 *  in a full league (#4117) or a team someone else has since taken over (#4211), and not an expired one while a newer invite to the same email is live,
 *  so one stays live (#2045). It is live again at once, so `send` refuses a second
 *  meanwhile, and its lifetime restarts again once it goes (recordDelivery). Pressed again while
 *  its email is still going, it does nothing, so one email goes (#2045); an email lost on the way
 *  goes again once `SENDING_MOST_MS` is up. */
export const resend = mutation({
  args: { inviteId: v.id("invites") },
  returns: v.null(),
  handler: async (ctx, { inviteId }) => {
    const { by, league, invite, invitedTo } = await inviteToRun(ctx, inviteId);
    if (invite.delivery === "waiting") refuse(joiningRefusals.inviteWaiting);
    const now = Date.now();
    // Each send sets the expiry a lifetime on from when it was asked for.
    const askedAt = invite.expiresAt - INVITE_LIFETIME_MS;
    if (invite.delivery === "sending" && now < askedAt + SENDING_MOST_MS) return null;
    checkCanJoin(await teamsOf(ctx, league._id), league, invite.email, invite.teamId, await draftHasStarted(ctx, league._id));
    await refuseIfInvited(ctx, invite.leagueId, invite.email, now, inviteId);
    await ctx.db.patch("invites", inviteId, { delivery: "sending", expiresAt: now + INVITE_LIFETIME_MS });
    await recordEvent(ctx, invite.leagueId, by, { kind: "inviteResent", ...invitedTo });
    await ctx.scheduler.runAfter(0, internal.joining.invites.deliver, { inviteId });
    return null;
  },
});

/** For the league's commissioners and the admin: cancels an invite that hasn't ended. */
export const cancel = mutation({
  args: { inviteId: v.id("invites") },
  returns: v.null(),
  handler: async (ctx, { inviteId }) => {
    const { by, invite, invitedTo } = await inviteToRun(ctx, inviteId);
    await ctx.db.patch("invites", inviteId, { cancelledAt: Date.now() });
    await recordEvent(ctx, invite.leagueId, by, { kind: "inviteCancelled", ...invitedTo });
    return null;
  },
});

/** Sends the invite's email, a sign-in link that leads to it, as the sign-in page asks for one.
 *  While its league is being deleted nobody is emailed (spec/13), so it waits for tomorrow, as past
 *  the day's emails, and an undone deletion still sends it. */
export const deliver = internalAction({
  args: { inviteId: v.id("invites") },
  returns: v.null(),
  handler: async (ctx, { inviteId }) => {
    const to: { email: string; frozen: boolean } | null = await ctx.runMutation(internal.joining.invites.emailToDeliver, { inviteId });
    if (to === null) return null;
    const reply = to.frozen ? "paused" : await askForLink(ctx, to.email, invitedPath(inviteId), "otherMail");
    await ctx.runMutation(internal.joining.invites.recordDelivery, { inviteId, reply });
    return null;
  },
});

/** Whom the invite goes to, and whether its league is frozen as it is being deleted; null once it
 *  was cancelled, the person signed in, or it went with its deleted league. One held for tomorrow
 *  is checked again as `send` checks, and ends with the refusal instead of going, such as for a
 *  team someone else took meanwhile (#4351). */
export const emailToDeliver = internalMutation({
  args: { inviteId: v.id("invites") },
  returns: v.union(v.object({ email: v.string(), frozen: v.boolean() }), v.null()),
  handler: async (ctx, { inviteId }) => {
    const invite = await ctx.db.get("invites", inviteId);
    const league = invite && (await ctx.db.get("leagues", invite.leagueId));
    if (!invite || !league || hasEnded(invite)) return null;
    if (!leagueOpens(league)) return { email: invite.email, frozen: true };
    if (invite.delivery === "waiting") {
      try {
        checkCanJoin(await teamsOf(ctx, league._id), league, invite.email, invite.teamId, await draftHasStarted(ctx, league._id));
      } catch (error) {
        if (!(error instanceof ConvexError)) throw error;
        await ctx.db.patch("invites", inviteId, { heldBack: String(error.data), delivery: "notSent" });
        return null;
      }
    }
    return { email: invite.email, frozen: false };
  },
});

/** Keeps how the email went. Sent, the invite lasts its lifetime from now; past the day's emails, or
 *  with its league being deleted, it waits for tomorrow and goes by itself then (spec/13). */
export const recordDelivery = internalMutation({
  args: { inviteId: v.id("invites"), reply: signInReply },
  returns: v.null(),
  handler: async (ctx, { inviteId, reply }) => {
    const now = Date.now();
    const delivery = deliveryOf(reply);
    await ctx.db.patch("invites", inviteId, delivery === "sent" ? { delivery, expiresAt: now + INVITE_LIFETIME_MS } : { delivery });
    if (delivery === "waiting") await waitForTomorrow(ctx.scheduler, internal.joining.invites.deliver, { inviteId });
    return null;
  },
});

/** The invite's email, carrying its sign-in link `url`, sent at `sentAt` (signInEmail.ts). */
export const emailWords = internalQuery({
  args: { inviteId: v.string(), url: v.string(), sentAt: v.number() },
  returns: v.object({ subject: v.string(), text: v.string() }),
  handler: async (ctx, { inviteId, url, sentAt }) => {
    const id = ctx.db.normalizeId("invites", inviteId);
    const invite = id && (await ctx.db.get("invites", id));
    if (!invite) throw new Error(`Invite ${inviteId} doesn't exist, so its email can't say what it's for`);
    const league = await ctx.db.get("leagues", invite.leagueId);
    if (!league) throw new Error(`Invite ${inviteId} is to league ${invite.leagueId}, which doesn't exist`);
    // Named as Mail names them, never by email: the person invited isn't in the league (S16.11).
    const invitedBy = await bylineNow(ctx, invite.invitedBy);
    return inviteEmail(url, { leagueName: league.name, invitedBy, teamName: await teamNameOf(ctx, invite) }, sentAt);
  },
});

/** Takes up every live invite to this email: run when they sign in (auth.ts). One that can't be
 *  taken up (the team was handed on, the league filled) says why, for the commissioner to see.
 *  Each is taken up in its own subtransaction, so an unexpected fault rolls back that invite's
 *  writes alone: it is logged, the person is signed in anyway, and the invite stays live, marked so
 *  their leagues page can say to open the link again (Craig, 12 Nov 2026, on #1437). They are taken
 *  up oldest sent first (`liveInvitesTo` reads them by expiry), and each makes its league the
 *  current one, so the newest's league is the one the site opens (S13.21). */
export async function joinByInvites(ctx: MutationCtx, email: string): Promise<void> {
  for (const invite of await liveInvitesTo(ctx, email, Date.now())) {
    try {
      await ctx.runMutation(internal.joining.invites.takeUp, { inviteId: invite._id, email });
    } catch (error) {
      logFailure(`Invite ${invite._id} to league ${invite.leagueId} couldn't be taken up by ${email} at sign-in; it stays live`, error);
      await ctx.db.patch("invites", invite._id, { joinFailedAt: Date.now() });
    }
  }
}

/** One live invite taken up by `email`: they join its team, and its league is the one the app
 *  opens (S13.20), or it ends saying why they couldn't. */
export const takeUp = internalMutation({
  args: { inviteId: v.id("invites"), email: v.string() },
  returns: v.null(),
  handler: async (ctx, { inviteId, email }) => {
    const invite = await ctx.db.get("invites", inviteId);
    if (invite === null) throw new Error(`Invite ${inviteId} doesn't exist, so it can't be taken up`);
    let joined;
    try {
      const league = await getLeague(ctx, invite.leagueId);
      joined = await putOnTeam(ctx, league, email, invite.teamId);
    } catch (error) {
      if (!(error instanceof ConvexError)) throw error;
      // A league being deleted is frozen: its invite stays as it was, live again if it is undone.
      if (error.data === refusals.beingDeleted) return null;
      await ctx.db.patch("invites", inviteId, { couldNotJoin: String(error.data) });
      return null;
    }
    await ctx.db.patch("invites", inviteId, { joined });
    // The site opens on the league the invite is for (S13.20).
    await makeCurrent(ctx, email, invite.leagueId);
    await recordEvent(ctx, invite.leagueId, email, { kind: "joinedByInvite", email, ...joined, invitedBy: invite.invitedBy });
    return null;
  },
});
