import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { draftIsLive, draftIsOver } from "../draft/draftRow";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { memberOf, playerOrRefuse, powersIn, refuse, refusals, runnerOf, teamIn, teamsOf } from "../shared/leagueAccess";
import { recordEvent } from "../mail/letters";
import { tellShortlisters } from "../scouting/shortlist";
import { clubByCode, hasLeft, playerByCode, playersNamed } from "../football/clubs/players";
import { MOST_IN_SQUAD } from "../leagues/leagueLimits";
import { squadRulesNow } from "../shared/squadRulesNow";
import { squadMaximumOf } from "../rules/squadMaximums";
import { managerNamesOf } from "../shared/displayNames";
import { areaShape } from "../lineup/pitchShape";
import type { LeagueRules } from "../rules/leagueRulesShape";
import type { Area } from "../lineup/pitch";
import { playerPositionsNow } from "../positions/playerPositions";
import { areasShort } from "./areaMinimums";
import { groupedBy } from "../shared/groupedBy";
import { readOnce } from "../shared/readOnce";
import { joinAnother, joinSquad } from "./joinSquad";
import { heldOrNot, ownerOf, placeOf, squadOf, unheldCodes } from "./squadPlace";
import { pickFirstLineupAgain } from "../lineup/lineups";
import { starterTaken } from "./starterTaken";
import { offWaivers, putOnWaivers } from "../waivers/waiverPlayers";
import { WAIVER_MS } from "../waivers/waiverLimits";
import { unownedOnWaivers } from "../shared/onWaivers";
import { closeOffersHolding } from "../trades/tradeClose";
import { switchOf } from "../lineup/autoTeam";

// Assigning players (#31, spec/15): the league's commissioners and the admin put any player on any
// team, one at a time, move him between teams, or release him: onto waivers for 24 hours, as a
// manager's drop goes (S15.21), or to free agency before the draft is over, while waivers aren't
// open (spec/08). Each files a Mail letter (spec/15: nothing changes quietly), and a release also
// tells each manager whose shortlist holds him (spec/19); a move or release closes each open trade
// offer holding him (spec/08, ../trades/tradeClose.ts). A starter moved or released hands his slot
// to the first sub, as a manager's drop does (spec/05 `S05.92`), and his manager is told who came
// in (./starterTaken.ts). The league's squad limits warn, never block. All three are refused while
// the league's draft is live, when its picks alone change squads (../draft/draftPicks.ts).
//
// Each change to a squad files its league event in the same transaction, and nothing but these and
// a draft pick (../draft/draftPicks.ts, filed as `playerDrafted`), a manager's drop
// (../waivers/waivers.ts, `playerDropped`), a waiver run's claim (../waivers/claimTrial.ts,
// `playerClaimed` and `playerDropped`) and a free agent pickup (../waivers/freeAgents.ts,
// `playerPickedUp` and `playerDropped`) and a trade (../trades/tradeReview.ts, `playerTraded`) writes squadPlayers, so the events say what every squad was
// at any moment (squadPlace.ts `squadAt`, #415). A new way onto a team
// joins through joinSquad.ts. A new way to change a squad must file one of squadPlace.ts's
// SQUAD_MOVES too, or join them, and pick each team's first lineup again (lineups.ts
// `pickFirstLineupAgain`), so a team always has a lineup (#637).

export const squadRefusals = {
  noPlayer: refusals.noPlayer,
  playerGone: (name: string) => `${name} left the Premier League, so he can't join a team.`,
  alreadyOwned: (name: string, teamName: string) => `${name} is already on ${teamName}. Move him instead.`,
  freeAgent: (name: string) => `${name} isn't on a team in this league.`,
  alreadyThere: (name: string, teamName: string) => `${name} is already on ${teamName}.`,
  squadFull: `A team holds at most ${MOST_IN_SQUAD} players.`,
  draftLive: "Squads can't be changed while the draft is live.",
};

/** The commissioner, or the admin, of the league: refused while its draft is live, when squads
 *  change only by its picks (Craig, 4 Nov 2026, on #1090: "The commissioner's assign, move and
 *  release are refused while the draft is live"). */
