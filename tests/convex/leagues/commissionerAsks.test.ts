import { beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { commissionerAskRefusals } from "../../../convex/leagues/commissionerAsks";
import { askVotedDownLetter, askVoteLetter, commissionerSubject, displayNameOf } from "../../../convex/mail/letterWords";
import { HOUR_MS } from "../../../convex/shared/time";
import { REVIEW_MS } from "../../../convex/trades/tradeLimits";
import { refusals } from "../../../convex/shared/leagueAccess";
import { draftSteps } from "../../support/convex/draft.harness";
import { deletes, undoes } from "../../support/convex/leagueDeletion.harness";
import { ADMIN, actingAs, addManager, LEAGUE_NAME, leagueRow, lettersTo, MANAGERS, noCommissionerLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { elapse, expectRefused, pendingJobs } from "../../support/convex/test.harness";
import { leagueHomeOf } from "../../support/convex/screenReads.harness";

// Asking to be commissioner of a league with none (spec/01 S01.3, S01.6-S01.9, S01.14, S01.2's button;
// #2661, #3174): any manager asks, the other managers still playing vote for 24 hours, and the
// asker is commissioner the moment most of them vote for. Asks made before the vote wait for the
// admin, who approves or refuses them.

const [SET_UP_BY, ASKER, OTHER] = MANAGERS;

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await noCommissionerLeague());
});

const askToRun = async (email: string) => (await actingAs(t, email)).mutation(api.leagues.commissionerAsks.ask, { leagueId });
const vote = async (email: string, choice: "for" | "against") => (await actingAs(t, email)).mutation(api.leagues.commissionerAsks.vote, { leagueId, choice });
const myVote = async (email: string) => (await actingAs(t, email)).query(api.leagues.commissionerAsks.myVote, { leagueId });
const commissionerNow = async () => (await leagueRow(t, leagueId))?.commissionerEmail;
const askRows = () => t.run((ctx) => ctx.db.query("commissionerAsks").collect());
const voteEnds = async () => {
  const [running] = (await askRows()).filter((row) => row.decision === undefined && row.vote !== undefined);
  await t.mutation(internal.leagues.commissionerAsks.finishVote, { askId: running._id });
};
/** An ask made before the vote, waiting for the admin. */
const askedBeforeTheVote = (email: string) => t.run((ctx) => ctx.db.insert("commissionerAsks", { leagueId, email }));
const waiting = async () => (await actingAs(t, ADMIN)).query(api.leagues.commissionerAsks.waiting, {});
const approve = async (askId: Id<"commissionerAsks">) => (await actingAs(t, ADMIN)).mutation(api.leagues.commissionerAsks.approve, { askId });
const wonSubject = commissionerSubject(ASKER);

