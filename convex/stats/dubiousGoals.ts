import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { scoreOf } from "../football/matches/matchScores";
import { assistsSent, assistsToAdd, type RuledAssist } from "../football/feed/sportmonksAssists";
import { ASSIST_REASON, ASSIST_RULE } from "../football/feed/sportmonksAssistRule";
import { scoringSides } from "../football/feed/sportmonksAssistReader";
import { eventMinute, standingOf } from "../football/feed/sportmonksCommentary";
import { answered, besideScorer, goalAnswered, menToPick, scoredAsAnswered } from "../football/feed/sportmonksDubiousGoals";
import { sentGoal } from "../football/feed/sportmonksEventStats";
import { answeredScorer } from "../football/feed/sportmonksWinningGoal";
import { competitionNamed } from "../football/feed/sportmonksSync";
import { goalAssist } from "../match/matchScorers";
import { clubRecord, saidLine } from "../schema";
import { takeShown } from "../shared/cappedRead";
import { inPremierLeague } from "../shared/competitions";
import { fixtureByCode } from "../football/matches/fixtures";
import { adminOf, memberOf, refuse } from "../shared/leagueAccess";
import { rescoreEveryLive } from "../shared/liveRescore";
import { clubsByCode, lostPlayerName, playerNameOf, type Clubs } from "../football/clubs/players";
import { refuseTestGameweeks } from "../shared/testGameweeks";
import { statsHeld, tellStatEdit } from "../admin/statEditLetters";
import { dubiousGoalRefusals } from "./dubiousGoalWords";
import { assistsTaken, goalsClosed, goalsCloseAt, rewriteGoals } from "./dubiousGoalRows";
import { goalMovesOf, movedGoalsOf, movedTo, moveKeptFeed } from "./handSetStats";
import { livePrintsOf, recordPrint } from "./livePrints";
import { asRecord, ASSISTS, type PlayerMatchRecord } from "./matchRecords";
import { dubiousGoalsOf, matchRecordOf, readMatchOf, statusOf } from "./matchRecordReads";
import { lockIfDue } from "./matchStats";
import { writeRecords, writeRows } from "./matchRecordWrites";

// The admin's dubious goals (spec/24 S24.16, S24.19, S24.21; #2812): the goals the assist rules can't
// be sure of, listed for his panel (#2814) and settled by him once for every league. The rules' pick
// has counted since the goal, so settling only moves points where he picks another man. It moves the
// men's match stats, which every league's points are worked out from, and touches no league's own
// overrides (S24.17). dubiousGoalRows.ts keeps the goals as the match is read, and closes them.

/** The admin settles a goal: `assisterId` made it, or null for no assist. He can change his mind until
 *  the match's goals close (`S24.22`, `S24.23`), and settling the last one waiting after the correction
 *  window locks the match there and then. Refused for a goal Sportmonks has given its assister, a man
 *  who can't have made it, and a match in a gameweek test mode has finished (spec/20 S20.47). */
