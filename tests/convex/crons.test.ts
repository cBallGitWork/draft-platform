import { expect, test } from "vitest";
import crons from "../../convex/crons";

// spec/20, "Timed jobs": each is scheduled on the live site and on development, and nothing else
// starts any of them; the feeds, waiver runs and trade offers do nothing on development (#1997,
// heartbeats/timedJobs.test.ts). Without the football sync the league's data goes stale silently; without the
// live tick points stand still during matches; without late stats a match still unsettled when
// the live window ends is never read again; without waiver runs no claim is ever made (spec/08,
// #1198); without the offers' check an unanswered trade offer never closes (spec/08, #383);
// without the positions sync a player's positions and stars stand still (#1194); without the
// clean-up the run logs grow for ever. The lead's wake-up is the build pipeline's, not spec/20's,
// and does nothing where its token isn't set (heartbeats/leadWake.ts). Sportmonks is read on the
// football sync's schedule (#1391) and its lineups for positions daily (#1419, #1427); each does
// nothing where its token isn't set. The late-feeds check emails the admin about each feed late past
// its expected gap (S15.10, admin/feeds.ts). No cron runs the live ticks, FPL's and Sportmonks':
// each runs only near matches, arming itself (#1999, stats/liveTicks.test.ts). Saved league data is
// searched daily for players no Sportmonks man links to (S14.16; Craig, 8 Dec 2026, on #3024), and
// each league's deadline letters are filed a day before its deadline (S16.5, S16.14; Craig, 10 Dec
// 2026, on #2971).
test("S15.10 S16.5 S16.14: exactly eleven timed jobs run: football and Sportmonks every six hours, late stats every 10 minutes, waiver runs and trade offers every 5 minutes, the late-feeds check every 5 minutes, deadline letters every 15 minutes, positions and the unlinked players' search daily at 06:00 UK, clean-up daily, and the lead's wake-up every half hour", () => {
  expect(crons.crons).toEqual({
    "football sync": { name: "football/footballSync:run", args: [{ trigger: "cron" }], schedule: { type: "interval", hours: 6 } },
    "late stats": { name: "football/sportmonks/sportmonksLateStats:run", args: [{ trigger: "cron" }], schedule: { type: "interval", minutes: 10 } },
    "waiver runs": { name: "waivers/waiverRun:runDue", args: [{}], schedule: { type: "interval", minutes: 5 } },
    "trade offers": { name: "trades/tradeClose:closeDue", args: [{}], schedule: { type: "interval", minutes: 5 } },
    "prune run logs": { name: "admin/runLogs:prune", args: [{}], schedule: { type: "interval", hours: 24 } },
    "sportmonks sync": { name: "football/sportmonks/sportmonksSync:run", args: [{ trigger: "cron" }], schedule: { type: "interval", hours: 6 } },
    // 05:00 and 06:00 UTC, and only the one at 06:00 UK runs it (sportmonksPositionsSync.daily).
    "sportmonks positions": { name: "football/sportmonks/sportmonksPositionsSync:daily", args: [{}], schedule: { type: "cron", cron: "0 5,6 * * *" } },
    "unlinked saved players": { name: "football/sportmonks/savedPlayerCodes:daily", args: [{}], schedule: { type: "cron", cron: "0 5,6 * * *" } },
    "deadline letters": { name: "mail/deadlineLetter:fileDue", args: [{}], schedule: { type: "interval", minutes: 15 } },
    "late feeds": { name: "admin/feeds:emailLateFeeds", args: [{}], schedule: { type: "interval", minutes: 5 } },
    "wake the lead":{ name: "heartbeats/leadWake:wake", args: [{}], schedule: { type: "cron", cron: "19,49 * * * *" } },
  });
});
