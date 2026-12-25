// The dashboard's feeds tab (#35; spec/15 The admin): reached from the dashboard's tabs by the
// admin alone; each feed's last arrival and state, the matches whose scoring is behind, and the
// stat corrections that came after a lock.

import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ALWAYS_OWED, judgeFeed } from "../../../convex/admin/feedState";
import { FEED_NAMES, FEED_SCHEDULES, lateAfterMs } from "../../../convex/football/feed/feedSchedule";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { ADMIN_FEEDS_PATH, ADMIN_PATH } from "../../../src/admin/paths";
import type { FeedsReport } from "../../../src/admin/seam";
import { ADMIN_TITLE, feedsTabWords, positionsTabWords, tabWaitingLabel } from "../../../src/admin/words";
import {
  behindColumns,
  behindTitle,
  changeWords,
  correctedStatWords,
  correctionColumns,
  correctionsTitle,
  feedColumns,
  feedsLoadingWords,
  feedStateWords,
  feedsTitle,
  lastErrorWords,
  leaguesSkippedTitle,
  listedWords,
  neverWords,
  noCorrectionsWords,
  noneBehindWords,
  noneSkippedWords,
  openFeedLabel,
  stateSinceWords,
  toMatchPageWords,
} from "../../../src/admin/feedsTab/words";
import { matchPath } from "../../../src/competition/paths";
import { whenWords } from "../../../src/shared/when/words";
import { expectColumnHeads } from "../../support/src/columnHeads";
import { admin, commissioner, expectSentToLeagues, openApp } from "../../support/src/shell.harness";

const NOW = Date.parse("2026-10-17T12:00:00Z");
const NONE_ON_RECORD = { stateSince: null, lastRunAt: null, lastSuccessAt: null, lastError: null, emailedAt: null };

/** Every feed with no run on record, nothing behind and no correction. */
const QUIET: FeedsReport = {
  now: NOW,
  feeds: [
    { feed: "sportmonks", state: "notRunningYet", ...NONE_ON_RECORD },
    { feed: "sportmonksPositions", state: "notRunningYet", ...NONE_ON_RECORD },
    { feed: "matchStats", state: "notRunningYet", ...NONE_ON_RECORD },
    { feed: "sportmonksLive", state: "notRunningYet", ...NONE_ON_RECORD },
  ],
  behind: [],
  moreBehind: false,
  moreCorrections: false,
  corrections: [],
  skippedLeagues: [],
};

/** `report` with one feed's row replaced. */
function withFeed(report: FeedsReport, row: FeedsReport["feeds"][number]): FeedsReport {
  return { ...report, feeds: report.feeds.map((each) => (each.feed === row.feed ? row : each)) };
}

const openFeeds = (feeds: FeedsReport = QUIET) => openApp(ADMIN_FEEDS_PATH, admin, { admin: { feeds } });

const feedsTable = async () => within(await screen.findByRole("table", { name: feedsTitle }));
/** The feeds table's row for `name`. */
async function feedRow(name: string) {
  const row = (await feedsTable()).getByRole("button", { name: openFeedLabel(name) }).closest("tr");
  if (row === null) throw new Error(`no row for ${name}`);
  return row;
}
/** The picked feed's panel. */
const picked = async (name: string) => within(await screen.findByRole("region", { name }));

describe("reaching the feeds", () => {
  it("the admin moves between the dashboard's tabs, and the one he is on is marked", async () => {
    const app = openApp(ADMIN_PATH, admin, { admin: { feeds: QUIET } });
    await userEvent.click(await screen.findByRole("link", { name: feedsTabWords }));
    expect(await screen.findByRole("region", { name: feedsTitle })).toBeTruthy();
    expect(app.path()).toBe(ADMIN_FEEDS_PATH);
    expect(screen.getByRole("heading", { level: 1, name: ADMIN_TITLE })).toBeTruthy();
    expect(screen.getByRole("link", { name: feedsTabWords }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: positionsTabWords }).getAttribute("aria-current")).toBeNull();

    await userEvent.click(screen.getByRole("link", { name: positionsTabWords }));
    expect(app.path()).toBe(ADMIN_PATH);
  });

  it("anyone else is sent back to Your leagues", async () => {
    await expectSentToLeagues(ADMIN_FEEDS_PATH, commissioner);
  });

  it("says so while the feeds load", async () => {
    openApp(ADMIN_FEEDS_PATH, admin, { admin: {} });
    expect(await screen.findByRole("status")).toHaveProperty("textContent", feedsLoadingWords);
  });
});