export const settle = mutation({
  args: { fixtureCode: v.number(), eventId: v.number(), assisterId: v.union(v.number(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { fixtureCode, eventId, assisterId }) => {
    const by = await adminOf(ctx);
    // Only a Premier League gameweek is ever one of test mode's.
    await refuseTestGameweeks(ctx, [(await fixtureByCode(ctx, fixtureCode))?.gameweek]);
    const now = Date.now();
    const status = await statusOf(ctx, fixtureCode);
    if (await goalsClosed(ctx, status, now)) refuse(dubiousGoalRefusals.closed);
    const row = (await dubiousGoalsOf(ctx, fixtureCode)).find((each) => each.eventId === eventId) ?? refuse(dubiousGoalRefusals.notDubious);
    const { competition, pick } = row;
    const match = await readMatchOf(ctx, fixtureCode);
    const before = match?.ruledAssists ?? [];
    const goal = match?.events.find(({ id }) => id === eventId);
    const ruling = before.find((one) => one.eventId === eventId);
    if (match === null || goal === undefined || ruling === undefined || ruling.rule === ASSIST_RULE.statsAssist) return refuse(dubiousGoalRefusals.notDubious);
    // His man for the goal, where he moved it, is the one man who can't have made it (#4158).
    const scored = scoredAsAnswered(goal, await movedGoalsOf(ctx, fixtureCode));
    const shown = besideScorer({ ...ruling, ...pick }, scored.playerId);
    if (assisterId !== null && !menToPick(match, scored, shown.assisterId).some(({ man }) => man.playerId === assisterId)) refuse(dubiousGoalRefusals.notHis);

    const held = await statsHeld(ctx, fixtureCode);
    const after = before.map((one) => (one.eventId === eventId ? answered(eventId, assisterId, shown) : one));
    await ctx.db.patch("dubiousGoals", row._id, { waiting: false, settled: { assisterId, at: now, goal: goalAnswered(goal) } });
    await ctx.db.patch("sportmonksMatches", match._id, { ruledAssists: after });
    await moveAssists(ctx, match, competition, { before, after }, now);
    await rewriteGoals(ctx, { ...match, ruledAssists: after }, [eventId]);
    await lockIfDue(ctx, fixtureCode, now);
    // Settled as the rules had it, no man's stats move, so it tells no one.
    await tellStatEdit(ctx, fixtureCode, held, by, "assistSettled");
    return null;
  },
});

/** The goal's assist brought into step with the admin's answer for its scorer once he moves the goal or
 *  gives it back (`S07.18`, `S24.16`), until the match's goals close (`S24.22`), when his answer
 *  stands. His answer to its assist, given with another scorer in mind, is taken back, so the rules'
 *  pick counts again and the goal waits for him. Nobody assists his own goal (#4158): a goal given to
 *  the rules' pick, the man Sportmonks sent as its assister or the man whose own stats carry it, waits
 *  for him with no assist, and one sent with an assister, or carried so, and given back to Sportmonks'
 *  scorer goes from his list. */
export async function reopenGoal(ctx: MutationCtx, fixtureCode: number, eventId: number, now: number): Promise<void> {
  const row = (await dubiousGoalsOf(ctx, fixtureCode)).find((each) => each.eventId === eventId);
  const match = await readMatchOf(ctx, fixtureCode);
  const goal = match?.events.find(({ id }) => id === eventId);
  if (match === null || goal === undefined || (await goalsClosed(ctx, await statusOf(ctx, fixtureCode), now))) return;
  const before = match.ruledAssists ?? [];
  const ruling = before.find((one) => one.eventId === eventId);
  const scorer = scoredAsAnswered(goal, await movedGoalsOf(ctx, fixtureCode)).playerId;
  const sentAssisted = goal.relatedPlayerId !== null;
  const [taken] = sentAssisted ? assistsTaken([goal], await goalMovesOf(ctx, fixtureCode)) : [];
  // The rules' pick: the one kept waiting, else the goal's ruling, or none for one given to its sent assister.
  const pick = row?.pick ?? (sentAssisted ? taken : ruling);
  const waits = pick !== undefined && (sentAssisted ? taken !== undefined : row !== undefined || besideScorer(ruling!, scorer) !== ruling);
  if (!waits && (!sentAssisted || (row === undefined && ruling === undefined))) return;
  // One with no record yet has its assist from the match's next read, as its goal (admin/matchStatEdits.ts).
  const competition = row?.competition ?? (await matchRecordOf(ctx, fixtureCode, goal.playerId!))?.competition;
  if (competition === undefined) return;
  // One a man's own stats carry is settled by them again once the admin gives the goal off him (`S24.2`).
  const byStats = pick?.rule === ASSIST_RULE.statsAssist;
  const next = waits ? besideScorer({ eventId, assisterId: pick.assisterId, rule: pick.rule, settled: byStats }, scorer) : undefined;
  const after = ruling === undefined ? [...before, ...(next === undefined ? [] : [next])] : before.flatMap((one) => (one.eventId !== eventId ? [one] : next === undefined ? [] : [next]));
  if (row !== undefined && (next === undefined || next.settled)) await ctx.db.delete("dubiousGoals", row._id);
  else if (row !== undefined) await ctx.db.patch("dubiousGoals", row._id, { waiting: true, settled: undefined });
  else if (next?.settled === false) await ctx.db.insert("dubiousGoals", { fixtureCode, competition, eventId, waiting: true, pick: { assisterId: pick!.assisterId, rule: pick!.rule }, said: [] });
  await ctx.db.patch("sportmonksMatches", match._id, { ruledAssists: after });
  await moveAssists(ctx, match, competition, { before, after }, now);
  await rewriteGoals(ctx, { ...match, ruledAssists: after }, [eventId]);
}

/** The match's men whose assists the new rulings change, their records written so: every league's
 *  points follow, as they do a feed's correction. A read already under way, which has the old
 *  rulings, then counts as older than what is held, and writes nothing. */
async function moveAssists(
  ctx: MutationCtx,
  match: Doc<"sportmonksMatches">,
  competition: number,
  { before, after }: Record<"before" | "after", RuledAssist[]>,
  now: number,
): Promise<void> {
  const { fixtureCode } = match;
  const [was, is] = [assistsToAdd(match, before), assistsToAdd(match, after)];
  const held = new Map<number, Doc<"playerMatchStats">>();
  const records: PlayerMatchRecord[] = [];
  const moves = await movedGoalsOf(ctx, fixtureCode);
  for (const man of match.men) {
    const [added, adds] = [was.get(man.playerId) ?? 0, is.get(man.playerId) ?? 0];
    if (added === adds) continue;
    const row = await matchRecordOf(ctx, fixtureCode, man.playerId);
    // One whose record isn't written yet has it from the match's next read, which has the answer.
    if (row === null) continue;
    held.set(man.playerId, row);
    // His hand-set assists stand, so only the feed's figure kept beside them moves, as moving a goal
    // moves it (admin/matchStatEdits.ts): a read after the lock then lists nothing of his answer (#4307).
    await moveKeptFeed(ctx, fixtureCode, man.playerId, ASSISTS, adds - added);
    // One whose stats this read left out keeps his last (`S07.13`), so only the difference moves. A
    // sent assist of a goal the admin gave him stays off (#4158).
    const sent = Math.max(0, assistsSent(man) + (movedTo(moves, man.playerId)[ASSISTS] ?? 0));
    const assists = man.stats.length > 0 ? sent + adds : (row.stats[ASSISTS] ?? 0) + adds - added;
    records.push({ ...asRecord(row), stats: { ...row.stats, [ASSISTS]: assists } });
  }
  const status = await statusOf(ctx, fixtureCode);
  const prints = await livePrintsOf(ctx, fixtureCode);
  if (status !== null) {
    // Built on his held stats, the admin's hand-set figures among them, so none is taken as the feed's (S07.17).
    await writeRecords(ctx, { competition, records, held, state: status.state, byHand: true });
    await ctx.db.patch("matchStatsStatus", status._id, { lastReadAt: now });
  } else if (prints !== null) {
    // Still being played: no season row counts its records yet (livePrints.ts).
    await writeRows(ctx, { competition, records, held, state: "provisional", byHand: true });
    const moved = new Map(records.map((record) => [record.playerCode, recordPrint(record)]));
    const next = prints.prints.map(({ playerCode, print }) => ({ playerCode, print: moved.get(playerCode) ?? print }));
    await ctx.db.patch("liveMatchPrints", prints._id, { prints: next, readAt: now });
  }
  if (records.length > 0 && inPremierLeague({ competition })) await rescoreEveryLive(ctx);
}

/** The most goals the admin's list and its count take: a full weekend's in five leagues, with room. */
export const DUBIOUS_GOALS_SHOWN = 100;

const waitingRows = (ctx: QueryCtx) => takeShown(ctx.db.query("dubiousGoals").withIndex("by_waiting", (q) => q.eq("waiting", true)), DUBIOUS_GOALS_SHOWN);

/** How many goals wait for the admin, for his dashboard's tab (`S24.21`); at most `DUBIOUS_GOALS_SHOWN`. */
export const waitingCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    await adminOf(ctx);
    return (await waitingRows(ctx)).rows.length;
  },
});

