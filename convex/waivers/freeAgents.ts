import { v } from "convex/values";
import { mutation } from "../_generated/server";
import { undraftedDueIn } from "../draft/draftRow";
import { lineupAfterSigning } from "../lineup/signedIn";
import { positionedIn } from "../positions/playerLines";
import { recordEvent } from "../mail/letters";
import { AREA_IN_WORDS } from "../lineup/pitchWords";
import { rulesInForceNow } from "../rules/rulesHistory";
import { managerOf, playerOrRefuse, refuse } from "../shared/leagueAccess";
import { hasLeft } from "../football/clubs/players";
import { joinSquad } from "../squads/joinSquad";
import type { JoinLimit } from "../squads/limitsCompare";
import { placeOf } from "../squads/squadPlace";
import { waiversOpenFor } from "./waiverLock";
import { windowOpen } from "./waiverOrder";
import { waiverRowOf } from "./onWaivers";
import { dropAndTell } from "./waiverPlayers";
import { limitsJoiningBreaks } from "./joiningLimits";
import { claimRefusals } from "./waiverClaims";
import { undraftedHeldWords } from "./undraftedWords";
import { placeToDrop } from "./waivers";

// A manager's free agent pickup (#1199, spec/08 Waivers and free agency): first come first served,
// in the window, from the first waiver run made after a gameweek until the next deadline. With a
// full squad he names who goes, and both happen at once, "like a trade with the waiver bin": the
// player he drops goes on waivers, or straight back to the free agents under the churn rule, and a
// man signed for a starter takes his slot if he fits, or the first sub does (`S05.76`). A pickup that would break
// the squad's limits is refused, as a claim is at the run, naming the limit. The league gets a Mail letter for each.
// One with no position yet can't be picked up (`S08.36`), nor anyone
// while the draft's undrafted are still to go on waivers (`S08.38`).

/** Which of the squad's limits signing him would break. Only the man dropped for him can leave an
 *  area short. */
function limitWords(name: string, broken: JoinLimit): string {
  switch (broken.kind) {
    case "overMaximum":
      return `Your squad is full. Drop someone to sign ${name}.`;
    case "overClubMaximum":
      return `Signing ${name} would give you ${broken.players} from ${broken.clubShortName}. The league allows ${broken.maximum} from one club.`;
    case "underAreaMinimum":
      return `That drop would leave you with ${broken.players || "nobody"} ${AREA_IN_WORDS[broken.area]}. The league needs at least ${broken.minimum}.`;
  }
}

export const pickUpRefusals = {
  notDrafted: claimRefusals.notDrafted,
  locked: "Free agents can't be picked up from the deadline until the gameweek's last match is over.",
  notOpen: "Free agents can be picked up from the first waiver run after a gameweek until the next deadline.",
  notFreeAgent: (name: string) => `${name} isn't a free agent.`,
  playerGone: claimRefusals.playerGone,
  noPosition: claimRefusals.noPosition,
  limits: limitWords,
};

/** The manager picks up a free agent, `dropPlayerId` going for him at once, or nobody when null. */
export const pickUp = mutation({
  args: { leagueId: v.id("leagues"), playerId: v.number(), dropPlayerId: v.union(v.number(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { leagueId, playerId, dropPlayerId }) => {
    const { email, league, team } = await managerOf(ctx, leagueId);
    const { deadlines, now } = await waiversOpenFor(ctx, leagueId, pickUpRefusals);
    if (!(await windowOpen(ctx, leagueId, deadlines, now))) refuse(pickUpRefusals.notOpen);
    const player = await playerOrRefuse(ctx, playerId);
    if ((await placeOf(ctx, leagueId, playerId)) !== null || (await waiverRowOf(ctx, leagueId, playerId)) !== null) {
      refuse(pickUpRefusals.notFreeAgent(player.name));
    }
    if ((await undraftedDueIn(ctx, leagueId)) !== null) refuse(undraftedHeldWords(player.name));
    if (hasLeft(player)) refuse(pickUpRefusals.playerGone(player.name));
    if (!(await (await positionedIn(ctx, leagueId))(playerId))) refuse(pickUpRefusals.noPosition(player.name));
    const dropPlayer = dropPlayerId === null ? null : (await playerOrRefuse(ctx, dropPlayerId));
    const dropPlace = dropPlayer === null ? null : await placeToDrop(ctx, leagueId, team._id, dropPlayer);
    const squadRules = (await rulesInForceNow(ctx, leagueId)).squad;
    const [broken] = await limitsJoiningBreaks(ctx, leagueId, team._id, playerId, dropPlayerId, squadRules);
    if (broken !== undefined) refuse(pickUpRefusals.limits(player.name, broken));

    const onTeam = { teamId: team._id, teamName: team.name };
    let dropped = null;
    if (dropPlayer !== null && dropPlace !== null) {
      const went = await dropAndTell(ctx, league, team, dropPlace, { ...dropPlayer, gone: hasLeft(dropPlayer) }, email, { deadlines, now, letter: false });
      dropped = { playerId: dropPlayer.playerId, playerName: dropPlayer.name, ...went };
    }
    await joinSquad(ctx, { leagueId, teamId: team._id, playerId, pickedUpAt: now });
    await recordEvent(ctx, leagueId, email, { kind: "playerPickedUp", playerId, playerName: player.name, ...onTeam, dropped });
    await lineupAfterSigning(ctx, leagueId, team._id, dropPlayerId === null ? [] : [{ signed: playerId, dropped: dropPlayerId }]);
    return null;
  },
});
