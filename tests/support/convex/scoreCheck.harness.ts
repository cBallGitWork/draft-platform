// The score checker (scripts/score-checker.mjs) on a test's own backend: it works each saved score out
// again from spec/'s rules with none of the site's code, so a run it passes is right by two scorers.

import { checkScores } from "../../../scripts/score-checker.mjs";
import type { TestConvex } from "./test.harness";

/** The checker's queries come as the text `convex run --inline-query` takes. */
const AsyncFunction = (async () => {}).constructor as new (argument: string, body: string) => (ctx: unknown) => Promise<unknown>;

/** Checks every league's saved scores in the gameweek, or in every final one and the tables with none
 *  given: whether all are right, and the lines it printed, which name each wrong score man by man. */
export async function scoresChecked(t: TestConvex, gameweek?: number): Promise<{ right: boolean; said: string }> {
  const lines: string[] = [];
  const right = await checkScores({
    gameweek,
    print: (line) => void lines.push(line),
    exec: async (_command, args) => {
      const read = new AsyncFunction("ctx", args.at(-1)!);
      return { code: 0, stdout: JSON.stringify(await t.run((ctx) => read(ctx))), stderr: "" };
    },
  });
  return { right, said: lines.join("\n") };
}