/** A man as the match's team sheet names him, with his club number, null where it sent none (`S24.29`). */
const sheetMan = v.object({ playerId: v.number(), name: v.string(), number: v.union(v.number(), v.null()) });
const clubAndGoals = clubRecord.pick("code", "name", "shortName").extend({ goals: v.union(v.number(), v.null()) });

const dubiousGoal = v.object({
  fixtureCode: v.number(),
  eventId: v.number(),
  /** The competition's name, and its id at Sportmonks, which its reading list goes by (`S24.19`). */
  competition: v.string(),
  competitionId: v.number(),
  home: clubAndGoals,
  away: clubAndGoals,
  minute: v.union(v.number(), v.null()),
  extraMinute: v.union(v.number(), v.null()),
  /** Null where Sportmonks named none. */
  scorer: v.union(sheetMan, v.null()),
  ownGoal: v.boolean(),
  /** The club the goal counts for; null where it can't be told. */
  club: v.union(v.string(), v.null()),
  /** The rules' pick, null for no assist, and why. */
  pick: v.object({ assister: v.union(sheetMan, v.null()), reason: v.string() }),
  /** Who can be given it, beside no assist, in the team sheet's order. */
  men: v.array(sheetMan.extend({ onPitch: v.boolean() })),
  /** Sportmonks' commentary around the goal, in its order. */
  said: v.array(saidLine),
  fullTimeAt: v.union(v.number(), v.null()),
  /** When the rules' pick stands if he hasn't settled it; null until full time. */
  closesAt: v.union(v.number(), v.null()),
});
export type DubiousGoal = Infer<typeof dubiousGoal>;

