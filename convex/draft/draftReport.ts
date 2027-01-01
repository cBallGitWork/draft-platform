import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { heldFixturesSeason } from "../football/matches/fixtures";
import { nextDeadline } from "../gameweeks/deadline";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { finishedSeasonOf } from "../gameweeks/passedDeadlines";
import { MOST_IN_SQUAD, MOST_TEAMS } from "../leagues/leagueLimits";
import { playsCell, type Area, type Cell } from "../lineup/pitch";
import { cardLinesIn } from "../positions/playerLines";
import type { Position } from "../positions/positionTables";
import { latestRules } from "../rules/rulesHistory";
import { inTenths } from "../scoring/values";
import { takeAllOrThrow } from "../shared/cappedRead";
import { memberOf } from "../shared/leagueAccess";
import { mostValuePairs } from "../shared/matching";
import { rankAmong } from "../shared/ranks";
import { lastPricedSeason, pricedAtOf, seasonPriced, sumAt, sumsIn } from "../stats/seasonPoints";
import { draftOf, isOver } from "./draftRow";

// The finished draft's report, above the board on the Table page's Draft tab (spec/04 S04.69 to
// S04.72; #4987). Nothing is stored: each squad drafted, its best eleven by points over the league's
// formations, what it is short of, the steals and the picks that went too early, all from the picks
// and playerSeasonPoints. One read, bounded by teams times rounds: at most 20 teams of 25 picks, so
// 500 picks and as many season rows, read by index one by one.

/** The most picks a draft makes: the most teams, each drafting the biggest squad. */
const DRAFT_PICKS_MOST = MOST_TEAMS * MOST_IN_SQUAD;

/** How many steals, and picks that went too early, the report names (S04.69). */
const LISTED = 3;

/** The four parts of a best eleven, as the picture's columns split it: a pitch area's slots go
 *  to one (the wide men in front of midfield, and the ten, are attack). */
const PART_OF_AREA: Readonly<Record<Area, "keeper" | "defence" | "midfield" | "attack">> = {
  goalkeeper: "keeper",
  defence: "defence",
  defensiveMidfield: "midfield",
  midfield: "midfield",
  attackingMidfield: "attack",
  attack: "attack",
};

/** What a squad can be short of (S04.72), back to front: each by the positions that count, drafted
 *  at, and the fewest it wants. Midfielders are the midfield rows' own, as the picture's test draft
 *  counts them. */
const NEEDS = [
  { need: "centreBack", positions: ["CB"], fewest: 1 },
  { need: "fullBack", positions: ["FB"], fewest: 1 },
  { need: "midfielders", positions: ["CDM", "CM", "WM"], fewest: 2 },
  { need: "striker", positions: ["ST"], fewest: 1 },
] as const satisfies readonly { need: string; positions: readonly Position[]; fewest: number }[];

const seasonChoice = v.union(v.literal("this"), v.literal("last"));
type SeasonChoice = Infer<typeof seasonChoice>;

/** One squad on the report: points in tenths, its best eleven's split into its four parts. */
const reportSquad = v.object({
  teamId: v.id("teams"),
  bestEleven: v.number(),
  keeper: v.number(),
  defence: v.number(),
  midfield: v.number(),
  attack: v.number(),
  wholeSquad: v.number(),
  shortOf: v.array(v.union(...NEEDS.map(({ need }) => v.literal(need)))),
});

/** A steal or a pick too early: its pick number, the team that made it, the player, his points and
 *  his rank for points among the drafted players who have any (ties share the higher place). */
const listedPick = v.object({ pick: v.number(), teamId: v.id("teams"), playerCode: v.number(), points: v.number(), rank: v.number() });

const draftReport = v.object({
  /** The season the tab opens on (S04.71), and the one these figures are for. */
  opensOn: seasonChoice,
  season: seasonChoice,
  /** Each season by the year it starts, for the switch; null where none is held. */
  seasons: v.object({ this: v.union(v.number(), v.null()), last: v.union(v.number(), v.null()) }),
  /** When the draft started, and the first gameweek whose deadline fell after it, for the plate's
   *  "Drafted Thu 31 Dec, before GW18" (S04.55's picture); null after the season's last deadline. */
  drafted: v.object({ at: v.number(), beforeGameweek: v.union(v.number(), v.null()) }),
  /** Best eleven first (S04.69). */
  squads: v.array(reportSquad),
  steals: v.array(listedPick),
  tooEarly: v.array(listedPick),
  /** Every pick's points that season, at the position he was drafted at, for the board; null ("–")
   *  for none held (S04.71). */
  board: v.array(v.object({ pick: v.number(), points: v.union(v.number(), v.null()) })),
});

/** A pick as the report weighs it: his points that season at the positions he was drafted at, null
 *  ("—") for none held (S04.71). */
export interface WeighedPick {
  pick: number;
  teamId: Id<"teams">;
  playerCode: number;
  positions: readonly Position[];
  points: number | null;
}

/** Points in whole tenths, so the matcher adds integers. */
const tenthsOf = (points: number) => Math.round(points * 10);

/** The squad's best eleven by points over the league's formations (the matcher behind Tactics'
 *  Best XI, `mostValue`): its total and each part's, in tenths. A player without points, or with
 *  none above 0, adds nothing, so he is never needed in it; the first formation wins a tie. */
