import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../../convex/_generated/api";
import { answerOf } from "../../shared/refusal";
import { changeFailedWords } from "../../shared/words";
import type { TestGameweekSeam } from "./seam";

const useLatest: TestGameweekSeam["useLatest"] = () => useQuery(api.admin.testGameweek.latest, {});

/** The Play a gameweek panel's seam filled in by Convex. */
export function useLiveTestGameweek(): TestGameweekSeam {
  const play = useMutation(api.admin.testGameweek.play);
  const fullTime = useMutation(api.admin.testGameweek.fullTime);
  return useMemo(
    () => ({
      useLatest,
      play: () => answerOf(() => play({}), "Playing a gameweek", changeFailedWords),
      fullTime: () => answerOf(() => fullTime({}), "Ending a gameweek", changeFailedWords),
    }),
    [play, fullTime],
  );
}