/** Every goal waiting for the admin, the soonest to close first and those still being played last
 *  (`S24.19`). One whose time is up goes from the list at its match's lock. */
export const waiting = query({
  args: {},
  returns: v.object({ goals: v.array(dubiousGoal), more: v.boolean() }),
  handler: async (ctx) => {
    await adminOf(ctx);
    const { rows, more } = await waitingRows(ctx);
    const clubs = clubsByCode(ctx);
    const goals = await Promise.all(rows.map((row) => dubiousGoalOf(ctx, clubs, row)));
    goals.sort((one, other) => (one.closesAt ?? Infinity) - (other.closesAt ?? Infinity) || one.fixtureCode - other.fixtureCode || (one.minute ?? 0) - (other.minute ?? 0));
    return { goals, more };
  },
});

async function dubiousGoalOf(ctx: QueryCtx, clubs: Clubs, { fixtureCode, competition, eventId, pick, said }: Doc<"dubiousGoals">): Promise<DubiousGoal> {
  const fixture = await fixtureByCode(ctx, fixtureCode, competition);
  const match = await readMatchOf(ctx, fixtureCode);
  const goal = match?.events.find(({ id }) => id === eventId);
  // A waiting goal is kept only from its match's own read, and goes with it.
  if (fixture === null || match === null || goal === undefined) throw new Error(`Dubious goal ${eventId} waits in match ${fixtureCode}, which holds no such goal`);
  const [status, score, home, away] = [await statusOf(ctx, fixtureCode), await scoreOf(ctx, fixtureCode), await clubs(fixture.homeClubCode), await clubs(fixture.awayClubCode)];
  const side = scoringSides(match.men)(goal);
  // Scored by the man the admin gave it to, where he moved it, who is never offered its assist (#4158).
  const answers = await movedGoalsOf(ctx, fixtureCode);
  const scored = scoredAsAnswered(goal, answers);
  const shown = besideScorer({ eventId, ...pick, settled: false }, scored.playerId);
  const manOf = (id: number | null) => {
    if (id === null) return null;
    const man = match.men.find(({ playerId }) => playerId === id);
    return { playerId: id, name: man?.name ?? lostPlayerName(id), number: man?.number ?? null };
  };
  return {
    fixtureCode,
    eventId,
    competition: (await competitionNamed(ctx, competition))!.name,
    competitionId: competition,
    home: { ...home, goals: score?.homeGoals ?? null },
    away: { ...away, goals: score?.awayGoals ?? null },
    minute: goal.minute,
    extraMinute: goal.extraMinute,
    scorer: manOf(scored.playerId),
    ownGoal: answeredScorer(sentGoal(goal), answers).ownGoal,
    club: [home, away].find(({ code }) => code === side)?.name ?? null,
    pick: { assister: manOf(shown.assisterId), reason: ASSIST_REASON[shown.rule] },
    men: menToPick(match, scored, shown.assisterId).map(({ man, onPitch }) => ({ ...manOf(man.playerId)!, onPitch })),
    said,
    fullTimeAt: status?.fullTimeAt ?? null,
    closesAt: status === null ? null : await goalsCloseAt(ctx, status),
  };
}

/** One of a player's goals the site ruled the assist of, and how that stands (`S24.18`). */
const ruledGoal = v.object({ minute: v.string(), assist: goalAssist });
export type RuledGoal = Infer<typeof ruledGoal>;

/** The goals a player scored in a match, but own goals, whose assist the site ruled, for his card and
 *  anyone in the league. Read apart from the card, for the one match open on it: the card is read
 *  again each minute, and a match's stored read is large. */
export const ruledGoalsOf = query({
  args: { leagueId: v.id("leagues"), playerCode: v.number(), fixtureCode: v.number() },
  returns: v.array(ruledGoal),
  handler: async (ctx, { leagueId, playerCode, fixtureCode }) => {
    await memberOf(ctx, leagueId);
    const match = await readMatchOf(ctx, fixtureCode);
    const answers = await movedGoalsOf(ctx, fixtureCode);
    const goals: RuledGoal[] = [];
    for (const event of match?.events ?? []) {
      const ruled = match?.ruledAssists?.find(({ eventId }) => eventId === event.id);
      const minute = eventMinute(event);
      // Scored as the admin's answer says, where he gave one (`S07.18`).
      const scored = answeredScorer(sentGoal(event), answers);
      if (scored.playerId !== playerCode || scored.ownGoal || minute === null || ruled === undefined) continue;
      const assister = ruled.settled && ruled.assisterId !== null ? await playerNameOf(ctx, ruled.assisterId) : null;
      goals.push({ minute, assist: { ...standingOf(ruled), assister } });
    }
    return goals;
  },
});
