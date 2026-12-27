import { beforeEach, describe, expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { FAILURE_EMAIL_GAP_MS, emailsNow } from "../../../convex/admin/feedFailureEmails";
import { EMAILS_PER_DAY } from "../../../convex/outbound/emailLimit";
import { FEED_NAMES, FEEDS, SIDE_FEEDS, type Feed } from "../../../convex/football/feed/feedSchedule";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { PRODUCT_NAME } from "../../../convex/shared/product";
import { GOAL_SCORE_WAIT_MS } from "../../../convex/admin/feedState";
import type { SideRunOutcome } from "../../../convex/admin/sideRuns";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { ADMIN, fakeResend, sentToday, setSentToday, signInDeployment, type SentEmail } from "../../support/convex/signIn.harness";
import { silenceConsoleError, type TestConvex, everyJobRuns } from "../../support/convex/test.harness";

// The email the admin gets when a feed or sync fails, at most once a day for each feed (#319,
// spec/15). Each run is recorded through its feed's own mutation, as the syncs and the tick do.

const ERROR = "https://api.sportmonks.com/v3/football/leagues/8 answered 503";
const MATCH_ERROR = "match 1 has no team sheet";

/** The subject of the email saying `feed` failed. */
const subjectOf = (feed: Feed) => `${PRODUCT_NAME}: ${FEED_NAMES[feed].name} failed`;

let t: TestConvex;
let sent: SentEmail[];
let now: number;
beforeEach(async () => {
  t = await signInDeployment();
  sent = fakeResend();
  now = Date.now();
});

/** A live-stats tick at `ranAt`: a success, failed whole, or with one failed match. */
async function tick(ranAt: number, ran: "ok" | "failed" | "matchFailed" = "failed") {
  const outcome =
    ran === "failed"
      ? { ok: false as const, error: ERROR }
      : { ok: true as const, matches: ran === "ok" ? [] : [{ fixtureCode: 1, ok: false as const, error: MATCH_ERROR }] };
  await t.mutation(internal.football.feed.sportmonksLive.recordTick, { ranAt, outcome });
  await everyJobRuns(t);
}

/** A six-hourly sync at `ranAt` that failed. */
async function seasonFails(ranAt: number) {
  await t.mutation(internal.football.feed.sportmonksSync.record, { trigger: "cron", ranAt, outcome: { ok: false, error: ERROR } });
  await everyJobRuns(t);
}

describe("a feed that fails", () => {
  test("emails the admin which feed, when, and why, counting against the day's emails", async () => {
    await tick(now);

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(ADMIN);
    expect(sent[0].subject).toBe(subjectOf("sportmonksLive"));
    // 09:00 UTC on 20 Oct 2026 is 10:00 in London.
    expect(sent[0].text).toContain(`${FEED_NAMES.sportmonksLive.name}, from ${FEED_NAMES.sportmonksLive.source}, ${FEED_NAMES.sportmonksLive.when}, failed in the run on Tuesday 20 October at 10am BST:`);
    expect(sent[0].text).toContain(ERROR);
    expect(await sentToday(t)).toBe(1);
  });

  test("with one failed match emails too, as the feeds page counts it failing", async () => {
    await tick(now, "matchFailed");
    expect(sent.map((email) => email.text.includes(MATCH_ERROR))).toEqual([true]);
  });

  describe("a goal sent without its score yet (S15.23, Mason-Clark's while VAR checked it, Coventry v Chelsea, 27 Dec 2026)", () => {
    const WAITING = { fixtureCode: 1, ok: false as const, error: "players' stats: Sportmonks sent goal 159063261 in match 1 with result null", waiting: true as const };
    const reads = async (ranAt: number, ...matches: Extract<SideRunOutcome, { ok: true }>["matches"]) => {
      await t.mutation(internal.football.feed.sportmonksLive.recordTick, { competition: PREMIER_LEAGUE, ranAt, outcome: { ok: true, matches } });
      await everyJobRuns(t);
    };

    test("emails nobody when the next read brings it, and the wait starts again for the next one", async () => {
      await reads(now, WAITING);
      await reads(now + MINUTE_MS, { fixtureCode: 1, ok: true });
      await reads(now + GOAL_SCORE_WAIT_MS, WAITING);
      expect(sent).toEqual([]);
    });

    test("emails once it has gone 5 minutes without one", async () => {
      await reads(now, WAITING);
      await reads(now + GOAL_SCORE_WAIT_MS - 1, WAITING);
      expect(sent).toEqual([]);
      await reads(now + GOAL_SCORE_WAIT_MS, WAITING);
      expect(sent.map((email) => email.text.includes(WAITING.error))).toEqual([true]);
    });

    test("never holds back another match's failure, which emails at once and names it", async () => {
      await reads(now, WAITING, { fixtureCode: 2, ok: false, error: MATCH_ERROR });
      expect(sent.map((email) => [email.text.includes(MATCH_ERROR), email.text.includes(WAITING.error)])).toEqual([[true, false]]);
    });
  });

  test("with a match's score problem emails too, once a day like any failure (S15.1, S15.6, #904)", async () => {
    const problem = "Sportmonks sent no home score for match 7 at fullTime";
    const writes = { received: 0, inserted: 0, updated: 0 };
    const outcome = {
      ok: true as const,
      clubs: writes,
      players: writes,
      fixtures: writes,
      rounds: writes,
      scores: { received: 1, written: 0, problems: [{ fixtureCode: 7, problem }] },
    };
    for (const ranAt of [now, now + HOUR_MS]) {
      await t.mutation(internal.football.feed.sportmonksSync.record, { competition: 8, trigger: "cron", ranAt, outcome });
    }
    await everyJobRuns(t);
    expect(sent.map((email) => email.text.includes(problem))).toEqual([true]);
  });

  test("emails from every feed's own record of its run", async () => {
    const failed = { ok: false as const, error: ERROR };
    await t.mutation(internal.football.feed.sportmonksLateStats.record, { trigger: "manual", ranAt: now, outcome: failed });
    for (const feed of SIDE_FEEDS) await t.mutation(internal.admin.sideRuns.record, { feed, ranAt: now, outcome: failed });
    await t.mutation(internal.football.feed.sportmonksSync.record, { trigger: "manual", ranAt: now, outcome: failed });
    await t.mutation(internal.football.feed.sportmonksLive.recordTick, { ranAt: now, outcome: failed });
    await t.mutation(internal.football.feed.sportmonksPositionsSync.record, { trigger: "manual", ranAt: now, outcome: failed });
    await everyJobRuns(t);
    expect(sent.map((email) => email.subject)).toEqual(FEEDS.map(subjectOf));
  });

  test("emails nothing when the run succeeds", async () => {
    await tick(now, "ok");
    expect(sent).toEqual([]);
    expect(await sentToday(t)).toBe(0);
  });
});

describe("at most once a day for each feed", () => {
  test("a second failure the same day emails nothing", async () => {
    await tick(now);
    await tick(now + HOUR_MS);
    await tick(now + DAY_MS - 1);
    expect(sent).toHaveLength(1);
  });

  test("a failure the next day emails again", async () => {
    await tick(now);
    await tick(now + DAY_MS);
    expect(sent).toHaveLength(2);
  });

  test("each feed counts on its own", async () => {
    await tick(now);
    await seasonFails(now + HOUR_MS);
    await seasonFails(now + 2 * HOUR_MS);
    expect(sent.map((email) => email.subject)).toEqual([subjectOf("sportmonksLive"), subjectOf("sportmonks")]);
  });

  test("each Sportmonks competition counts on its own, its email naming it (#1414)", async () => {
    const failed = { ok: false as const, error: ERROR };
    for (const competition of [8, 501, 8]) {
      await t.mutation(internal.football.feed.sportmonksSync.record, { competition, trigger: "cron", ranAt: now, outcome: failed });
    }
    await everyJobRuns(t);
    expect(sent.map((email) => email.subject)).toEqual([
      `${PRODUCT_NAME}: ${FEED_NAMES.sportmonks.name}: Premier League failed`,
      `${PRODUCT_NAME}: ${FEED_NAMES.sportmonks.name}: Scottish Premiership failed`,
    ]);
  });

  test("a day is the gap since the last email, to the millisecond", () => {
    expect(emailsNow(null, now)).toBe(true);
    expect(emailsNow(now, now + FAILURE_EMAIL_GAP_MS - 1)).toBe(false);
    expect(emailsNow(now, now + FAILURE_EMAIL_GAP_MS)).toBe(true);
  });
});

describe("a failure that can't be emailed", () => {
  test("once the day's emails are gone, isn't sent, is logged, and the next failure tries again", async () => {
    await setSentToday(t, EMAILS_PER_DAY);
    const logged = silenceConsoleError();
    await tick(now);

    expect(sent).toEqual([]);
    expect(await sentToday(t)).toBe(EMAILS_PER_DAY);
    expect(logged).toHaveBeenCalledWith(`sportmonksLive failed, but the day's emails are all gone, so the admin wasn't emailed: ${ERROR}`);

    await setSentToday(t, 0);
    await tick(now + HOUR_MS);
    expect(sent).toHaveLength(1);
  });

  test("when the email service refuses it, is logged, and the next failure tries again (#1569)", async () => {
    fakeResend(500);
    const logged = silenceConsoleError();
    await tick(now);
    expect(logged).toHaveBeenCalledWith("The email saying sportmonksLive failed wasn't sent to the admin:", new Error("Resend refused the email (500): refused"));

    sent = fakeResend();
    await tick(now + HOUR_MS);
    expect(sent.map((email) => email.subject)).toEqual([subjectOf("sportmonksLive")]);
    await tick(now + 2 * HOUR_MS);
    expect(sent).toHaveLength(1);
  });

  test("a refused email for one Sportmonks competition never frees another's (#1569)", async () => {
    const failed = { ok: false as const, error: ERROR };
    const sportmonksFails = async (competition: number, ranAt: number) => {
      await t.mutation(internal.football.feed.sportmonksSync.record, { competition, trigger: "cron", ranAt, outcome: failed });
      await everyJobRuns(t);
    };
    await sportmonksFails(501, now);
    fakeResend(500);
    silenceConsoleError();
    await sportmonksFails(8, now);

    sent = fakeResend();
    await sportmonksFails(501, now + HOUR_MS);
    await sportmonksFails(8, now + HOUR_MS);
    expect(sent.map((email) => email.subject)).toEqual([`${PRODUCT_NAME}: ${FEED_NAMES.sportmonks.name}: Premier League failed`]);
  });
});
