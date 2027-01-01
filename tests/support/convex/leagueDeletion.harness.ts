// Deleting a league's tests' shared setup (#75).

import { api } from "../../../convex/_generated/api";
import type { Id, TableNames } from "../../../convex/_generated/dataModel";
import { UNDO_MS, tablesKeyedToLeague } from "../../../convex/leagues/leagueDeletion";
import { askToJoin, invite, makeLink } from "./joining.harness";
import { HELD_FIRST_RULES } from "./leagueRules.harness";
import { elapse } from "./test.harness";
import { ADMIN, COMMISSIONER, CO_COMMISSIONER, actingAs, addManagers, adminCreatesLeague, teamsIn, TEST_LEAGUE_TEAMS, type TestConvex, ANN, BOB, CAT, DAN } from "./leagues.harness";

/** A league with a commissioner who runs no team, a co-commissioner, and ANN and BOB managing. */
export async function leagueWithPeople(t: TestConvex, name?: string): Promise<Id<"leagues">> {
  const leagueId = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, name);
  await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
  await addManagers(t, leagueId, [ANN, BOB]);
  return leagueId;
}

/** `email` deletes the league, and whatever that schedules at once runs; the deletion itself
 *  waits. When it will be gone. */
export async function deletes(t: TestConvex, email: string, leagueId: Id<"leagues">): Promise<number> {
  const deletesAt = Date.now() + UNDO_MS;
  await (await actingAs(t, email)).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId });
  await elapse(t, 1);
  return deletesAt;
}

/** `email` undoes the league's deletion. */
export const undoes = async (t: TestConvex, email: string, leagueId: Id<"leagues">) =>
  (await actingAs(t, email)).mutation(api.leagues.leagueDeletion.undo, { leagueId });

/** How many events `moreEventsThanOneRun` gives a league: more than two of deleteForGood's runs
 *  take, so it hands on at least twice. */
const MANY_EVENTS = 1200;

/** Gives the league more events than one run of deleteForGood deletes. */
export const moreEventsThanOneRun = (t: TestConvex, leagueId: Id<"leagues">) =>
  t.run(async (ctx) => {
    for (let at = 0; at < MANY_EVENTS; at += 1) {
      await ctx.db.insert("leagueEvents", { leagueId, at, by: ADMIN, event: { kind: "maxTeamsChanged", from: 4, to: 5 } });
    }
  });

/** The player, match and gameweek `aRowInEveryTable`'s rows name. */
const A_PLAYER = 1;
const A_FIXTURE = 1;
const A_GAMEWEEK = 1;
/** What `aRowInEveryTable`'s rows say where they need words. */
const WORDS = "Written for a test";

/** Gives a league from `leagueWithPeople`, which already has its teams, events and rules, a row
 *  in each other table keyed to a league: an invite, an invite link and a request to join, and
 *  the rest written straight in. */
