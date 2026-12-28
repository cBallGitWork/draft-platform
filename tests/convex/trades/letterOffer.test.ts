import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { mailRefusals } from "../../../convex/mail/mail";
import { actingAs, ANN, BOB, CAT } from "../../support/convex/leagues.harness";
import { passNextDeadline } from "../../support/convex/lineupSquad.harness";
import { ANNS_FIRST_DROP, RICE, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";

// A trade offer letter's offer (#2970; docs/design/approved/mail, The open letter): while it is
// open, both sides, the note, when it closes and how it is reviewed, as Trades shows the same offer.

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
  await w.tradesAre({ review: "veto", deadline: null });
});

/** `email`'s letter about the offer, and its offer as Mail reads it. */
const offerLetterOf = async (email: string, offerId: Id<"tradeOffers">) => {
  const caller = await actingAs(w.t, email);
  const letters = await caller.query(api.mail.mail.letters, { leagueId: w.leagueId });
  const letter = letters.find(({ link }) => link !== null && "offer" in link && link.offer === offerId)!;
  return { letterId: letter.letterId, offer: await caller.query(api.trades.letterOffer.offer, { letterId: letter.letterId }) };
};

describe("a trade offer letter shows the offer while it is open (S16.2, S16.5)", () => {
  test("S16.2 S16.5: each side's letter holds the offer from its own team, with the note, the close and the review Trades shows", async () => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA], "Saka for my spare.");
    const [onTrades] = await w.mine(BOB);

    expect((await offerLetterOf(BOB, offerId)).offer).toEqual({
      youGet: onTrades.gives,
      youGive: onTrades.gets,
      pickYouGet: null,
      pickYouGive: null,
      note: "Saka for my spare.",
      closes: onTrades.closes,
      reviewer: "commissioner",
      toYou: true,
      leagueId: w.leagueId,
    });
    expect((await offerLetterOf(ANN, offerId)).offer).toMatchObject({ youGet: onTrades.gets, youGive: onTrades.gives, toYou: false });
  });

  test("S16.2 S16.5: with no review in the league, the offer has no reviewer, so the letter has no Review row", async () => {
    await w.tradesAre({ review: "none", deadline: null });
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    expect((await offerLetterOf(BOB, offerId)).offer!.reviewer).toBeNull();
  });

  test("S16.2 S16.8: once the offer is accepted or rejected, the letter keeps only its own words", async () => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    await w.accept(BOB, offerId);
    expect((await offerLetterOf(BOB, offerId)).offer).toBeNull();

    const { offerId: next } = await w.offer(ANN, w.catsTeam, [], [RICE]);
    await w.reject(CAT, next);
    expect((await offerLetterOf(CAT, next)).offer).toBeNull();
  });

  test("S16.2 S16.8: once a deadline passes on an unanswered offer, before the timed job clears it, the letter keeps only its own words (#4197)", async () => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    expect((await offerLetterOf(BOB, offerId)).offer).not.toBeNull();

    await passNextDeadline(w.t);

    expect((await w.offers()).map(({ _id }) => _id)).toContain(offerId);
    expect((await offerLetterOf(BOB, offerId)).offer).toBeNull();
    expect((await offerLetterOf(ANN, offerId)).offer).toBeNull();
  });

  test("S16.2: nobody reads the offer through a letter that isn't theirs", async () => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    const { letterId } = await offerLetterOf(BOB, offerId);
    await expect((await actingAs(w.t, CAT)).query(api.trades.letterOffer.offer, { letterId })).rejects.toThrow(mailRefusals.noLetter);
  });
});
