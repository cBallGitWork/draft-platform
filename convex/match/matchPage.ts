import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { heldTeamSheetsOf } from "../football/matches/matchTeamSheets";
import { heldTeamStatsOf } from "../football/matches/matchTeamStats";
import { scoreOf, scoreOnly } from "../football/matches/matchScores";
import { heldCommentary, type MatchupCommentary } from "../matchup/matchupShape";
import { lineupMan } from "../matchup/readCommentary";
import type { VidiprinterPlayer } from "../matchup/vidiprinter";
import { leaguePositions } from "../positions/positionTables";
import { cardLinesIn } from "../positions/playerLines";
import { playerPositionsNow } from "../positions/playerPositions";
import { seasonRules } from "../rules/rulesHistory";
import { clubRecord, formationPlace, leaguePosition, scoreRead, sideTeamStats } from "../schema";
import type { CategoryPoints } from "../scoring/scoring";
import type { ScoringSet } from "../scoring/scoringSet";
import { leagueLabel, logFailure } from "../shared/errors";
import { fixtureByCode } from "../football/matches/fixtures";
import { memberOf } from "../shared/leagueAccess";
import { clubByCode, clubOf, playerByCode, unheldPlayerWords, type PlayerCode } from "../football/clubs/players";
import { hasBegun, workedOutGameweek } from "../gameweekScorer/gameweekScores";
import { isAbandoned, matchRecordsOf } from "../stats/matchRecordReads";
import { livePointsDelayOf } from "../stats/livePrints";
import { isGameweekFinal } from "../stats/gameweekFinals";
import { pointsPositionsOf } from "../stats/seasonPoints";
import { leagueReads, slotInMatch } from "../gameweekScorer/teamGameweek";
import { unownedOnWaivers } from "../waivers/onWaivers";
import { deadlineLineupsOf, matchOwnersOf, type DeadlineLineups } from "./matchOwners";
import { marksOf, matchMarks } from "./matchMarks";
import { otherPoints, otherPointsOf, type OtherPoints } from "./otherPoints";
import { matchStatLine, statLineOf, statPointsOf } from "./matchStatLine";
import { commentaryOf } from "./matchPageCommentary";
import { matchScorers, scorersOf } from "./matchScorers";
import { matchSub, NO_SUB, subsOf } from "./matchSubs";
import { bySheetOrder } from "./sheetOrder";
import { cardSetInGameweek, unownedPointsOf, type UnownedPricer } from "./unownedPoints";

// One real Premier League match (#45; spec/10, The match page): its score and clock, both clubs'
// men as the team sheets named them, starters and substitutes, each with his live points and, for
// a man owned in the league, his team, and the match's commentary, newest first, its goals,
// assists, cards, own goals and thresholds priced for every man in the match, owned or not, and
// "Commentary delayed" while the stream falls behind. A man's points are his slot's in the lineup
// that holds him, worked out by the league's gameweek scorer (gameweekScores.ts) as the matchup and
// the table work them, so the three never disagree; only once the league's gameweek has begun, as
// the matchup shows lineups only then. A man in no lineup, and before then every man, shows his
// card's points, counted for no team, and his lines are priced there (unownedPoints.ts; #1533).
//
// The men come from the match's records, written from kickoff (#28), or before any from the team
// sheets (football/matches/matchTeamSheets.ts); the team stats as last read (football/matches/matchTeamStats.ts).

/** A man the match names: from his record, or before any, from the sheets, not yet played and
 *  with no stats. */
type NamedMan = Pick<Doc<"playerMatchStats">, "playerCode" | "started" | "played" | "clubCode"> & { stats?: Record<string, number> };

const side = v.union(v.literal("home"), v.literal("away"));

