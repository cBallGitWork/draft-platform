import { beforeEach, describe, expect, test } from "vitest";
import { ConvexError } from "convex/values";
import { api } from "../../../convex/_generated/api";
import { FIRST_PLATFORM_SETTINGS } from "../../../convex/admin/platformSettingDefaults";
import { RECORDED_SEASON } from "../../support/recorded/season.payloads";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { LONDON_ZONE } from "../../../convex/shared/moments";
import { deletes, leagueWithPeople } from "../../support/convex/leagueDeletion.harness";
import { changesTo, rowsToChange } from "../../support/convex/leagueMutations.harness";
import { COMMISSIONER, OUTSIDER, actingAs, type TestConvex, ANN } from "../../support/convex/leagues.harness";
import { fakeResend, signInDeployment } from "../../support/convex/signIn.harness";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { publicFunctions, everyJobRuns } from "../../support/convex/test.harness";
import { ANSWERS_NOTHING, GATES, GATE_REFUSALS, LET_IN, gates, notCalled } from "../../support/convex/publicGates.harness";

// Every public query, mutation and action names who it lets in, and a signed-out caller and a
// signed-in outsider are let in or refused as that gate says (SEC-6). It pins today's gates;
// leagueAccess.test.ts checks, besides, that the refused mutations change nothing.

/** Whoever calls: someone signed in, or the deployment itself when no one is. */
type Caller = Pick<TestConvex, "query" | "mutation" | "action">;

/** The code (a fixture's, a player's, a club's or a gameweek) and the search text and the position the
 *  calls name: whether such a thing exists or not, the call is past its gate. */
const SOME_CODE = 1;
const SOME_TEXT = "Saka";
const SOME_POSITION = "GK";
/** An invite link's token that no league made. */
const NO_SUCH_LINK = "no-such-link";