describe("the feeds", () => {
  it("#35 Done: a feed stopped past its schedule shows as late, in the event colour, with when it last arrived", async () => {
    const stoppedAt = NOW - lateAfterMs(FEED_SCHEDULES.sportmonks) - MINUTE_MS;
    const runs = { lastRun: { ranAt: stoppedAt, failure: null }, lastSuccessAt: stoppedAt };
    const state = judgeFeed(runs, lateAfterMs(FEED_SCHEDULES.sportmonks), ALWAYS_OWED, NOW);
    openFeeds(withFeed(QUIET, { feed: "sportmonks", state, stateSince: null, lastRunAt: stoppedAt, lastSuccessAt: stoppedAt, lastError: null, emailedAt: null }));

    const row = within(await feedRow(FEED_NAMES.sportmonks.name));
    expect(row.getByText(feedStateWords.late).className).toContain("text-event");
    expect(row.getByText("6 hours ago")).toBeTruthy();
    expect((await picked(FEED_NAMES.sportmonks.name)).getByText(whenWords(stoppedAt))).toBeTruthy();
  });

  it("a failing feed shows its last error and when it came", async () => {
    const lastError = { at: NOW - 10 * MINUTE_MS, error: "Sportmonks answered 503", matches: [] };
    const emailedAt = NOW - 9 * MINUTE_MS;
    openFeeds(withFeed(QUIET, { feed: "matchStats", state: "failing", stateSince: null, lastRunAt: lastError.at, lastSuccessAt: NOW - 3 * HOUR_MS, lastError, emailedAt }));

    const row = within(await feedRow(FEED_NAMES.matchStats.name));
    expect(row.getByText(feedStateWords.failing).className).toContain("text-event");
    expect(row.getByText("3 hours ago")).toBeTruthy();
    const panel = await picked(FEED_NAMES.matchStats.name);
    expect(panel.getByText(lastErrorWords(lastError.at)).closest("p")!.textContent).toBe(`${lastErrorWords(lastError.at)} Sportmonks answered 503`);
    expect(panel.getByText(whenWords(emailedAt))).toBeTruthy();
  });

  it("#2272 lists the feeds that need him first, opens the first, and a press opens another", async () => {
    openFeeds(withFeed(withFeed(QUIET, { ...NONE_ON_RECORD, feed: "sportmonksLive", state: "failing" }), { ...NONE_ON_RECORD, feed: "matchStats", state: "late" }));

    const names = (await feedsTable()).getAllByRole("rowheader").map((cell) => cell.textContent);
    expect(names).toEqual([FEED_NAMES.sportmonksLive, FEED_NAMES.matchStats, FEED_NAMES.sportmonks, FEED_NAMES.sportmonksPositions].map(({ name }) => name));
    expect(await picked(FEED_NAMES.sportmonksLive.name)).toBeTruthy();

    await userEvent.click((await feedsTable()).getByRole("button", { name: openFeedLabel(FEED_NAMES.sportmonks.name) }));
    expect(await picked(FEED_NAMES.sportmonks.name)).toBeTruthy();
    expect(screen.queryByRole("region", { name: FEED_NAMES.sportmonksLive.name })).toBeNull();
  });

  it("#2272 counts the feeds late or failing on the tab, and nothing when none is", async () => {
    openFeeds(withFeed(withFeed(QUIET, { ...NONE_ON_RECORD, feed: "sportmonksLive", state: "failing" }), { ...NONE_ON_RECORD, feed: "matchStats", state: "late" }));
    expect(await screen.findByRole("link", { name: tabWaitingLabel(feedsTabWords, 2) })).toBeTruthy();
    cleanup();
    openFeeds();
    expect(await screen.findByRole("link", { name: feedsTabWords })).toBeTruthy();
  });

  it("a feed on time is plain, one between seasons says so, muted, and one never run says Never", async () => {
    const report = withFeed(withFeed(QUIET, { feed: "sportmonksLive", state: "fine", stateSince: null, lastRunAt: NOW - 2 * MINUTE_MS, lastSuccessAt: NOW - 2 * MINUTE_MS, lastError: null, emailedAt: null }), {
      feed: "sportmonksPositions",
      state: "betweenSeasons",
      stateSince: null,
      lastRunAt: NOW - 3 * DAY_MS,
      lastSuccessAt: NOW - 3 * DAY_MS,
      lastError: null,
      emailedAt: null,
    });
    openFeeds(report);

    const live = within(await feedRow(FEED_NAMES.sportmonksLive.name));
    expect(live.getByText(feedStateWords.fine).className).not.toMatch(/text-event|text-muted/);
    expect(live.getByText("2 minutes ago")).toBeTruthy();
    const positions = within(await feedRow(FEED_NAMES.sportmonksPositions.name));
    expect(positions.getByText(feedStateWords.betweenSeasons).className).toContain("text-muted");
    expect(positions.getByText("3 days ago")).toBeTruthy();
    const season = within(await feedRow(FEED_NAMES.sportmonks.name));
    expect(season.getByText(neverWords)).toBeTruthy();
    expect(season.getByText(feedStateWords.notRunningYet).className).toContain("text-muted");
  });

  it("a Sportmonks feed has a row for each competition, named with it, one failing on its own (#1414)", async () => {
    const lastError = { at: NOW - HOUR_MS, error: "answered 403", matches: [] };
    openFeeds({
      ...QUIET,
      feeds: [
        { feed: "sportmonks", competition: "Scottish Premiership", state: "fine", stateSince: null, lastRunAt: NOW - HOUR_MS, lastSuccessAt: NOW - HOUR_MS, lastError: null, emailedAt: null },
        { feed: "sportmonks", competition: "Premier League", state: "failing", stateSince: null, lastRunAt: lastError.at, lastSuccessAt: null, lastError, emailedAt: null },
      ],
    });

    expect(within(await feedRow(`${FEED_NAMES.sportmonks.name}: Scottish Premiership`)).getByText(feedStateWords.fine)).toBeTruthy();
    expect(within(await feedRow(`${FEED_NAMES.sportmonks.name}: Premier League`)).getByText(feedStateWords.failing).className).toContain("text-event");
  });
});

