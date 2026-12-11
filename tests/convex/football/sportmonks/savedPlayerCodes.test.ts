// The FPL player codes saved league data still holds with no Sportmonks link (#3016): what the
// players switch waits on (Craig, 12 Nov 2026, on #1423: "Wait for every link"), each with how long
// it has waited. The link run itself: fplLinksSync.test.ts.

import { expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/sportmonks/sportmonks";
import { ANN, freshLeague } from "../../../support/convex/leagues.harness";
import { bothFeedsHeld } from "../../../support/convex/sportmonks.harness";
import { insertPlayerLinks, sportmonksIdOf } from "../../../support/convex/footballRows.harness";
import { FPL_BOOTSTRAP_URL } from "../../../../convex/football/football";
import { saveSetting } from "../../../../convex/shared/platformSettingRows";
import { fakeFetch, freshConvex, MADE_UP_CODES, pendingJobs, SLOW_TEST } from "../../../support/convex/test.harness";
import { PLAYER_CODE, recordedFpl } from "../../../support/recorded/fpl.payloads";

const RAN_AT = Date.parse("2026-11-12T06:00:00Z");
const LATER = RAN_AT + 6 * 60 * 60_000;
const unlinkedCodes = internal.football.sportmonks.savedPlayerCodes;

/** FPL codes no Sportmonks man links to: a squad's, a lineup bench's and a past season's man. */
const [IN_SQUAD, ON_BENCH, PAST_SEASON] = [MADE_UP_CODES + 1, MADE_UP_CODES + 2, MADE_UP_CODES + 3];

async function leagueHoldingUnlinkedMen() {
  const { t, leagueId, teams } = await freshLeague({ managers: [ANN] });
  const [teamId] = teams;
  await bothFeedsHeld(t, RAN_AT);
  await t.mutation(internal.football.sportmonks.fplLinksSync.link, { ranAt: RAN_AT });
  const squadRowId = await t.run(async (ctx) => {
    await ctx.db.insert("squadPlayers", { leagueId, teamId: teamId!, playerCode: PLAYER_CODE.saka });
    await ctx.db.insert("lineups", { leagueId, teamId: teamId!, fromGameweek: 1, starters: [], bench: [ON_BENCH, PLAYER_CODE.saka] });
    await ctx.db.insert("pastSeasonPoints", { season: 2024, playerCode: PAST_SEASON, points: {} });
    return ctx.db.insert("squadPlayers", { leagueId, teamId: teamId!, playerCode: IN_SQUAD });
  });
  return { t, squadRowId };
}

test("S14.16: the admin's list holds every FPL code in saved league data with no Sportmonks link, a linked man never", SLOW_TEST, async () => {
  const { t } = await leagueHoldingUnlinkedMen();

  await t.action(unlinkedCodes.findUnlinked, { ranAt: RAN_AT });

  const listed = await t.query(unlinkedCodes.unlinkedSaved, {});
  expect(listed.map(({ fplCode }) => fplCode).sort()).toEqual([IN_SQUAD, ON_BENCH, PAST_SEASON]);
  expect(listed.every(({ since, name }) => since === RAN_AT && name === null)).toBe(true);
});

test("S14.16: a man who has left the Premier League is named on the admin's list from the latest past season's FPL list", async () => {
  const t = freshConvex();
  await t.run(async (ctx) => {
    await ctx.db.insert("pastSeasonPlayers", { season: 2023, playerCode: PAST_SEASON, shortName: "Morris", fullName: "C. Morris", club: "Luton" });
    await ctx.db.insert("pastSeasonPlayers", { season: 2024, playerCode: PAST_SEASON, shortName: "Morris", fullName: "Carlton Morris", club: "Luton" });
  });

  await t.mutation(unlinkedCodes.noteUnlinked, { fplCodes: [PAST_SEASON], ranAt: RAN_AT });

  expect(await t.query(unlinkedCodes.unlinkedSaved, {})).toEqual([{ fplCode: PAST_SEASON, name: "Carlton Morris", since: RAN_AT }]);
});

test("S14.16: a man still unlinked keeps how long he has waited, and one no longer held comes off the list", SLOW_TEST, async () => {
  const { t, squadRowId } = await leagueHoldingUnlinkedMen();
  await t.action(unlinkedCodes.findUnlinked, { ranAt: RAN_AT });

  await t.run(async (ctx) => {
    await ctx.db.delete("squadPlayers", squadRowId);
    await ctx.db.insert("playerRoleStars", { playerCode: MADE_UP_CODES + 4, matches: 1, ratings: [] });
  });
  await t.action(unlinkedCodes.findUnlinked, { ranAt: LATER });

  expect(await t.query(unlinkedCodes.unlinkedSaved, {})).toEqual([
    expect.objectContaining({ since: RAN_AT }),
    expect.objectContaining({ since: RAN_AT }),
    { fplCode: MADE_UP_CODES + 4, name: null, since: LATER },
  ]);
  const codes = (await t.query(unlinkedCodes.unlinkedSaved, {})).map(({ fplCode }) => fplCode);
  expect(codes).not.toContain(IN_SQUAD);
});

// Once a day at 06:00 UK, not after each six-hourly link run, as it reads every row of about 20
// tables (Craig, 8 Dec 2026, on #3024); only where Sportmonks is read, as the links come from there.
test.each([
  ["a winter 06:00 UTC, Sportmonks read", 1, "token", "2026-11-10T06:00:00Z"],
  ["a winter 05:00 UTC, Sportmonks read", 0, "token", "2026-11-10T05:00:00Z"],
  ["a summer 05:00 UTC, Sportmonks read", 1, "token", "2027-07-10T05:00:00Z"],
  ["a winter 06:00 UTC, Sportmonks not read", 0, "", "2026-11-10T06:00:00Z"],
])("S14.16: the daily cron at %s starts %i searches", async (_, searches, token, at) => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(at));
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, token);
  const t = freshConvex();

  await t.mutation(unlinkedCodes.daily, {});

  const pending = await pendingJobs(t, unlinkedCodes.findUnlinked);
  expect(pending.map((job) => job.args)).toEqual(Array.from({ length: searches }, () => [{ ranAt: Date.parse(at) }]));
});