const matchMan = v.object({
  playerCode: v.number(),
  name: v.string(),
  /** The number he wears for his club, on his shirt on Overview's pitch; null while none is held. */
  clubNumber: v.union(v.number(), v.null()),
  /** His main position, null while he has none. */
  position: v.union(leaguePosition, v.null()),
  /** The club he played the match for, by the match's sides (#502); null when it is neither. */
  side: v.union(side, v.null()),
  started: v.boolean(),
  /** Where a starter stood in his side's formation by the held sheets, for Overview's pitch (S10.9);
   *  null for a substitute, or while no sheet drawing it is held. */
  formationPlace: v.union(formationPlace, v.null()),
  /** False for an unused substitute; null while no feed has sent a substitute's minutes. */
  played: v.union(v.boolean(), v.null()),
  /** When he came on and for whom, and when he went off, by the commentary, for Overview's pitch
   *  (S10.9; matchSubs.ts). */
  sub: matchSub,
  /** The league's team his points are for (matchOwners.ts); null for a man no team holds. */
  ownerTeamName: v.union(v.string(), v.null()),
  /** With no such team, whether he is up for bids now rather than a free agent (S10.22). */
  onWaivers: v.boolean(),
  /** Whether that team is the viewer's own, whose men the sheets light (spec/10 S10.9). */
  mine: v.boolean(),
  /** His goals, assists and cards in this match so far, by his record; all 0 before it. */
  marks: matchMarks,
  /** His stats for the match, the Player stats tab's (S10.8); null before his record arrives. */
  statLine: v.union(matchStatLine, v.null()),
  /** What each of those stats earned him, the Stats | Points switch's Points (S10.8); null while his
   *  points can't be told by stat. */
  statPoints: v.union(matchStatLine, v.null()),
  /** The rest of his points, a line each, so his panel's rows make his total (S10.9). */
  otherPoints,
  /** His points in this match from his slot in the lineup that holds him, which once the gameweek
   *  has begun is his team's at the deadline, not always his owner's now; for a man in no lineup,
   *  and for every man before the league's gameweek begins, as his card opens on him (basePoints).
   *  Null ("—") while his record hasn't arrived or the match can't be priced. */
  points: v.union(v.number(), v.null()),
  /** Whether those points count: false for a bench man who didn't come on and for the match best
   *  match leaves out (#4166), as the matchup greys, and for a man in no lineup, whose points count
   *  for no team, though the page shows his plainly (Craig, 31 Oct 2026). */
  counts: v.boolean(),
});
export type MatchMan = Infer<typeof matchMan>;
type FormationPlace = Infer<typeof formationPlace>;

const heldMatchPage = v.object({
  fixtureCode: v.number(),
  gameweek: v.union(v.number(), v.null()),
  kickoff: v.union(v.number(), v.null()),
  home: clubRecord,
  away: clubRecord,
  /** Null until a feed's read has given its score. */
  score: v.union(scoreRead.omit("fixtureCode"), v.null()),
  /** In the match page's order (sheetOrder.ts). */
  men: v.array(matchMan),
  /** Why the league's points can't be worked out, while the rest still shows; null when they can. */
  pointsProblem: v.union(v.string(), v.null()),
  /** Each side's goals, oldest first, for the line under the scoreboard (S10.7). */
  scorers: matchScorers,
  /** Shots, shots on target, possession, corners and cards, each side's; null until a read has
   *  given any. */
  teamStats: v.union(v.object({ home: sideTeamStats, away: sideTeamStats }), v.null()),
  /** Held: its delay a moment, which the screen judges at its minute (commentaryAt.ts's
   *  `matchPageAt`), so the page isn't read again every minute (#1550). */
  commentary: heldCommentary,
  /** Whether it is marked abandoned, for his button to take the mark back (#904, S05.46). */
  abandoned: v.boolean(),
  pointsDelayed: v.boolean(), // its live points held as last read: "Live points delayed" (S10.12)
  /** Its men's points live, "prov." (S10.10): from kickoff until its gameweek is final (stats/gameweekFinals.ts). */
  provisional: v.boolean(),
});
export type HeldMatchPage = Infer<typeof heldMatchPage>;
/** The match page as the screen shows it at its minute: its commentary delayed or not. */
export type MatchPageData = Omit<HeldMatchPage, "commentary"> & { commentary: MatchupCommentary };

