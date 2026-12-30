import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { DEFAULT_DEADLINE_RULE } from "../../../convex/gameweeks/deadline";
import { reviewLetter } from "../../../convex/mail/tradeLetterWords";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { moveEmail } from "../../../convex/signIn/emailMove";
import { draftStarted } from "../../support/convex/draft.harness";
import { KICKS_OFF_IN } from "../../support/convex/leagueRules.harness";
import { actingAs, addManager, MANAGERS, TEAM_1, TEAM_2 } from "../../support/convex/leagues.harness";
import { NEXT } from "../../support/convex/lineupSquad.harness";
import { tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";
import { clockRunsTo } from "../../support/convex/test.harness";
import { noDraft } from "../../support/convex/waivers.harness";

// spec/08 Trades: under a vote, each other manager gets a letter with Against in it, and "most of
// them" is most of the managers still playing, read afresh at the review's end. So whoever becomes
// a voter while it runs, by switching Away mode off, Away mode ending with its gameweek, or taking a
// team, gets that trade's vote letter too, once, with the time left and a link to it (#4449).

const DAN = MANAGERS[3];
const CAT_MOVED = "cat.new@example.com";
const VOTE_LETTER = reviewLetter({ fromTeamName: TEAM_1, toTeamName: TEAM_2, gives: [], gets: [], note: null }, { kind: "vote" }, 0, null, String).subject;

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
  await w.tradesAre({ review: "vote", deadline: null });
});

/** `email`'s letters asking for their vote on Ann's trade, as Mail reads them. */
const voteLettersTo = async (email: string) =>
  (await (await actingAs(w.t, email)).query(api.mail.mail.letters, { leagueId: w.leagueId })).filter(({ subject }) => subject === VOTE_LETTER);
/** Dan takes the league's fourth team, joining as if before the draft, which is over again after. */
const danJoins = async () => {
  await noDraft(w.t, w.leagueId);
  const teamId = await addManager(w.t, w.leagueId, DAN);
  await draftStarted(w.t, w.leagueId, w.teams);
  return teamId;
};
const away = async (teamId: Id<"teams">, on: boolean, endsAfter?: number) =>
  (await actingAs(w.t, DAN)).mutation(api.lineup.autoTeam.set, { leagueId: w.leagueId, teamId, on, endsAfter });

describe("a manager who becomes a voter while a trade vote runs", () => {
  test("back from Away mode, he gets the trade's vote letter, linking to it, once only", async () => {
    const teamId = await danJoins();
    await away(teamId, true);
    const offerId = await w.annTradesForSaka();
    expect(await voteLettersTo(DAN)).toEqual([]);

    await away(teamId, false);
    const letters = await voteLettersTo(DAN);
    expect(letters).toEqual([expect.objectContaining({ link: { offer: offerId } })]);
    await w.against(DAN, offerId);

    await away(teamId, true);
    await away(teamId, false);
    expect(await voteLettersTo(DAN)).toHaveLength(1);
  });

  test("taking a team, he gets the trade's vote letter", async () => {
    const offerId = await w.annTradesForSaka();
    await danJoins();
    expect(await voteLettersTo(DAN)).toEqual([expect.objectContaining({ link: { offer: offerId } })]);
  });

  test("his Away mode ending with its gameweek, he gets the trade's vote letter", async () => {
    const teamId = await danJoins();
    await away(teamId, true, NEXT);
    // Ann's trade is accepted an hour before the deadline, so its vote still runs as the gameweek ends.
    vi.setSystemTime(Date.now() + KICKS_OFF_IN - DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS - HOUR_MS);
    const offerId = await w.annTradesForSaka();
    expect(await voteLettersTo(DAN)).toEqual([]);

    // The deadline passes and the auto team runs for gameweek NEXT, as the deadline recorder asks; then it is over.
    vi.setSystemTime(Date.now() + HOUR_MS);
    await w.t.mutation(internal.lineup.autoTeam.atDeadline, { leagueId: w.leagueId, gameweek: NEXT });
    expect(await voteLettersTo(DAN)).toEqual([]);
    await w.t.mutation(internal.lineup.autoTeam.endAfterGameweek, { leagueId: w.leagueId, gameweek: NEXT });
    expect(await w.t.run(async (ctx) => (await ctx.db.get("teams", teamId))?.autoTeam ?? null)).toBeNull();
    expect(await voteLettersTo(DAN)).toEqual([expect.objectContaining({ link: { offer: offerId } })]);
  });

  test("those asked when the vote started get no second letter", async () => {
    await w.annTradesForSaka();
    await danJoins();
    expect(await voteLettersTo(MANAGERS[2])).toHaveLength(1);
  });

  test("S25.6 one asked who changes address, when someone else then switches Away mode off, gets no second letter", async () => {
    const teamId = await danJoins();
    await away(teamId, true);
    await w.annTradesForSaka();
    await actingAs(w.t, MANAGERS[2]);
    await w.t.run((ctx) => moveEmail(ctx, MANAGERS[2], CAT_MOVED));
    await clockRunsTo(w.t, Date.now());

    await away(teamId, false);
    expect(await voteLettersTo(CAT_MOVED)).toHaveLength(1);
    expect(await voteLettersTo(DAN)).toHaveLength(1);
  });
});
