import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { previewHome } from "../../../src/home/preview";
import { previewMail } from "../../../src/mail/preview";
import { previewMyTeam } from "../../../src/myTeam/preview";
import { previewFirstLineup, previewFlagOf, previewStarterIds, previewTactics } from "../../../src/myTeam/tactics/preview";
import { firstRunsAt } from "../../../convex/shared/runsAhead";
import { DAY_MS } from "../../../convex/shared/time";
import { previewBeside, previewClubSquad } from "../../../src/app/previewScoutingBeside";
import { previewMatchPage } from "../../../src/app/previewFinishedMatch";
import { previewPatches } from "../../../src/patches/preview";
import { previewClubMatch, previewCompetition } from "../../../src/competition/preview";
import { previewSeasonOf } from "../../../src/playerCard/preview";
import { previewPlayers, previewScouting } from "../../../src/scouting/preview";
import { previewTable } from "../../../src/table/preview";
import { previewClubs, previewGameweek, previewTeamNames, proLeague } from "../../../src/shared/preview";
import { previewIdOf } from "../../../src/shared/previewDraw";
import { previewSquads } from "../../../src/squads/preview";
import { previewOfferToYou, previewTrades } from "../../../src/trades/preview";

// The preview tells one story (#4176): its trade offers, their deadline and Mail's Needs you agree
// across Trades, Mail, My team and League home (#4241). The trade buttons change the offers for the
// visit, so the test that presses one runs last.

const { leagueId } = proLeague;
const [MINE] = previewTeamNames;
const now = Date.now();
const trades = () => renderHook(() => previewTrades.useTrades(leagueId)!).result.current;
const letters = () => renderHook(() => previewMail.useLetters(leagueId)!.letters).result.current;
const offerLetter = () => letters().find(({ link }) => link !== null && "offer" in link && link.offer === previewOfferToYou.offerId)!;
const openOffers = () => trades().offers.filter(({ reviewEndsAt }) => reviewEndsAt === null);

it("spec/08 Trades (an unanswered offer shuts when the next deadline comes, S20.2): closes each open offer at My team's deadline, in Mail and on Trades alike", () => {
  const tactics = renderHook(() => previewTactics.useTactics(leagueId, now)!).result.current;
  if (!("deadline" in tactics)) throw new Error("the preview's season is over");
  const { gameweek, deadline } = tactics;
  const home = previewHome.useLeagueHome(leagueId, now)!;

  expect(openOffers().length).toBeGreaterThan(0);
  for (const { closes } of openOffers()) expect(closes).toEqual({ gameweek, at: deadline });
  expect(home.nextDeadline).toEqual({ gameweek, deadline });
  expect(previewMail.useOffer(offerLetter().letterId)?.closes).toEqual({ gameweek, at: deadline });
  // The letter is dated as the offer was made.
  expect(offerLetter().at).toBe(previewOfferToYou.madeAt);
});

it("S08.29: never shows a man the rival offers the manager in another trade under review, nor a deal both closed and open", () => {
  const { offers, closed } = trades();
  const reviewed = renderHook(() => previewTrades.useReviews(leagueId)!).result.current.flatMap(({ gives, gets }) => [...gives, ...gets].map(({ playerId }) => playerId));
  const deal = ({ fromTeamId, toTeamId, gives, gets }: (typeof offers)[number] | (typeof closed)[number]) =>
    JSON.stringify([fromTeamId, toTeamId, gives.map(({ playerId }) => playerId), gets.map(({ playerId }) => playerId)]);

  for (const { gives, gets } of offers) for (const { playerId } of [...gives, ...gets]) expect(reviewed).not.toContain(playerId);
  const open = new Set(offers.map(deal));
  for (const each of closed) expect(open.has(deal(each))).toBe(false);
});