let t: TestConvex;
let calls: (caller: Caller) => Record<string, () => Promise<unknown>>;
beforeEach(async () => {
  t = await signInDeployment();
  fakeResend();
  const leagueId = await leagueWithPeople(t);
  const rows = await rowsToChange(t, leagueId);

  // Opening a letter needs one to ANN, and undoing a deletion a league being deleted.
  await (await actingAs(t, COMMISSIONER)).mutation(api.mail.mail.writeToLeague, { leagueId, subject: "Welcome", body: "Season starts soon." });
  await everyJobRuns(t);
  const annsLetter = await t.run((ctx) => ctx.db.query("letters").withIndex("by_to_and_at", (q) => q.eq("to", ANN)).first());
  if (!annsLetter) throw new Error(`writing to the league filed no letter to ${ANN}`);
  const beingDeleted = await leagueWithPeople(t, "A league being deleted");
  await deletes(t, COMMISSIONER, beingDeleted);
  // Dismissing a banner needs a version of the site's scoring.
  const versionId = await t.run((ctx) => holdSiteScoring(ctx, { scoring: FIRST_SCORING, kind: "patch", season: RECORDED_SEASON, number: 1, at: Date.now() }));
  // Marking feedback read and deleting it need a message.
  const feedbackId = await t.run((ctx) => ctx.db.insert("feedback", { from: ANN, at: Date.now(), message: "Love it" }));
  // Changing the Guide needs a section with an entry in it.
  const { sectionId, entryId } = await t.run(async (ctx) => {
    const sectionId = await ctx.db.insert("guideSections", { title: "Basics", order: 0 });
    return { sectionId, entryId: await ctx.db.insert("guideEntries", { sectionId, title: "Stars", order: 0 }) };
  });

  calls = (caller) => {
    const now = Date.now();
    return {
      ...changesTo({ admin: caller, ann: caller, commissioner: caller }, rows),
      "admin/feeds:feeds": () => caller.query(api.admin.feeds.feeds, {}),
      "admin/feeds:owed": () => caller.query(api.admin.feeds.owed, { now }),
      "admin/matchStatEdits:giveGoalBack": () => caller.mutation(api.admin.matchStatEdits.giveGoalBack, { fixtureCode: SOME_CODE, eventId: SOME_CODE }),
      "admin/matchStatEdits:makeOwnGoal": () =>
        caller.mutation(api.admin.matchStatEdits.makeOwnGoal, { fixtureCode: SOME_CODE, eventId: SOME_CODE, playerCode: SOME_CODE }),
      "admin/matchStatEdits:moveGoal": () =>
        caller.mutation(api.admin.matchStatEdits.moveGoal, { fixtureCode: SOME_CODE, eventId: SOME_CODE, playerCode: SOME_CODE }),
      "admin/matchStatEdits:saveStats": () =>
        caller.mutation(api.admin.matchStatEdits.saveStats, { fixtureCode: SOME_CODE, playerCode: SOME_CODE, figures: [{ stat: "minutes", value: 90 }] }),
      "admin/matchStatEdits:tickWinningGoal": () => caller.mutation(api.admin.matchStatEdits.tickWinningGoal, { fixtureCode: SOME_CODE, eventId: SOME_CODE }),
      "admin/matchStatReads:matchOf": () => caller.query(api.admin.matchStatReads.matchOf, { fixtureCode: SOME_CODE }),
      "admin/matchStatReads:playerStatsOf": () =>
        caller.query(api.admin.matchStatReads.playerStatsOf, { fixtureCode: SOME_CODE, playerCode: SOME_CODE }),
      "admin/matchStatReads:tabMarks": () => caller.query(api.admin.matchStatReads.tabMarks, {}),
      "admin/bookingLimits:limits": () => caller.query(api.admin.bookingLimits.limits, {}),
      "admin/bookingLimits:save": () => caller.mutation(api.admin.bookingLimits.save, { competition: PREMIER_LEAGUE, limits: [] }),
      "admin/platformSettings:save": () =>
        caller.mutation(api.admin.platformSettings.save, FIRST_PLATFORM_SETTINGS),
      "admin/platformSettings:settings": () => caller.query(api.admin.platformSettings.settings, {}),
      "admin/testLeague:bots": () => caller.query(api.admin.testLeague.bots, {}),
      "admin/testLeague:seed": () => caller.mutation(api.admin.testLeague.seed, {}),
      "admin/testMode:isOn": () => caller.query(api.admin.testMode.isOn, {}),
      "admin/testMode:setDeadline": () => caller.mutation(api.admin.testMode.setDeadline, { gameweek: 1, deadline: now }),
      "admin/testMode:leagues": () => caller.query(api.admin.testMode.leagues, {}),
      "admin/testMode:nextDeadline": () => caller.mutation(api.admin.testMode.nextDeadline, {}),
      "admin/testGameweek:fullTime": () => caller.mutation(api.admin.testGameweek.fullTime, {}),
      "admin/testGameweek:latest": () => caller.query(api.admin.testGameweek.latest, {}),
      "admin/testGameweek:play": () => caller.mutation(api.admin.testGameweek.play, {}),
      "auth:isAuthenticated": () => caller.query(api.auth.isAuthenticated, {}),
      "availability/availability:forAdmin": () => caller.query(api.availability.availability.forAdmin, { code: SOME_CODE }),
      "availability/availability:setByHand": () => caller.query(api.availability.availability.setByHand, {}),
      "availability/availability:set": () => caller.mutation(api.availability.availability.set, { code: SOME_CODE, availability: null }),
      "auth:signOut": () => caller.action(api.auth.signOut, {}),
      "balanceLab/balanceLabRun:run": () => caller.action(api.balanceLab.balanceLabRun.run, { draftSavedAt: now }),
      "draft/draftBoard:inMenu": () => caller.query(api.draft.draftBoard.inMenu, { leagueId }),
      "draft/draftBoard:ofLeague": () => caller.query(api.draft.draftBoard.ofLeague, { leagueId }),
      "draft/draftBoard:yourPickNow": () => caller.query(api.draft.draftBoard.yourPickNow, { leagueId }),
      "draft/draftReport:report": () => caller.query(api.draft.draftReport.report, { leagueId }),
      "draft/draftLists:mine": () => caller.query(api.draft.draftLists.mine, { leagueId }),
      "draft/draftCommissioner:panel": () => caller.query(api.draft.draftCommissioner.panel, { leagueId }),
      "draft/draftOrder:teamOrder": () => caller.query(api.draft.draftOrder.teamOrder, { leagueId }),
      "draft/draftPlayers:figures": () => caller.query(api.draft.draftPlayers.figures, { leagueId }),
      "draft/draftPlayers:greyedOnTheClock": () => caller.query(api.draft.draftPlayers.greyedOnTheClock, { leagueId }),
      "draft/draftPlayers:greyedOut": () => caller.query(api.draft.draftPlayers.greyedOut, { leagueId }),
      "draft/draftRanking:upload": () => caller.mutation(api.draft.draftRanking.upload, { file: "1001,1" }),
      "draft/draftRanking:view": () => caller.query(api.draft.draftRanking.view, {}),
      "draft/draftRanking:players": () => caller.query(api.draft.draftRanking.players, {}),
      "draft/draftStart:ofLeague": () => caller.query(api.draft.draftStart.ofLeague, { leagueId }),
      "draft/notDrafting:ofLeague": () => caller.query(api.draft.notDrafting.ofLeague, { leagueId }),
      "feedback/feedback:list": () => caller.query(api.feedback.feedback.list, {}),
      "feedback/feedback:markRead": () => caller.mutation(api.feedback.feedback.markRead, { feedbackId }),
      "feedback/feedback:remove": () => caller.mutation(api.feedback.feedback.remove, { feedbackId }),
      "feedback/feedback:send": () => caller.mutation(api.feedback.feedback.send, { message: "Love it" }),
      "football/clubs/clubKits:all": () => caller.query(api.football.clubs.clubKits.all, {}),
      "football/clubs/clubKits:set": () => caller.mutation(api.football.clubs.clubKits.set, { code: SOME_CODE, primary: "#000000", secondary: "#FFFFFF", pattern: "plain" }),
      "football/clubs/clubPage:ofClub": () => caller.query(api.football.clubs.clubPage.ofClub, { leagueId, clubCode: SOME_CODE }),
      "football/clubs/wholeNames:setNameByHand": () => caller.mutation(api.football.clubs.wholeNames.setNameByHand, { code: SOME_CODE, byHand: null }),
      "football/matches/matchScores:ofGameweek": () => caller.query(api.football.matches.matchScores.ofGameweek, { gameweek: SOME_CODE }),
      "football/competitionTable/rounds:firstKickoffs": () => caller.query(api.football.competitionTable.rounds.firstKickoffs, {}),
      "football/competitionTable/clubPointsOverrides:set": () => caller.mutation(api.football.competitionTable.clubPointsOverrides.set, { clubCode: SOME_CODE, points: null }),
      "football/competitionTable/standings:clubPoints": () => caller.query(api.football.competitionTable.standings.clubPoints, {}),
      "football/competitionTable/standings:ofSeason": () => caller.query(api.football.competitionTable.standings.ofSeason, {}),
      "gameweeks/leagueGameweeks:ofLeague": () => caller.query(api.gameweeks.leagueGameweeks.ofLeague, { leagueId }),
      "gameweeks/matchMoves:gameweekMatches": () => caller.query(api.gameweeks.matchMoves.gameweekMatches, { gameweek: 1 }),
      "gameweeks/matchMoves:log": () => caller.query(api.gameweeks.matchMoves.log, {}),
      "gameweeks/matchMoves:move": () => caller.mutation(api.gameweeks.matchMoves.move, { fixtureCode: SOME_CODE, gameweek: null }),
      "gameweeks/matchMoves:moveLocks": () => caller.query(api.gameweeks.matchMoves.moveLocks, { fixtureCode: SOME_CODE, gameweek: null }),
      "gameweeks/scoringStart:ofLeague": () => caller.query(api.gameweeks.scoringStart.ofLeague, { leagueId }),
      "guide/entryTexts:entryText": () => caller.query(api.guide.entryTexts.entryText, { entry: { entryId } }),
      "guide/guide:addEntry": () => caller.mutation(api.guide.guide.addEntry, { sectionId, title: "Runs", text: "A run is…" }),
      "guide/guide:addSection": () => caller.mutation(api.guide.guide.addSection, { title: "Tactics" }),
      "guide/guide:editEntry": () => caller.mutation(api.guide.guide.editEntry, { entryId, title: "Stars", text: "A star is…" }),
      "guide/guide:editFormationEntry": () => caller.mutation(api.guide.guide.editFormationEntry, { formation: { kind: "preset", name: "4-4-2" }, text: "Two banks of four." }),
      "guide/guide:formationDescriptions": () => caller.query(api.guide.guide.formationDescriptions, {}),
      "guide/guide:moveFormationEntry": () => caller.mutation(api.guide.guide.moveFormationEntry, { formation: { kind: "preset", name: "4-4-2" }, place: 0 }),
      "guide/guide:moveFormationBlock": () => caller.mutation(api.guide.guide.moveFormationBlock, { kind: "preset", place: 0 }),
      "guide/guide:list": () => caller.query(api.guide.guide.list, {}),
      "guide/guideSearch:search": () => caller.query(api.guide.guideSearch.search, { term: "prov" }),
      "guide/guide:moveEntry": () => caller.mutation(api.guide.guide.moveEntry, { entryId, sectionId, place: 0 }),
      "guide/guide:moveSection": () => caller.mutation(api.guide.guide.moveSection, { sectionId, place: 0 }),
      "guide/guide:removeEntry": () => caller.mutation(api.guide.guide.removeEntry, { entryId }),
      "guide/guide:removeSection": () => caller.mutation(api.guide.guide.removeSection, { sectionId }),
      "guide/guide:renameSection": () => caller.mutation(api.guide.guide.renameSection, { sectionId, title: "Basics" }),
      "home/calendar:ofMonth": () => caller.query(api.home.calendar.ofMonth, { leagueId, year: 2026, month: 10 }),
      "home/homeClock:clockOf": () => caller.query(api.home.homeClock.clockOf, { leagueId, hour: now }),
      "home/leagueHome:flaggedStarters": () => caller.query(api.home.leagueHome.flaggedStarters, { leagueId, gameweek: 1 }),
      "home/leagueHome:matchdayOf": () => caller.query(api.home.leagueHome.matchdayOf, { leagueId, gameweek: 1, fixtureCodes: [] }),
      "home/leagueHome:ofLeague": () => caller.query(api.home.leagueHome.ofLeague, { leagueId, gameweek: null }),
      "home/leagueNews:ofLeague": () => caller.query(api.home.leagueNews.ofLeague, { leagueId, before: null, teamId: null, kind: null }),
      "home/recaps:ofGameweek": () => caller.query(api.home.recaps.ofGameweek, { leagueId, gameweek: 1 }),
      "home/runLeague:jobs": () => caller.query(api.home.runLeague.jobs, { leagueId, gameweek: 1 }),
      "joining/endedInvite:mine": () => caller.query(api.joining.endedInvite.mine, { now }),
      "joining/inviteLink:signInToJoin": () => caller.action(api.joining.inviteLink.signInToJoin, { token: NO_SUCH_LINK, email: OUTSIDER }),
      "joining/invitesPage:page": () => caller.query(api.joining.invitesPage.page, { leagueId }),
      "joining/joinRequests:ask": () => caller.mutation(api.joining.joinRequests.ask, { token: NO_SUCH_LINK }),
      "joining/joinRequests:joinPage": () => caller.query(api.joining.joinRequests.joinPage, { token: NO_SUCH_LINK }),
      "joining/joinRequests:waitingMine": () => caller.query(api.joining.joinRequests.waitingMine, {}),
      "joining/joinRequests:ownTeamRoom": () => caller.query(api.joining.joinRequests.ownTeamRoom, { leagueId }),
      "leagues/leagueDeletion:undo": () => caller.mutation(api.leagues.leagueDeletion.undo, { leagueId: beingDeleted }),
      "leagues/leagues:create": () =>
        caller.mutation(api.leagues.leagues.create, { name: "Another league", maxTeams: 4, commissionerEmail: COMMISSIONER }),
      "lineup/lineupDue:isDue": () => caller.query(api.lineup.lineupDue.isDue, { leagueId }),
      "lineup/roleSeason:inArea": () => caller.query(api.lineup.roleSeason.inArea, { leagueId, playerCode: SOME_CODE, area: "goalkeeper" }),
      "lineup/roleCard:forSlot": () =>
        caller.query(api.lineup.roleCard.forSlot, { leagueId, playerCode: SOME_CODE, cell: { area: "goalkeeper", lane: "centre" }, formation: [], hour: now }),
      "lineup/autoTeam:ofMyTeam": () => caller.query(api.lineup.autoTeam.ofMyTeam, { leagueId }),
      "leagues/teamSettings:ofTeam": () => caller.query(api.leagues.teamSettings.ofTeam, { leagueId, teamId: rows.annsTeam._id }),
      "leagues/teamSettings:ofMyTeam": () => caller.query(api.leagues.teamSettings.ofMyTeam, { leagueId }),
      "leagues/leagueRunners:runners": () => caller.query(api.leagues.leagueRunners.runners, { leagueId }),
      "lineup/savedPlans:mine": () => caller.query(api.lineup.savedPlans.mine, { leagueId }),
      "lineup/tactics:ofMyTeam":() => caller.query(api.lineup.tactics.ofMyTeam, { leagueId, hour: now }),
      "mail/mail:latest": () => caller.query(api.mail.mail.latest, { leagueId }),
      "mail/mail:letters": () => caller.query(api.mail.mail.letters, {}),
      "mail/mail:open": () => caller.mutation(api.mail.mail.open, { letterId: annsLetter._id }),
      "mail/mail:unreadCount": () => caller.query(api.mail.mail.unreadCount, {}),
      "match/abandonedMatches:mark": () => caller.mutation(api.match.abandonedMatches.mark, { fixtureCode: SOME_CODE }),
      "match/abandonedMatches:unmark": () => caller.mutation(api.match.abandonedMatches.unmark, { fixtureCode: SOME_CODE }),
      "match/matchPage:ofMatch": () => caller.query(api.match.matchPage.ofMatch, { leagueId, fixtureCode: SOME_CODE }),
      "matchup/lastGameweek:ofPlayer": () => caller.query(api.matchup.lastGameweek.ofPlayer, { leagueId, playerCode: SOME_CODE }),
      "matchup/matchup:ofTeam": () => caller.query(api.matchup.matchup.ofTeam, { leagueId, gameweek: null }),
      "matchup/matchupGameweek:gameweeksOf": () => caller.query(api.matchup.matchupGameweek.gameweeksOf, { leagueId }),
      "playerCard/playerCard:card": () => caller.query(api.playerCard.playerCard.card, { leagueId, playerCode: SOME_CODE, now }),
      "stats/dubiousGoals:ruledGoalsOf": () => caller.query(api.stats.dubiousGoals.ruledGoalsOf, { leagueId, playerCode: SOME_CODE, fixtureCode: SOME_CODE }),
      "playerCard/positionRank:atPosition": () => caller.query(api.playerCard.positionRank.atPosition, { leagueId, playerCode: SOME_CODE, position: "CB" }),
      "positions/playerLines:setLine": () => caller.mutation(api.positions.playerLines.setLine, { code: SOME_CODE, line: "DEF" }),
      "positions/playerPositions:approveClub": () => caller.mutation(api.positions.playerPositions.approveClub, { clubCode: SOME_CODE }),
      "positions/playerPositions:approvePlayer": () => caller.mutation(api.positions.playerPositions.approvePlayer, { code: SOME_CODE }),
      "positions/playerPositions:find": () => caller.query(api.positions.playerPositions.find, { text: SOME_TEXT }),
      "positions/playerPositions:ofPlayer": () => caller.query(api.positions.playerPositions.ofPlayer, { code: SOME_CODE }),
      "positions/playerPositions:queue": () => caller.query(api.positions.playerPositions.queue, {}),
      "positions/playerPositions:removePosition": () =>
        caller.mutation(api.positions.playerPositions.removePosition, { code: SOME_CODE, position: SOME_POSITION }),
      "positions/playerPositions:setPosition": () =>
        caller.mutation(api.positions.playerPositions.setPosition, { code: SOME_CODE, position: SOME_POSITION }),
      "positions/unplacedAreas:setUnplacedArea": () => caller.mutation(api.positions.unplacedAreas.setUnplacedArea, { code: SOME_CODE, area: "defence" }),
      "release/serverTime:now": () => caller.mutation(api.release.serverTime.now, {}),
      "release/version:current": () => caller.query(api.release.version.current, {}),
      "positions/positionSettings:setApproveMode": () => caller.mutation(api.positions.positionSettings.setApproveMode, { approveMode: "proposals" }),
      "positions/positionSettings:setChangeThresholds": () =>
        caller.mutation(api.positions.positionSettings.setChangeThresholds, { flagAfter: 3, removeAfter: 6 }),
      "rules/leagueSettings:settings": () => caller.query(api.rules.leagueSettings.settings, { leagueId }),
      "scoring/patchNotes:banner": () => caller.query(api.scoring.patchNotes.banner, { now }),
      "scoring/patchNotes:dismissBanner": () => caller.mutation(api.scoring.patchNotes.dismissBanner, { versionId }),
      "scoring/patchNotes:notes": () => caller.query(api.scoring.patchNotes.notes, {}),
      "scoring/siteScoring:announce": () => caller.mutation(api.scoring.siteScoring.announce, { draftSavedAt: now, takesEffectAt: now }),
      "scoring/siteScoring:fix": () => caller.mutation(api.scoring.siteScoring.fix, { scoring: FIRST_SCORING, revision: null }),
      "scoring/siteScoring:saveDraft": () =>
        caller.mutation(api.scoring.siteScoring.saveDraft, { scoring: FIRST_SCORING, revision: null, draftSavedAt: null }),
      "scoring/siteScoring:view": () => caller.query(api.scoring.siteScoring.view, { now }),
      "scoring/siteScoring:withdraw": () => caller.mutation(api.scoring.siteScoring.withdraw, { versionId }),
      "scouting/besideList:clubs": () => caller.query(api.scouting.besideList.clubs, { leagueId, hour: now }),
      "scouting/besideList:flagged": () => caller.query(api.scouting.besideList.flagged, { leagueId }),
      "scouting/clubSquad:ofClub": () => caller.query(api.scouting.clubSquad.ofClub, { leagueId, clubCode: SOME_CODE }),
      "scouting/compare:players": () => caller.query(api.scouting.compare.players, { leagueId, codes: [SOME_CODE], stat: null }),
      "scouting/per90:areaOf": () => caller.query(api.scouting.per90.areaOf, { leagueId, playerCode: SOME_CODE }),
      "scouting/per90:everyone": () => caller.query(api.scouting.per90.everyone, { leagueId, stat: null, period: "season" }),
      "scouting/playersList:list": () => caller.query(api.scouting.playersList.list, { leagueId, clubCode: null, stat: null }),
      "scouting/scouts:mine": () => caller.query(api.scouting.scouts.mine, { leagueId }),
      "scouting/scouts:onPlayer": () => caller.query(api.scouting.scouts.onPlayer, { leagueId, playerCode: SOME_CODE }),
      "scouting/shortlist:mine": () => caller.query(api.scouting.shortlist.mine, { leagueId }),
      "scouting/statRace:teams": () => caller.query(api.scouting.statRace.teams, { leagueId, stat: "goals_scored", descending: true }),
      "scouting/yourPlayer:at": () => caller.query(api.scouting.yourPlayer.at, { leagueId, playerCode: SOME_CODE, now }),
      "signIn/account:signedInAs": () => caller.query(api.signIn.account.signedInAs, {}),
      "signIn/displayName:change": () => caller.mutation(api.signIn.displayName.change, { name: "Gaffer" }),
      "signIn/emailChange:ask": () => caller.action(api.signIn.emailChange.ask, { email: OUTSIDER }),
      "signIn/emailChange:confirm": () => caller.mutation(api.signIn.emailChange.confirm, { token: "no-such-link" }),
      "signIn/emailSwitches:switchEmail": () => caller.mutation(api.signIn.emailSwitches.switchEmail, { kind: "onTheClock", on: false }),
      "signIn/signInLinks:ask": () => caller.action(api.signIn.signInLinks.ask, { email: OUTSIDER }),
      "signIn/timeZone:recordZone": () => caller.mutation(api.signIn.timeZone.recordZone, { zone: LONDON_ZONE }),
      "squads/otherSquad:ofTeam": () => caller.query(api.squads.otherSquad.ofTeam, { leagueId, teamId: rows.otherTeam._id }),
      "squads/squads:findPlayers": () => caller.query(api.squads.squads.findPlayers, { leagueId, text: SOME_TEXT }),
      "squads/squads:squads": () => caller.query(api.squads.squads.squads, { leagueId }),
      "squads/teamSquad:ofMyTeam": () => caller.query(api.squads.teamSquad.ofMyTeam, { leagueId, hour: now }),
      "squads/teamTransactions:ofMyTeam": () => caller.query(api.squads.teamTransactions.ofMyTeam, { leagueId }),
      "stars/playerStars:ofPlayer": () => caller.query(api.stars.playerStars.ofPlayer, { leagueId, playerCode: SOME_CODE }),
      "stats/dubiousGoals:settle": () => caller.mutation(api.stats.dubiousGoals.settle, { fixtureCode: SOME_CODE, eventId: 1, assisterId: null }),
      "stats/dubiousGoals:waiting": () => caller.query(api.stats.dubiousGoals.waiting, {}),
      "stats/dubiousGoals:waitingCount": () => caller.query(api.stats.dubiousGoals.waitingCount, {}),
      "table/awards:ofMyTeam": () => caller.query(api.table.awards.ofMyTeam, { leagueId }),
      "table/leagueTable:ofLeague": () => caller.query(api.table.leagueTable.ofLeague, { leagueId }),
      "table/teamFixtures:ofMyTeam": () => caller.query(api.table.teamFixtures.ofMyTeam, { leagueId }),
      "trades/finishedTrades:ofLeague": () => caller.query(api.trades.finishedTrades.ofLeague, { leagueId, season: RECORDED_SEASON }),
      "trades/letterOffer:offer": () => caller.query(api.trades.letterOffer.offer, { letterId: annsLetter._id }),
      "trades/reviewScreen:inLeague": () => caller.query(api.trades.reviewScreen.inLeague, { leagueId }),
      "trades/reviewScreen:toReview": () => caller.query(api.trades.reviewScreen.toReview, { leagueId }),
      "trades/squadFigures:ofTeam": () => caller.query(api.trades.squadFigures.ofTeam, { leagueId, teamId: rows.otherTeam._id }),
      "trades/tradeScreen:ofMyTeam": () => caller.query(api.trades.tradeScreen.ofMyTeam, { leagueId, hour: now }),
      "trades/tradeScreen:offerClosed": () => caller.query(api.trades.tradeScreen.offerClosed, { leagueId, offerId: rows.offerId }),
      "trades/tradeSquads:ofTicks": () => caller.query(api.trades.tradeSquads.ofTicks, { leagueId, toTeamId: rows.otherTeam._id, gives: [], gets: [] }),
      "waivers/waiverClaims:countMine": () => caller.query(api.waivers.waiverClaims.countMine, { leagueId }),
      "waivers/waiverClaims:pending": () => caller.query(api.waivers.waiverClaims.pending, { leagueId }),
      "waivers/waiverClock:clockOf": () => caller.query(api.waivers.waiverClock.clockOf, { leagueId, hour: now }),
      "waivers/waiverOrder:ofLeague": () => caller.query(api.waivers.waiverOrder.ofLeague, { leagueId, hour: now }),
      "waivers/waivers:cardActionOn": () => caller.query(api.waivers.waivers.cardActionOn, { leagueId, playerCode: SOME_CODE }),
      "waivers/waivers:stateOf": () => caller.query(api.waivers.waivers.stateOf, { leagueId, playerCode: SOME_CODE }),
      // Last: it signs the caller out for good, so every call after it would be refused.
      "signIn/deleteAccount:deleteAccount": () => caller.mutation(api.signIn.deleteAccount.deleteAccount, {}),
    };
  };
});

