// A feed with no data past its expected gap is late, and emails the admin as a failing one does
// (S15.10, spec/15): the check the "late feeds" cron runs (admin/feeds.ts's `emailLateFeeds`).

import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { TIMED_JOBS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { FEED_NAMES, lateAfterSetting } from "../../../convex/football/feed/feedSchedule";
import { PRODUCT_NAME } from "../../../convex/shared/product";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { recordRun } from "../../support/convex/feeds.harness";
import { ADMIN, fakeResend, signInDeployment, type SentEmail } from "../../support/convex/signIn.harness";
import { everyJobRuns, type TestConvex } from "../../support/convex/test.harness";

const LATE_SUBJECT = `${PRODUCT_NAME}: ${FEED_NAMES.sportmonks.name}: Scottish Premiership is late`;

let t: TestConvex;
let sent: SentEmail[];
let now: number;
beforeEach(async () => {
  t = await signInDeployment();
  sent = fakeResend();
  now = Date.now();
  vi.stubEnv(TIMED_JOBS_SETTING, "1");
  await t.mutation(internal.admin.platformSettings.setSettings, { [lateAfterSetting("sportmonks")]: 60 });
  await recordRun(t, "sportmonks", now);
});

/** The late check at `at`, and the email it schedules sent. */
async function checkAt(at: number) {
  vi.setSystemTime(at);
  await t.mutation(internal.admin.feeds.emailLateFeeds, {});
  await everyJobRuns(t);
}

test("S15.10: a feed past the gap the admin set emails the admin which feed, its gap and when it last arrived", async () => {
  await checkAt(now + HOUR_MS);
  expect(sent).toEqual([]);

  await checkAt(now + HOUR_MS + MINUTE_MS);
  expect(sent).toHaveLength(1);
  expect(sent[0].to).toBe(ADMIN);
  expect(sent[0].subject).toBe(LATE_SUBJECT);
  expect(sent[0].text).toContain("longer than its expected gap of 60 minutes");
  // 09:00 UTC on 20 Oct 2026 is 10:00 in London.
  expect(sent[0].text).toContain("It last arrived on Tuesday 20 October at 10am BST.");
});

test("S15.10: a feed still late emails at most once a day, as a failing one does", async () => {
  for (const at of [now + 2 * HOUR_MS, now + 3 * HOUR_MS, now + DAY_MS + HOUR_MS]) await checkAt(at);
  expect(sent.map((email) => email.subject)).toEqual([LATE_SUBJECT]);

  await checkAt(now + DAY_MS + 2 * HOUR_MS + MINUTE_MS);
  expect(sent).toHaveLength(2);
});

test("S15.10: where timed jobs are off, no feed runs, so none emails late", async () => {
  vi.stubEnv(TIMED_JOBS_SETTING, "");
  await checkAt(now + DAY_MS);
  expect(sent).toEqual([]);
});
