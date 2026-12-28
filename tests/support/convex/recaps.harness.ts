import { api } from "../../../convex/_generated/api";
import { HOUR_MS } from "../../../convex/shared/time";
import { GAMEWEEK, LEAGUE_FULL_TIME_READ, scoresLeague, type ScoresLeague } from "./gameweekScores.harness";
import { fullTimeRecords, lockMatch, storeLeague } from "./gameweekScoresMatch.harness";
import { actingAs, BOB } from "./leagues.harness";
import { fakeClaude } from "./scouts.harness";
import { elapse } from "./test.harness";

// League home's weekly recap (#387; spec/12, League home), for its tests: the scores league with
// gameweek 6 final and its recap written. Ann's Team 1 plays Bob's Team 2 in its one match.

/** The scores league, gameweek 6 locked and stored final, with Claude faked. */
export async function recappedLeague() {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  const claude = fakeClaude();
  await storeLeague(league);
  await elapse(league.t, 0);
  return { league, claude };
}

/** The recap of `gameweek` as Bob opens it. */
export const recapOf = async ({ t, leagueId }: ScoresLeague, gameweek = GAMEWEEK) => (await actingAs(t, BOB)).query(api.home.recaps.ofGameweek, { leagueId, gameweek });

/** A moment League home still shows gameweek 6's recap. */
export const AFTER = LEAGUE_FULL_TIME_READ + 3 * HOUR_MS;
