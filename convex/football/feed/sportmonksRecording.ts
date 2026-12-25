import { v } from "convex/values";
import { internalAction } from "../../_generated/server";
import { errorMessage } from "../../shared/errors";
import { getData, readSportmonksPayloads, sportmonksToken } from "./sportmonks";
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

// `tables` reads a competition's table both ways the site does (sportmonksStandings.ts), for this season and as it stands
// during matches: `npx convex run football/feed/sportmonksRecording:tables '{"competition": 501}'`.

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
    // Each read's rows, or why Sportmonks refused it: a plan can hold one read and not the other.
    const rows = async (url: string) => {
      try {
        return (await getData<RawStanding[]>(url, token)).data;
      } catch (error) {
        return { refused: errorMessage(error) };
      }
    };
    const { data: league } = await getData<RawLeague>(leagueUrl(competition), token);
    const seasonId = league.currentseason?.id;
    return { seasonId, season: seasonId === undefined ? null : await rows(standingsUrl(seasonId)), live: await rows(liveStandingsUrl(competition)) };
  },
});
