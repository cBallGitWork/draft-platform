import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { Cell } from "../lineup/pitch";
import type { MinimumAreasNow, PositionsNow } from "../positions/playerPositions";
import type { Position } from "../positions/positionTables";
import { heldPlayerByCode } from "../football/clubs/players";
import { squadOf } from "../squads/squadPlace";
import { draftedPositionsIn, picksLeftOf, type StartedDraft, type Turn } from "./draftRow";
import { whyNotLegal, type DraftPlayer, type NotLegal } from "./legalPlayers";
import { latestRules } from "../rules/rulesHistory";
import { isClassic, squadAsPlayed } from "../rules/gameMode";

// Which players a team may legally take as its next pick, read from the league (spec/04, The
// picks; #1090): the rule itself is legalPlayers.ts's. The pick (draftPicks.ts) and the draft
// room's greyed-out list (draftPlayers.ts) both ask it, so the two never disagree.

/** How a player lookup tells the draft his positions and the areas whose minimums he fills:
 *  playerPositions.ts's `playerPositionsNow`, which reads each player's row once for both. */
export interface DraftLookup {
  positionsOf: PositionsNow;
  minimumAreasOf: MinimumAreasNow;
}

/** The rules a league's draft picks under: the squad rules it started under, as it plays them (a
 *  classic league's with no area minimums, spec/22 `S22.10`, even a draft started with them before
 *  #4420), and the formations every finished squad can field eleven in (S04.74): the league's
 *  presets, none in a classic league, which has no formations. */
export async function startedRulesOf(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  started: StartedDraft,
): Promise<{ squad: StartedDraft["squad"]; formations: readonly (readonly Cell[])[] }> {
  const rules = await latestRules(ctx, leagueId);
  return { squad: squadAsPlayed(rules, started.squad), formations: isClassic(rules) ? [] : rules.presets.map(({ cells }) => cells) };
}

/** Why `teamId` may not take a player as its next pick, under the rules the draft picks under,
 *  with `picksLeft` picks still to make counting this one, a legal finish from the `undrafted`,
 *  enough of them left for the other teams' minimums (S04.35) and an eleven (S04.74); null when it
 *  may, each player's positions and areas read through `lookup`. The pick and the draft room's
 *  greyed-out list both ask it. */
export async function whyNotLegalFor(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  started: StartedDraft,
  teamId: Id<"teams">,
  picksLeft: number,
  undrafted: readonly Doc<"players">[],
  { positionsOf, minimumAreasOf }: DraftLookup,
): Promise<(player: Doc<"players">) => Promise<NotLegal | null>> {
  // One counted at positions he had before counts at them for his cells too, as for his areas.
  const asDraftPlayer = async ({ clubCode, code }: Doc<"players">, positionsThen?: Position[]): Promise<DraftPlayer> => ({
    clubCode,
    areas: await minimumAreasOf(code, positionsThen),
    positions: positionsThen?.length ? positionsThen : await positionsOf(code),
  });
  // His squad counts each player it drafted at the positions he had then (#1484).
  const drafted = await draftedPositionsIn(ctx, leagueId);
  const squadNow = async (of: Id<"teams">) =>
    Promise.all(
      (await squadOf(ctx, of)).map(async ({ playerCode }) =>
        asDraftPlayer(await heldPlayerByCode(ctx, playerCode, `Player ${playerCode}, drafted by team ${of}, isn't in the football data`), drafted.get(playerCode)),
      ),
    );
  const { squad: squadRules, formations } = await startedRulesOf(ctx, leagueId, started);
  // With no area minimums the other teams need no one, so their squads aren't read.
  const others = squadRules.minimumByArea === null ? [] : started.teamIds.filter((each) => each !== teamId);
  const [squad, ...otherSquads] = await Promise.all([teamId, ...others].map(squadNow));
  const undraftedNow = await Promise.all(undrafted.map((each) => asDraftPlayer(each)));
  const why = whyNotLegal(squad, picksLeft, squadRules, undraftedNow, otherSquads, formations);
  return async (player) => why(await asDraftPlayer(player));
}

/** `whyNotLegalFor` the team on the clock, with the picks it has left counting this one. */
export async function whyNotForTurn(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  draft: Doc<"drafts">,
  started: StartedDraft,
  turn: Turn,
  undrafted: readonly Doc<"players">[],
  lookup: DraftLookup,
): Promise<(player: Doc<"players">) => Promise<NotLegal | null>> {
  return whyNotLegalFor(ctx, leagueId, started, turn.team, await picksLeftOf(ctx, draft, started, turn.team), undrafted, lookup);
}