/** The match for anyone in the league, or null while no match with its code is held. */
export const ofMatch = query({
  args: { leagueId: v.id("leagues"), fixtureCode: v.number() },
  returns: v.union(heldMatchPage, v.null()),
  handler: async (ctx, { leagueId, fixtureCode }) => {
    const { league, team } = await memberOf(ctx, leagueId);
    const fixture = await fixtureByCode(ctx, fixtureCode);
    if (fixture === null) return null;
    const records = await matchRecordsOf(ctx, fixtureCode, "its men");
    const sheetMen = (await heldTeamSheetsOf(ctx, fixtureCode))?.men ?? [];
    const named = records.length > 0 ? records : sheetMen.map(({ playerCode, started }) => ({ playerCode, started, played: null }));
    const places = new Map(sheetMen.flatMap(({ playerCode, formationPlace }) => (formationPlace === undefined ? [] : [[playerCode, formationPlace] as const])));
    const begunGameweek = await begunGameweekOf(ctx, league, fixture);
    const deadlineLineups = begunGameweek === null ? null : await deadlineLineupsOf(ctx, leagueId, begunGameweek);
    const owners = await matchOwnersOf(ctx, leagueId, deadlineLineups, named.map(({ playerCode }) => playerCode));
    const priced = deadlineLineups === null ? await cardPricedOrProblem(ctx, league, fixture) : await pricedOrProblem(ctx, league, fixture, deadlineLineups, named);
    // Before the gameweek begins no lineup holds anyone, so every man is priced as his card opens.
    const lineupOwners = deadlineLineups === null ? new Map<PlayerCode, Doc<"teams">>() : owners;
    const unownedPoints = await unownedPointsOf(ctx, leagueId, fixtureCode, records, lineupOwners, priced.set);
    const held = await scoreOf(ctx, fixtureCode);
    const teamStats = await heldTeamStatsOf(ctx, fixtureCode);
    const { men, unowned } = await menOf(ctx, leagueId, fixture, named, { owners, lineupOwners, viewerTeam: team?._id ?? null, places }, priced, unownedPoints);
    const { commentary, lines } = await commentaryOf(ctx, fixture, priced.set, new Map([...unowned, ...priced.players]), held);
    const subs = subsOf(lines, `Match ${fixture.code}`);
    return {
      fixtureCode,
      gameweek: fixture.gameweek,
      kickoff: fixture.kickoff,
      home: clubOf(await clubByCode(ctx, fixture.homeClubCode)),
      away: clubOf(await clubByCode(ctx, fixture.awayClubCode)),
      score: held === null ? null : scoreOnly(held),
      men: men.map((man) => ({ ...man, sub: subs.get(man.playerCode) ?? NO_SUB })),
      pointsProblem: priced.problem,
      scorers: scorersOf(lines, new Map(men.map((man) => [man.playerCode, man])), `Match ${fixture.code}`),
      teamStats: teamStats === null ? null : { home: teamStats.home, away: teamStats.away },
      commentary,
      abandoned: await isAbandoned(ctx, fixtureCode),
      pointsDelayed: (await livePointsDelayOf(ctx, fixtureCode)) !== null,
      provisional: held !== null && fixture.gameweek !== null && !(await isGameweekFinal(ctx, fixture.gameweek, "its points can't be told final")),
    };
  },
});

/** The match's gameweek once the league has begun it, as the matchup shows lineups only then; null
 *  before, or for a match no gameweek holds. */
async function begunGameweekOf(ctx: QueryCtx, league: Doc<"leagues">, { gameweek }: Doc<"fixtures">): Promise<number | null> {
  return gameweek !== null && (await hasBegun(ctx, league, gameweek)) ? gameweek : null;
}

