import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { checkSoon } from "../leagues/leagueChecks";
import { latestRules } from "../rules/rulesHistory";
import { memberOf, refuse, runnerOf, teamsOf } from "../shared/leagueAccess";
import { squadOf } from "../squads/squadPlace";
import { closePickTrades } from "../trades/tradePicks";
import { tellNotDrafting } from "./draftLetters";
import { draftStartRefusals } from "./draftStart";
import { draftOf } from "./draftRow";
import { sendUndrafted } from "./undrafted";

// "We're not drafting" (S04.54; Craig, 30 Dec 2026, on #4122: "A button for it"): in a league whose
// squads the commissioner filled by hand, once every squad holds the league's fewest players or
// more, he presses it, and the league plays as if its draft were over: trades, free agents and
// waivers open (draftRow.ts `isOver`), and it never starts a draft (draftStart.ts). The screen asks
// once more first; there's no taking it back.

/** Why "We're not drafting" is refused, in the words the commissioner is shown. */
export const notDraftingRefusals = {
  started: draftStartRefusals.started,
  already: "This league has already said it isn't drafting.",
  squadShort: (teamName: string, fewest: number) =>
    `${teamName} has ${fewest === 1 ? "no players" : `fewer than ${fewest} players`}. Fill every squad first.`,
};

/** The first team in the league holding fewer than the league's fewest players, by the latest
 *  rules, as the draft reads them, with that fewest; null once every squad is filled. In a league
 *  with no squad size limit, one player fills a squad (S04.61; Craig, 31 Dec 2026: "One player each"). */
async function firstShort(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<{ teamName: string; fewest: number } | null> {
  const fewest = (await latestRules(ctx, leagueId)).squad.size?.minimum ?? 1;
  for (const team of await teamsOf(ctx, leagueId)) {
    if ((await squadOf(ctx, team._id)).length < fewest) return { teamName: team.name, fewest };
  }
  return null;
}

/** The commissioner presses "We're not drafting": any start date set is cancelled, every open pick
 *  trade is called off, both managers told why (S04.63), players in no squad go where the league
 *  sends undrafted players (S04.66), and the league plays from now as if its draft were over. Refused to anyone who doesn't run the league, once the
 *  draft has started, a second time, and while any squad is short of the league's fewest players.
 *  The whole league is told (spec/16 S16.5). */
export const markNotDrafting = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const { email, league } = await runnerOf(ctx, leagueId);
    const draft = await draftOf(ctx, leagueId);
    if (draft?.started !== undefined) refuse(notDraftingRefusals.started);
    if (draft?.notDrafting !== undefined) refuse(notDraftingRefusals.already);
    const short = await firstShort(ctx, leagueId);
    if (short !== null) refuse(notDraftingRefusals.squadShort(short.teamName, short.fewest));
    if (draft?.startJob !== undefined) await ctx.scheduler.cancel(draft.startJob);
    // Players in no squad go where the league's setting sends them, as after a finished draft (S04.66).
    const now = Date.now();
    const fields = { notDrafting: now, startsAt: undefined, startJob: undefined, ...(await sendUndrafted(ctx, leagueId, now)) };
    if (draft === null) await ctx.db.insert("drafts", { leagueId, ...fields });
    else await ctx.db.patch("drafts", draft._id, fields);
    // Free agents waiting on the draft go back on waivers now it is as good as over, as begin's do (#1998).
    await checkSoon(ctx, leagueId, ["waivers"]);
    await closePickTrades(ctx, leagueId, "notDrafting");
    await tellNotDrafting(ctx, league, email);
    return null;
  },
});

/** What League settings' Draft tab reads for the button, for anyone in the league, who reads it as
 *  Rules (S03.12): whether the league has said it isn't drafting, and whether the button shows, its
 *  draft not started and every squad filled. */
export const ofLeague = query({
  args: { leagueId: v.id("leagues") },
  returns: v.object({ notDrafting: v.boolean(), canPress: v.boolean() }),
  handler: async (ctx, { leagueId }) => {
    await memberOf(ctx, leagueId);
    const draft = await draftOf(ctx, leagueId);
    if (draft?.notDrafting !== undefined) return { notDrafting: true, canPress: false };
    return { notDrafting: false, canPress: draft?.started === undefined && (await firstShort(ctx, leagueId)) === null };
  },
});