it("S12.5: keeps one squad on My team's Squad tab, Tactics and Squads, holding every man Signings has him take on and none he let go (#4242)", () => {
  const signings = previewMyTeam.useTeamTransactions(leagueId)!.transactions;
  const taken = signings.flatMap((move) => (move.kind === "traded" ? move.in.players : move.kind === "movedOut" || move.kind === "dropped" ? [] : [move])).map(({ playerId }) => playerId);
  const letGo = signings.flatMap((move) => (move.kind === "traded" ? move.out.players : move.kind === "movedOut" || move.kind === "dropped" ? [move] : "dropped" in move && move.dropped !== null ? [move.dropped] : [])).map(({ playerId }) => playerId);
  const squadTab = previewMyTeam.useTeamSquad(leagueId)!.players.map(({ playerId }) => playerId).toSorted();
  const tactics = renderHook(() => previewTactics.useTactics(leagueId, now)!).result.current;
  if (!("squad" in tactics)) throw new Error("the preview's season is over");
  const squads = previewSquads.useTeamPlayers(leagueId, previewIdOf(MINE))!.map(({ playerId }) => playerId).toSorted();

  expect(tactics.squad.map(({ playerId }) => playerId).toSorted()).toEqual(squadTab);
  expect(squads).toEqual(squadTab);
  expect(taken.length).toBeGreaterThan(0);
  for (const code of taken) expect(squadTab).toContain(code);
  for (const code of letGo) expect(squadTab).not.toContain(code);
  // No other team on Squads holds one of his men.
  const others = previewSquads.useSquads(leagueId)!.filter(({ teamName }) => teamName !== MINE);
  for (const { players } of others) for (const { playerId } of players) expect(squadTab).not.toContain(playerId);
  // And none with a manager is left short for it.
  for (const { teamName, managerName, warnings } of others) if (managerName !== null) expect(warnings, teamName).toEqual([]);
});

it("S12.5: names each man Signings moves as Scouting and News do, one Martínez, and News tells his team's moves as Signings does (#4242)", () => {
  const signings = previewMyTeam.useTeamTransactions(leagueId)!;
  for (const { playerId, name, club } of signings.players) {
    const inScouting = previewPlayers.filter((man) => man.name === name);
    if (inScouting.length > 0) expect(inScouting.map((man) => [man.playerId, man.club.shortName])).toEqual([[playerId, club.shortName]]);
  }

  const news = previewHome.useLeagueNews(leagueId, { before: null, teamId: previewIdOf(MINE), kind: null })!.moves;
  for (const move of signings.transactions) {
    const told = news.find((each) => each.at === move.at);
    if (move.kind === "traded") {
      // A trade of picks alone is older than News' pages.
      if (move.out.players.length === 0) continue;
      if (told?.kind !== "tradeMade") throw new Error("News leaves out a trade Signings lists");
      expect(told.gives.players.map(({ playerId }) => playerId)).toEqual(move.out.players.map(({ playerId }) => playerId));
      expect(told.gets.players.map(({ playerId }) => playerId)).toEqual(move.in.players.map(({ playerId }) => playerId));
      continue;
    }
    expect(told, `${move.kind} ${move.playerName}`).toBeDefined();
    if (told?.kind === "tradeMade") throw new Error("a signing is told as a trade");
    expect([told?.joined?.playerId, told?.left?.playerId]).toContain(move.playerId);
  }
  // League home's squad moves never have him take on a man he already holds.
  const squad = previewMyTeam.useTeamSquad(leagueId)!.players.map(({ name }) => name);
  const home = previewHome.useLeagueHome(leagueId, now)!;
  for (const move of home.squadMoves) if (move.kind === "playerAssigned" && move.teamName === MINE) expect(squad).not.toContain(move.playerName);
});

it("S12.10, S12.24: settles the bids at one time with one count on League home's strip, the Transactions tab and the Calendar (#4242)", () => {
  const { yours } = previewHome.useLeagueHome(leagueId, now)!;
  const bids = previewMyTeam.usePendingClaims(leagueId)!;
  const runs = previewMyTeam.useWaivers(leagueId)!.runs.map(({ at }) => at);
  const firstRun = Math.min(...bids.map(({ run }) => run!.at));

  expect(yours!.claims).toBe(bids.filter(({ yours: mine }) => mine).length);
  expect(firstRunsAt({ runs: yours!.waiverRuns, laterRuns: yours!.laterWaiverRuns, gameweeks: yours!.deadlines, ...yours!.runState }, now)(-Infinity)?.at).toBe(firstRun);
  for (const at of runs) {
    const day = new Date(at);
    const months = [0, 1].map((ahead) => ({ year: day.getUTCFullYear(), month: day.getUTCMonth() + 1 + ahead }));
    const calendar = months.flatMap((month) => previewHome.useCalendarMonth(leagueId, month)!);
    expect(calendar).toContainEqual({ kind: "waiverRun", at });
  }
});