/** What the league's lineups make of the match: each lineup man's points in it, and how the
 *  commentary prices them, under the gameweek's set. Empty before the gameweek has begun, when the
 *  set is the site's that gameweek, which every man's card prices him under; no set for a match no
 *  gameweek holds. */
interface Priced {
  slots: Map<PlayerCode, { points: number | null; categories: CategoryPoints[]; other: OtherPoints; counts: boolean }>;
  players: Map<PlayerCode, VidiprinterPlayer>;
  set: ScoringSet | null;
  problem: string | null;
}

const unpriced = (problem: string | null): Priced => ({ slots: new Map(), players: new Map(), set: null, problem });

/** The match priced once its gameweek has begun, or why it can't be: a set holding a rule no longer
 *  sound (#287), say. */
async function pricedOrProblem(
  ctx: QueryCtx,
  league: Doc<"leagues">,
  fixture: Doc<"fixtures">,
  deadlineLineups: DeadlineLineups,
  named: readonly NamedMan[],
): Promise<Priced> {
  try {
    return await priced(ctx, league, fixture, deadlineLineups, named);
  } catch (error) {
    return unpriced(logFailure(cantPrice(league, fixture), error));
  }
}

/** What the log says when the match can't be priced, before or after the gameweek begins. */
const cantPrice = (league: Doc<"leagues">, fixture: Doc<"fixtures">) => `${leagueLabel(league)} can't price match ${fixture.code}`;

/** The match before the league has begun its gameweek (#1533; spec/10, The match page: "Every
 *  player shows his live points ... His points are the ones his player card opens on"): no lineup
 *  priced, under the site's set in that gameweek; or why that set can't be read. */
async function cardPricedOrProblem(ctx: QueryCtx, league: Doc<"leagues">, fixture: Doc<"fixtures">): Promise<Priced> {
  if (fixture.gameweek === null) return unpriced(null);
  try {
    return { ...unpriced(null), set: await cardSetInGameweek(ctx, league._id, fixture.gameweek) };
  } catch (error) {
    return unpriced(logFailure(cantPrice(league, fixture), error));
  }
}

/** Every team in the league is priced, not only the men's owners now: a begun gameweek's lineup is
 *  read against the squad at its deadline (lineups.ts), so a man moved or released since still
 *  scores in his old team's lineup, and his points are his slot's in whichever lineup holds him. */
async function priced(ctx: QueryCtx, league: Doc<"leagues">, fixture: Doc<"fixtures">, { gameweek, teams, lineups }: DeadlineLineups, named: readonly NamedMan[]): Promise<Priced> {
  const season = await seasonRules(ctx, league._id);
  const reads = await leagueReads(ctx, league, season);
  const teamIds = teams.map((team) => team._id);
  const inThisMatch = new Set(named.map(({ playerCode }) => playerCode));
  const { set, slotsOf } = await workedOutGameweek(ctx, reads, gameweek, teamIds, lineups);
  const result: Priced = { slots: new Map(), players: new Map(), set, problem: null };
  for (const teamId of teamIds) {
    const scored = await slotsOf(teamId);
    for (const slot of [...scored.team.starters, ...scored.team.bench]) {
      // Only the men the match names. One team owned a man at the deadline, so one lineup holds him.
      if (!inThisMatch.has(slot.playerCode)) continue;
      const inMatch = slotInMatch(scored, slot.playerCode, fixture.code)?.inMatch ?? null;
      if (inMatch === null) continue;
      const { match, points, counted } = inMatch;
      const other = otherPointsOf(points, { overridden: match.overrides.has(slot.playerCode), instructions: scored.instructions, ownStats: set.ownStats });
      result.slots.set(slot.playerCode, { points: points.total, categories: points.categories, other, counts: slot.counts && counted });
      const name = nameOf(await playerByCode(ctx, slot.playerCode), slot.playerCode);
      result.players.set(slot.playerCode, lineupMan(name, slot, scored.matchesOf.get(slot.playerCode) ?? [], scored));
    }
  }
  return result;
}