async function squadChangerOf(ctx: QueryCtx, leagueId: Id<"leagues">) {
  const runner = await runnerOf(ctx, leagueId);
  if (await draftIsLive(ctx, leagueId)) refuse(squadRefusals.draftLive);
  return runner;
}


/** Refuses a team already holding the platform's most, whatever the league's own limits say. */
async function roomOn(ctx: QueryCtx, team: Doc<"teams">): Promise<void> {
  if ((await squadOf(ctx, team._id)).length >= MOST_IN_SQUAD) refuse(squadRefusals.squadFull);
}

const placement = { leagueId: v.id("leagues"), playerCode: v.number(), teamId: v.id("teams") };

/** Puts a free agent on a team. A player who has left the Premier League can't join one. */
export const assign = mutation({
  args: placement,
  returns: v.null(),
  handler: async (ctx, { leagueId, playerCode, teamId }) => {
    const { email: by } = await squadChangerOf(ctx, leagueId);
    const player = await playerOrRefuse(ctx, playerCode);
    if (hasLeft(player)) refuse(squadRefusals.playerGone(player.name));
    const team = await teamIn(ctx, leagueId, teamId);
    const place = await placeOf(ctx, leagueId, playerCode);
    if (place !== null) refuse(squadRefusals.alreadyOwned(player.name, (await teamIn(ctx, leagueId, place.teamId)).name));
    await roomOn(ctx, team);
    await joinSquad(ctx, { leagueId, teamId, playerCode });
    await offWaivers(ctx, leagueId, playerCode);
    await recordEvent(ctx, leagueId, by, { kind: "playerAssigned", playerCode, playerName: player.name, teamId, teamName: team.name });
    await pickFirstLineupAgain(ctx, leagueId, teamId);
    return null;
  },
});

/** Moves a player from his team to another in the league. */
export const move = mutation({
  args: placement,
  returns: v.null(),
  handler: async (ctx, { leagueId, playerCode, teamId }) => {
    const { email: by, league } = await squadChangerOf(ctx, leagueId);
    const player = await playerOrRefuse(ctx, playerCode);
    const team = await teamIn(ctx, leagueId, teamId);
    const place = (await placeOf(ctx, leagueId, playerCode)) ?? refuse(squadRefusals.freeAgent(player.name));
    if (place.teamId === teamId) refuse(squadRefusals.alreadyThere(player.name, team.name));
    await roomOn(ctx, team);
    const from = await teamIn(ctx, leagueId, place.teamId);
    await joinAnother(ctx, place, teamId);
    await recordEvent(ctx, leagueId, by, {
      kind: "playerMoved",
      playerCode,
      playerName: player.name,
      teamId,
      teamName: team.name,
      fromTeamId: from._id,
      fromTeamName: from.name,
    });
    await pickFirstLineupAgain(ctx, leagueId, teamId);
    await starterTaken(ctx, league, from, by, player);
    await closeOffersHolding(ctx, leagueId, from._id, [playerCode]);
    return null;
  },
});

/** Releases a player from his team: onto waivers for WAIVER_MS once the league's draft is over, as a
 *  manager's drop goes (S15.21: "Waivers for 24 hours"), and to free agency before it, while
 *  waivers aren't open (spec/08). */
export const release = mutation({
  args: { leagueId: v.id("leagues"), playerCode: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, playerCode }) => {
    const { email: by, league } = await squadChangerOf(ctx, leagueId);
    const player = await playerOrRefuse(ctx, playerCode);
    const place = (await placeOf(ctx, leagueId, playerCode)) ?? refuse(squadRefusals.freeAgent(player.name));
    const team = await teamIn(ctx, leagueId, place.teamId);
    await ctx.db.delete("squadPlayers", place._id);
    const toWaivers = await draftIsOver(ctx, leagueId);
    if (toWaivers) await putOnWaivers(ctx, leagueId, playerCode, Date.now() + WAIVER_MS);
    const went = hasLeft(player) ? ({ toWaivers, gone: true } as const) : { toWaivers };
    await recordEvent(ctx, leagueId, by, { kind: "playerReleased", playerCode, playerName: player.name, teamId: team._id, teamName: team.name, ...went });
    await tellShortlisters(ctx, league, player, team, by, { released: true, ...went });
    await starterTaken(ctx, league, team, by, player);
    await closeOffersHolding(ctx, leagueId, team._id, [playerCode]);
    return null;
  },
});

