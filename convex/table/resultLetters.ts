import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { fileLetter } from "../mail/letters";
import { leagueAverageWords } from "../mail/letterWords";
import { gameweekPointsLetter, resultLetter, type GameResult } from "../mail/resultLetterWords";
import { gameModeOf } from "../rules/gameMode";
import type { SeasonRules } from "../rules/rulesHistory";
import { teamsOf } from "../shared/leagueAccess";
import { scheduleOf } from "./playedFixtures";
import { teamFixturesFrom, type Results } from "./sentTables";
import { resultOf } from "./standings";

// Each manager's result by Mail once a gameweek is final (spec/16 S16.5), in the league's own format:
// each matchup's score, linking to it, or with none, his points and the league's best score, linking
// to the table. finalScores.ts files them the first time it stores the gameweek, never again.

/** Files each manager's result in each of `gameweeks`, all final, from `results`, the table's scores.
 *  A team with no manager has no one to tell. */
export async function fileResults(ctx: MutationCtx, league: Doc<"leagues">, season: SeasonRules, results: Results, gameweeks: readonly number[]): Promise<void> {
  if (gameweeks.length === 0) return;
  const { format } = season.latest;
  const mode = gameModeOf(season.latest);
  const teams = await teamsOf(ctx, league._id);
  const nameOf = new Map(teams.map((team) => [team._id, team.name]));
  const schedule = mode.hasMatchups ? await scheduleOf(ctx, league, season) : [];
  for (const gameweek of gameweeks) {
    const scored = results.get(gameweek)!;
    const drawn = schedule.filter((each) => each.gameweek === gameweek);
    const totals = [...scored.values()].map(({ points }) => points);
    const best = mode.higherWins ? Math.max(...totals) : Math.min(...totals);
    const leaders = teams.filter((team) => scored.get(team._id)?.points === best);
    for (const { _id: teamId, name, managerEmail } of teams) {
      if (managerEmail === undefined) continue;
      const { games } = teamFixturesFrom({ team: { id: teamId, name }, format, schedule: drawn, results, unscored: [], deadlineOf: () => null, named: (id) => nameOf.get(id)! });
      const played = games.flatMap(({ against, score }): GameResult[] => {
        if (score === null) return [];
        const opponent = against.kind === "team" ? against.teamName : leagueAverageWords;
        return [{ opponent, points: score.team, against: score.opponent, outcome: resultOf(mode, score.team, score.opponent) }];
      });
      if (played.length > 0) {
        await fileLetter(ctx, league, "result", [managerEmail], resultLetter(gameweek, played), { link: { to: "matchup", teamId, gameweek } });
        continue;
      }
      const others = leaders.some((team) => team._id === teamId) ? [] : leaders.map((team) => team.name);
      await fileLetter(ctx, league, "result", [managerEmail], gameweekPointsLetter(gameweek, scored.get(teamId)!.points, best, others));
    }
  }
}
