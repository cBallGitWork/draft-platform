// The one-off read of a competition's real tables (#3842), the season's and the live one, that stores nothing.

import { expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { liveStandingsUrl } from "../../../../convex/football/feed/sportmonksUrls";
import { freshConvex } from "../../../support/convex/test.harness";
import { SM } from "../../../support/recorded/sportmonks.payloads";
import { fakeSportmonks, REFUSED, SCOTTISH, useSportmonks } from "../../../support/convex/sportmonks.harness";

useSportmonks();

test("both tables come back as sent, with the site's rows from each, and nothing is stored", async () => {
  const t = freshConvex();
  vi.stubGlobal("fetch", fakeSportmonks({}));
  const { season, live } = await t.action(internal.football.feed.sportmonksRecording.tables, { competition: SCOTTISH });
  expect(season).toMatchObject({ problem: null, data: [{ participant_id: SM.celtic }, {}, {}] });
  expect(season.rows?.[0]).toMatchObject({ clubId: SM.celtic, position: 1, played: 11, points: 28 });
  expect(live).toMatchObject({ problem: null, rows: [{ played: 12, points: 31 }, {}, {}] });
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