const squadPlayer = v.object({ code: v.number(), name: v.string(), clubShortName: v.string(), gone: v.boolean() });

/** Where a squad stands against the league's squad limits (spec/03): each one it breaks. */
export const squadWarning = v.union(
  v.object({ kind: v.literal("overMaximum"), players: v.number(), maximum: v.number() }),
  v.object({ kind: v.literal("underMinimum"), players: v.number(), minimum: v.number() }),
  v.object({ kind: v.literal("overClubMaximum"), clubShortName: v.string(), clubName: v.string(), players: v.number(), maximum: v.number() }),
  v.object({ kind: v.literal("underAreaMinimum"), area: areaShape, players: v.number(), minimum: v.number() }),
);
export type SquadWarning = Infer<typeof squadWarning>;

const squadWithWarnings = v.object({
  teamId: v.id("teams"),
  teamName: v.string(),
  players: v.array(squadPlayer),
  unheld: unheldCodes,
  /** The most players the league's rules let a squad hold; null with no limit, or no rules. */
  squadMaximum: v.union(v.number(), v.null()),
  warnings: v.array(squadWarning),
  /** Its manager's display name (spec/25 S25.12), or null while it has none. */
  managerName: v.union(v.string(), v.null()),
  /** Its manager, by email, or null while it has none (spec/13). Only those who run the league
   *  are sent it: to anyone else it is always null, so managers never see one another's emails. */
  managerEmail: v.union(v.string(), v.null()),
  /** Its auto team (spec/09; trades/tradeShut.ts): on or off, the gameweek it ends after if its
   *  manager named one, and whether its manager switched it on himself. */
  autoTeam: v.object({ on: v.boolean(), endsAfter: v.union(v.number(), v.null()), byManager: v.boolean() }),
});
export type SquadWithWarnings = Infer<typeof squadWithWarnings>;

/** Each team's squad, by name, and the league's squad limits it breaks, which warn but don't block.
 *  Anyone with a part in the league sees them. */
export const squads = query({
  args: { leagueId: v.id("leagues") },
  returns: v.array(squadWithWarnings),
  handler: async (ctx, { leagueId }) => {
    const { email, league } = await memberOf(ctx, leagueId);
    const seesEmails = powersIn(league, email).runs;
    const rules = await squadRulesNow(ctx, leagueId);
    const { minimumAreasOf } = await playerPositionsNow(ctx, leagueId);
    const clubOf = readOnce((clubCode: number) => clubByCode(ctx, clubCode));
    const squadMaximum = squadMaximumOf(rules);
    const teams = await teamsOf(ctx, leagueId);
    const managerNames = await managerNamesOf(ctx, teams);
    return Promise.all(
      teams.map(async (team) => {
        const squad = await squadOf(ctx, team._id);
        const { held, unheld } = await heldOrNot(ctx, squad);
        const players = await Promise.all(
          held.map(async ({ player }) => ({
            code: player.code,
            name: player.name,
            clubShortName: (await clubOf(player.clubCode)).shortName,
            gone: hasLeft(player),
          })),
        );
        // Positions are read only for a league with area minimums, the one limit that needs them.
        const playersAreas = rules?.squad.minimumByArea
          ? await Promise.all(squad.map(({ playerCode }) => minimumAreasOf(playerCode)))
          : [];
        players.sort((one, other) => one.name.localeCompare(other.name));
        const clubs = await Promise.all(held.map(({ player }) => clubOf(player.clubCode)));
        const warnings = squadWarnings(squad.length, clubs, playersAreas, rules?.squad ?? null);
        const byManager = team.managerEmail !== undefined && team.autoTeam?.by === team.managerEmail;
        const autoTeam = { ...switchOf(team), byManager };
        const managerEmail = seesEmails ? (team.managerEmail ?? null) : null;
        const managerName = managerNames.get(team._id) ?? null;
        return { teamId: team._id, teamName: team.name, players, unheld, squadMaximum, warnings, managerName, managerEmail, autoTeam };
      }),
    );
  },
});