it("S16.3: counts the offer waiting on him in Needs you, in Mail, on League home and on My team", () => {
  expect(offerLetter().needsYou).toBe(true);
  for (const latest of [renderHook(() => previewHome.useLatestMail(leagueId)!).result.current, renderHook(() => previewMyTeam.useLatestMail(leagueId)!).result.current])
    expect(latest.needsYou.map(({ letterId }) => letterId)).toContain(offerLetter().letterId);
});

// The preview's player figures add up (#4244): one season per man, from his card's matches.
const SCOUTING_LIST = previewBeside.usePlayersList(leagueId, { availability: "all", position: null, clubId: null }, { by: "points", descending: true }, null, "season")!.players;
const listed = (code: number) => SCOUTING_LIST.find((row) => row.playerId === code)!;
const manNamed = (name: string) => previewPlayers.find((man) => man.name === name)!;

it("S12.2: gives a man the same season points on his card, on Scouting, on his club's Squad tab and on My team's Squad tab", () => {
  for (const name of ["Semenyo", "Eze", "Van Dijk", "Guimarães", "Saka", "Salah"]) {
    const { playerId, club } = manNamed(name);
    const card = previewSeasonOf(playerId).seasonPoints;
    expect(listed(playerId).seasonPoints, name).toBe(card);
    expect(previewClubSquad(leagueId, club.clubId)!.players.find((man) => man.playerId === playerId)!.seasonPoints, name).toBe(card);
    const mine = previewMyTeam.useTeamSquad(leagueId)!.players.find((man) => man.playerId === playerId);
    if (mine !== undefined) expect(mine.seasonPoints, name).toBe(card);
  }
});

it("S12.2: prices the role card's matches as his card does, with none to come: no GW9 result before Van Dijk or Guimarães kick off", () => {
  const formation = previewFirstLineup.starters.map(({ area, lane }) => ({ area, lane }));
  for (const { playerId, area, lane } of previewFirstLineup.starters) {
    const card = renderHook(() => previewMyTeam.useRoleCard(leagueId, playerId, { area, lane }, formation, now)!).result.current;
    const { matches } = previewSeasonOf(playerId);
    expect(card.matches.map(({ gameweek }) => gameweek)).toEqual(matches.slice(0, card.matches.length).map(({ gameweek }) => gameweek));
    // His base points, as his card prices the match before any override.
    for (const [index, { gameweek, base }] of card.matches.entries()) expect(base, `${playerId} in GW${gameweek}`).toBe(matches[index]!.points[0]!.total);
  }
  for (const name of ["Van Dijk", "Guimarães"]) {
    const { playerId, club } = manNamed(name);
    expect(previewClubMatch(previewGameweek, club.clubId)!.score?.state).toBe("upcoming");
    expect(previewSeasonOf(playerId).matches.map(({ gameweek }) => gameweek)).not.toContain(previewGameweek);
  }
});

it("S12.2: adds up Scouting's totals from his matches: his goals on target, never more minutes than his club has played", () => {
  for (const man of previewPlayers) {
    const { matches } = previewSeasonOf(man.playerId);
    const { figures } = listed(man.playerId);
    const played = Array.from({ length: previewGameweek }, (_, index) => previewClubMatch(index + 1, man.club.clubId)).filter((match) => match?.score !== null && match?.score.state !== "upcoming");
    expect(figures.minutes, man.name).toBe(matches.reduce((sum, { minutes }) => sum + (minutes ?? 0), 0));
    expect(figures.minutes, man.name).toBeLessThanOrEqual(played.reduce((sum, match) => sum + (match!.score!.minutes ?? 0), 0));
    expect(figures.shotsOnTarget, man.name).toBeGreaterThanOrEqual(figures.goals);
  }
});

