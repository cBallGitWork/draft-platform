import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { LeagueDeadlines } from "../gameweeks/deadline";
import { fileLetter, recordEvent } from "../mail/letters";
import { claimFailedLetter, type ClaimFailure, type DropWent } from "../mail/waiverLetterWords";
import type { PositionedNow } from "../positions/playerLines";
import { teamIn } from "../shared/leagueAccess";
import { hasLeft } from "../shared/players";
import { joinSquad } from "../squads/joinSquad";
import { placeOf, squadCodes } from "../squads/squadPlace";
import type { LimitsBroken } from "../squads/squads";
import { joinBreaks } from "./joiningLimits";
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
  /** The players this run may take, by code: on waivers with their 24 hours up, and not yet taken. */
  claimable: Map<number, Doc<"waiverPlayers">>;
  /** The players in a trade in review, by code, read once for the run: none can be dropped. */
  held: Set<number>;
  /** The league's trade offers, read once for the run: one a drop closes is taken out. Read again
   *  at each drop, a full league's were past what one transaction may read. */
  offers: Set<Doc<"tradeOffers">>;
  /** Each team's squad by code, read once for the run at its first claim and kept up as its claims
   *  win (#1538): nothing else in a run changes a squad. */
  squads: Map<Id<"teams">, number[]>;
  /** Each player's row and name, read once for the run however many claims name him (#1538). */
  playerOf: (code: number) => Promise<Doc<"players"> | null>;
  nameOf: (code: number) => Promise<string>;
  /** Whether a player has a position now, in the league's own terms (`S08.36`). */
  positioned: PositionedNow;
};

/** The team's squad by code, as the run has it. */
async function squadInRun(ctx: QueryCtx, run: Run, teamId: Id<"teams">): Promise<number[]> {
  const kept = run.squads.get(teamId);
  if (kept !== undefined) return kept;
  const squad = await squadCodes(ctx, teamId);
  run.squads.set(teamId, squad);
  return squad;
}

/** Why the claim's player can't join its team at the run, whoever else goes: already taken, gone from
 *  the Premier League, or with no position yet; null while he still can. */
export async function outOfReach(ctx: QueryCtx, run: Run, claim: Doc<"waiverClaims">): Promise<{ why: ClaimFailure | null } | null> {
  if (!run.claimable.has(claim.playerCode)) return { why: (await squadInRun(ctx, run, claim.teamId)).includes(claim.playerCode) ? null : "ahead" };
  const player = await run.playerOf(claim.playerCode);
  if (player !== null && hasLeft(player)) return { why: "playerGone" };
  return (await run.positioned(claim.playerCode)) ? null : { why: "noPosition" };
}

/** Tries the claim for its team, making it if it stands. */
export async function tryClaim(ctx: MutationCtx, run: Run, claim: Doc<"waiverClaims">): Promise<Tried> {
  const { league, limits, deadlines, now, at, claimable, held } = run;
  const squad = await squadInRun(ctx, run, claim.teamId);
  const unreachable = await outOfReach(ctx, run, claim);
  if (unreachable !== null) return { won: false, ...unreachable };
  if (claim.dropCode !== null && !squad.includes(claim.dropCode)) return { won: false, why: "dropGone" };
  if (claim.dropCode !== null && held.has(claim.dropCode)) return { won: false, why: "dropHeld" };
  if (await joinBreaks(squad, claim.playerCode, claim.dropCode, limits)) return { won: false, why: "limits" };

  const onWaivers = claimable.get(claim.playerCode);
  if (onWaivers === undefined) throw new Error(`The run won player ${claim.playerCode} for team ${claim.teamId}, but he isn't on waivers`);
  claimable.delete(claim.playerCode);
  await ctx.db.delete("waiverPlayers", onWaivers._id);
  const drop = claim.dropCode === null ? null : await placeOf(ctx, league._id, claim.dropCode);
  if (claim.dropCode !== null && drop?.teamId !== claim.teamId) throw new Error(`The run has ${claim.dropCode} in team ${claim.teamId}'s squad, but he isn't there`);
  // The claim's own letter, from `report`, carries the drop: the run made it, so its copies go unread.
  const told = { deadlines, now, waiversFrom: at, letter: false, unread: true, offers: run.offers };
  const going = drop === null ? null : await run.playerOf(drop.playerCode);
  const went =
    drop === null
      ? null
      : await dropAndTell(
          ctx,
          league,
          await teamIn(ctx, league._id, claim.teamId),
          drop,
          { code: drop.playerCode, name: await run.nameOf(drop.playerCode), gone: going !== null && hasLeft(going) },
          claim.by,
          told,
        );
  await joinSquad(ctx, { leagueId: league._id, teamId: claim.teamId, playerCode: claim.playerCode });
  run.squads.set(claim.teamId, [...squad.filter((code) => code !== claim.dropCode), claim.playerCode]);
  return { won: true, went };
}

/** Files what a tried claim did, its drop told already (`tryClaim`): the claim as a squad move, the
 *  league's letter for one that won, and its manager's alone for one that failed, unless it failed quietly. */
export async function report(ctx: MutationCtx, { league, nameOf }: Run, claim: Doc<"waiverClaims">, tried: Tried): Promise<void> {
  const playerName = await nameOf(claim.playerCode);
  const dropName = claim.dropCode === null ? null : await nameOf(claim.dropCode);
  if (!tried.won) {
    if (tried.why !== null) await fileLetter(ctx, league, "waivers", [claim.by], claimFailedLetter({ playerName, dropName, why: tried.why }));
    return;
  }
  const team = await teamIn(ctx, league._id, claim.teamId);
  const onTeam = { teamId: team._id, teamName: team.name };
  const dropped =
    claim.dropCode === null || dropName === null || tried.went === null ? null : { playerCode: claim.dropCode, playerName: dropName, ...tried.went };
  await recordEvent(ctx, league._id, claim.by, { kind: "playerClaimed", playerCode: claim.playerCode, playerName, ...onTeam, dropped }, { unread: true });
}
