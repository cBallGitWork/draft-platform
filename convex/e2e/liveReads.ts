import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { begin } from "../draft/draftStart";
import { draftOf } from "../draft/draftRow";
import { currentClubs, currentPlayersAt } from "../football/clubs/players";
import { byKickoff, fixtureById, gameweekFixtures } from "../football/matches/fixtures";
import { beginNow, openLeagues } from "../gameweeks/beginNow";
import { nextToBegin, noDeadlineToComeRefusal } from "../gameweeks/setDeadline";
import { STARTER_COUNT } from "../lineup/lineup";
import { findRow } from "../positions/playerPositions";
import { MATCH_MINUTES } from "../scouting/per90Figures";
import { keepScoutingPlayer } from "../scouting/scoutingPlayers";
import { refuseUnlessE2E } from "../shared/e2eGate";
import { getLeague, refuse } from "../shared/leagueAccess";
import { botEmail, seededCommissioner } from "../shared/testManagers";
import { GOALS, MINUTES_STAT, type PlayerMatchRecord } from "../stats/matchRecords";
import { botsOnAutoPick } from "./testLeague";
import { openedUser, seededLeague, seedTag } from "./seed";

// What one live minute reads, measured (#4076; scripts/live-minute-reads.mjs): leagues of bots of any
// size, drafted as an e2e run's drafted league is (draftedLeague.ts), then the next gameweek begun in
// every league and some of its matches put live, as test mode's Play does (startGameweek.ts,
// matchSteps.ts `goLive`), so the live tick's own reads have a matchday to read.

/** The men of a club's squad a made-up match plays: the eleven and three substitutes; the rest sit. */
const PLAYED_MEN = STARTER_COUNT + 3;

/** A Premier League club's squad as Sportmonks holds it, first team and the young men around it. */
const SQUAD_HELD = 28;

/** Each club's squad filled to `SQUAD_HELD` with made-up men, copies of its own in their positions,
 *  or of anyone's for a club with none: the recorded world holds a few men at some clubs and none
 *  at the rest, too few to draft six big leagues or to give a match as many records as a real one. */
export const fillSquads = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    refuseUnlessE2E();
    let made = 0;
    let code = (await ctx.db.query("players").withIndex("by_playerId").order("desc").first())?.playerId ?? 0;
    const clubs = await currentClubs(ctx);
    const squads = await Promise.all(clubs.map((club) => currentPlayersAt(ctx, club.clubId)));
    const everyone = squads.flat();
    for (const [at, club] of clubs.entries()) {
      const held = squads[at].length;
      const from = held > 0 ? squads[at] : everyone;
      for (let index = held; index < SQUAD_HELD && from.length > 0; index += 1) {
        const { _id, _creationTime, ...copied } = from[index % from.length];
        code += 1;
        await ctx.db.insert("players", { ...copied, playerId: code, clubId: club.clubId, name: `${copied.name} ${index}`, fullName: `${copied.fullName} ${index}` });
        const position = await findRow(ctx, copied.playerId);
        if (position !== null) {
          const { _id: positionId, _creationTime: positionMade, ...fields } = position;
          await ctx.db.insert("playerPositions", { ...fields, playerId: code });
        }
        await keepScoutingPlayer(ctx, code);
        made += 1;
      }
    }
    return made;
  },
});

/** Makes a league of `teams` bots and starts its draft, which runs to its end on its own (S20.49). */
export const seedLeague = internalMutation({
  args: { teams: v.number() },
  returns: v.id("leagues"),
  handler: async (ctx, { teams }) => {
    refuseUnlessE2E();
    const tag = seedTag();
    const managers = Array.from({ length: teams }, (_, i) => botEmail(`bot${i + 1}`, tag));
    for (const email of managers) await openedUser(ctx, email);
    const leagueId = await seededLeague(ctx, { leagueName: `Live reads ${tag}`, maxTeams: teams, commissioner: seededCommissioner(tag), managers });
    await botsOnAutoPick(ctx, leagueId);
    const refusal = await begin(ctx, await getLeague(ctx, leagueId), await draftOf(ctx, leagueId));
    if (refusal !== null) throw new Error(`The league's draft couldn't start: ${refusal}`);
    return leagueId;
  },
});

/** Begins the next gameweek in every league now, each league's lineups kept at its deadline as test
 *  mode keeps them (gameweekRun.ts `keepDeadline`); says which gameweek and its matches, in kickoff order. */
export const beginGameweek = internalMutation({
  args: {},
  returns: v.object({ gameweek: v.number(), fixtureIds: v.array(v.number()) }),
  handler: async (ctx) => {
    refuseUnlessE2E();
    const now = Date.now();
    const gameweek = (await nextToBegin(ctx, now)) ?? refuse(noDeadlineToComeRefusal);
    await beginNow(ctx, gameweek, now);
    for (const { _id: leagueId } of await openLeagues(ctx)) {
      await ctx.runMutation(internal.lineup.autoTeam.atDeadline, { leagueId, gameweek });
      await ctx.runMutation(internal.stars.deadlineStars.storeLeague, { leagueId, gameweek });
    }
    const fixtureIds = byKickoff(await gameweekFixtures(ctx, gameweek, "some wouldn't be played")).map(({ fixtureId }) => fixtureId);
    return { gameweek, fixtureIds };
  },
});

/** Each of the matches `fixtureIds` being played at full stretch: every club's first `PLAYED_MEN`
 *  men played the whole match, the rest on the bench unused, and the home side's first man scored. */
export const playLive = internalMutation({
  args: { fixtureIds: v.array(v.number()) },
  returns: v.null(),
  handler: async (ctx, { fixtureIds }) => {
    refuseUnlessE2E();
    for (const fixtureId of fixtureIds) {
      const match = await fixtureById(ctx, fixtureId);
      if (match === null) throw new Error(`Match ${fixtureId} isn't held`);
      const records = [...(await squadRecords(ctx, match, match.homeClubId, 1)), ...(await squadRecords(ctx, match, match.awayClubId, 0))];
      await ctx.runMutation(internal.e2e.matchSteps.goLive, { match: { fixtureId, homeGoals: 1, awayGoals: 0, records } });
    }
    return null;
  },
});

async function squadRecords(ctx: MutationCtx, match: Doc<"fixtures">, clubId: number, goals: number): Promise<PlayerMatchRecord[]> {
  const squad = await currentPlayersAt(ctx, clubId);
  return squad.map(({ playerId }, index) => {
    const played = index < PLAYED_MEN;
    const stats: Record<string, number> = played ? { [MINUTES_STAT]: MATCH_MINUTES } : {};
    if (index === 0 && goals > 0) stats[GOALS] = goals;
    return { playerId, fixtureId: match.fixtureId, clubId, started: index < STARTER_COUNT, played, arrived: true, stats };
  });
}