/** Each man the match names, with his club's side, his owner and his points, in the page's order;
 *  and the men in no lineup (none of `lineupOwners`), as the commentary prices them. His side is by the club his record
 *  holds, the one he played the match for (#502); by his club now before kickoff, as the sheets
 *  hold none, and for a record written before records kept one; none for a man the football data
 *  has lost whose record kept no club. */
async function menOf(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  fixture: Doc<"fixtures">,
  named: readonly NamedMan[],
  {
    owners,
    lineupOwners,
    viewerTeam,
    places,
  }: { owners: Map<PlayerCode, Doc<"teams">>; lineupOwners: Map<PlayerCode, Doc<"teams">>; viewerTeam: Id<"teams"> | null; places: Map<PlayerCode, FormationPlace> },
  { slots }: Priced,
  unownedPoints: UnownedPricer,
): Promise<{ men: Omit<MatchMan, "sub">[]; unowned: Map<PlayerCode, VidiprinterPlayer> }> {
  const lookup = await playerPositionsNow(ctx, leagueId);
  const lineOf = await cardLinesIn(ctx, leagueId, lookup);
  const onWaiversOf = unownedOnWaivers(ctx, leagueId);
  const unowned = new Map<PlayerCode, VidiprinterPlayer>();
  const men = await Promise.all(
    named.map(async ({ playerCode, started, played, clubCode, stats }) => {
      const player = await playerByCode(ctx, playerCode);
      const name = nameOf(player, playerCode);
      const positions = await lookup.positionsOf(playerCode);
      const inLineup = lineupOwners.has(playerCode);
      const unownedMan = inLineup ? null : await unownedPoints(playerCode, await pointsPositionsOf(ctx, playerCode, positions));
      if (unownedMan?.lines) unowned.set(playerCode, { name, role: undefined, inLineup: false, team: undefined, ...unownedMan.lines });
      const slot = unownedMan === null ? slots.get(playerCode) : { points: unownedMan.points, categories: unownedMan.categories, other: unownedMan.other, counts: false };
      const playedFor = clubCode ?? player?.clubCode;
      const owner = owners.get(playerCode);
      return {
        playerCode,
        name,
        clubNumber: player?.clubNumber ?? null,
        position: leaguePositions(positions, await lineOf(playerCode))[0] ?? null,
        side: playedFor === undefined ? null : sideOf(fixture, playedFor),
        started,
        formationPlace: started ? (places.get(playerCode) ?? null) : null,
        played,
        ownerTeamName: owner?.name ?? null,
        onWaivers: owner === undefined && (await onWaiversOf(playerCode)) !== null,
        mine: owner !== undefined && owner._id === viewerTeam,
        marks: marksOf(stats),
        statLine: statLineOf(stats),
        statPoints: statPointsOf(slot?.categories ?? []),
        otherPoints: slot?.other ?? [],
        points: slot?.points ?? null,
        counts: slot?.counts ?? true,
      };
    }),
  );
  return { men: men.toSorted(bySheetOrder), unowned };
}

/** The side of the match the club plays on; null for a club playing in neither. */
const sideOf = ({ homeClubCode, awayClubCode }: Doc<"fixtures">, clubCode: number): "home" | "away" | null =>
  clubCode === homeClubCode ? "home" : clubCode === awayClubCode ? "away" : null;

/** A man the match names, by name; or, for one the football data has lost, whose saved record stays
 *  (spec/14 S14.5), the error words every screen gives his row, so the rest of the page still shows. */
const nameOf = (player: Doc<"players"> | null, playerCode: PlayerCode): string => (player === null ? unheldPlayerWords(playerCode) : player.name);