/** The league's squad limits a squad of these players would break (spec/03, Squad make-up), as
 *  `squads` reads them: what a waiver claim is checked against (#1198). */
export type LimitsBroken = (playerCodes: readonly number[]) => Promise<SquadWarning[]>;

/** Reads the limits broken for many squads: each player's club and positions read once, however many
 *  squads ask after him (#1538), so a waiver run trying every claim stays clear of Convex's read
 *  limit. A caller that changes a player's club or positions takes a new reader to read them again. */
export async function limitsReader(ctx: QueryCtx, leagueId: Id<"leagues">, squad: LeagueRules["squad"] | null): Promise<LimitsBroken> {
  if (squad === null) return async () => [];
  const { minimumAreasOf } = await playerPositionsNow(ctx, leagueId);
  const heldClub = readOnce((clubCode: number) => clubByCode(ctx, clubCode));
  // A player the football sync doesn't hold has no club.
  const clubOf = readOnce(async (code: number) => {
    const player = await playerByCode(ctx, code);
    return player === null ? null : heldClub(player.clubCode);
  });
  return async (playerCodes) => {
    // Clubs are read only for a league with a club maximum, and positions for one with area minimums.
    const clubs = squad.maxPerClub === null ? [] : (await Promise.all(playerCodes.map(clubOf))).filter((club) => club !== null);
    const playersAreas = squad.minimumByArea ? await Promise.all(playerCodes.map((code) => minimumAreasOf(code))) : [];
    return squadWarnings(playerCodes.length, clubs, playersAreas, squad);
  };
}

/** The league's squad limits a squad of `playerCount` players breaks (spec/03, Squad make-up),
 *  given the clubs of those the football sync holds and each player's areas (areaMinimums.ts says
 *  how they fill the minimums). */
function squadWarnings(
  playerCount: number,
  clubs: readonly Pick<Doc<"clubs">, "name" | "shortName">[],
  playersAreas: readonly (readonly Area[])[],
  squad: LeagueRules["squad"] | null,
): SquadWarning[] {
  if (squad === null) return [];
  const warnings: SquadWarning[] = [];
  const { size, minimumByArea, maxPerClub } = squad;
  if (size !== null && playerCount > size.maximum) warnings.push({ kind: "overMaximum", players: playerCount, maximum: size.maximum });
  if (size !== null && playerCount < size.minimum) warnings.push({ kind: "underMinimum", players: playerCount, minimum: size.minimum });
  if (maxPerClub !== null) {
    const byClub = groupedBy(clubs, ({ shortName }) => shortName);
    for (const [clubShortName, theirs] of byClub) {
      if (theirs.length > maxPerClub) warnings.push({ kind: "overClubMaximum", clubShortName, clubName: theirs[0]!.name, players: theirs.length, maximum: maxPerClub });
    }
  }
  if (minimumByArea !== null) {
    for (const short of areasShort(playersAreas, minimumByArea)) warnings.push({ kind: "underAreaMinimum", ...short });
  }
  return warnings;
}

/** `released` while no team holds him and he is up for bids (S15.21, S08.38); a free agent isn't. */
const foundPlayer = v.object({ code: v.number(), name: v.string(), fullName: v.string(), teamName: v.union(v.string(), v.null()), released: v.boolean() });
export type FoundPlayer = Infer<typeof foundPlayer>;

/** Players whose name matches, for picking one to assign: each with his team in this league, if
 *  any, or whether he is up for bids. For the league's commissioners and the admin. */
export const findPlayers = query({
  args: { leagueId: v.id("leagues"), text: v.string() },
  returns: v.array(foundPlayer),
  handler: async (ctx, { leagueId, text }) => {
    await runnerOf(ctx, leagueId);
    if (!text.trim()) return [];
    const found = await playersNamed(ctx, text);
    const owner = await ownerOf(ctx, leagueId);
    const onWaivers = unownedOnWaivers(ctx, leagueId);
    return Promise.all(
      found.map(async (player) => {
        const teamName = (await owner(player.code))?.name ?? null;
        return {
          code: player.code,
          name: player.name,
          fullName: player.fullName,
          teamName,
          released: teamName === null && (await onWaivers(player.code)) !== null,
        };
      }),
    );
  },
});
