import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { LeagueDeadlines } from "../gameweeks/deadline";
import { fileLetter, recordEvent } from "../mail/letters";
import { claimFailedLetter, type ClaimFailure, type DropWent } from "../mail/waiverLetterWords";
import type { PositionedNow } from "../positions/playerLines";
import { teamIn } from "../shared/leagueAccess";
import { hasLeft } from "../football/clubs/players";
import { joinSquad } from "../squads/joinSquad";
import { placeOf, squadIds } from "../squads/squadPlace";
import type { LimitsBroken } from "../squads/squads";
import { joinBreaks } from "./joiningLimits";
import type { BidResult } from "./waiverEmailWords";
import { dropAndTell } from "./waiverPlayers";

// One claim tried at a waiver run (waiverRun.ts), and what it did told (spec/08 Waivers and free
// agency). A claim fails if another team got the player first, if he has left the Premier League
// (#1327) or has no position yet (`S08.36`), if the player named to drop is no longer the team's or
// is held in a trade under review (../trades/, Craig, 6 Nov 2026), or if it would break the squad's
// limits (joiningLimits.ts).

/** A failed claim's `why` is null when its team already holds the player, won by its own earlier
 *  claim this run or put there by the commissioner: it goes quietly, with no letter (Craig, 11 Nov
 *  2026, #1465). */
type Tried = { won: true; went: DropWent | null } | { won: false; why: ClaimFailure | null };

/** Everything a claim at the run is tried against. */
export type Run = {
  league: Doc<"leagues">;
  /** The league's squad limits in force at the run's own time (S03.11), each player's club and
   *  positions read once for the run (#1538). */
  limits: LimitsBroken;
  deadlines: LeagueDeadlines;
  now: number;
  /** The run's own time, which a claim's drop starts its 24 hours from (#1481). */
  at: number;
  /** The players this run may take, by id: on waivers with their 24 hours up, and not yet taken. */
  claimable: Map<number, Doc<"waiverPlayers">>;
  /** The players in a trade in review, by id, read once for the run: none can be dropped. */
  held: Set<number>;
  /** The league's trade offers, read once for the run: one a drop closes is taken out. Read again
   *  at each drop, a full league's were past what one transaction may read. */
  offers: Set<Doc<"tradeOffers">>;
  /** Each team's squad by id, read once for the run at its first claim and kept up as its claims
   *  win (#1538): nothing else in a run changes a squad. */
  squads: Map<Id<"teams">, number[]>;
  /** Each player's row and name, read once for the run however many claims name him (#1538). */
  playerOf: (code: number) => Promise<Doc<"players"> | null>;
  nameOf: (code: number) => Promise<string>;
  /** Whether a player has a position now, in the league's own terms (`S08.36`). */
  positioned: PositionedNow;
};

/** The team's squad by id, as the run has it. */
async function squadInRun(ctx: QueryCtx, run: Run, teamId: Id<"teams">): Promise<number[]> {
  const kept = run.squads.get(teamId);
  if (kept !== undefined) return kept;
  const squad = await squadIds(ctx, teamId);
  run.squads.set(teamId, squad);
  return squad;
}

/** Tries the claim for its team, making it if it stands. */
export async function tryClaim(ctx: MutationCtx, run: Run, claim: Doc<"waiverClaims">): Promise<Tried> {
  const { league, limits, deadlines, now, at, claimable, held } = run;
  const squad = await squadInRun(ctx, run, claim.teamId);
  const onWaivers = claimable.get(claim.playerId);
  if (onWaivers === undefined) return { won: false, why: squad.includes(claim.playerId) ? null : "ahead" };
  const player = await run.playerOf(claim.playerId);
  if (player !== null && hasLeft(player)) return { won: false, why: "playerGone" };
  if (!(await run.positioned(claim.playerId))) return { won: false, why: "noPosition" };
  if (claim.dropPlayerId !== null && !squad.includes(claim.dropPlayerId)) return { won: false, why: "dropGone" };
  if (claim.dropPlayerId !== null && held.has(claim.dropPlayerId)) return { won: false, why: "dropHeld" };
  if ((await joinBreaks(squad, claim.playerId, claim.dropPlayerId, limits)).length > 0) return { won: false, why: "limits" };

  claimable.delete(claim.playerId);
  await ctx.db.delete("waiverPlayers", onWaivers._id);
  const drop = claim.dropPlayerId === null ? null : await placeOf(ctx, league._id, claim.dropPlayerId);
  if (claim.dropPlayerId !== null && drop?.teamId !== claim.teamId) throw new Error(`The run has ${claim.dropPlayerId} in team ${claim.teamId}'s squad, but he isn't there`);
  // The claim's own letter, from `report`, carries the drop: the run made it, so its copies go unread.
  const told = { deadlines, now, waiversFrom: at, letter: false, unread: true, offers: run.offers };
  const going = drop === null ? null : await run.playerOf(drop.playerId);
  const went =
    drop === null
      ? null
      : await dropAndTell(
          ctx,
          league,
          await teamIn(ctx, league._id, claim.teamId),
          drop,
          { playerId: drop.playerId, name: await run.nameOf(drop.playerId), gone: going !== null && hasLeft(going) },
          claim.by,
          told,
        );
  await joinSquad(ctx, { leagueId: league._id, teamId: claim.teamId, playerId: claim.playerId });
  run.squads.set(claim.teamId, [...squad.filter((code) => code !== claim.dropPlayerId), claim.playerId]);
  return { won: true, went };
}

/** Files what a tried claim did, its drop told already (`tryClaim`): the claim as a squad move, the
 *  league's letter for one that won, and its manager's alone for one that failed, unless it failed quietly.
 *  Returns how it went, for his waiver results email (waiverEmails.ts): null where it failed quietly. */
export async function report(ctx: MutationCtx, { league, nameOf }: Run, claim: Doc<"waiverClaims">, tried: Tried): Promise<BidResult | null> {
  const playerName = await nameOf(claim.playerId);
  const dropName = claim.dropPlayerId === null ? null : await nameOf(claim.dropPlayerId);
  if (!tried.won) {
    if (tried.why === null) return null;
    const failed = { playerName, dropName, why: tried.why };
    await fileLetter(ctx, league, "waivers", [claim.by], claimFailedLetter(failed), { cameToNothing: true });
    return failed;
  }
  const team = await teamIn(ctx, league._id, claim.teamId);
  const onTeam = { teamId: team._id, teamName: team.name };
  const dropped =
    claim.dropPlayerId === null || dropName === null || tried.went === null ? null : { playerId: claim.dropPlayerId, playerName: dropName, ...tried.went };
  await recordEvent(ctx, league._id, claim.by, { kind: "playerClaimed", playerId: claim.playerId, playerName, ...onTeam, dropped }, { unread: true });
  return { playerName, dropName, why: null };
}
