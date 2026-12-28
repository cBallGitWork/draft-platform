import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { previewHome } from "../../../src/home/preview";
import { previewMail } from "../../../src/mail/preview";
import { previewMyTeam } from "../../../src/myTeam/preview";
import { previewTactics } from "../../../src/myTeam/tactics/preview";
import { proLeague } from "../../../src/shared/preview";
import { previewOfferToYou, previewTrades } from "../../../src/trades/preview";

// The preview tells one story (#4176): its trade offers, their deadline and Mail's Needs you agree
// across Trades, Mail, My team and League home (#4241). The trade buttons change the offers for the
// visit, so the test that presses one runs last.

const { leagueId } = proLeague;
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
