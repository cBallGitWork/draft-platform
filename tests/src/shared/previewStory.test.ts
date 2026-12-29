import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { previewHome } from "../../../src/home/preview";
import { previewMail } from "../../../src/mail/preview";
import { previewMyTeam } from "../../../src/myTeam/preview";
import { previewFirstLineup, previewFlagOf, previewStarterCodes, previewTactics } from "../../../src/myTeam/tactics/preview";
import { firstRunsAt } from "../../../convex/waivers/runsAhead";
import { DAY_MS } from "../../../convex/shared/time";
import { previewBeside, previewClubSquad } from "../../../src/app/previewScoutingBeside";
import { previewClubMatch, previewCompetition } from "../../../src/competition/preview";
import { previewSeasonOf } from "../../../src/playerCard/preview";
import { previewPlayers } from "../../../src/scouting/preview";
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
  const reviewed = renderHook(() => previewTrades.useReviews(leagueId)!).result.current.flatMap(({ gives, gets }) => [...gives, ...gets].map(({ code }) => code));
  const deal = ({ fromTeamId, toTeamId, gives, gets }: (typeof offers)[number] | (typeof closed)[number]) =>
    JSON.stringify([fromTeamId, toTeamId, gives.map(({ code }) => code), gets.map(({ code }) => code)]);

  for (const { gives, gets } of offers) for (const { code } of [...gives, ...gets]) expect(reviewed).not.toContain(code);
  const open = new Set(offers.map(deal));
  for (const each of closed) expect(open.has(deal(each))).toBe(false);
});

it("S12.5: keeps one squad on My team's Squad tab, Tactics and Squads, holding every man Signings has him take on and none he let go (#4242)", () => {
  const signings = previewMyTeam.useTeamTransactions(leagueId)!.transactions;
  const taken = signings.flatMap((move) => (move.kind === "traded" ? move.in.players : move.kind === "movedOut" || move.kind === "dropped" ? [] : [move])).map(({ playerCode }) => playerCode);
  const letGo = signings.flatMap((move) => (move.kind === "traded" ? move.out.players : move.kind === "movedOut" || move.kind === "dropped" ? [move] : "dropped" in move && move.dropped !== null ? [move.dropped] : [])).map(({ playerCode }) => playerCode);
  const squadTab = previewMyTeam.useTeamSquad(leagueId)!.players.map(({ code }) => code).toSorted();
  const tactics = renderHook(() => previewTactics.useTactics(leagueId, now)!).result.current;
  if (!("squad" in tactics)) throw new Error("the preview's season is over");
  const squads = previewSquads.useTeamPlayers(leagueId, previewIdOf(MINE))!.map(({ code }) => code).toSorted();

  expect(tactics.squad.map(({ playerCode }) => playerCode).toSorted()).toEqual(squadTab);
  expect(squads).toEqual(squadTab);
  expect(taken.length).toBeGreaterThan(0);
  for (const code of taken) expect(squadTab).toContain(code);
  for (const code of letGo) expect(squadTab).not.toContain(code);
  // No other team on Squads holds one of his men.
  const others = previewSquads.useSquads(leagueId)!.filter(({ teamName }) => teamName !== MINE);
  for (const { players } of others) for (const { code } of players) expect(squadTab).not.toContain(code);
  // And none with a manager is left short for it.
  for (const { teamName, managerName, warnings } of others) if (managerName !== null) expect(warnings, teamName).toEqual([]);
});