function bestElevenOf(squad: readonly WeighedPick[], formations: readonly (readonly Cell[])[]) {
  const worth = (cell: Cell, member: WeighedPick) =>
    member.points !== null && member.points > 0 && playsCell(member.positions, cell) ? tenthsOf(member.points) : null;
  const best = formations.map((cells) => mostValuePairs(cells, squad, worth)).reduce((top, each) => (each.total > top.total ? each : top), { total: 0, pairs: [] });
  const parts = { keeper: 0, defence: 0, midfield: 0, attack: 0 };
  for (const [cell, member] of best.pairs) parts[PART_OF_AREA[cell.area]] += tenthsOf(member.points!);
  return { bestEleven: best.total / 10, keeper: parts.keeper / 10, defence: parts.defence / 10, midfield: parts.midfield / 10, attack: parts.attack / 10 };
}

/** Something a squad can be short of (S04.72). */
export type Need = (typeof NEEDS)[number]["need"];

/** Whether a player drafted at `positions` counts toward `need` (S04.72). */
export const countsToward = (positions: readonly Position[], need: Need) =>
  positions.some((position) => (NEEDS.find((each) => each.need === need)!.positions as readonly Position[]).includes(position));

/** What the drafted squad is short of (S04.72); auto-pick makes sure of a striker and a centre-back
 *  by it (S04.78, draftLegal.ts `fillsSureOf`). */
export const shortOf = (squad: readonly { positions: readonly Position[] }[]): Need[] =>
  NEEDS.filter(({ need, fewest }) => squad.filter((member) => countsToward(member.positions, need)).length < fewest).map(({ need }) => need);

/** The report from every pick, each team's squad as drafted whoever it has signed or sold since
 *  (S04.70), over the league's formations. Pure. */
export function draftReportOf(teamIds: readonly Id<"teams">[], picks: readonly WeighedPick[], formations: readonly (readonly Cell[])[]) {
  const squads = teamIds
    .map((teamId) => {
      const squad = picks.filter((each) => each.teamId === teamId);
      const wholeSquad = inTenths(squad.reduce((total, { points }) => total + (points ?? 0), 0));
      return { teamId, ...bestElevenOf(squad, formations), wholeSquad, shortOf: shortOf(squad) };
    })
    .toSorted((one, other) => other.bestEleven - one.bestEleven || other.wholeSquad - one.wholeSquad);
  // A player with no points is in neither list (S04.71).
  const priced = picks.filter((each): each is WeighedPick & { points: number } => each.points !== null);
  const everyPoints = priced.map((each) => each.points);
  const ranked = priced.map(({ pick, teamId, playerCode, points }) => ({ pick, teamId, playerCode, points, rank: rankAmong(points, everyPoints) }));
  const widest = (gap: (each: (typeof ranked)[number]) => number) =>
    ranked
      .filter((each) => gap(each) > 0)
      .toSorted((one, other) => gap(other) - gap(one) || one.pick - other.pick)
      .slice(0, LISTED);
  const board = picks.map(({ pick, points }) => ({ pick, points: points === null ? null : inTenths(points) }));
  return { squads, steals: widest(({ pick, rank }) => pick - rank), tooEarly: widest(({ pick, rank }) => rank - pick), board };
}

/** Each pick of the league's draft with its points in `season` (null: no season held). */
async function weighedPicks(ctx: QueryCtx, leagueId: Id<"leagues">, season: number | null): Promise<WeighedPick[]> {
  const rows: Doc<"draftPicks">[] = await takeAllOrThrow(
    ctx.db.query("draftPicks").withIndex("by_leagueId_and_pick", (q) => q.eq("leagueId", leagueId)),
    DRAFT_PICKS_MOST,
    `League ${leagueId}'s draft holds more than ${DRAFT_PICKS_MOST} picks, so its report would leave some out`,
  );
  const sums = season === null ? new Map() : await sumsIn(ctx, season, rows.map(({ playerCode }) => playerCode));
  const lineOf = await cardLinesIn(ctx, leagueId);
  return Promise.all(
    rows.map(async ({ pick, teamId, playerCode, positions }) => {
      const at = pricedAtOf(positions, await lineOf(playerCode));
      const row = sums.get(playerCode);
      return { pick, teamId, playerCode, positions, points: at === null || row === undefined ? null : sumAt(row, at) };
    }),
  );
}

/** The draft report for `season`, or without one the season it opens on: this season, or last while
 *  no match has been played this season (S04.71). Null while the tab isn't shown: before the draft is
 *  over, and in a league that said "We're not drafting", which has no draft to show. */
export const report = query({
  args: { leagueId: v.id("leagues"), season: v.optional(seasonChoice) },
  returns: v.union(draftReport, v.null()),
  handler: async (ctx, { leagueId, season }) => {
    await memberOf(ctx, leagueId);
    const draft = await draftOf(ctx, leagueId);
    if (draft?.started === undefined || draft.notDrafting !== undefined || !(await isOver(ctx, draft))) return null;
    // A finished league's own season stays "this season".
    const thisSeason = (await finishedSeasonOf(ctx, leagueId)) ?? (await heldFixturesSeason(ctx));
    const lastSeason = await lastPricedSeason(ctx, thisSeason ?? undefined);
    const opensOn: SeasonChoice = lastSeason !== null && (thisSeason === null || !(await seasonPriced(ctx, thisSeason))) ? "last" : "this";
    const shown = season ?? opensOn;
    const picks = await weighedPicks(ctx, leagueId, shown === "this" ? thisSeason : lastSeason);
    const formations = (await latestRules(ctx, leagueId)).presets.map(({ cells }) => cells);
    const { at } = draft.started;
    const drafted = { at, beforeGameweek: nextDeadline(await leagueDeadlines(ctx, leagueId), at)?.gameweek ?? null };
    return { opensOn, season: shown, seasons: { this: thisSeason, last: lastSeason }, drafted, ...draftReportOf(draft.started.teamIds, picks, formations) };
  },
});
