// Sportmonks' past Premier League squads (#3091; spec/14 S14.16): after the Premier League's
// six-hourly read, each past season the site holds is read once and its men stored, so the link
// run can link a man who has since left the league.

import { expect, test, vi } from "vitest";
import { leagueSeasonsUrl, PAST_SQUAD_INCLUDES, seasonTeamsUrl } from "../../../../convex/football/sportmonks/sportmonks";
import { pastSquadMen } from "../../../../convex/football/sportmonks/sportmonksPastSquads";
import type { RawTeam } from "../../../../convex/football/sportmonks/sportmonksRaw";
import { freshConvex, pendingJobs, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM, sportmonksSeason } from "../../../support/recorded/sportmonks.payloads";
import { fakeSportmonks, PREMIER_LEAGUE, premierLeagueOn, REFUSED, syncs, useSportmonks } from "../../../support/convex/sportmonks.harness";
import { internal } from "../../../../convex/_generated/api";

useSportmonks();

const SEASON_IDS: Record<number, number> = { 2024: 23614, 2025: 25583 };
const LEAGUE = { id: PREMIER_LEAGUE, currentseason: { id: 26000, name: "2026/2027" }, seasons: Object.entries(SEASON_IDS).map(([year, id]) => ({ id, name: `${year}/${Number(year) + 1}` })) };
const squadsUrl = (season: number) => seasonTeamsUrl(SEASON_IDS[season], 1, PAST_SQUAD_INCLUDES);

/** Sportmonks as the harness fakes it, with the Premier League's seasons and each past season's
 *  squads (the Scottish recording's), `refuse` answering 403. */
function fakeWithPast(refuse?: string) {
  const fake = fakeSportmonks();
  const past: Record<string, unknown> = { [leagueSeasonsUrl(PREMIER_LEAGUE)]: { data: LEAGUE } };
  for (const season of Object.keys(SEASON_IDS)) past[squadsUrl(Number(season))] = { data: sportmonksSeason().teams, pagination: { has_more: false } };
  return vi.fn(async (url: string, init?: RequestInit) => {
    if (url === refuse) return Response.json({ message: REFUSED }, { status: 403 });
    return url in past ? Response.json(past[url]) : fake(url, init);
  });
}

async function holdPastSeasons(t: TestConvex, seasons: number[]) {
  await premierLeagueOn(t);
  await t.run(async (ctx) => {
    for (const season of seasons) await ctx.db.insert("pastSeasonPoints", { season, playerCode: 1, points: {} });
  });
}

async function run(t: TestConvex, fetch: ReturnType<typeof fakeWithPast>) {
  vi.stubGlobal("fetch", fetch);
  await t.action(internal.football.sportmonks.sportmonksSync.run, { trigger: "manual" });
}

const stored = (t: TestConvex) => t.run((ctx) => ctx.db.query("sportmonksPastSquadMen").collect());

test("S14.16: the Premier League's run stores each past season held, a row a man with his names and that season's club, and never reads it again", async () => {
  const t = freshConvex();
  await holdPastSeasons(t, [2024, 2025]);
  const first = fakeWithPast();
  await run(t, first);

  const men = await stored(t);
  expect(men.map(({ season, playerCode, clubCode }) => [season, playerCode, clubCode])).toEqual(
    [2024, 2025].flatMap((season) => [[season, SM.schmeichel, SM.celtic], [season, SM.kyogo, SM.celtic], [season, SM.tavernier, SM.rangers]]),
  );
  expect(men[0]).toMatchObject({ shortName: expect.any(String), fullName: expect.any(String), club: "Celtic" });
  expect(first).toHaveBeenCalledWith(squadsUrl(2024), expect.anything());

  const second = fakeWithPast();
  await run(t, second);
  const urls = second.mock.calls.map(([url]) => url);
  expect(urls).not.toContain(leagueSeasonsUrl(PREMIER_LEAGUE));
  expect(urls.filter((url) => url === squadsUrl(2024) || url === squadsUrl(2025))).toEqual([]);
  expect(await stored(t)).toHaveLength(men.length);
});

test("S14.36: a past season's failed read is logged and emailed naming the season, stores none of it, and the Premier League's run still links", async () => {
  const logged = silenceConsoleError();
  const t = freshConvex();
  await holdPastSeasons(t, [2024, 2025]);
  await run(t, fakeWithPast(squadsUrl(2025)));

  const failure = `squads for 2025 failed: ${squadsUrl(2025)} answered 403: ${REFUSED}`;
  const premierLeague = (await syncs(t)).find((row) => row.competition === PREMIER_LEAGUE);
  expect(premierLeague?.outcome.ok).toBe(true);
  expect(await t.run((ctx) => ctx.db.query("sportmonksFplLinks").first())).not.toBeNull();
  expect(logged).toHaveBeenCalledWith(expect.stringContaining(failure));
  const emails = await pendingJobs(t, internal.admin.feedFailureEmails.send);
  expect(emails.map((job) => job.args[0])).toEqual([expect.objectContaining({ feed: "sportmonksPastSquads", about: { failure: expect.stringContaining(failure) } })]);
  expect([...new Set((await stored(t)).map(({ season }) => season))]).toEqual([2024]);

  // The next run reads only the season still missing.
  const next = fakeWithPast();
  await run(t, next);
  expect(next).not.toHaveBeenCalledWith(squadsUrl(2024), expect.anything());
  expect([...new Set((await stored(t)).map(({ season }) => season))]).toEqual([2024, 2025]);
});

test("S14.16: a man in two squads in a season is stored once, under the club he joined last, his birth date only where sent", () => {
  const man = (start: string, born: string | null) => ({ player_id: 7, start, player: { id: 7, name: "Jadon Sancho", display_name: "Sancho", date_of_birth: born } });
  const teams: RawTeam[] = [
    { id: 1, name: "Chelsea", short_code: "CHE", players: [man("2025-01-30", null)] },
    { id: 2, name: "Manchester United", short_code: "MUN", players: [man("2021-07-23", null)] },
  ];
  expect(pastSquadMen(2024, teams)).toEqual([{ season: 2024, playerCode: 7, shortName: "Sancho", fullName: "Jadon Sancho", clubCode: 1, club: "Chelsea" }]);
  teams[0].players = [man("2025-01-30", "2000-03-25")];
  expect(pastSquadMen(2024, teams)[0].birthDate).toBe("2000-03-25");
});
