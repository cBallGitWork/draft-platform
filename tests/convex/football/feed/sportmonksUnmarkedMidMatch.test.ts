// A match the admin marks abandoned and then unmarks while it is still being played (#4308; spec/05
// S05.46, spec/10 S10.24): the reads after the undo bring its stats back, and the commentary gives
// each points movement one line. The league and its match are sportmonksLeague.harness.ts's.

import { expect, test, vi } from "vitest";
import { api } from "../../../../convex/_generated/api";
import { SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/feed/sportmonksUrls";
import type { RawFixture } from "../../../../convex/football/feed/sportmonksRaw";
import { SPORTMONKS_STAT_IDS } from "../../../../convex/football/feed/sportmonksStats";
import { MINUTE_MS } from "../../../../convex/shared/time";
import { annsScoredGame, HULL_KEEPER, nameOf } from "../../../support/convex/gameweekScores.harness";
import { actingAs, ADMIN } from "../../../support/convex/leagues.harness";
import { HULL_EVERTON } from "../../../support/convex/matchStats.harness";
import { TOKEN } from "../../../support/convex/sportmonks.harness";
import { LEAGUE_LIVE_READ, liveRead, readLeague, tickReads } from "../../../support/convex/sportmonksLeague.harness";
import { silenceConsoleError } from "../../../support/convex/test.harness";
import { SM } from "../../../support/recorded/sportmonks.payloads";

/** Hull's keeper sent on `minutes` with `saves`. */
const keeperOn = (minutes: number, saves: number) => (raw: RawFixture) => {
  const details = raw.lineups!.find((man) => man.player_id === SM.schmeichel)!.details!;
  details.find((detail) => detail.type_id === SPORTMONKS_STAT_IDS.minutes)!.data!.value = minutes;
  details.find((detail) => detail.type_id === SPORTMONKS_STAT_IDS.saves)!.data!.value = saves;
};

test("S05.46 S10.24: a mark taken off mid-match gives each of the keeper's points movements one line, from the read after the undo", async () => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  const league = await readLeague();
  const { t } = league;
  // A mark makes the gameweek final, which asks for its recap, and Claude isn't set up here.
  silenceConsoleError();

  await tickReads(t, LEAGUE_LIVE_READ - 10 * MINUTE_MS, liveRead(keeperOn(61, 3)));
  vi.setSystemTime(LEAGUE_LIVE_READ - 5 * MINUTE_MS);
  const admin = await actingAs(t, ADMIN);
  await admin.mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
  await admin.mutation(api.match.abandonedMatches.unmark, { fixtureCode: HULL_EVERTON });
  await tickReads(t, LEAGUE_LIVE_READ, liveRead(keeperOn(75, 4)));

  const { commentary } = await annsScoredGame(league);
  if (commentary.kind !== "read") throw new Error(`the commentary wasn't read: ${commentary.reason}`);
  const keeper = await nameOf(league, HULL_KEEPER);
  const his = (stat: string) => commentary.lines.map(({ text }) => text).filter((text) => text.includes(`${keeper}: `) && text.endsWith(` ${stat}`));
  expect(his("minutes")).toEqual([expect.stringContaining(`${keeper}: 75 minutes`)]);
  expect(his("saves")).toEqual([expect.stringContaining(`${keeper}: 4 saves`)]);
});
