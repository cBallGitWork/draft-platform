import { v } from "convex/values";
import { internalMutation, internalQuery } from "../_generated/server";
import { begin } from "../draft/draftStart";
import { draftIsOver, draftOf } from "../draft/draftRow";
import { saveGameweekOf } from "../gameweeks/saveGameweek";
import { STARTER_COUNT } from "../lineup/lineup";
import { lineupsInGameweek } from "../lineup/lineups";
import { refuseUnlessE2E } from "../shared/e2eGate";
import { getLeague, teamsOf } from "../shared/leagueAccess";
import { botEmail, SEEDED_DOMAIN } from "../shared/testManagers";
import { openedUser, SEEDED_MANAGERS, seededLeague, seedTag } from "./seed";
import { botsOnAutoPick } from "./testLeague";
import { BOT_NAMES } from "./testLeagueLimits";

// An e2e run's drafted league (spec/20, S20.17; #3879): a league of four seeded bots beside the seed's
// own, which stays undrafted for the draft room's test. It is made as the seed's is, through the
// app's own functions; each bot goes on auto-pick, as test mode's bots do (testLeague.ts), and the
// draft starts as the commissioner's start does (draftStart.ts `begin`). A bot's auto-pick starts the
// next clock at once (S20.49), so the draft runs to its end in seconds, every bot left with a full
// squad and a first lineup (pickWindow.ts `endDraft`). The run waits for it (`isDrafted`), until each
// team's lineup, read as Tactics reads it, has its eleven, so no test opens an empty pitch (#3926). A bot
// signs in through the fake world's caught email like anyone else.

/** Makes the league, its commissioner and its bots, and starts its draft; says who they are. */
export const seedDrafted = internalMutation({
  args: {},
  returns: v.object({ leagueId: v.id("leagues"), leagueName: v.string(), commissioner: v.string(), managers: v.array(v.string()) }),
  handler: async (ctx) => {
    refuseUnlessE2E();
    const tag = seedTag();
    const commissioner = `commissioner-${tag}@${SEEDED_DOMAIN}`;
    const managers = BOT_NAMES.slice(0, SEEDED_MANAGERS).map((name) => botEmail(name, tag));
    for (const email of managers) await openedUser(ctx, email);
    const leagueName = `E2E drafted ${tag}`;
    const leagueId = await seededLeague(ctx, { leagueName, maxTeams: SEEDED_MANAGERS, commissioner, managers });
    await botsOnAutoPick(ctx, leagueId);
    const refusal = await begin(ctx, await getLeague(ctx, leagueId), await draftOf(ctx, leagueId));
    if (refusal !== null) throw new Error(`The drafted league's draft couldn't start: ${refusal}`);
    return { leagueId, leagueName, commissioner, managers };
  },
});

/** Whether the league's draft is over, every pick made, and each team's lineup in the gameweek a
 *  save goes to, the one Tactics shows, has its eleven starters. */
export const isDrafted = internalQuery({
  args: { leagueId: v.id("leagues") },
  returns: v.boolean(),
  handler: async (ctx, { leagueId }) => {
    refuseUnlessE2E();
    if (!(await draftIsOver(ctx, leagueId))) return false;
    const next = await saveGameweekOf(ctx, leagueId, Date.now());
    if (next.kind !== "open") return false;
    const teamIds = (await teamsOf(ctx, leagueId)).map((team) => team._id);
    const lineups = await lineupsInGameweek(ctx, leagueId, teamIds, next.gameweek);
    return [...lineups.values()].every((lineup) => lineup.starters.length === STARTER_COUNT);
  },
});