describe("the feeds table", () => {
  it("heads each column with its short word, named by its long one", async () => {
    openFeeds();
    expectColumnHeads(await screen.findByRole("table", { name: feedsTitle }), Object.values(feedColumns));
  });
});

describe("corrections", () => {
  it("says so when more came than it shows, never cutting them silently", async () => {
    const correction = { fixtureCode: 1, match: { home: "Hull City", away: "Everton" }, playerCode: 7, player: "Saka", seenAt: NOW, changes: [{ stat: "assists", locked: 0, sent: 1 }] };
    openFeeds({ ...QUIET, corrections: [correction], moreCorrections: true });

    expect(within(await screen.findByRole("region", { name: correctionsTitle })).getByText(listedWords(1, true))).toBeTruthy();
  });
});

describe("scoring", () => {
  it("says how many matches are behind, as a figure, and names each with its full time", async () => {
    const fullTimeAt = NOW - 3 * HOUR_MS;
    openFeeds({ ...QUIET, behind: [{ fixtureCode: 1, match: { home: "Hull City", away: "Everton" }, fullTimeAt, missing: ["Pickford", "Tarkowski", "Mykolenko", "Beto"] }], moreBehind: true });

    expect(within(await screen.findByRole("region", { name: behindTitle })).getByText("1+")).toBeTruthy();
    const table = await screen.findByRole("table", { name: behindTitle });
    expectColumnHeads(table, Object.values(behindColumns));
    expect(within(table).getByRole("rowheader").textContent).toBe("Hull City v Everton");
    expect(within(table).getByText(whenWords(fullTimeAt))).toBeTruthy();
    expect(within(table).getByText("Pickford, Tarkowski, Mykolenko and 1 more")).toBeTruthy();
  });

  it("a correction after the lock shows the player, the match and the stat as locked and as sent", async () => {
    const seenAt = NOW - HOUR_MS;
    const changes = [{ stat: "assists", locked: 1, sent: 0 }, { stat: "saves", locked: 2, sent: 3 }];
    openFeeds({ ...QUIET, corrections: [{ fixtureCode: 1, match: null, playerCode: 7, player: "Ndiaye", seenAt, changes }] });

    const table = await screen.findByRole("table", { name: correctionsTitle });
    expectColumnHeads(table, Object.values(correctionColumns));
    const rows = within(table).getAllByRole("row").slice(1).map((row) => row.textContent);
    expect(rows).toEqual(changes.map((change) => `NdiayeMatch 1${correctedStatWords(change.stat)}${changeWords(change)}${whenWords(seenAt)}`));
  });

  it("says so when nothing is behind and no stat changed after a lock", async () => {
    openFeeds();
    expect(await screen.findByText(noneBehindWords)).toBeTruthy();
    expect(screen.getByText(noCorrectionsWords)).toBeTruthy();
  });

  it("lists each league the feed skipped and when, with how many, or None", async () => {
    const skippedAt = NOW - HOUR_MS;
    openFeeds({ ...QUIET, skippedLeagues: [{ leagueId: "league-1" as FeedsReport["skippedLeagues"][number]["leagueId"], name: "Tim Hortons", skippedAt }] });
    const panel = within(await screen.findByRole("region", { name: leaguesSkippedTitle }));
    expect(panel.getByRole("term").textContent).toBe("Tim Hortons");
    expect(panel.getByRole("definition").textContent).toBe(whenWords(skippedAt));
    expect(panel.getByText("1")).toBeTruthy();

    cleanup();
    openFeeds();
    const none = within(await screen.findByRole("region", { name: leaguesSkippedTitle }));
    expect(none.getByText(noneSkippedWords)).toBeTruthy();
    expect(none.getByText("0")).toBeTruthy();
  });

  it("S15.5: a failing feed says since when, and a score problem links to its match's page", async () => {
    const since = NOW - HOUR_MS;
    const lastError = { at: NOW, error: "the goals sent for Newcastle add up to 1", matches: [{ fixtureCode: 7, match: { home: "Newcastle", away: "Chelsea" } }] };
    openFeeds(withFeed(QUIET, { feed: "sportmonksLive", ...NONE_ON_RECORD, state: "failing", stateSince: since, lastError }));
    const panel = await picked(FEED_NAMES.sportmonksLive.name);
    expect(panel.getByText(stateSinceWords("failing", since))).toBeTruthy();
    expect(panel.getByRole("link", { name: toMatchPageWords("Newcastle v Chelsea") }).getAttribute("href")).toBe(matchPath(7));
    expect(within(await screen.findByRole("region", { name: feedsTitle })).getByText("1")).toBeTruthy();
  });
});