test("S14.16: a search run by hand notes the codes it finds as found now", SLOW_TEST, async () => {
  const { t } = await leagueHoldingUnlinkedMen();
  vi.useFakeTimers();
  vi.setSystemTime(LATER);

  await t.action(unlinkedCodes.findUnlinked, {});

  expect((await t.query(unlinkedCodes.unlinkedSaved, {})).map(({ since }) => since)).toEqual([LATER, LATER, LATER]);
});

/** FPL's recorded men all linked but Saka, a deadline-day signing, with players keyed on `key`. */
async function sakaUnlinkedOn(key: "fplCode" | "sportmonksId") {
  const t = freshConvex();
  const { bootstrap } = recordedFpl();
  vi.stubGlobal("fetch", fakeFetch(new Map([[FPL_BOOTSTRAP_URL, bootstrap]])));
  await t.run(async (ctx) => {
    await insertPlayerLinks(ctx, bootstrap.elements.filter(({ code }) => code !== PLAYER_CODE.saka));
    await saveSetting(ctx, "playerKey", key);
  });
  await t.action(unlinkedCodes.findUnlinked, { ranAt: RAN_AT });
  return t.query(unlinkedCodes.unlinkedSaved, {});
}

test("S20.35: once players are on Sportmonks' ids, a man FPL lists whom no link places, hidden, waits on the admin's list", async () => {
  expect(await sakaUnlinkedOn("sportmonksId")).toEqual([{ fplCode: PLAYER_CODE.saka, name: null, since: RAN_AT }]);
});

test("S20.35: once players are on Sportmonks' ids, a saved man's Sportmonks id and a stand-in key never go on the admin's list", async () => {
  const { t, leagueId, teams } = await freshLeague({ managers: [ANN] });
  const { bootstrap } = recordedFpl();
  vi.stubGlobal("fetch", fakeFetch(new Map([[FPL_BOOTSTRAP_URL, bootstrap]])));
  await t.run(async (ctx) => {
    await insertPlayerLinks(ctx, bootstrap.elements);
    await saveSetting(ctx, "playerKey", "sportmonksId");
    await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0]!, playerCode: sportmonksIdOf({ code: PLAYER_CODE.saka }) });
    await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0]!, playerCode: IN_SQUAD });
  });
  await t.action(unlinkedCodes.findUnlinked, { ranAt: RAN_AT });
  expect(await t.query(unlinkedCodes.unlinkedSaved, {})).toEqual([]);
});

test("S20.35: while players are on FPL's codes, a man FPL lists is never hidden, so he isn't on the list for it", async () => {
  expect(await sakaUnlinkedOn("fplCode")).toEqual([]);
});