const isNothing = (answer: unknown) =>
  answer === null || answer === 0 || answer === false || (Array.isArray(answer) && answer.length === 0);

/** What the call got: the gate's refusal, nothing, or let in. */
async function outcomeOf(call: () => Promise<unknown>): Promise<string> {
  try {
    return isNothing(await call()) ? ANSWERS_NOTHING : LET_IN;
  } catch (error) {
    if (!(error instanceof ConvexError)) throw error;
    return GATE_REFUSALS.has(error.data as string) ? (error.data as string) : LET_IN;
  }
}

/** Whether `got` is what the gate said: let in is met by being answered with nothing too. */
const meets = (expected: string, got: string) =>
  got === expected || (expected === LET_IN && got === ANSWERS_NOTHING);

/** The calls that `caller` got other than their gate says, as [name, what it got]. */
async function offGate(caller: Caller, who: "signedOut" | "outsider"): Promise<[string, string][]> {
  const off: [string, string][] = [];
  for (const [name, call] of Object.entries(calls(caller))) {
    const got = await outcomeOf(call);
    if (!meets(GATES[gates[name]][who], got)) off.push([name, got]);
  }
  return off;
}

describe("a public function", () => {
  test("lets in or refuses a signed-out caller as its gate says", async () => {
    expect(await offGate(t, "signedOut")).toEqual([]);
  });

  test("lets in or refuses someone signed in with no part in the league as its gate says", async () => {
    expect(await offGate(await actingAs(t, OUTSIDER), "outsider")).toEqual([]);
  });

  test("every one names its gate and is called: one added later fails here until it is given its row", async () => {
    const names = [...(await publicFunctions()).keys()].sort();
    expect(Object.keys(gates).sort()).toEqual(names.filter((name) => !(name in notCalled)));
    expect(Object.keys(calls(t)).sort()).toEqual(Object.keys(gates).sort());
  });
});
