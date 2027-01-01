import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { hasBegun, liveScoresIn, SCREEN_READ, type TeamScores } from "../gameweekScorer/gameweekScores";
import { seasonRules } from "../rules/rulesHistory";
import { heldHomeCommentary, homeCommentary } from "../matchup/matchupShape";
import { gameModeOf } from "../rules/gameMode";
import { leagueRulesShape } from "../rules/leagueRulesShape";
import { shownLetter, tradedSide } from "../schema";
import { isListedMove, LISTED_MOVES, newestFirst, playerMoveKind } from "../squads/squadPlace";
import { memberOf, teamsOf } from "../shared/leagueAccess";
import { scoredFixture, standingsOf } from "../table/leagueTable";
import { gameweekVidiprinter, matchdayOfLines } from "../table/liveScores";
import { scoredFixtures } from "../table/sentTables";
import { formOf, RESULTS } from "../table/standings";
import { formLiveOf, gamesOf, isMoving, isSettled } from "../table/teamGames";
import { draftOf, stillToDraft } from "../draft/draftRow";
import { heldListsOf } from "../draft/draftLists";
import { isNumberedName } from "../shared/teamNumbered";
import { askStanding, askStandingShape } from "../leagues/commissionerAsks";
import { deadlineOf, leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { heldDraftReport } from "./draftReportLine";
import { gameweekDeadline } from "../gameweeks/nextGameweek";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { FIRST_GAMEWEEK, lastPlayedGameweek, scoredGameweeksOf } from "../gameweeks/usedGameweeks";
import { moveGameweekOf, shownPinnedLetter, shownRows, TICKER_MOST } from "./glance";
import { heldRecap, homeRecap, recapStage, recapStageOf, shownRecap } from "./recaps";
import { draftReportOf, draftToCome } from "./runLeague";
import { flaggedStarter, heldYourGameweek, lineupOf, yourGameweek, yourGameweekOf } from "./yourGameweek";

// League home (spec/12, League home; #387): the glance (this gameweek's head-to-heads, scored once
// begun, the table and each team's form), the league's latest squad moves from its events (Mail's,
// #26), the commissioner's latest letter, pinned, the latest weekly recap (recaps.ts), and matchday mode (homeClock.ts): while a matchday
// is open, the Vidiprinter of its matches' lines that move one of the league's head-to-heads. Its
// lines leave with the window; each stays on its matchup (Craig, 6 Nov 2026). For anyone with a
// part in the league.
//
// Which gameweek this is, and whether a matchday is open, needs the time, and a query must not read
// the clock: Convex caches a query by its arguments (convex/_generated/ai/guidelines.md). So the
// screen judges homeClock.ts's `clockOf` times at its minute (homeAt.ts's `clockAt`, #2005), and
// these take what it says, with no minute, so they are read again only when their data changes
// (#1550; homeAt.ts).

const homeRow = v.object({
  position: v.number(),
  teamId: v.id("teams"),
  teamName: v.string(),
  played: v.number(),
  won: v.number(),
  drawn: v.number(),
  lost: v.number(),
  points: v.number(),
  /** Its latest results, oldest first: none in total points, which has no matchups. */
  form: v.array(v.union(...RESULTS.map((result) => v.literal(result)))),
  /** Whether each result of its form may still move, its gameweek not final (teamGames.ts's
   *  `formLiveOf`), as the Table page outlines them. */
  formLive: v.array(v.boolean()),
  /** Whether it is the team of the person reading. */
  mine: v.boolean(),
});

const playerMove = v.object({
  at: v.number(),
  /** The gameweek it was made for (glance.ts's `moveGameweekOf`); null once none is to come. */
  gameweek: v.union(v.number(), v.null()),
  kind: playerMoveKind,
  playerName: v.string(),
  teamName: v.string(),
  /** The team he left, on a move; null otherwise. */
  fromTeamName: v.union(v.string(), v.null()),
});

/** A trade that went through, as one line (#1491): the offering team and what it gave, the team it
 *  went to and what came back. */
const tradeMove = v.object({
  at: v.number(),
  gameweek: playerMove.fields.gameweek,
  kind: v.literal("tradeMade"),
  fromTeamName: v.string(),
  toTeamName: v.string(),
  gives: tradedSide,
  gets: tradedSide,
});

const squadMove = v.union(playerMove, tradeMove);

/** Where the league's season stands, for the deadline strip's first box (spec/12, S12.22): before
 *  its draft starts, the draft and when it starts (null while no start is set); once it has
 *  started until it is over, how it stands as the draft room says it (#4523), ending for the 10
 *  seconds after its last pick; once the last gameweek it plays is final, over; otherwise the
 *  season, with the gameweek whose deadline the strip shows, in total points too (Craig, 19 Nov
 *  2026, on #2716): null with none. */
const homeStage = v.union(
  v.object({ kind: v.literal("draft"), startsAt: v.union(v.number(), v.null()) }),
  v.object({ kind: v.literal("drafting"), state: v.union(v.literal("live"), v.literal("paused"), v.literal("ending")) }),
  v.object({ kind: v.literal("season"), gameweek: v.union(v.number(), v.null()) }),
  v.object({ kind: v.literal("over") }),
);

export const leagueHome = v.object({
  format: leagueRulesShape.fields.format,
  stage: homeStage,
  /** This gameweek's head-to-heads (nextGameweek.ts's `thisGameweekOf`), each scored once the
   *  gameweek has begun, live until final; null with none, as in total points or with fewer than
   *  two teams. */
  thisGameweek: v.union(v.null(), v.object({ gameweek: v.number(), fixtures: v.array(scoredFixture), byes: v.array(v.string()) })),
  /** The deadline of the gameweek `clockAt` says, when its lineups lock, in total points too: null
   *  with no gameweek, or while none of its matches has a kickoff time. */
  deadline: v.union(v.number(), v.null()),
  /** The next deadline still to come after this gameweek's, ticked or not, up to the next gameweek
   *  the league plays (in total points the next it scores), which the strip shows once this one's
   *  has passed (Craig, 19 Nov 2026, on #2694; S13.16, #4427); before the first it plays has begun,
   *  an earlier gameweek's still to come, which the strip shows first (#4504): null after the last,
   *  or with no gameweek. */
  nextDeadline: v.union(gameweekDeadline, v.null()),
  /** While one of the gameweek's matchdays is open, its Vidiprinter: newest first, only the lines
   *  that move a head-to-head, so no full-time line; null while the home is quiet. */
  matchday: v.union(v.null(), v.object({ gameweek: v.number(), commentary: homeCommentary })),
  /** The rows league home shows (glance.ts's `shownRows`), in the table's order. */
  table: v.array(homeRow),
  /** Whether the table counts a gameweek whose points may still move, as the Table page's own tag
   *  judges it: the latest scored (S10.30). */
  tableLive: v.boolean(),
  /** How many teams the whole table has. */
  teams: v.number(),
  /** The latest TICKER_MOST squad moves, newest first. */
  squadMoves: v.array(squadMove),
  pinnedLetter: v.union(v.null(), shownLetter),
  /** The latest weekly recap, until the next gameweek's first matchday mode begins (recaps.ts);
   *  null with none. */
  recap: v.union(v.null(), shownRecap),
  /** Where this gameweek's recap stands while there is none to show (S12.88); null once it is
   *  written, or with no gameweek. */
  recapToCome: v.union(v.null(), recapStage),
  /** The panels on the reader's own team (yourGameweek.ts); null for someone running no team in it. */
  yours: v.union(v.null(), yourGameweek),
  /** In a league with no commissioner, where the reader, a manager in it, stands on asking to be
   *  its commissioner (commissionerAsks.ts's `askStanding`), for Run the league (S01.2): null once
   *  it has one, or for someone running no team in it. */
  askToRun: v.union(v.null(), askStandingShape),
  /** Until the draft is over (runLeague.ts's `draftToCome`), what the reader's team still has to do
   *  first (S12.80): whether it keeps the name `teamNumbered` gave it, and whether its queue is
   *  empty; null once the draft is over, or for someone running no team in it. */
  beforeDraft: v.union(v.null(), v.object({ nameToSet: v.boolean(), queueEmpty: v.boolean() })),
  /** Whether Home links to the draft report: from the draft's end to the next deadline (S04.84). */
  draftReport: v.boolean(),
});
export type LeagueHome = Infer<typeof leagueHome>;

/** The league's latest TICKER_MOST squad moves, newest first: that many of each kind read, by the
 *  index, so no other event is read. */
async function latestSquadMoves(ctx: QueryCtx, leagueId: Id<"leagues">, gameweekOf: (at: number) => number | null): Promise<Infer<typeof squadMove>[]> {
  const ofEachKind = await Promise.all(
    LISTED_MOVES.map((kind) =>
      ctx.db
        .query("leagueEvents")
        .withIndex("by_leagueId_and_kind_and_at", (q) => q.eq("leagueId", leagueId).eq("event.kind", kind))
        .order("desc")
        .take(TICKER_MOST),
    ),
  );
  return ofEachKind
    .flat()
    .toSorted(newestFirst)
    .slice(0, TICKER_MOST)
    .map(({ _id, at, event }) => {
      // The index read only these kinds; any other is a bug in it.
      if (!isListedMove(event)) throw new Error(`League event ${_id} is a ${event.kind}, not a listed squad move`);
      if (event.kind === "tradeMade") {
        const { kind, fromTeamName, toTeamName, gives, gets } = event;
        return { at, gameweek: gameweekOf(at), kind, fromTeamName, toTeamName, gives, gets };
      }
      const fromTeamName = event.kind === "playerMoved" ? event.fromTeamName : null;
      return { at, gameweek: gameweekOf(at), kind: event.kind, playerName: event.playerName, teamName: event.teamName, fromTeamName };
    });
}

/** League home as `ofLeague` sends it: no matchday, which `matchdayOf` reads, the recap with the
 *  moment it leaves, his next gameweek's lineup beside this one's, and in place of the next
 *  deadline every gameweek's from this one's to the next it plays, ticked or not, in order, as an
 *  unticked gameweek's deadline still shuts free agency and moves the lineup on (S12.22, S13.16,
 *  #4427), and while this is the first it plays, every earlier one's too (`gameweeksAhead`, #4504):
 *  empty after the last, or with no gameweek. homeAt.ts puts them together at the screen's minute. */
export const heldLeagueHome = leagueHome
  .omit("matchday", "recap", "yours", "nextDeadline", "draftReport")
  .extend({ recap: v.union(v.null(), heldRecap), yours: v.union(v.null(), heldYourGameweek), nextDeadlines: v.array(gameweekDeadline), draftReport: heldDraftReport });
export type HeldLeagueHome = Infer<typeof heldLeagueHome>;

/** League home's first slice, its head-to-heads `gameweek`'s: homeAt.ts's `clockAt` says which. */
export const ofLeague = query({
  args: { leagueId: v.id("leagues"), gameweek: v.union(v.number(), v.null()) },
  returns: heldLeagueHome,
  handler: async (ctx, { leagueId, gameweek }) => {
    const { email, league, team } = await memberOf(ctx, leagueId);
    const season = await seasonRules(ctx, leagueId);
    const { rules, teamIds, schedule, results, scores, table, named } = await standingsOf(ctx, league, season, SCREEN_READ);
    const current = gameweek === null ? undefined : schedule.find((each) => each.gameweek === gameweek);
    const form = formOf(gameModeOf(rules), teamIds, schedule, scores);
    const mine = team?._id ?? null;
    const thisGameweek = current ? { gameweek: current.gameweek, fixtures: scoredFixtures(current, results, named), byes: current.byes.map(named) } : null;
    const deadlines = await leagueDeadlines(ctx, leagueId);
    const deadlineIn = deadlineOf(deadlines);
    const shown = gameweek === null ? [] : await gameweeksOf(ctx, league, schedule, gameModeOf(rules).hasMatchups);
    const following = gameweek === null ? undefined : shown.find((each) => each > gameweek);
    return {
      format: rules.format,
      stage: await stageOf(ctx, league, gameweek, results),
      thisGameweek,
      deadline: gameweek === null ? null : deadlineIn(gameweek),
      nextDeadlines: gameweek === null ? [] : gameweeksAhead(shown, gameweek).map((each) => ({ gameweek: each, deadline: deadlineIn(each) })),
      table: shownRows(table.map(({ team, ...row }) => ({ teamId: team, ...row })), mine).map((row) => ({
        position: row.position,
        teamId: row.teamId,
        teamName: named(row.teamId),
        played: row.played,
        won: row.won,
        drawn: row.drawn,
        lost: row.lost,
        points: row.points,
        form: form.get(row.teamId)!,
        formLive: formLiveOf(schedule, results, row.teamId),
        mine: row.teamId === mine,
      })),
      tableLive: isMoving(results.get(Math.max(...results.keys()))),
      teams: teamIds.length,
      squadMoves: await latestSquadMoves(ctx, leagueId, moveGameweekOf(deadlines)),
      pinnedLetter: shownPinnedLetter(league),
      recap: await homeRecap(ctx, leagueId, results, gameModeOf(rules).hasMatchups),
      recapToCome: gameweek === null ? null : await recapStageOf(ctx, leagueId, gameweek, isSettled(results.get(gameweek))),
      // Total points draws no head-to-heads, so his team meets no one in its gameweek (S12.39).
      yours: team ? await yourGameweekOf(ctx, leagueId, team, gameweek === null ? undefined : { gameweek, opponents: current ? opponentsIn(current, team._id) : [] }, following, season, deadlines) : null,
      askToRun: await askStanding(ctx, league, email),
      beforeDraft: team && (await draftToCome(ctx, leagueId)) ? { nameToSet: isNumberedName(team.name), queueEmpty: (await heldListsOf(ctx, team._id)).queue.length === 0 } : null,
      draftReport: await draftReportOf(ctx, leagueId, deadlines),
    };
  },
});

/** The reader's flagged starters in `gameweek`, as `ofLeague` sends them, for Mail's Needs you
 *  (S16.7), so an open Mail doesn't read the rest of league home; none for someone running no team,
 *  nor while the league is still to draft, Tactics shut (`S05.106`). */
export const flaggedStarters = query({
  args: { leagueId: v.id("leagues"), gameweek: v.number() },
  returns: v.array(flaggedStarter),
  handler: async (ctx, { leagueId, gameweek }) => {
    const { team } = await memberOf(ctx, leagueId);
    return team && !(await stillToDraft(ctx, leagueId)) ? (await lineupOf(ctx, leagueId, team._id, gameweek)).flagged : [];
  },
});

/** Where the league's season stands with `gameweek` shown: its draft until that is over
 *  (runLeague.ts's `draftToCome`); over once `gameweek` is the last it plays and every team's score
 *  in it is final, in either format. */
async function stageOf(ctx: QueryCtx, league: Doc<"leagues">, gameweek: number | null, results: ReadonlyMap<number, TeamScores>): Promise<Infer<typeof homeStage>> {
  if (await draftToCome(ctx, league._id)) {
    const draft = await draftOf(ctx, league._id);
    if (draft?.started === undefined) return { kind: "draft", startsAt: draft?.startsAt ?? null };
    // Paused before ending, as the draft room's title reads a pause in its last 10 seconds.
    return { kind: "drafting", state: draft.clock?.paused ? "paused" : draft.clock?.closing ? "ending" : "live" };
  }
  const scores = gameweek === null ? undefined : results.get(gameweek);
  const final = gameweek !== null && gameweek >= lastPlayedGameweek(league, await seasonGameweekCount(ctx)) && isSettled(scores);
  return final ? { kind: "over" } : { kind: "season", gameweek };
}

/** The gameweeks the strip steps through, as homeClock.ts's `clockOf` reads them: the head-to-heads
 *  drawn, or in total points those it scores. */
async function gameweeksOf(ctx: QueryCtx, league: Doc<"leagues">, schedule: readonly { gameweek: number }[], hasMatchups: boolean) {
  return hasMatchups ? schedule.map((each) => each.gameweek) : scoredGameweeksOf(league, await seasonGameweekCount(ctx));
}

/** The gameweeks, ticked or not, whose deadlines the strip may count down to with `gameweek` shown:
 *  those after it up to the next of `shown`, or none after the last; and while `gameweek` is the
 *  first of `shown`, every one before it too, as one before scoring starts may still be to come
 *  (S12.22, S13.16, #4504). */
function gameweeksAhead(shown: readonly number[], gameweek: number): number[] {
  const from = shown[0] === gameweek ? FIRST_GAMEWEEK : gameweek + 1;
  const to = shown.find((each) => each > gameweek) ?? gameweek;
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => from + index).filter((each) => each !== gameweek);
}

