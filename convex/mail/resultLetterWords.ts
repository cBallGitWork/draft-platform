import { andListWords } from "../shared/moments";
import { figureWords } from "../shared/numberWords";
import { RESULTS, type Result } from "../table/standings";
import type { Words } from "./letterShape";

// What a gameweek's result letter says (spec/16 S16.5): split from letterWords.ts, as the deadline
// letter's words are. ../table/resultLetters.ts files it.

/** One of the manager's games as it finished: whom he met, both sides' points and how it went. */
export type GameResult = { opponent: string; points: number; against: number; outcome: Result };

const RESULT_VERBS: Record<Result, string> = { won: "won", drawn: "drew", lost: "lost" };

const score = (one: number, other: number) => `${figureWords(one)}–${figureWords(other)}`;

/** "You beat Kroos Control 61–54", "You drew 54–54 with Kroos Control", "You lost 61–54 to Kroos
 *  Control", a defeat's score told the winner's first, as football tells it. */
function gameWords({ opponent, points, against, outcome }: GameResult): string {
  switch (outcome) {
    case "won":
      return `You beat ${opponent} ${score(points, against)}`;
    case "drawn":
      return `You drew ${score(points, against)} with ${opponent}`;
    case "lost":
      return `You lost ${score(against, points)} to ${opponent}`;
  }
}

/** To a manager once the gameweek is final, his `games` in it: the one game's score, or, where he
 *  plays more, "You won 1 and lost 1 in gameweek 12" over a line for each. */
export function resultLetter(gameweek: number, games: readonly GameResult[]): Words {
  if (games.length === 1) return { subject: gameWords(games[0]), body: `Gameweek ${gameweek} is final.` };
  const tally = RESULTS.flatMap((outcome) => {
    const count = games.filter((game) => game.outcome === outcome).length;
    return count === 0 ? [] : [`${RESULT_VERBS[outcome]} ${count}`];
  });
  return { subject: `You ${andListWords(tally)} in gameweek ${gameweek}`, body: games.map((game) => `${gameWords(game)}.`).join("\n") };
}

/** To a manager with no matchup in the gameweek, as in a total points league: his points, and who in
 *  the league had the best score, `best`, held by `leaders`, nobody when it was his. */
export function gameweekPointsLetter(gameweek: number, points: number, best: number, leaders: readonly string[]): Words {
  return {
    subject: `You scored ${figureWords(points)} in gameweek ${gameweek}`,
    body: leaders.length === 0 ? "Nobody in the league did better." : `${andListWords(leaders)} had the best score, ${figureWords(best)}.`,
  };
}
