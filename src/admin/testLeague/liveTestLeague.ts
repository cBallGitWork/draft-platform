import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../../convex/_generated/api";
import { answerOf } from "../../shared/refusal";
import { changeFailedWords } from "../../shared/words";
import type { TestLeagueSeam } from "./seam";

const useBots: TestLeagueSeam["useBots"] = () => useQuery(api.admin.testLeague.bots, {});

/** The Test league panel's seam filled in by Convex. */
export function useLiveTestLeague(): TestLeagueSeam {
  const seed = useMutation(api.admin.testLeague.seed);
  const signInAs = useMutation(api.admin.testLeague.signInAs);
  return useMemo(
    () => ({
      useBots,
      seed: () => answerOf(() => seed({}), "Seeding a test league", changeFailedWords),
      signInAs: (teamId) => answerOf(() => signInAs({ teamId }), "Asking to sign in as a bot", changeFailedWords),
    }),
    [seed, signInAs],
  );
}