/** The teams `teamId` meets in `drawn`, each once (a league playing two a gameweek can meet one twice). */
const opponentsIn = (drawn: Parameters<typeof scoredFixtures>[0], teamId: Id<"teams">) => [
  ...new Set(gamesOf([drawn], teamId).flatMap(({ against }) => (against.kind === "team" ? [against.team] : []))),
];

/** The Vidiprinter of the matchday open in `gameweek`, of its matches `fixtureCodes`: homeAt.ts's
 *  `clockAt` says which. Its delay is a moment (commentaryAt.ts). */
export const matchdayOf = query({
  args: { leagueId: v.id("leagues"), gameweek: v.number(), fixtureCodes: v.array(v.number()) },
  returns: heldHomeCommentary,
  handler: async (ctx, { leagueId, gameweek, fixtureCodes }) => {
    const { league } = await memberOf(ctx, leagueId);
    const season = await seasonRules(ctx, leagueId);
    const teamIds = (await teamsOf(ctx, leagueId)).map((team) => team._id);
    // Before the deadline no lineup is locked, so no line moves a head-to-head yet.
    if (!(await hasBegun(ctx, league, gameweek))) return { kind: "read" as const, lines: [], delayedFrom: null };
    // While a match is on, the live tick has priced the gameweek's lines once for every viewer
    // (#2007); otherwise they are priced here, alike.
    const live = await liveScoresIn(ctx, leagueId, gameweek, teamIds);
    const priced = live?.vidiprinter ?? (await gameweekVidiprinter(ctx, league, season, teamIds, gameweek));
    return matchdayOfLines(priced, new Set(fixtureCodes));
  },
});