export async function aRowInEveryTable(t: TestConvex, leagueId: Id<"leagues">): Promise<void> {
  await invite(t, leagueId, CAT);
  await askToJoin(t, leagueId, await makeLink(t, leagueId), DAN);
  const [{ _id: teamId }] = await teamsIn(t, leagueId);
  await t.run(async (ctx) => {
    const gameweek = A_GAMEWEEK;
    const playerCode = A_PLAYER;
    await ctx.db.insert("commissionerAsks", { leagueId, email: DAN });
    await ctx.db.insert("passedDeadlines", { leagueId, gameweek, deadline: 0, recordedAt: 0 });
    await ctx.db.insert("keptDeadlines", { leagueId, gameweek, deadline: 0, keptAt: 0 });
    await ctx.db.insert("playedFixtures", { leagueId, gameweek, fixtures: [], byes: [teamId], storedAt: 0 });
    await ctx.db.insert("finalScores", { leagueId, gameweek, teamId, points: 0, fixtureCodes: [], storedAt: 0 });
    await ctx.db.insert("awards", { leagueId, month: "2026-10", teamId, points: 0, awardedAt: 0 });
    await ctx.db.insert("liveScores", {
      leagueId,
      gameweek,
      teamIds: [teamId],
      fixtureCodes: [],
      teams: { kind: "scored", scores: [] },
      vidiprinter: { kind: "read", lines: [], delays: [] },
    });
    await ctx.db.insert("leagueJobFailureEmails", { leagueId, job: "waiverRun", emailedAt: 0 });
    await ctx.db.insert("skippedLeagues", { leagueId, skippedAt: 0 });
    await ctx.db.insert("fixtureEdits", { leagueId, gameweek, fixtures: [], byes: [teamId], drawn: { fixtures: [], byes: [teamId] }, editedAt: 0 });
    await ctx.db.insert("pointsOverrides", { leagueId, gameweek, fixtureCode: A_FIXTURE, playerCode, points: 0, reason: WORDS, by: ADMIN, at: 0 });
    await ctx.db.insert("teamOverrides", { leagueId, gameweek, teamId, points: 0, reason: WORDS, by: ADMIN, at: 0 });
    await ctx.db.insert("lastLeagues", { email: ANN, leagueId });
    await ctx.db.insert("squadPlayers", { leagueId, teamId, playerCode });
    await ctx.db.insert("shortlistPlayers", { leagueId, teamId, playerCode });
    await ctx.db.insert("scouts", { leagueId, teamId, playerCode, sentAt: 0, dueAt: 0, state: "reported", report: { text: WORDS, writtenAt: 0 } });
    await ctx.db.insert("recaps", { leagueId, gameweek, state: "written", text: WORDS, writtenAt: 0, teamPoints: [{ teamId, points: 0 }] });
    await ctx.db.insert("waiverPlayers", { leagueId, playerCode: playerCode + 1, claimableFrom: 0 });
    await ctx.db.insert("waiverClaims", { leagueId, teamId, playerCode: playerCode + 1, dropCode: playerCode, rank: 0, by: ANN });
    await ctx.db.insert("tradeOffers", { leagueId, fromTeamId: teamId, toTeamId: teamId, gives: [playerCode], gets: [], by: ANN, madeAt: 0 });
    await ctx.db.insert("closedTradeOffers", { leagueId, fromTeamId: teamId, toTeamId: teamId, gives: [playerCode], gets: [], by: ANN, madeAt: 0, closedAt: 0, why: "withdrawn" });
    await ctx.db.insert("waiverOrders",{ leagueId, winners: [teamId], gameweek: null, ranAt: 0 });
    await ctx.db.insert("waiverStarts", { leagueId, teams: [teamId], gameweek: null });
    await ctx.db.insert("lineups", { leagueId, teamId, fromGameweek: gameweek, starters: [], bench: [] });
    await ctx.db.insert("savedPlans", { leagueId, teamId, name: "Press", slots: [] });
    await ctx.db.insert("teamGameweekStats", { leagueId, gameweek, teamId, fixtureCodes: [A_FIXTURE], stats: { goals_scored: 1 } });
    await ctx.db.insert("teamSeasonStats", { leagueId, teamId, stats: { goals_scored: 1 } });
    await ctx.db.insert("deadlineStars", { leagueId, gameweek, teamId, bench: [{ playerCode, stars: [] }] });
    await ctx.db.insert("awayGameweeks", { leagueId, gameweek, teamId });
    await ctx.db.insert("letters", { to: ANN, leagueId, at: 0, subject: WORDS, body: WORDS });
    await ctx.db.insert("drafts", { leagueId, started: { at: 0, teamIds: [teamId], rounds: 1, squad: HELD_FIRST_RULES.squad } });
    await ctx.db.insert("draftLists", { leagueId, teamId, queue: [playerCode], doNotDraft: [] });
    await ctx.db.insert("draftPicks", { leagueId, pick: 1, teamId, playerCode, at: 0, positions: ["CM"] });
  });
}

/** How many rows the league has in each table keyed to a league. */
export const rowsKeyedTo = (t: TestConvex, leagueId: Id<"leagues">) =>
  t.run(async (ctx) => {
    const counts: Record<string, number> = {};
    for (const table of tablesKeyedToLeague) {
      const rows = await ctx.db.query(table as TableNames).collect();
      counts[table] = rows.filter((row) => (row as { leagueId?: Id<"leagues"> }).leagueId === leagueId).length;
    }
    return counts;
  });