it("S12.2, S05.57: never has a man out and playing, No game with a match, due back on a date gone by, or two injuries", () => {
  const tactics = renderHook(() => previewTactics.useTactics(leagueId, now)!).result.current;
  if (!("squad" in tactics)) throw new Error("the preview's season is over");
  for (const man of tactics.squad) {
    const club = previewClubs.find(({ shortName }) => shortName === man.clubShortName)!;
    if (man.noGame) expect(previewClubMatch(tactics.gameweek, club.clubId), man.name).toBeUndefined();
    const back = /Expected back (\d+ \w+)/.exec(man.availabilityReason ?? "")?.[1];
    if (back === undefined) continue;
    // "Expected back 22 Nov" names no year: the next 22 Nov to come, which is never more than a season off.
    const thisYear = Date.parse(`${back} ${new Date(now).getUTCFullYear()}`);
    const nextOne = thisYear > now - DAY_MS ? thisYear : Date.parse(`${back} ${new Date(now).getUTCFullYear() + 1}`);
    expect(nextOne - now, man.name).toBeLessThan(60 * DAY_MS);
  }
  for (const man of previewPlayers) if (previewFlagOf(man.playerId).availability === "out") expect(previewSeasonOf(man.playerId).matches, man.name).toEqual([]);
  // Mail's doubt letters give the reason his chip does.
  for (const name of ["Saka", "Saliba"]) {
    const letter = letters().find(({ subject }) => subject.includes(`${name} is`))!;
    const flag = previewFlagOf(manNamed(name).playerId);
    expect(letter.subject).toContain(`${flag.availability}: ${flag.availabilityReason}`);
  }
});

it("spec/19 The stat race (it counts only what counted, a team's starters): adds up his own team's starters' finished matches", () => {
  const race = renderHook(() => previewBeside.useStatRace(leagueId, "goals_scored")!).result.current;
  const mine = race.teams.find(({ name }) => name === MINE)!;
  const finished = previewStarterIds.flatMap((code) => previewSeasonOf(code).matches.filter(({ provisional }) => !provisional));
  for (const stat of ["goals_scored", "assists", "red_cards", "own_goals"]) expect(mine.stats[stat], stat).toBe(finished.reduce((sum, { stats }) => sum + (stats?.[stat] ?? 0), 0));
  expect(mine.stats.goals_scored).toBeGreaterThan(0);
  // A team's season of starters: a red card or an own goal is rare.
  for (const { name, stats } of race.teams) for (const stat of ["red_cards", "own_goals"]) expect(stats[stat], `${name} ${stat}`).toBeLessThanOrEqual(3);
});

it("S18.2: plays the Premier League table to the preview's results: each club's wins, draws and losses its games played, its goals its matches'", () => {
  const { rows } = previewCompetition.useStandings()!;
  for (const row of rows) {
    const scored = Array.from({ length: previewGameweek }, (_, index) => previewClubMatch(index + 1, row.club.clubId)).filter((match) => match?.score != null && match.score.homeGoals !== null);
    expect(row.won + row.drawn + row.lost, row.club.name).toBe(row.played);
    expect(row.played, row.club.name).toBe(scored.length);
    expect(row.goalsFor, row.club.name).toBe(scored.reduce((sum, match) => sum + (match!.home.clubId === row.club.clubId ? match!.score!.homeGoals! : match!.score!.awayGoals!), 0));
    expect(row.points).toBe(row.won * 3 + row.drawn);
  }
  expect(rows.reduce((sum, { goalsFor }) => sum + goalsFor, 0)).toBe(rows.reduce((sum, { goalsAgainst }) => sum + goalsAgainst, 0));
  // And the league's own table: each team's wins, draws and losses its games played.
  for (const row of previewTable.useLeagueTable(leagueId)!.table) expect(row.won + row.drawn + row.lost, row.teamName).toBe(row.played);
});

// One finished match in full, and only what a manager sees (#4245).
const atFullTime = previewCompetition.useGameweekMatches(previewGameweek)!.find(({ score }) => score?.state === "fullTime")!;
const finishedPage = () => previewMatchPage(leagueId, now, atFullTime.fixtureId)!;

