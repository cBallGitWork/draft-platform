// The one-off read of a competition's real tables (#3842), the season's and the live one, that stores nothing.

import { expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { liveStandingsUrl, matchOddsUrl } from "../../../../convex/football/feed/sportmonksUrls";
import { freshConvex } from "../../../support/convex/test.harness";
import { SM } from "../../../support/recorded/sportmonks.payloads";
import { fakeSportmonks, REFUSED, SCOTTISH, useSportmonks } from "../../../support/convex/sportmonks.harness";

useSportmonks();
/** Any match's id: the faked reads look only at the address. */
const ODDS_MATCH = 19427208;

test("both tables come back as sent, with the site's rows from each, and nothing is stored", async () => {
  const t = freshConvex();
  vi.stubGlobal("fetch", fakeSportmonks({}));
  const { season, live } = await t.action(internal.football.feed.sportmonksRecording.tables, { competition: SCOTTISH });
  expect(season).toMatchObject({ problem: null, data: [{ participant_id: SM.rangers }, { participant_id: SM.celtic }, {}] });
  expect(season.rows?.[1]).toMatchObject({ clubId: SM.celtic, position: 2, played: 18, points: 43 });
  expect(live).toMatchObject({ problem: null, rows: [{}, { played: 19, points: 44 }, {}] });
  expect(await t.run((ctx) => ctx.db.query("clubStandings").collect())).toEqual([]);
});

test("a live table the plan refuses says so, and the season's still comes back", async () => {
  const t = freshConvex();
  vi.stubGlobal("fetch", fakeSportmonks({ refuse: liveStandingsUrl(SCOTTISH) }));
  const { season, live } = await t.action(internal.football.feed.sportmonksRecording.tables, { competition: SCOTTISH });
  expect(season.problem).toBeNull();
  expect(live).toMatchObject({ data: null, rows: null });
  expect(live.problem).toContain(REFUSED);
});

test("the odds come back as sent, each read on its own, so one the plan refuses still shows the other", async () => {
  const t = freshConvex();
  const sent = [{ market_id: 1, label: "Home", value: "1.48" }];
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL) => (String(url) === matchOddsUrl(ODDS_MATCH) ? Response.json({ data: sent }) : Response.json({ message: REFUSED }, { status: 403 }))));
  const { withMatches, alone } = await t.action(internal.football.feed.sportmonksRecording.odds, { ids: [ODDS_MATCH] });
  expect(alone).toEqual({ data: sent, problem: null });
  expect(withMatches.data).toBeNull();
  expect(withMatches.problem).toBeTruthy();
});
