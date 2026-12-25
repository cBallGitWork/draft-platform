import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { saveGameweekOf } from "../gameweeks/saveGameweek";
import { leagueOpens } from "../leagues/leagueOpens";
import { fileLetter } from "../mail/letters";
import { playerByCode } from "../football/clubs/players";
import { everyLeague } from "../shared/cappedRead";
import { teamsOf } from "../shared/leagueAccess";
import { availabilityFrom, flagFrom, settingOf } from "../shared/playerAvailability";
import { placeOf } from "../squads/squadPlace";
import { nextOpponents } from "../table/nextOpponents";
import { doubtLetter } from "./doubtLetterWords";

// Mail's injury doubts (spec/16 S16.5): when a player becomes a doubt, and again when he's ruled out
// (S16.19), his manager in each league gets a letter, and so does each manager who meets that team
// next, by the feed or by the admin over it. None while he stays as he is; fit and hurt again, he is
// told of again (S16.20).

/** Tells every league that these players are newly a doubt, or ruled out: each league in its
 *  own transaction once the caller's has saved, so one league's fault stays its own (#1558). */
export async function tellOfDoubts(ctx: MutationCtx, playerCodes: readonly number[]): Promise<void> {
  if (playerCodes.length === 0) return;
  for (const league of await everyLeague(ctx, "so some managers would go untold of an injury")) {
    if (leagueOpens(league)) await ctx.scheduler.runAfter(0, internal.availability.doubtLetters.fileLeague, { leagueId: league._id, playerCodes: [...playerCodes] });
  }
}

/** One league's letters about these players: none for one nobody owns or who can play again by now,
 *  and none once the league's season is over. */
export const fileLeague = internalMutation({
  args: { leagueId: v.id("leagues"), playerCodes: v.array(v.number()) },
  returns: v.null(),
  handler: async (ctx, { leagueId, playerCodes }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null || !leagueOpens(league)) return null;
    const owned = [];
    for (const code of playerCodes) {
      const [player, place] = [await playerByCode(ctx, code), await placeOf(ctx, leagueId, code)];
      if (player === null || place === null) continue;
      const counting = availabilityFrom(player, await settingOf(ctx, code));
      const { availability, setKind } = counting;
      if (availability === "available") continue;
      const { availabilityReason: reason } = flagFrom(player, counting);
      owned.push({ teamId: place.teamId, doubt: { playerName: player.name, availability, reason, setKind } });
    }
    if (owned.length === 0) return null;
    const next = await saveGameweekOf(ctx, leagueId, Date.now());
    if (next.kind !== "open") return null;
    const teams = await teamsOf(ctx, leagueId);
    const meetings = await nextOpponents(ctx, league, next.season, next.gameweek, teams);
    for (const { teamId, doubt } of owned) {
      const owner = teams.find((team) => team._id === teamId);
      if (owner === undefined) throw new Error(`Team ${teamId} holds a player in league ${leagueId}, but isn't one of its teams`);
      if (owner.managerEmail !== undefined) await fileLetter(ctx, league, "doubt", [owner.managerEmail], doubtLetter(doubt, next.gameweek, null));
      for (const team of teams) {
        const meets = meetings.get(team._id);
        if (team.managerEmail === undefined || meets === undefined || !meets.opponents.includes(teamId)) continue;
        const { gameweek } = meets;
        await fileLetter(ctx, league, "doubt", [team.managerEmail], doubtLetter(doubt, next.gameweek, { teamName: owner.name, gameweek }), {
          link: { to: "matchup", teamId: team._id, gameweek },
        });
      }
    }
    return null;
  },
});
