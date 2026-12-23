import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";
import { CRON_TRIGGER } from "./heartbeats/heartbeat";
import { LEAD_WAKE_CRON } from "./heartbeats/leadWake";
import { LATE_CHECK_EVERY } from "./admin/feeds";
import { DAILY_RUN_CRON, FEED_SCHEDULES } from "./shared/feedSchedule";
import { PRUNE_EVERY } from "./shared/syncRuns";
import { OFFER_CHECK_EVERY } from "./trades/tradeClose";
import { WAIVER_CHECK_EVERY } from "./waivers/waiverTimes";
import { DEADLINE_LETTER_CHECK_EVERY } from "./mail/deadlineLetter";

// The timed jobs: spec/20's "Timed jobs", and the build pipeline's wake-up for the lead, the last
// below. The feeds, waiver runs and trade offers do nothing where `TIMED_JOBS_ON` is unset, as on development (#1997,
// heartbeats/heartbeat.ts's `timedJobsOn`): only the live site, which every release sets it on, runs them.
const crons = cronJobs();
/** A sync's argument when its cron starts it, so its run row says so. */
const BY_CRON = { trigger: CRON_TRIGGER } as const;

// No cron runs the live tick (#1391): it runs every minute only near matches, scheduling its next,
// and the six-hourly read and late stats arm it (#1999, stats/liveTicks.ts).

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

// Late feeds (S15.10, spec/15): each feed with no data past its expected gap emails the admin
// (admin/feeds.ts).
crons.interval("late feeds", LATE_CHECK_EVERY, internal.admin.feeds.emailLateFeeds, {});

// Clearing old run logs (#146, admin/runLogs.ts), then old sign-in asks (signInLinks.ts).
crons.interval("prune run logs", PRUNE_EVERY, internal.admin.runLogs.prune, {});

// Sportmonks' clubs, players and fixtures (#1391, #1414): each competition that is on, every six
// hours; why that is soon enough: ARCHITECTURE.md.
// Only where SPORTMONKS_API_TOKEN is set; it reads nothing where it isn't (football/sportmonks/).
crons.interval("sportmonks sync", FEED_SCHEDULES.sportmonks.every, internal.football.sportmonks.sportmonksSync.run, BY_CRON);
// And the played matches' lineups, for positions (#1194, #1427, spec/06): daily at 06:00 UK time, whatever the clocks.
crons.cron("sportmonks positions", DAILY_RUN_CRON, internal.football.sportmonks.sportmonksPositionsSync.daily, {});

// Not one of spec/20's jobs but the build pipeline's: wakes the lead every half hour, since GitHub's
// schedule drops its passes (heartbeats/leadWake.ts). Only where its token is set: the development deployment, never the live one.
crons.cron("wake the lead", LEAD_WAKE_CRON, internal.heartbeats.leadWake.wake, {});

export default crons;