it("S10.6, S10.7, S10.9: tells the gameweek's finished match in full, both sheets, its scorers and marks its men's cards' goals, its team stats its men's", () => {
  const page = finishedPage();
  const sides = [["home", atFullTime.home,atFullTime.score!.homeGoals!], ["away", atFullTime.away,atFullTime.score!.awayGoals!]] as const;
  for (const [side, club, goals] of sides) {
    const men = page.men.filter((man) => man.side === side);
    expect(men.filter(({ started }) => started).length, club.name).toBe(11);
    for (const man of men) if (man.started) expect(man.formationPlace, man.name).not.toBeNull();
    expect(page.scorers[side].length, club.name).toBe(goals);
    expect(men.reduce((sum, { marks }) => sum + marks.goals, 0), club.name).toBe(goals);
    for (const man of men) expect(page.scorers[side].filter(({ name }) => name === man.name).length, man.name).toBe(man.marks.goals);
    const stats = page.teamStats![side];
    expect(stats.yellowCards).toBe(men.reduce((sum, { marks }) => sum + marks.yellowCards, 0));
    expect(stats.shotsOnTarget!).toBeGreaterThanOrEqual(goals);
  }
  // Each of Scouting's men at the two clubs who played is on its sheet as his card has him.
  const carded = previewPlayers.filter(({ club }) => [atFullTime.home.clubId, atFullTime.away.clubId].includes(club.clubId));
  expect(carded.some(({ playerId }) => previewSeasonOf(playerId).pointsIn(previewGameweek) !== null)).toBe(true);
  for (const { playerId: code, name } of carded) {
    const card = previewSeasonOf(code).matches.find(({ gameweek }) => gameweek === previewGameweek);
    const man = page.men.find(({ playerId }) => playerId === code);
    if (card === undefined) {
      expect(man?.played ?? false, name).toBe(false);
      continue;
    }
    expect(man, name).toBeDefined();
    expect({ played: man!.played, points: man!.points, goals: man!.marks.goals, assists: man!.marks.assists }, name).toEqual({ played: true, points: previewSeasonOf(code).pointsIn(previewGameweek), goals: card.stats?.goals_scored ?? 0, assists: card.stats?.assists ?? 0 });
    if ((card.minutes ?? 90) < 90) expect(man!.sub.wentOff?.minute, name).toBe(`${card.minutes}'`);
  }
  // Its commentary tells each goal, half-time and full time.
  const texts = page.commentary.kind === "read" ? page.commentary.lines.map(({ text }) => text) : [];
  expect(texts.filter((text) => text.includes(" GOAL ")).length).toBe(atFullTime.score!.homeGoals! + atFullTime.score!.awayGoals!);
  expect(texts[0]).toMatch(/^FT /);
  expect(texts.some((text) => text.includes(" HT "))).toBe(true);
});

it("spec/12 League home (a Vidiprinter of the goals, cards and subs that move a head-to-head): drops every line that moves no points, and each goal names its scorer", () => {
  const { matchday } = previewHome.useLeagueHome(leagueId, now)!;
  if (matchday?.commentary.kind !== "read") throw new Error("the preview's matchday is shut");
  expect(matchday.commentary.lines.length).toBeGreaterThan(0);
  for (const { text, points } of matchday.commentary.lines) {
    expect(points, text).not.toBeNull();
    expect(text).not.toMatch(/GOAL [A-Z]{3}$|\bHT\b/);
  }
});

it("S14.32: gives the manager's Scoring changes no lab report, which only the admin gets", () => {
  for (const { name, lab } of previewPatches.useNotes()!) expect(lab, name).toBeUndefined();
});

it("S04.32: has the draft over in mid-season, so the shortlist puts no one in the draft queue", () => {
  expect(previewScouting.useDraftNotOver(leagueId)).toBe(false);
});

it("spec/08 Trades (accept, reject or counter): shows a sent offer under Sent, and Reject takes the offer down, its letter out of Needs you (S16.8)", async () => {
  const { result } = renderHook(() => ({ view: previewTrades.useTrades(leagueId)!, changes: previewTrades.useTradeChanges(), latest: previewHome.useLatestMail(leagueId)! }));
  const [, other] = result.current.view.teams;
  const [mine] = result.current.view.teams;

  await act(() => result.current.changes.offer(leagueId, other.teamId, { gives: [mine.players[0].playerId], gets: [other.players[1].playerId], note: null }));
  const sent = result.current.view.offers.at(-1)!;
  expect([sent.fromTeamId, sent.toTeamId, sent.gives.map(({ playerId }) => playerId)]).toEqual([mine.teamId, other.teamId, [mine.players[0].playerId]]);

  await act(() => result.current.changes.reject(leagueId, previewOfferToYou.offerId));
  expect(result.current.view.offers.map(({ offerId }) => offerId)).not.toContain(previewOfferToYou.offerId);
  expect(result.current.view.closed[0]).toMatchObject({ why: "rejected", gives: previewOfferToYou.gives });
  expect(result.current.latest.needsYou.map(({ letterId }) => letterId)).not.toContain(offerLetter().letterId);
  // It stays in All (S16.8).
  expect(offerLetter().needsYou).toBe(false);
});
