import { beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { HOUR_MS } from "../../../convex/shared/time";
import { REVIEW_MS } from "../../../convex/trades/tradeLimits";
import { ADMIN, actingAs, lettersTo, MANAGERS, noCommissionerLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { elapse, pendingJobs } from "../../support/convex/test.harness";

// A commissioner vote ends once the league has a commissioner, however it got one (#4798): the
// letters asking for votes offer For and Against only while the vote runs (spec/01 S01.8).

const [SET_UP_BY, ASKER, OTHER] = MANAGERS;

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await noCommissionerLeague());
  await (await actingAs(t, ASKER)).mutation(api.leagues.commissionerAsks.ask, { leagueId });
});

/** The letters on `email`'s Mail still offering For and Against. */
const votesOffered = async (email: string) => (await (await actingAs(t, email)).query(api.mail.mail.letters, { leagueId })).filter((each) => each.askVote !== null);

describe("naming a commissioner mid-vote", () => {
  test.each([ASKER, OTHER])("S01.8 the admin naming %s ends the vote: no letter offers For or Against, and nothing is filed when its 24 hours pass", async (named) => {
    expect(await votesOffered(SET_UP_BY)).toHaveLength(1);
    await (await actingAs(t, ADMIN)).mutation(api.leagues.leagues.nameCommissioner, { leagueId, email: named });

    for (const email of [SET_UP_BY, OTHER]) expect(await votesOffered(email)).toEqual([]);
    expect(await pendingJobs(t, internal.leagues.commissionerAsks.finishVote)).toEqual([]);
    const [ask] = await t.run((ctx) => ctx.db.query("commissionerAsks").collect());
    expect(ask.decision).toBe("refused");
    const before = await lettersTo(t, ASKER);
    await elapse(t, REVIEW_MS + HOUR_MS);
    expect(await lettersTo(t, ASKER)).toEqual(before);
  });

  test("S01.8 a vote left running in a league that has a commissioner offers no buttons", async () => {
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { commissionerEmail: OTHER }));
    expect(await votesOffered(SET_UP_BY)).toEqual([]);
  });
});