describe("an ask to be commissioner goes to a league vote", () => {
  test("S01.6 the other managers vote for 24 hours, and the asker is commissioner the moment most of them are for", async () => {
    await askToRun(ASKER);
    await askToRun(ASKER);
    const [row] = await askRows();
    expect(row.vote?.endsAt).toBe(Date.now() + REVIEW_MS);
    expect(await pendingJobs(t, internal.leagues.commissionerAsks.finishVote)).toHaveLength(1);

    // Two others vote: one for is short of a majority, two is it.
    await vote(SET_UP_BY, "for");
    expect(await commissionerNow()).toBeUndefined();
    await vote(OTHER, "for");

    expect(await commissionerNow()).toBe(ASKER);
    expect(await pendingJobs(t, internal.leagues.commissionerAsks.finishVote)).toEqual([]);
    expect(await waiting()).toEqual({ asks: [], more: false });
  });

  test("S01.6 the asker votes on nobody's ask, and nor does anyone outside the league", async () => {
    await askToRun(ASKER);
    await expectRefused(vote(ASKER, "for"), commissionerAskRefusals.notYourVote);
    await expectRefused(vote("outsider@example.com", "for"), refusals.runsNoTeam);
  });

  test("S01.6 in a two-team league the ask passes at once", async () => {
    await t.run(async (ctx) => {
      const team = (await ctx.db.query("teams").collect()).find((each) => each.managerEmail === OTHER)!;
      await ctx.db.delete("teams", team._id);
    });
    await askToRun(ASKER);
    expect(await commissionerNow()).toBe(ASKER);
    expect(await pendingJobs(t, internal.leagues.commissionerAsks.finishVote)).toEqual([]);
  });

  test("S01.14 in a bigger league with only one other manager able to vote, the ask passes at once", async () => {
    await t.run(async (ctx) => {
      const team = (await ctx.db.query("teams").collect()).find((each) => each.managerEmail === OTHER)!;
      await ctx.db.patch("teams", team._id, { managerEmail: undefined });
    });
    expect(await t.run((ctx) => ctx.db.query("teams").collect())).toHaveLength(3);
    await askToRun(ASKER);
    expect(await commissionerNow()).toBe(ASKER);
    expect(await pendingJobs(t, internal.leagues.commissionerAsks.finishVote)).toEqual([]);
  });

  test("S01.6 short of a majority when the 24 hours end, the ask fails", async () => {
    await askToRun(ASKER);
    await vote(SET_UP_BY, "for");
    await vote(OTHER, "against");
    await voteEnds();
    expect(await commissionerNow()).toBeUndefined();
  });

  test("S01.7 one vote at a time: another manager's ask is refused while it runs, and taken once it ends", async () => {
    await askToRun(ASKER);
    await expectRefused(askToRun(OTHER), commissionerAskRefusals.voteRunning);
    await voteEnds();
    await askToRun(OTHER);
    expect((await askRows()).filter((row) => row.decision === undefined).map((row) => row.email)).toEqual([OTHER]);
  });

  test("S01.7 an asker who leaves takes their vote with them, so another manager can ask at once", async () => {
    await addManager(t, leagueId, MANAGERS[3]);
    await askToRun(ASKER);
    await (await actingAs(t, ASKER)).mutation(api.leagues.teams.leave, { leagueId });
    expect(await pendingJobs(t, internal.leagues.commissionerAsks.finishVote)).toEqual([]);
    expect(await lettersTo(t, ASKER)).not.toContainEqual(askVotedDownLetter);

    await askToRun(OTHER);
    expect((await askRows()).filter((row) => row.decision === undefined).map((row) => row.email)).toEqual([OTHER]);
  });

  test("S01.6 the vote's clock stops while the league is frozen for deletion, and an undo gives back the time that was left", async () => {
    await askToRun(ASKER);
    await vote(SET_UP_BY, "for");
    await elapse(t, HOUR_MS);
    await deletes(t, ADMIN, leagueId);

    // Its 24 hours are up while the league is frozen: nobody could vote, so it isn't lost.
    await elapse(t, REVIEW_MS - HOUR_MS / 2);
    expect((await askRows())[0].decision).toBeUndefined();
    expect(await lettersTo(t, ASKER)).not.toContainEqual(askVotedDownLetter);

    await undoes(t, ADMIN, leagueId);
    expect((await askRows())[0].vote?.endsAt).toBe(Date.now() + REVIEW_MS - HOUR_MS);
    await elapse(t, REVIEW_MS - 2 * HOUR_MS);
    expect((await askRows())[0].decision).toBeUndefined();
    await elapse(t, HOUR_MS);
    expect((await askRows())[0].decision).toBe("refused");
    expect(await lettersTo(t, ASKER)).toContainEqual(askVotedDownLetter);
  });

  test("S01.7 Mail and league home say when another manager's vote runs", async () => {
    await t.run(async (ctx) => {
      const league = (await ctx.db.get("leagues", leagueId))!;
      await ctx.db.insert("letters", { to: OTHER, leagueId, leagueName: league.name, at: Date.now(), kind: "draft", subject: "A commissioner's letter", body: "", askToRun: true });
    });
    const offer = async () => (await (await actingAs(t, OTHER)).query(api.mail.mail.letters, { leagueId })).find((each) => each.askToRun !== null)?.askToRun ?? null;
    const standing = async (email: string) => (await leagueHomeOf(await actingAs(t, email), leagueId, Date.now())).askToRun;

    expect(await offer()).toEqual({ leagueId, asked: false, voteRunning: false });
    await askToRun(ASKER);
    expect(await offer()).toEqual({ leagueId, asked: false, voteRunning: true });
    expect(await standing(ASKER)).toEqual({ asked: true, voteRunning: false });
    await voteEnds();
    expect(await offer()).toEqual({ leagueId, asked: false, voteRunning: false });
  });

  test("S01.8 a voter reads back only their own vote, and can change it", async () => {
    await askToRun(ASKER);
    expect(await myVote(SET_UP_BY)).toBeNull();
    await vote(SET_UP_BY, "against");
    expect(await myVote(SET_UP_BY)).toBe("against");
    expect(await myVote(OTHER)).toBeNull();
    await vote(SET_UP_BY, "for");
    expect(await myVote(SET_UP_BY)).toBe("for");
    expect(await commissionerNow()).toBeUndefined();
  });

  test("S01.8 each other manager gets a letter asking for their vote, which shows only their own until the vote ends", async () => {
    await askToRun(ASKER);
    const asking = askVoteLetter(ASKER);
    for (const email of [SET_UP_BY, OTHER]) expect(await lettersTo(t, email)).toContainEqual(asking);
    expect(await lettersTo(t, ASKER)).not.toContainEqual(asking);

    const onMail = async (email: string) => (await (await actingAs(t, email)).query(api.mail.mail.letters, { leagueId })).find((each) => each.askVote !== null)?.askVote ?? null;
    expect(await onMail(OTHER)).toEqual({ leagueId, mine: null });
    await vote(OTHER, "against");
    expect(await onMail(OTHER)).toEqual({ leagueId, mine: "against" });
    expect(await onMail(SET_UP_BY)).toEqual({ leagueId, mine: null });
    await voteEnds();
    expect(await onMail(OTHER)).toBeNull();
  });

  test("S01.9 a win gets the whole league the usual letter, from the league", async () => {
    await askToRun(ASKER);
    await vote(SET_UP_BY, "for");
    await vote(OTHER, "for");
    for (const email of [SET_UP_BY, ASKER, OTHER]) {
      expect(await lettersTo(t, email)).toContainEqual({ subject: wonSubject, body: `The league voted ${displayNameOf(ASKER)} in as commissioner.` });
    }
    const [won] = await t.run((ctx) => ctx.db.query("letters").collect()).then((rows) => rows.filter((row) => row.to === ASKER && row.subject === wonSubject));
    expect(won.readAt).toBeUndefined();
    expect(won.sender).toBeUndefined();
  });

  test("S01.9 a loss is told only to the asker, who can ask again at once", async () => {
    await askToRun(ASKER);
    await voteEnds();
    expect(await lettersTo(t, ASKER)).toContainEqual(askVotedDownLetter);
    expect(await lettersTo(t, OTHER)).not.toContainEqual(askVotedDownLetter);
    await askToRun(ASKER);
    expect((await askRows()).filter((row) => row.decision === undefined)).toEqual([expect.objectContaining({ email: ASKER, vote: expect.anything() })]);
  });
});

