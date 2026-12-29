import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { previewHome } from "../../../src/home/preview";
import { previewMail } from "../../../src/mail/preview";
import { previewMyTeam } from "../../../src/myTeam/preview";
import { previewTactics } from "../../../src/myTeam/tactics/preview";
import { firstRunsAt } from "../../../convex/waivers/runsAhead";
import { previewPlayers } from "../../../src/scouting/preview";
import { previewTeamNames, proLeague } from "../../../src/shared/preview";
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
