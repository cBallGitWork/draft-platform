import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
import { CRON_TRIGGER } from "./heartbeats/heartbeat";
import { LEAD_WAKE_CRON } from "./heartbeats/leadWake";
import { LATE_CHECK_EVERY } from "./admin/feeds";
import { FEED_SCHEDULES } from "./shared/feedSchedule";
import { DAILY_RUN_CRON } from "./positions/positionsSync";
import { PRUNE_EVERY } from "./shared/syncRuns";
import { OFFER_CHECK_EVERY } from "./trades/tradeClose";
import { WAIVER_CHECK_EVERY } from "./waivers/waiverRun";
import { DEADLINE_LETTER_CHECK_EVERY } from "./mail/deadlineLetter";

// The timed jobs: spec/20's "Timed jobs", Sportmonks' three (#1391, #1414, #1419), and the build
// pipeline's wake-up for the lead, the last below. FPL's and the Premier League's feeds, waiver runs
// and trade offers do nothing where `TIMED_JOBS_ON` is unset, as on development (#1997,
// heartbeats/heartbeat.ts's `timedJobsOn`): only the live site, which every release sets it on, runs them.
const crons = cronJobs();
/** A sync's argument when its cron starts it, so its run row says so. */
const BY_CRON = { trigger: CRON_TRIGGER } as const;

// Why six hours is soon enough: ARCHITECTURE.md. Each run downloads FPL's ~1.8 MB bootstrap, so running it more often costs bandwidth for nothing new.
crons.interval("football sync", FEED_SCHEDULES.football.every, internal.football.footballSync.run, BY_CRON);

// No cron runs the live ticks, FPL's (#28) and Sportmonks' (#1391): each runs every minute only
// near matches, scheduling its next, and the football syncs and late stats arm it (#1999,
// stats/liveTicks.ts).

// Late stats (#27, #3457): each competition's matches past full time and not yet locked, from
// Sportmonks, so one still unsettled when the live tick's window ends is still read, corrected and
// locked (spec/07).
crons.interval("late stats", FEED_SCHEDULES.matchStats.every, internal.football.sportmonks.sportmonksLateStats.run, BY_CRON);

// Waiver runs (#1198, spec/08): each league's at its own run times, UK time (waiverRun.ts).
crons.interval("waiver runs", WAIVER_CHECK_EVERY, internal.waivers.waiverRun.runDue, {});

// Trade offers (#383, spec/08): each open offer closes at the next deadline, when the trade
// deadline passes or a break starts (tradeClose.ts).
crons.interval("trade offers", OFFER_CHECK_EVERY, internal.trades.tradeClose.closeDue, {});

// Deadline letters (S16.5): each league's, 24 hours before its next deadline (mail/deadlineLetter.ts).
crons.interval("deadline letters", DEADLINE_LETTER_CHECK_EVERY, internal.mail.deadlineLetter.fileDue, {});

// The positions sync (#1194, spec/06): daily at 06:00 UK time, whatever the clocks (positionsSync.ts).
crons.cron("positions sync", DAILY_RUN_CRON, internal.positions.positionsSync.daily, {});

// Late feeds (S15.10, spec/15): each feed with no data past its expected gap emails the admin
// (admin/feeds.ts).
crons.interval("late feeds", LATE_CHECK_EVERY, internal.admin.feeds.emailLateFeeds, {});

// Clearing old run logs (#146, admin/runLogs.ts), then old sign-in asks (signInLinks.ts).
crons.interval("prune run logs", PRUNE_EVERY, internal.admin.runLogs.prune, {});

// Sportmonks' reads (#1391, #1414): each competition that is on, on the football sync's six hours.
// Only where SPORTMONKS_API_TOKEN is set; it reads nothing where it isn't (football/sportmonks/).
crons.interval("sportmonks sync", FEED_SCHEDULES.sportmonks.every, internal.football.sportmonks.sportmonksSync.run, BY_CRON);
// And the Scottish Premiership's lineups, for positions (#1419), at the positions sync's 06:00 UK time.
crons.cron("sportmonks positions", DAILY_RUN_CRON, internal.football.sportmonks.sportmonksPositionsSync.daily, {});
// And saved league data searched for FPL player codes no Sportmonks man links to (#3016), daily at
// the same hour, not after each link run (Craig, 8 Dec 2026, on #3024).
crons.cron("unlinked saved players", DAILY_RUN_CRON, internal.football.sportmonks.savedPlayerCodes.daily, {});

// Not one of spec/20's jobs but the build pipeline's: wakes the lead every half hour, since GitHub's
// schedule drops its passes (heartbeats/leadWake.ts). Only where its token is set: the development deployment, never the live one.
crons.cron("wake the lead", LEAD_WAKE_CRON, internal.heartbeats.leadWake.wake, {});

export default crons;