describe("an ask made before the vote, waiting for the admin", () => {
  test("S01.3 approved mid-draft, the manager is commissioner at once and can pause the draft; the other asks are refused", async () => {
    const steps = draftSteps(() => ({ t, leagueId }));
    await steps.setSquadSize(2);
    await (await steps.as(SET_UP_BY)).mutation(api.draft.draftStart.start, { leagueId });
    await expectRefused((await actingAs(t, ASKER)).mutation(api.draft.draftPause.pause, { leagueId }), refusals.notRunner);

    const askId = await askedBeforeTheVote(ASKER);
    await askedBeforeTheVote(OTHER);
    expect((await waiting()).asks).toEqual([expect.objectContaining({ leagueName: LEAGUE_NAME, email: ASKER }), expect.objectContaining({ email: OTHER })]);
    await approve(askId);

    expect(await commissionerNow()).toBe(ASKER);
    await (await actingAs(t, ASKER)).mutation(api.draft.draftPause.pause, { leagueId });
    expect((await waiting()).asks).toEqual([]);
    await expectRefused(askToRun(OTHER), commissionerAskRefusals.hasCommissioner);
  });

  test("S01.3 refused, the league still has none and the manager may ask again", async () => {
    const askId = await askedBeforeTheVote(ASKER);
    await (await actingAs(t, ADMIN)).mutation(api.leagues.commissionerAsks.refuseAsk, { askId });

    expect(await commissionerNow()).toBeUndefined();
    expect((await waiting()).asks).toEqual([]);
    await askToRun(ASKER);
    expect(await pendingJobs(t, internal.leagues.commissionerAsks.finishVote)).toHaveLength(1);
  });

  test("S01.3 only the admin approves or refuses", async () => {
    const askId = await askedBeforeTheVote(ASKER);
    await expectRefused((await actingAs(t, SET_UP_BY)).mutation(api.leagues.commissionerAsks.approve, { askId }), refusals.notAdmin);
    await expectRefused((await actingAs(t, ASKER)).mutation(api.leagues.commissionerAsks.refuseAsk, { askId }), refusals.notAdmin);
  });

  test("S01.2 a commissioner's letter to everyone offers the ask until the league has a commissioner", async () => {
    await t.run(async (ctx) => {
      const league = (await ctx.db.get("leagues", leagueId))!;
      await ctx.db.insert("letters", { to: ASKER, leagueId, leagueName: league.name, at: Date.now(), kind: "draft", subject: "A commissioner's letter", body: "", askToRun: true });
    });
    const offer = async () => (await (await actingAs(t, ASKER)).query(api.mail.mail.letters, { leagueId })).find((each) => each.askToRun !== null)?.askToRun ?? null;

    expect(await offer()).toEqual({ leagueId, asked: false, voteRunning: false });
    const askId = await askedBeforeTheVote(ASKER);
    expect(await offer()).toEqual({ leagueId, asked: true, voteRunning: false });
    await approve(askId);
    expect(await offer()).toBeNull();
  });

  test("S01.2 league home offers every manager the ask until the league has a commissioner", async () => {
    const standing = async (email: string) => (await leagueHomeOf(await actingAs(t, email), leagueId, Date.now())).askToRun;

    expect(await standing(OTHER)).toEqual({ asked: false, voteRunning: false });
    const askId = await askedBeforeTheVote(ASKER);
    expect(await standing(ASKER)).toEqual({ asked: true, voteRunning: false });
    await approve(askId);
    expect(await standing(ASKER)).toBeNull();
    expect(await standing(OTHER)).toBeNull();
  });
});