it("S12.5: names each man Signings moves as Scouting and News do, one Martínez, and News tells his team's moves as Signings does (#4242)", () => {
  const signings = previewMyTeam.useTeamTransactions(leagueId)!;
  for (const { code, name, club } of signings.players) {
    const inScouting = previewPlayers.filter((man) => man.name === name);
    if (inScouting.length > 0) expect(inScouting.map((man) => [man.code, man.club.shortName])).toEqual([[code, club.shortName]]);
  }

  const news = previewHome.useLeagueNews(leagueId, { before: null, teamId: previewIdOf(MINE), kind: null })!.moves;
  for (const move of signings.transactions) {
    const told = news.find((each) => each.at === move.at);
    if (move.kind === "traded") {
      // A trade of picks alone is older than News' pages.
      if (move.out.players.length === 0) continue;
      if (told?.kind !== "tradeMade") throw new Error("News leaves out a trade Signings lists");
      expect(told.gives.players.map(({ playerCode }) => playerCode)).toEqual(move.out.players.map(({ playerCode }) => playerCode));
      expect(told.gets.players.map(({ playerCode }) => playerCode)).toEqual(move.in.players.map(({ playerCode }) => playerCode));
      continue;
    }
    expect(told, `${move.kind} ${move.playerName}`).toBeDefined();
    if (told?.kind === "tradeMade") throw new Error("a signing is told as a trade");
    expect([told?.joined?.playerCode, told?.left?.playerCode]).toContain(move.playerCode);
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
const SCOUTING_LIST = previewBeside.usePlayersList(leagueId, { availability: "all", position: null, clubCode: null }, { by: "points", descending: true }, null, "season")!.players;
const listed = (code: number) => SCOUTING_LIST.find((row) => row.code === code)!;
const manNamed = (name: string) => previewPlayers.find((man) => man.name === name)!;

it("S12.2: gives a man the same season points on his card, on Scouting, on his club's Squad tab and on My team's Squad tab", () => {
  for (const name of ["Semenyo", "Eze", "Van Dijk", "Guimarães", "Saka", "Salah"]) {
    const { code, club } = manNamed(name);
    const card = previewSeasonOf(code).seasonPoints;
    expect(listed(code).seasonPoints, name).toBe(card);
    expect(previewClubSquad(leagueId, club.code)!.players.find((man) => man.code === code)!.seasonPoints, name).toBe(card);
    const mine = previewMyTeam.useTeamSquad(leagueId)!.players.find((man) => man.code === code);
    if (mine !== undefined) expect(mine.seasonPoints, name).toBe(card);
  }
});

it("S12.2: prices the role card's matches as his card does, with none to come: no GW9 result before Van Dijk or Guimarães kick off", () => {
  const formation = previewFirstLineup.starters.map(({ area, lane }) => ({ area, lane }));
  for (const { playerCode, area, lane } of previewFirstLineup.starters) {
    const card = renderHook(() => previewMyTeam.useRoleCard(leagueId, playerCode, { area, lane }, formation, now)!).result.current;
    const { matches } = previewSeasonOf(playerCode);
    expect(card.matches.map(({ gameweek }) => gameweek)).toEqual(matches.slice(0, card.matches.length).map(({ gameweek }) => gameweek));
    // His base points, as his card prices the match before any override.
    for (const [index, { gameweek, base }] of card.matches.entries()) expect(base, `${playerCode} in GW${gameweek}`).toBe(matches[index]!.points[0]!.total);
  }
  for (const name of ["Van Dijk", "Guimarães"]) {
    const { code, club } = manNamed(name);
    expect(previewClubMatch(previewGameweek, club.code)!.score?.state).toBe("upcoming");
    expect(previewSeasonOf(code).matches.map(({ gameweek }) => gameweek)).not.toContain(previewGameweek);
  }
});

it("S12.2: adds up Scouting's totals from his matches: his goals on target, never more minutes than his club has played", () => {
  for (const man of previewPlayers) {
    const { matches } = previewSeasonOf(man.code);
    const { figures } = listed(man.code);
    const played = Array.from({ length: previewGameweek }, (_, index) => previewClubMatch(index + 1, man.club.code)).filter((match) => match?.score !== null && match?.score.state !== "upcoming");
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
    if (man.noGame) expect(previewClubMatch(tactics.gameweek, club.code), man.name).toBeUndefined();
    const back = /Expected back (\d+ \w+)/.exec(man.availabilityReason ?? "")?.[1];
    if (back === undefined) continue;
    // "Expected back 22 Nov" names no year: the next 22 Nov to come, which is never more than a season off.
    const thisYear = Date.parse(`${back} ${new Date(now).getUTCFullYear()}`);
    const nextOne = thisYear > now - DAY_MS ? thisYear : Date.parse(`${back} ${new Date(now).getUTCFullYear() + 1}`);
    expect(nextOne - now, man.name).toBeLessThan(60 * DAY_MS);
  }
  for (const man of previewPlayers) if (previewFlagOf(man.code).availability === "out") expect(previewSeasonOf(man.code).matches, man.name).toEqual([]);
  // Mail's doubt letters give the reason his chip does.
  for (const name of ["Saka", "Saliba"]) {
    const letter = letters().find(({ subject }) => subject.includes(`${name} is`))!;
    const flag = previewFlagOf(manNamed(name).code);
    expect(letter.subject).toContain(`${flag.availability}: ${flag.availabilityReason}`);
  }
});

it("spec/19 The stat race (it counts only what counted, a team's starters): adds up his own team's starters' finished matches", () => {
  const race = renderHook(() => previewBeside.useStatRace(leagueId, "goals_scored")!).result.current;
  const mine = race.teams.find(({ name }) => name === MINE)!;
  const finished = previewStarterCodes.flatMap((code) => previewSeasonOf(code).matches.filter(({ provisional }) => !provisional));
  for (const stat of ["goals_scored", "assists", "red_cards", "own_goals"]) expect(mine.stats[stat], stat).toBe(finished.reduce((sum, { stats }) => sum + (stats?.[stat] ?? 0), 0));
  expect(mine.stats.goals_scored).toBeGreaterThan(0);
  // A team's season of starters: a red card or an own goal is rare.
  for (const { name, stats } of race.teams) for (const stat of ["red_cards", "own_goals"]) expect(stats[stat], `${name} ${stat}`).toBeLessThanOrEqual(3);
});

it("S18.2: plays the Premier League table to the preview's results: each club's wins, draws and losses its games played, its goals its matches'", () => {
  const { rows } = previewCompetition.useStandings()!;
  for (const row of rows) {
    const scored = Array.from({ length: previewGameweek }, (_, index) => previewClubMatch(index + 1, row.club.code)).filter((match) => match?.score != null && match.score.homeGoals !== null);
    expect(row.won + row.drawn + row.lost, row.club.name).toBe(row.played);
    expect(row.played, row.club.name).toBe(scored.length);
    expect(row.goalsFor, row.club.name).toBe(scored.reduce((sum, match) => sum + (match!.home.code === row.club.code ? match!.score!.homeGoals! : match!.score!.awayGoals!), 0));
    expect(row.points).toBe(row.won * 3 + row.drawn);
  }
  expect(rows.reduce((sum, { goalsFor }) => sum + goalsFor, 0)).toBe(rows.reduce((sum, { goalsAgainst }) => sum + goalsAgainst, 0));
  // And the league's own table: each team's wins, draws and losses its games played.
  for (const row of previewTable.useLeagueTable(leagueId)!.table) expect(row.won + row.drawn + row.lost, row.teamName).toBe(row.played);
});

it("spec/08 Trades (accept, reject or counter): shows a sent offer under Sent, and Reject takes the offer down, its letter out of Needs you (S16.8)", async () => {
  const { result } = renderHook(() => ({ view: previewTrades.useTrades(leagueId)!, changes: previewTrades.useTradeChanges(), latest: previewHome.useLatestMail(leagueId)! }));
  const [, other] = result.current.view.teams;
  const [mine] = result.current.view.teams;

  await act(() => result.current.changes.offer(leagueId, other.teamId, { gives: [mine.players[0].code], gets: [other.players[1].code], note: null }));
  const sent = result.current.view.offers.at(-1)!;
  expect([sent.fromTeamId, sent.toTeamId, sent.gives.map(({ code }) => code)]).toEqual([mine.teamId, other.teamId, [mine.players[0].code]]);

  await act(() => result.current.changes.reject(leagueId, previewOfferToYou.offerId));
  expect(result.current.view.offers.map(({ offerId }) => offerId)).not.toContain(previewOfferToYou.offerId);
  expect(result.current.view.closed[0]).toMatchObject({ why: "rejected", gives: previewOfferToYou.gives });
  expect(result.current.latest.needsYou.map(({ letterId }) => letterId)).not.toContain(offerLetter().letterId);
  // It stays in All (S16.8).
  expect(offerLetter().needsYou).toBe(false);
});
