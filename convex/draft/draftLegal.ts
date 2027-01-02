import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { Cell } from "../lineup/pitch";
import type { MinimumAreasNow, PositionsNow } from "../positions/playerPositions";
import type { Position } from "../positions/positionTables";
import { heldPlayerById } from "../football/clubs/players";
import { squadOf } from "../squads/squadPlace";
import { draftedPositionsIn, picksLeftOf, type StartedDraft, type Turn } from "./draftRow";
import type { AutoPickNeeds } from "./autoPickOrder";
import { countsToward, shortOf, type Need } from "./draftReport";
import { fillsShort } from "./fieldsEleven";
import { whyNotLegal, type DraftPlayer, type NotLegal } from "./legalPlayers";
import { latestRules } from "../rules/rulesHistory";
import { isClassic, squadAsPlayed } from "../rules/gameMode";
import type { LeagueRules } from "../rules/leagueRulesShape";

// Which players a team may legally take as its next pick, read from the league (spec/04, The
// picks; #1090): the rule itself is legalPlayers.ts's. The pick (draftPicks.ts) and the draft
// room's greyed-out list (draftPlayers.ts) both ask it, so the two never disagree.

/** How a player lookup tells the draft his positions and the areas whose minimums he fills:
 *  playerPositions.ts's `playerPositionsNow`, which reads each player's row once for both. */
interface DraftLookup {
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
): Promise<ReturnType<typeof draftsUnder>> {
  return draftsUnder(await latestRules(ctx, leagueId), started);
}

/** `startedRulesOf` from the league's latest rules, already read, and whether the league is classic. */
export function draftsUnder(rules: LeagueRules, started: StartedDraft): { squad: StartedDraft["squad"]; formations: readonly (readonly Cell[])[]; classic: boolean } {
  const classic = isClassic(rules);
  return { squad: squadAsPlayed(rules, started.squad), formations: classic ? [] : rules.presets.map(({ cells }) => cells), classic };
}

/** What auto-pick makes sure of, whatever the formations or minimums say (S04.78). */
const SURE_OF: readonly Need[] = ["striker", "centreBack"];

/** Whether a player fills a place auto-pick makes sure of (S04.78): a striker for a squad with none,
 *  a centre-back for one with none, as the draft report's `shortOf` judges them. Nothing in a
 *  classic league, which has lines, not positions. */
export function fillsSureOf(squad: readonly { positions: readonly Position[] }[], classic: boolean): (player: { positions: readonly Position[] }) => boolean {
  const missing = classic ? [] : shortOf(squad).filter((need) => SURE_OF.includes(need));
  return ({ positions }) => missing.some((need) => countsToward(positions, need));
}

/** Why `teamId` may not take a player as its next pick, under the rules the draft picks under,
 *  with `picksLeft` picks still to make counting this one, a legal finish from the `undrafted`,
 *  enough of them left for the other teams' minimums (S04.35) and an eleven (S04.74); null when it
 *  may, each player's positions and areas read through `lookup`. The pick and the draft room's
 *  greyed-out list both ask it. */
export async function whyNotLegalFor(...args: Parameters<typeof draftCheckFor>): Promise<(player: Doc<"players">) => Promise<NotLegal | null>> {
  return (await draftCheckFor(...args)).whyNot;
}

/** `whyNotLegalFor`'s answer, and what the team's squad still needs from the `undrafted` (S04.75):
 *  those who fill a place it is short of, for an area's minimum, an eleven, or a striker or a
 *  centre-back it has none of (S04.78), and the keepers who
 *  would be its third. Only auto-pick asks the second. */
async function draftCheckFor(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  started: StartedDraft,
  teamId: Id<"teams">,
  picksLeft: number,
  undrafted: readonly Doc<"players">[],
  { positionsOf, minimumAreasOf }: DraftLookup,
): Promise<{ whyNot: (player: Doc<"players">) => Promise<NotLegal | null>; needs: () => AutoPickNeeds }> {
  // One counted at positions he had before counts at them for his cells too, as for his areas.
  const asDraftPlayer = async ({ clubId, playerId }: Doc<"players">, positionsThen?: Position[]): Promise<DraftPlayer> => ({
    clubId,
    areas: await minimumAreasOf(playerId, positionsThen),
    positions: positionsThen?.length ? positionsThen : await positionsOf(playerId),
  });
  // His squad counts each player it drafted at the positions he had then (#1484).
  const drafted = await draftedPositionsIn(ctx, leagueId);
  const squadNow = async (of: Id<"teams">) =>
    Promise.all(
      (await squadOf(ctx, of)).map(async ({ playerId }) =>
        asDraftPlayer(await heldPlayerById(ctx, playerId, `Player ${playerId}, drafted by team ${of}, isn't in the football data`), drafted.get(playerId)),
      ),
    );
  const { squad: squadRules, formations, classic } = await startedRulesOf(ctx, leagueId, started);
  // With no area minimums the other teams need no one, so their squads aren't read.
  const others = squadRules.minimumByArea === null ? [] : started.teamIds.filter((each) => each !== teamId);
  const [squad, ...otherSquads] = await Promise.all([teamId, ...others].map(squadNow));
  const undraftedNow = await Promise.all(undrafted.map((each) => asDraftPlayer(each)));
  const why = whyNotLegal(squad, picksLeft, squadRules, undraftedNow, otherSquads, formations);
  const needs = (): AutoPickNeeds => {
    const short = fillsShort(squad, squadRules.minimumByArea, undraftedNow, formations);
    const sure = fillsSureOf(squad, classic);
    const fills = (player: DraftPlayer) => short(player) || sure(player);
    const keeper = (player: DraftPlayer) => player.areas.includes("goalkeeper");
    const twoKeepers = squad.filter(keeper).length >= 2;
    const codesWhere = (test: (player: DraftPlayer) => boolean) => new Set(undrafted.filter((_, index) => test(undraftedNow[index])).map(({ playerId }) => playerId));
    return { fill: codesWhere(fills), thirdKeepers: codesWhere((player) => twoKeepers && keeper(player)) };
  };
  return { whyNot: async (player) => why(await asDraftPlayer(player)), needs };
}

/** `whyNotLegalFor` the team on the clock, with the picks it has left counting this one. */
export async function whyNotForTurn(...args: Parameters<typeof checkForTurn>): Promise<(player: Doc<"players">) => Promise<NotLegal | null>> {
  return (await checkForTurn(...args)).whyNot;
}

/** `draftCheckFor` the team on the clock, with the picks it has left counting this one. */
export async function checkForTurn(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  draft: Doc<"drafts">,
  started: StartedDraft,
  turn: Turn,
  undrafted: readonly Doc<"players">[],
  lookup: DraftLookup,
): ReturnType<typeof draftCheckFor> {
  return draftCheckFor(ctx, leagueId, started, turn.team, await picksLeftOf(ctx, draft, started, turn.team), undrafted, lookup);
}
