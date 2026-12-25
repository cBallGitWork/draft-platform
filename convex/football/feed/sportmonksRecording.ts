import { v } from "convex/values";
import { internalAction } from "../../_generated/server";
import { getData, readSportmonksPayloads, sportmonksToken } from "./sportmonks";
import { errorMessage } from "../../shared/errors";
import { standingsOf } from "./sportmonksStandings";
import { leagueUrl, liveFixturesUrl, liveStandingsUrl, MULTI_FIXTURES_MAX, SPORTMONKS_TOKEN_ENV, standingsUrl } from "./sportmonksUrls";
import type { RawFixture, RawLeague, RawStanding } from "./sportmonksRaw";
import { SM_STATE } from "./sportmonksIds";

// Sportmonks' raw reads for the tests' recordings (#1391): one competition's six-hourly read's
// three bodies' `data`, and one live read of its latest finished matches with lineups, details
// and events. Only `data` comes back, never the token (it goes in a header) or Sportmonks' plan
// and rate-limit fields. From the CLI, on the dev deployment, for the Scottish Premiership:
// `npx convex run football/feed/sportmonksRecording:read '{"competition": 501}'`.

// `matches` reads named matches whole, to see the words Sportmonks sent where the site read them wrong:
// `npx convex run football/feed/sportmonksRecording:matches '{"ids": [19427208]}'`.

// `tables` reads a competition's table both ways the site does, the season's and the live one, and says
// whether the site can read each as sent (#3842), storing nothing:
// `npx convex run football/feed/sportmonksRecording:tables '{"competition": 8}'`.

/** How many finished matches the live read holds. */
const RECORDED_MATCHES = 3;

export const read = internalAction({
  args: { competition: v.number() },
  returns: v.any(),
  handler: async (_ctx, { competition }) => {
    const token = sportmonksToken();
    if (token === null) throw new Error(`${SPORTMONKS_TOKEN_ENV} is not set on this deployment`);
    const season = await readSportmonksPayloads(token, competition);
    const finished = season.schedule
      .flatMap((stage) => stage.rounds ?? [])
      .flatMap((round) => round.fixtures ?? [])
      .filter((match) => match.state_id === SM_STATE.fullTime)
      .sort((a, b) => (b.starting_at_timestamp ?? 0) - (a.starting_at_timestamp ?? 0))
      .slice(0, RECORDED_MATCHES);
    const { data } = await getData<RawFixture[]>(liveFixturesUrl(finished.map((match) => match.id)), token);
    return { season, fixture: { data } };
  },
});

export const matches = internalAction({
  args: { ids: v.array(v.number()) },
  returns: v.any(),
  handler: async (_ctx, { ids }) => {
    if (ids.length > MULTI_FIXTURES_MAX) throw new Error(`At most ${MULTI_FIXTURES_MAX} matches can be read at once, not ${ids.length}`);
    const token = sportmonksToken();
    if (token === null) throw new Error(`${SPORTMONKS_TOKEN_ENV} is not set on this deployment`);
    return (await getData<RawFixture[]>(liveFixturesUrl(ids), token)).data;
  },
});

export const tables = internalAction({
  args: { competition: v.number() },
  returns: v.any(),
  handler: async (_ctx, { competition }) => {
    const token = sportmonksToken();
    if (token === null) throw new Error(`${SPORTMONKS_TOKEN_ENV} is not set on this deployment`);
    const { currentseason } = (await getData<RawLeague>(leagueUrl(competition), token)).data;
    if (!currentseason) throw new Error(`Sportmonks sent no current season for league ${competition}`);
    return { season: await tableRead(standingsUrl(currentseason.id), token), live: await tableRead(liveStandingsUrl(competition), token) };
  },
});

/** A table as sent, with the site's rows from it; what went wrong, when it is refused or can't be read.
 *  Each on its own, so the live one refused still shows the season's. */
async function tableRead(url: string, token: string) {
  let data: RawStanding[] | null = null;
  try {
    data = (await getData<RawStanding[]>(url, token)).data;
    return { data, rows: standingsOf(data), problem: null };
  } catch (error: unknown) {
    return { data, rows: null, problem: errorMessage(error) };
  }
}
